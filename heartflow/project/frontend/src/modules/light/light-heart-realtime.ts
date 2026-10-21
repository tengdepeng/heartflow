/**
 * INCR-661 · 冥想时心率显示引擎
 * 对标 Apple Watch Real-time BPM
 *
 * 核心策略（重设计）：
 *   Web Bluetooth 实时心率需要配对 + GATT 订阅 + 生命周期管理，复杂度高
 *   且用户通常不会在冥想前专门配对。
 *   因此本模块采用 **"静息基线参考"** 模式：
 *   冥想时显示 healthStore 最近一条静息心率作为参考基线。
 *   如果环境支持 Web Bluetooth → 额外显示 "支持蓝牙实时连接" 温和提示。
 *
 * 宪法：只呈现数据 / 不评价 / 不强制连接
 */

/** 蓝牙 API 可用性探测结果 */
export interface BluetoothProbe {
  /** navigator.bluetooth 是否存在 */
  apiAvailable: boolean
  /** requestDevice 是否可用（Safari 不支持） */
  requestDeviceSupported: boolean
  /** 是否建议提示用户可连蓝牙 */
  suggestConnection: boolean
}

/** 心率解析结果 */
export interface HeartRateDisplay {
  /** 数据来源 */
  source: 'baseline' | 'none' | 'bluetooth'
  /** 心率值（null = 无数据） */
  bpm: number | null
  /** 显示标签（"参考基线 62 BPM" / "—"） */
  label: string
  /** 温和提示（"上次静息记录" / "建议连接蓝牙设备获取实时心率" / ""） */
  hint: string
}

/** 探测 Web Bluetooth 可用性（纯函数，不发请求） */
export function probeBluetooth(): BluetoothProbe {
  const hasBluetooth = typeof navigator !== 'undefined' && !!(navigator as { bluetooth?: unknown }).bluetooth
  const hasRequest = typeof navigator !== 'undefined'
    && hasBluetooth
    && typeof (navigator as { bluetooth?: { requestDevice?: unknown } }).bluetooth?.requestDevice === 'function'

  return {
    apiAvailable: hasBluetooth,
    requestDeviceSupported: hasRequest,
    suggestConnection: hasRequest, // 只在真正可用时提示
  }
}

/**
 * 从静息心率记录里拿最新一条（取最后一个 bpm 值）
 * @param records RestingHrRecord 里的 bpm 数值数组（按日期排序，最新在最后）
 */
export function getLatestBaselineBpm(bpms: number[] | null | undefined): number | null {
  if (!Array.isArray(bpms) || bpms.length === 0) return null
  const last = bpms[bpms.length - 1]
  if (!Number.isFinite(last) || last <= 0) return null
  return Math.round(last)
}

/**
 * 组装心率显示结果
 * @param bluetoothBpm 实时蓝牙心率（当前未实现实时订阅，保留接口）
 * @param baselineBpm 最近静息心率（healthStore 提供）
 * @param bluetoothProbe 蓝牙探测结果
 */
export function resolveHeartRateDisplay(
  bluetoothBpm: number | null,
  baselineBpm: number | null,
  bluetoothProbe: BluetoothProbe,
): HeartRateDisplay {
  // 实时蓝牙优先（预留）
  if (bluetoothBpm !== null && Number.isFinite(bluetoothBpm) && bluetoothBpm > 0) {
    return {
      source: 'bluetooth',
      bpm: Math.round(bluetoothBpm),
      label: `实时 ${Math.round(bluetoothBpm)} BPM`,
      hint: '蓝牙设备实时数据',
    }
  }

  // 降级：静息基线
  if (baselineBpm !== null) {
    const hint = bluetoothProbe.suggestConnection
      ? '上次静息记录 · 可连蓝牙获取实时'
      : '上次静息记录'
    return {
      source: 'baseline',
      bpm: baselineBpm,
      label: `参考基线 ${baselineBpm} BPM`,
      hint,
    }
  }

  // 无数据
  const hint = bluetoothProbe.suggestConnection
    ? '可连蓝牙设备获取实时心率'
    : ''
  return {
    source: 'none',
    bpm: null,
    label: '—',
    hint,
  }
}
