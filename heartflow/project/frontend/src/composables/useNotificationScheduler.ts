// ============================================================
// useNotificationScheduler · H12 定时桌面提醒调度器
//
// 借鉴来源：
//   第07类情绪治愈 · 定时伴睡提醒
//   第10类安全护眼 · 定时护眼提醒
//   第09类时光序 · 每日提醒
//
// 实现：前端 setInterval 每分钟检查到期 → 调 usePushChannel().push()
// 复用既有 push-channel.ts 的 Tauri notification 调用链路
// 宪法门控：isOsNotificationBlocked() 默认 true → 到点静默跳过
// 用户在 Constitution.vue 显式开启后，提醒才会真的发出去
//
// 纯本地零联网。推送数据落 localStorage。
// ============================================================

import { ref, onMounted, onUnmounted } from 'vue'
import { usePushChannel, type PushRequest } from '../modules/touchpoints/push-channel'
import { isOsNotificationBlocked } from '../engine/compliance-gate'

/** 一个定时提醒条目（极简 cron：某分钟执行 + 可选星期几过滤） */
export interface ScheduledReminder {
  id: string
  title: string
  message: string
  /** 每分钟 slot（0-59） */
  minute: number
  /** 0-6 = 周日-周六；空数组 = 每天 */
  weekdays: number[]
  enabled: boolean
}

const STORAGE_KEY = 'hf:scheduled_reminders'

function loadReminders(): ScheduledReminder[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : []
  } catch { return [] }
}
function saveReminders(r: ScheduledReminder[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(r))
}

/** 全局单例调度器状态 */
let _intervalId: ReturnType<typeof setInterval> | null = null
let _lastTriggerKey = ''

/**
 * startScheduler / stopScheduler — 全局调度器的启停。
 * 依赖 usePushChannel()（Vue composable），所以在 Vue 组件的 onMounted 中调用。
 */
function startScheduler(getPush: () => (req: PushRequest) => Promise<unknown>) {
  if (_intervalId) return
  _intervalId = setInterval(() => {
    if (isOsNotificationBlocked()) return
    const now = new Date()
    const key = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}-${now.getMinutes()}`
    if (_lastTriggerKey === key) return // 同一分钟内只触发一次（防热重启抖动）
    _lastTriggerKey = key

    const reminders = loadReminders().filter(r => r.enabled)
    const matched = reminders.filter(r => {
      if (r.minute !== now.getMinutes()) return false
      if (r.weekdays.length === 0) return true
      return r.weekdays.includes(now.getDay())
    })

    for (const r of matched) {
      getPush({ title: r.title, message: r.message, source: 'scheduler' }).catch(() => {/* 宪法/权限静默 */})
    }
  }, 60_000)
}

function stopScheduler() {
  if (_intervalId) { clearInterval(_intervalId); _intervalId = null }
}

/**
 * 定时提醒 CRUD + 全局调度器启停。
 * 在根组件（App.vue）onMounted 时调一次 useNotificationScheduler() 即可。
 */
export function useNotificationScheduler() {
  const reminders = ref<ScheduledReminder[]>(loadReminders())

  function persist() { saveReminders(reminders.value) }

  function add(r: Omit<ScheduledReminder, 'id'>) {
    reminders.value.push({ ...r, id: crypto.randomUUID?.() || String(Date.now()) })
    persist()
  }
  function update(id: string, patch: Partial<ScheduledReminder>) {
    const item = reminders.value.find(r => r.id === id)
    if (item) { Object.assign(item, patch); persist() }
  }
  function remove(id: string) {
    reminders.value = reminders.value.filter(r => r.id !== id); persist()
  }
  function toggle(id: string) {
    const item = reminders.value.find(r => r.id === id)
    if (item) { item.enabled = !item.enabled; persist() }
  }

  // 全局调度器依赖 push-channel composable（需要 Vue 上下文）
  let pushFn: ((req: PushRequest) => Promise<unknown>) | null = null
  function ensureStarted() {
    if (_intervalId) return
    // 从 Vue 根注入 usePushChannel
    const { push } = usePushChannel()
    pushFn = (req) => push(req as any)
    startScheduler(() => pushFn!(req as PushRequest))
  }

  onMounted(() => ensureStarted())
  onUnmounted(() => stopScheduler())

  return { reminders, add, update, remove, toggle }
}
