// ============================================================
// 设备朝向 / 姿态感知（AR 姿态闭环 · 借鉴 AR星座「GPS + 陀螺仪朝向」）
//
// 宪法第 1 条：纯本地读取 DeviceOrientationEvent，不联网、不落盘、不上传。
// 由用户手动开启（SensorIntegrationPanel 按钮），离开页面即移除监听。
// 纯函数可单测：角度归一、heading 计算、方位文案、视线向量。
// ============================================================

export interface IDevicePose {
  /** 朝向角 0–360°，0 = 正北，顺时针增大 */
  heading: number
  /** 俯仰角 -90–90°，正 = 抬头 */
  pitch: number
  /** 横滚角 -180–180°，正 = 右侧抬起 */
  roll: number
  /** 磁力计精度（iOS webkitCompassAccuracy，未知为 null） */
  accuracy: number | null
  /** 数据源：compass（iOS webkitCompassHeading）/ absolute（Android absolute）/ alpha（相对） */
  source: 'compass' | 'absolute' | 'alpha'
  /** 采样时间戳（ms） */
  ts: number
}

/** 裸事件形态（只依赖这几个字段，便于单测与跨端兼容） */
export interface IOrientationLike {
  alpha: number | null
  beta: number | null
  gamma: number | null
  absolute?: boolean
  webkitCompassHeading?: number | null
  webkitCompassAccuracy?: number | null
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v))
}

/** 角度归一到 [0, 360)；非法值返回 0 */
export function wrapHeading(deg: number): number {
  if (!Number.isFinite(deg)) return 0
  const m = ((deg % 360) + 360) % 360
  return m === 360 ? 0 : m
}

/** 由 alpha（绕 z 轴逆时针）换算 heading（顺时针、0=正北） */
export function headingFromAlpha(alpha: number): number {
  return wrapHeading(360 - wrapHeading(alpha))
}

/** 把 DeviceOrientationEvent 转为统一姿态；缺 alpha 且无 compass 时返回 null */
export function poseFromOrientationEvent(
  ev: IOrientationLike,
  now: number = Date.now(),
): IDevicePose | null {
  const hasCompass = typeof ev.webkitCompassHeading === 'number' && Number.isFinite(ev.webkitCompassHeading)
  const hasAlpha = typeof ev.alpha === 'number' && Number.isFinite(ev.alpha)
  if (!hasCompass && !hasAlpha) return null

  let heading: number
  let source: IDevicePose['source']
  if (hasCompass) {
    heading = wrapHeading(ev.webkitCompassHeading as number)
    source = 'compass'
  } else if (ev.absolute === true) {
    heading = headingFromAlpha(ev.alpha as number)
    source = 'absolute'
  } else {
    heading = headingFromAlpha(ev.alpha as number)
    source = 'alpha'
  }

  const beta = typeof ev.beta === 'number' && Number.isFinite(ev.beta) ? ev.beta : 0
  const gamma = typeof ev.gamma === 'number' && Number.isFinite(ev.gamma) ? ev.gamma : 0
  const acc =
    typeof ev.webkitCompassAccuracy === 'number' && Number.isFinite(ev.webkitCompassAccuracy) && ev.webkitCompassAccuracy >= 0
      ? ev.webkitCompassAccuracy
      : null

  return {
    heading,
    pitch: clamp(beta, -90, 90),
    roll: clamp(gamma, -180, 180),
    accuracy: acc,
    source,
    ts: now,
  }
}

const DIRS = ['正北', '东北', '正东', '东南', '正南', '西南', '正西', '西北'] as const

/** 8 方位中文文案（每 45° 一档，边界按四舍五入） */
export function headingLabel(deg: number): string {
  const h = wrapHeading(deg)
  const idx = Math.round(h / 45) % 8
  return DIRS[idx]
}

/**
 * 姿态 → 视线单位向量（屏幕后方坐标系：x 东、y 上、z 前）。
 * 供后续星图/AR 叠加对齐使用；纯函数无副作用。
 */
export function poseToLookVector(pose: Pick<IDevicePose, 'heading' | 'pitch'>): { x: number; y: number; z: number } {
  const h = (wrapHeading(pose.heading) * Math.PI) / 180
  const p = (clamp(pose.pitch, -90, 90) * Math.PI) / 180
  const cosP = Math.cos(p)
  return {
    x: Math.sin(h) * cosP,
    y: Math.sin(p),
    z: Math.cos(h) * cosP,
  }
}

/** 当前环境是否可能提供方向事件（非浏览器环境恒 false） */
export function isOrientationSupported(): boolean {
  if (typeof window === 'undefined') return false
  return 'DeviceOrientationEvent' in window || 'ondeviceorientationabsolute' in window
}

/**
 * 订阅设备姿态。优先 `deviceorientationabsolute`（Android Chrome/WebView 绝对朝向），
 * 否则回落 `deviceorientation`。返回取消订阅函数（幂等）。
 */
export function subscribeDevicePose(
  onPose: (pose: IDevicePose) => void,
  opts: { onUnsupported?: () => void } = {},
): () => void {
  if (typeof window === 'undefined' || !isOrientationSupported()) {
    opts.onUnsupported?.()
    return () => {}
  }
  let stopped = false
  const handler = (ev: Event) => {
    if (stopped) return
    const o = ev as unknown as IOrientationLike
    const pose = poseFromOrientationEvent(o)
    if (pose) onPose(pose)
  }
  const useAbsolute = 'ondeviceorientationabsolute' in window
  const eventName = useAbsolute ? 'deviceorientationabsolute' : 'deviceorientation'
  window.addEventListener(eventName, handler)
  return () => {
    if (stopped) return
    stopped = true
    window.removeEventListener(eventName, handler)
  }
}
