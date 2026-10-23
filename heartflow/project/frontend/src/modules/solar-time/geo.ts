// ============================================================
// 全局共享地理位置（跨房间联动的基础）
// ------------------------------------------------------------
// 为什么要有这个模块：真太阳时、日出日落、节律分析等功能都需要经纬度。
// 若每处各自存一份，用户要在多个房间重复设置、且彼此可能不一致
// （守护室存 `hf:guard:sun_schedule`，别处再存一份 ⇒ 两个真相）。
// 故提升为**单一共享源**，任何房间读同一份、改一处全站生效。
//
// 宪法口径：
//  ① 本地私有【内核】：坐标只存本机 storage，不上传、不联网。
//     ⚠️ 浏览器定位（geolocation）会由浏览器向定位服务发请求 —— 这是
//     **用户主动点击「定位」才发生**的显式行为，且可随时改为手动输入。
//     默认不做任何定位。
//  ② 超级自定义【内核】：用户可任意设定位置（手填经纬度 / 选城市 /
//     定位），也可清除；不由应用强制或推断。
// ============================================================

import { ref, computed } from 'vue'
import { storage } from '../../engine/storage'

export interface GeoPoint {
  /** 纬度（-90..90，北纬为正） */
  lat: number
  /** 经度（-180..180，东经为正） */
  lng: number
}

export interface GeoState extends GeoPoint {
  /** 是否由浏览器定位得到（手动设定为 false） */
  fromDevice: boolean
  /** 位置标签（城市名或用户自填），仅用于显示 */
  label: string
  /** 记录时间（ISO 字符串） */
  at: string
}

const GEO_KEY = 'hf:geo:location'

const DEFAULT: GeoState = {
  lat: Number.NaN,
  lng: Number.NaN,
  fromDevice: false,
  label: '',
  at: '',
}

const state = ref<GeoState>({ ...DEFAULT })

function isValid(p: Partial<GeoState>): boolean {
  return (
    typeof p.lat === 'number' && Number.isFinite(p.lat) && Math.abs(p.lat) <= 90 &&
    typeof p.lng === 'number' && Number.isFinite(p.lng) && Math.abs(p.lng) <= 180
  )
}

/**
 * 载入共享位置。
 *
 * ⚠️ **不能只读一次**：曾用一个 `loaded` 单标志做「首次载入后不再读盘」的闸门，
 *   实测真机复现「别处改了位置后本模块仍用旧值」——写入位置后切房间，时钟条
 *   仍显示「未设位置」。该标志已移除（改为每次重读）。
 *   跨房间联动要求「改一处、全站即时生效」，故这里每次都从 storage 重读
 *   （读盘是同步的小对象解析，成本可忽略；真正的节流交给各 computed 自身）。
 */
function load(): void {
  try {
    const s = storage.getKV<Partial<GeoState> | null>(GEO_KEY, null)
    const next = s && isValid(s) ? { ...DEFAULT, ...s } : { ...DEFAULT }
    const cur = state.value
    // ⚠️ 必须用 Object.is：**NaN !== NaN 恒为 true**，用 !== 比较会让
    // 「值其实没变」被误判为「变了」→ 触发响应式 → computed 重算 → 再 load()
    // → 无限循环（Vue 会中断更新，表现为读到旧值、真机上「已设位置却仍显示未设位置」）。
    const same =
      Object.is(cur.lat, next.lat) &&
      Object.is(cur.lng, next.lng) &&
      cur.fromDevice === next.fromDevice &&
      cur.label === next.label &&
      cur.at === next.at
    if (!same) state.value = next
  } catch {
    // 同理用 Object.is（NaN 相等）避免误判
    if (!Object.is(state.value.lat, DEFAULT.lat)) state.value = { ...DEFAULT }
  }
}

function save(): void {
  try {
    if (isValid(state.value)) storage.setKV(GEO_KEY, state.value)
    else storage.setKV(GEO_KEY, '')
  } catch {
    /* 本地私有：存不进去也不应抛给用户（宁缺勿造） */
  }
}

/** 手动设定位置（用户自填或选城市） */
export function setLocation(lat: number, lng: number, label = ''): void {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
  state.value = {
    lat: Math.max(-90, Math.min(90, lat)),
    lng: Math.max(-180, Math.min(180, lng)),
    fromDevice: false,
    label: label || `${lat.toFixed(2)}°, ${lng.toFixed(2)}°`,
    at: new Date().toISOString(),
  }
  save()
}

/** 清除位置（回到「未设定」，各功能自动回退默认口径） */
export function clearLocation(): void {
  state.value = { ...DEFAULT }
  save()
}

/** 定位失败的统一出口（权限被拒 / 不支持 / 超时）——静默回退手动，不打扰 */
export type GeocodeFailure = 'denied' | 'unavailable' | 'timeout' | 'error'

export const GEOLOCATION_MESSAGES: Record<GeocodeFailure, string> = {
  denied: '定位权限被拒绝，可手动填写经纬度',
  unavailable: '此环境不支持定位，可手动填写经纬度',
  timeout: '定位超时，可手动填写经纬度',
  error: '定位失败，可手动填写经纬度',
}

/**
 * 用浏览器定位取当前位置。
 *
 * ⚠️ 只在**用户显式点击**时调用（不可自动触发）。
 * ⚠️ 失败一律静默回退（返回失败原因，由 UI 呈现友好文案），绝不抛错。
 * ⚠️ 不支持时（SSR / 非安全上下文）直接返回 `unavailable`。
 */
export function locateCurrentPosition(): Promise<
  { ok: true; point: GeoPoint } | { ok: false; reason: GeocodeFailure }
> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve({ ok: false, reason: 'unavailable' })
  }
  return new Promise((resolve) => {
    let settled = false
    const done = (r: { ok: true; point: GeoPoint } | { ok: false; reason: GeocodeFailure }) => {
      if (settled) return
      settled = true
      resolve(r)
    }
    // 20s 超时：移动端在室内可能迟迟无响应
    const timer = setTimeout(() => done({ ok: false, reason: 'timeout' }), 20_000)
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          clearTimeout(timer)
          const { latitude, longitude } = pos.coords
          if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
            done({ ok: false, reason: 'error' })
            return
          }
          const point: GeoPoint = { lat: latitude, lng: longitude }
          state.value = {
            ...point,
            fromDevice: true,
            label: `${latitude.toFixed(3)}°, ${longitude.toFixed(3)}°`,
            at: new Date().toISOString(),
          }
          save()
          done({ ok: true, point })
        },
        (err) => {
          clearTimeout(timer)
          done({ ok: false, reason: err?.code === 1 ? 'denied' : err?.code === 3 ? 'timeout' : 'error' })
        },
        { enableHighAccuracy: false, timeout: 20_000, maximumAge: 600_000 },
      )
    } catch {
      clearTimeout(timer)
      done({ ok: false, reason: 'unavailable' })
    }
  })
}

/** 读取共享位置（响应式；首次调用时载入） */
export function useGeoLocation() {
  load()
  // ⚠️ 在 computed 内再 load() 一次：这样「别处改了 storage」也能被读到
  //    （load 内部只在值真变了才替换引用，故不会造成无限重算）。
  const live = computed(() => {
    load()
    return state.value
  })
  const has = computed(() => isValid(live.value))
  return { state: live, has, setLocation, clearLocation, locateCurrentPosition }
}

/**
 * 便捷读取（供纯函数场景使用）。
 * ⚠️ 非响应式快照：组件里请用 useGeoLocation()，否则改位置后不会重算。
 */
export function currentLocation(): GeoPoint | null {
  load()
  return isValid(state.value) ? { lat: state.value.lat, lng: state.value.lng } : null
}