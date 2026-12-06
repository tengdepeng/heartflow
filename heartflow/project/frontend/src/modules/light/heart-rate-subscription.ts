/**
 * INCR-661 · 心率订阅软件层（物理设备条件未就绪时先行实现）
 *
 * 边界：
 *  1) 只做 GATT 标准 Heart Rate Service 的连接/通知/解析/断开抽象；
 *  2) 不弹窗、不自动连接、不评价数据 —— 全部由调用方在用户手势中触发；
 *  3) 提供可注入 mock transport，真机 Web Bluetooth 不可用时软件层仍可测试与接线。
 */

/** 心率通知源 */
export type THeartRateTransportSource = 'bluetooth' | 'mock'

/** 可注入的心率传输层 */
export interface IHeartRateTransport {
  readonly source: THeartRateTransportSource
  connect(onBpm: (bpm: number) => void): Promise<void>
  disconnect(): Promise<void>
}

/** 订阅句柄（stop 幂等） */
export interface IHeartRateSubscription {
  readonly source: THeartRateTransportSource
  stop(): Promise<void>
}

type TCharacteristic = {
  value?: DataView | ArrayBuffer | Uint8Array
  startNotifications(): Promise<TCharacteristic>
  stopNotifications(): Promise<TCharacteristic>
  addEventListener(type: string, listener: () => void): void
  removeEventListener(type: string, listener: () => void): void
}

type TGattServer = {
  getPrimaryService(service: string): Promise<{
    getCharacteristic(characteristic: string): Promise<TCharacteristic>
  }>
  disconnect(): void
}

type TBluetoothDevice = {
  gatt?: {
    connect(): Promise<TGattServer>
  }
}

type TBluetooth = {
  requestDevice(options: Record<string, unknown>): Promise<TBluetoothDevice>
}

/** 解析 IEEE-11073 Heart Rate Measurement，非法数据返回 null */
export function parseHeartRateMeasurement(input: ArrayBuffer | Uint8Array | DataView): number | null {
  let bytes: Uint8Array
  if (input instanceof DataView) {
    bytes = new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
  } else if (input instanceof ArrayBuffer) {
    bytes = new Uint8Array(input)
  } else {
    bytes = input
  }
  if (bytes.length < 2) return null

  const flags = bytes[0]
  const is16Bit = (flags & 0x01) !== 0
  let offset = 1
  let bpm: number
  if (is16Bit) {
    if (bytes.length < 3) return null
    bpm = bytes[1] | (bytes[2] << 8)
    offset = 3
  } else {
    bpm = bytes[1]
    offset = 2
  }
  // bit3 = Energy Expended（2 字节），bit4 = RR-Interval（若干 2 字节）
  if ((flags & 0x08) !== 0) offset += 2
  if ((flags & 0x10) !== 0) {
    while (offset + 1 < bytes.length) offset += 2
  }
  return bpm >= 1 && bpm <= 300 ? Math.round(bpm) : null
}

/** 软件层 mock：按给定 BPM 序列推送，不接触任何硬件 API */
export function createMockHeartRateTransport(values: number[], intervalMs = 1000): IHeartRateTransport {
  let timer: ReturnType<typeof setTimeout> | null = null
  let stopped = false
  return {
    source: 'mock',
    async connect(onBpm: (bpm: number) => void): Promise<void> {
      stopped = false
      let index = 0
      const emit = (): void => {
        if (stopped) return
        const bpm = values[index % values.length]
        if (Number.isFinite(bpm) && bpm > 0) onBpm(Math.round(bpm))
        index += 1
        if (index < values.length) timer = setTimeout(emit, intervalMs)
      }
      if (values.length > 0) emit()
    },
    async disconnect(): Promise<void> {
      stopped = true
      if (timer !== null) {
        clearTimeout(timer)
        timer = null
      }
    },
  }
}

/** Web Bluetooth GATT 传输层；无 navigator.bluetooth 时返回 null（调用方无需改 UI 即可降级） */
export async function createBluetoothHeartRateTransport(): Promise<IHeartRateTransport | null> {
  const bluetooth = (navigator as Navigator & { bluetooth?: TBluetooth }).bluetooth
  if (!bluetooth || typeof bluetooth.requestDevice !== 'function') return null

  const device = await bluetooth.requestDevice({ filters: [{ services: ['heart_rate'] }] })
  if (!device.gatt) return null
  const gatt = await device.gatt.connect()
  const service = await gatt.getPrimaryService('heart_rate')
  const characteristic = await service.getCharacteristic('heart_rate_measurement')
  await characteristic.startNotifications()

  let listener: (() => void) | null = null
  return {
    source: 'bluetooth',
    async connect(onBpm: (bpm: number) => void): Promise<void> {
      listener = (): void => {
        const bpm = parseHeartRateMeasurement(characteristic.value as ArrayBuffer | Uint8Array | DataView)
        if (bpm !== null) onBpm(bpm)
      }
      characteristic.addEventListener('characteristicvaluechanged', listener)
    },
    async disconnect(): Promise<void> {
      if (listener) {
        characteristic.removeEventListener('characteristicvaluechanged', listener)
        listener = null
      }
      try {
        await characteristic.stopNotifications()
      } catch {
        // 设备已断开时忽略
      }
      gatt.disconnect()
    },
  }
}

/**
 * 订阅入口：必须在用户手势中调用 createBluetoothHeartRateTransport 之后再调本函数。
 * 返回的 stop 幂等；异常由调用方收敛为 baseline 显示，不做强制提示。
 */
export async function subscribeHeartRate(
  transport: IHeartRateTransport,
  onBpm: (bpm: number) => void,
): Promise<IHeartRateSubscription> {
  await transport.connect(onBpm)
  let stopped = false
  return {
    source: transport.source,
    async stop(): Promise<void> {
      if (stopped) return
      stopped = true
      await transport.disconnect()
    },
  }
}
