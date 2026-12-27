// ============================================================
// 守护室 · 护眼模式（蓝光过滤 / 灰度 / 亮度遮罩 / 定时启停）
// ------------------------------------------------------------
// 借鉴「第10类·安全护眼音乐白噪音」中的「夜间模式 / 暮光」：
// 多重护眼叠加、超低亮度遮罩、灰度模式、预设组合、定时启停。
// 全部本地计算、零网络依赖，守宪法第1条本地私有。
// 滤镜作用于 document.documentElement，全应用生效。
// ============================================================

import { ref } from 'vue'
import { storage } from '../../engine/storage'

export interface EyeCareState {
  enabled: boolean
  /** 蓝光过滤强度 0-100（sepia 暖色） */
  blueLight: number
  /** 灰度模式 0-100 */
  grayscale: number
  /** 亮度遮罩 0-80（半透明黑色遮罩不透明度） */
  brightness: number
  /** 临时暂停到期时间戳（ms）；<= 当前时间视为未暂停。纯追加，旧配置无此字段 */
  pausedUntil?: number
  /** 排除护眼层的房间 id 列表（应用内场景等价，非系统级应用白名单） */
  excludeRooms?: string[]
}

export interface EyeCareSchedule {
  enabled: boolean
  /** 窗口起始 HH:MM（24h） */
  start: string
  /** 窗口结束 HH:MM（24h） */
  end: string
}

export interface EyePreset {
  id: string
  label: string
  icon: string
  blueLight: number
  grayscale: number
  brightness: number
}

export const EYE_PRESETS: EyePreset[] = [
  { id: 'night', label: '柔和夜间', icon: '🌙', blueLight: 45, grayscale: 0, brightness: 25 },
  { id: 'extreme', label: '极致护眼', icon: '🕯', blueLight: 70, grayscale: 0, brightness: 45 },
  { id: 'focus', label: '灰度专注', icon: '🎯', blueLight: 0, grayscale: 100, brightness: 0 },
]

const EYE_KEY = 'hf:eye_care'
const SCHEDULE_KEY = 'hf:eye_care_schedule'

// ---- 模块级单例 ref ----
const enabled = ref(false)
const blueLight = ref(0)
const grayscale = ref(0)
const brightness = ref(0)

// ---- 定时启停状态 ----
const scheduleEnabled = ref(false)
const scheduleStart = ref('22:00')
const scheduleEnd = ref('07:00')

// ---- 临时暂停 / 排除房间（第二轮 P2-8 / K24） ----
const pausedUntil = ref(0)
const excludeRooms = ref<string[]>([])
const activeRoom = ref('')
let pauseTimer: ReturnType<typeof setTimeout> | null = null

/** 暂停是否生效（纯判断，便于单测） */
export function isEyeCarePaused(now = Date.now()): boolean {
  return pausedUntil.value > now
}

/** 当前房间是否被排除 */
export function isEyeCareRoomExcluded(room = activeRoom.value): boolean {
  return !!room && excludeRooms.value.includes(room)
}

/** 护眼层最终是否生效：开关开 + 未暂停 + 当前房间未被排除 */
export function isEyeCareEffective(now = Date.now()): boolean {
  return enabled.value && !isEyeCarePaused(now) && !isEyeCareRoomExcluded()
}

// 亮度遮罩层 DOM（模块级单例，避免重复创建）
let overlayEl: HTMLDivElement | null = null

function ensureOverlay(): HTMLDivElement | null {
  if (typeof document === 'undefined') return null
  if (!overlayEl) {
    overlayEl = document.createElement('div')
    overlayEl.id = 'hf-eye-care-overlay'
    overlayEl.style.cssText = [
      'position: fixed',
      'inset: 0',
      'pointer-events: none',
      'z-index: 2147483647',
      'transition: background 0.3s ease',
    ].join(';')
    document.body.appendChild(overlayEl)
  }
  return overlayEl
}

function applyFilter() {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const effective = isEyeCareEffective()
  const active = effective && (blueLight.value > 0 || grayscale.value > 0)
  root.style.filter = active
    ? `sepia(${blueLight.value / 100}) grayscale(${grayscale.value / 100})`
    : ''
  const overlay = ensureOverlay()
  if (overlay) {
    const show = effective && brightness.value > 0
    overlay.style.background = show ? `rgba(0, 0, 0, ${brightness.value / 100})` : 'rgba(0, 0, 0, 0)'
    overlay.style.display = show ? 'block' : 'none'
  }
}

function save() {
  storage.setKV(EYE_KEY, {
    enabled: enabled.value,
    blueLight: blueLight.value,
    grayscale: grayscale.value,
    brightness: brightness.value,
    pausedUntil: pausedUntil.value || undefined,
    excludeRooms: excludeRooms.value.length ? [...excludeRooms.value] : undefined,
  } satisfies EyeCareState)
}

function saveSchedule() {
  storage.setKV(SCHEDULE_KEY, {
    enabled: scheduleEnabled.value,
    start: scheduleStart.value,
    end: scheduleEnd.value,
  } satisfies EyeCareSchedule)
}

function load() {
  try {
    const s = storage.getKV<EyeCareState | null>(EYE_KEY, null)
    if (s) {
      enabled.value = !!s.enabled
      blueLight.value = s.blueLight ?? 0
      grayscale.value = s.grayscale ?? 0
      brightness.value = s.brightness ?? 0
      pausedUntil.value = typeof s.pausedUntil === 'number' && s.pausedUntil > Date.now() ? s.pausedUntil : 0
      excludeRooms.value = Array.isArray(s.excludeRooms)
        ? [...new Set(s.excludeRooms.filter((x): x is string => typeof x === 'string' && !!x.trim()))]
        : []
    }
  } catch {
    /* 默认关闭 */
  }
  armPauseTimer()
  loadSchedule()
  applyFilter()
}

function loadSchedule() {
  try {
    const s = storage.getKV<EyeCareSchedule | null>(SCHEDULE_KEY, null)
    if (s) {
      scheduleEnabled.value = !!s.enabled
      scheduleStart.value = s.start || '22:00'
      scheduleEnd.value = s.end || '07:00'
    }
  } catch {
    /* 默认关闭、22:00–07:00 */
  }
}

function toggleEnabled() {
  enabled.value = !enabled.value
  save()
  applyFilter()
}

function setBlueLight(v: number) {
  blueLight.value = v
  save()
  applyFilter()
}

function setGrayscale(v: number) {
  grayscale.value = v
  save()
  applyFilter()
}

function setBrightness(v: number) {
  brightness.value = v
  save()
  applyFilter()
}

function applyPreset(id: string) {
  const p = EYE_PRESETS.find(x => x.id === id)
  if (!p) return
  enabled.value = true
  blueLight.value = p.blueLight
  grayscale.value = p.grayscale
  brightness.value = p.brightness
  save()
  applyFilter()
}

function reset() {
  enabled.value = false
  blueLight.value = 0
  grayscale.value = 0
  brightness.value = 0
  clearPauseTimer()
  pausedUntil.value = 0
  save()
  applyFilter()
}

/** 临时暂停（分钟），到期自动恢复生效判定；不改动 enabled 与强度参数 */
function armPauseTimer() {
  clearPauseTimer()
  const left = pausedUntil.value - Date.now()
  if (left <= 0) return
  pauseTimer = setTimeout(() => {
    pauseTimer = null
    pausedUntil.value = 0
    save()
    applyFilter()
  }, Math.min(left, 2_147_483_647))
}

function clearPauseTimer() {
  if (pauseTimer !== null) {
    clearTimeout(pauseTimer)
    pauseTimer = null
  }
}

function pauseEyeCare(minutes: number, now = Date.now()): number {
  const mins = Math.min(240, Math.max(1, Math.floor(Number(minutes) || 0)))
  pausedUntil.value = now + mins * 60_000
  save()
  armPauseTimer()
  applyFilter()
  return pausedUntil.value
}

function resumeEyeCare() {
  clearPauseTimer()
  pausedUntil.value = 0
  save()
  applyFilter()
}

function setExcludedRooms(rooms: string[]) {
  excludeRooms.value = [...new Set(rooms.filter(r => typeof r === 'string' && r.trim()))]
  save()
  applyFilter()
}

function toggleExcludedRoom(room: string) {
  if (!room.trim()) return
  setExcludedRooms(
    excludeRooms.value.includes(room)
      ? excludeRooms.value.filter(r => r !== room)
      : [...excludeRooms.value, room],
  )
}

/** 由根组件路由监听下发当前房间 id，用于排除清单判定 */
function setActiveRoom(room: string) {
  activeRoom.value = room || ''
  applyFilter()
}

/** App.vue 路由监听直接调用的接口别名 */
export function setEyeCareRoom(room: string) {
  setActiveRoom(room)
}

// ---- 定时启停 ----
function parseHM(hm: string): [number, number] {
  const [h, m] = hm.split(':').map(x => Number(x))
  return [Number.isFinite(h) ? h : 0, Number.isFinite(m) ? m : 0]
}

/**
 * 判断 `now` 是否落在 [start, end) 窗口内。支持跨午夜（如 22:00–07:00）。
 * 纯函数，便于属性/单元测试（见 __tests__/eye-care.test.ts）。
 */
export function isInWindow(now: Date, start: string, end: string): boolean {
  const [sh, sm] = parseHM(start)
  const [eh, em] = parseHM(end)
  const sv = sh * 60 + sm
  const ev = eh * 60 + em
  if (sv === ev) return false
  const cur = now.getHours() * 60 + now.getMinutes()
  if (sv < ev) return cur >= sv && cur < ev
  return cur >= sv || cur < ev
}

let schedTimer: ReturnType<typeof setInterval> | null = null

/** 定时 tick：启用定时时，按窗口自动开关护眼（不触碰 blueLight/grayscale/brightness） */
function applyScheduleTick() {
  if (!scheduleEnabled.value || isEyeCarePaused()) return
  enabled.value = isInWindow(new Date(), scheduleStart.value, scheduleEnd.value)
  applyFilter()
}

/** 全局挂载护眼定时调度器（App.vue 根级调用，复用 H12 模式）。返回 stop 供卸载。 */
export function useEyeCareScheduler() {
  if (typeof window !== 'undefined' && schedTimer === null) {
    schedTimer = setInterval(applyScheduleTick, 60_000)
    applyScheduleTick()
  }
  return {
    stop() {
      if (schedTimer !== null) {
        clearInterval(schedTimer)
        schedTimer = null
      }
    },
  }
}

function setScheduleEnabled(v: boolean) {
  scheduleEnabled.value = v
  saveSchedule()
  applyScheduleTick()
}
function setScheduleStart(v: string) {
  scheduleStart.value = v
  saveSchedule()
  applyScheduleTick()
}
function setScheduleEnd(v: string) {
  scheduleEnd.value = v
  saveSchedule()
  applyScheduleTick()
}

export function useEyeCare() {
  return {
    enabled,
    blueLight,
    grayscale,
    brightness,
    scheduleEnabled,
    scheduleStart,
    scheduleEnd,
    pausedUntil,
    excludeRooms,
    activeRoom,
    load,
    toggleEnabled,
    setBlueLight,
    setGrayscale,
    setBrightness,
    applyPreset,
    reset,
    setScheduleEnabled,
    setScheduleStart,
    setScheduleEnd,
    pauseEyeCare,
    resumeEyeCare,
    setExcludedRooms,
    toggleExcludedRoom,
    setActiveRoom,
  }
}
