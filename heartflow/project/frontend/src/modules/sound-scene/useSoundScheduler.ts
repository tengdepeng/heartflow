// ============================================================
// useSoundScheduler · 定时 ASMR / 白噪音播放
//
// 借鉴来源：天天静听 BIND_JOB_SERVICE（Android 前台服务定时任务）
// Tauri 桌面端用 setInterval + Tauri notification 等效实现：
//   - 到点了弹桌面通知 → "休息一下，听听雨声吧"
//   - 自动触发 sound-scene 默认 rest 声场播放
//
// 纯本地零联网。调度配置存 localStorage，启动时恢复。
// 宪法门控：notificationBlocked 默认 true，到点时先查 isOsNotificationBlocked()
//   —— 如果用户关了通知就静默播放（不弹窗）。
// ============================================================

import { onMounted, onUnmounted, ref } from 'vue'
import { isOsNotificationBlocked } from '../../engine/compliance-gate'
import { defaultSoundForScene, type SoundScene } from './sound-scene'

const SCHEDULER_KEY = 'hf:sound-scheduler'

export interface SoundScheduleConfig {
  /** 是否启用定时 */
  enabled: boolean
  /** 间隔分钟（默认 55 分钟 = 番茄钟） */
  intervalMin: number
  /** 到点自动播放哪个场景的默认声场 */
  scene: SoundScene
}

const DEFAULT_CONFIG: SoundScheduleConfig = {
  enabled: false,
  intervalMin: 55,
  scene: 'rest',
}

function loadConfig(): SoundScheduleConfig {
  try {
    const raw = localStorage.getItem(SCHEDULER_KEY)
    if (!raw) return { ...DEFAULT_CONFIG }
    return { ...DEFAULT_CONFIG, ...JSON.parse(raw) }
  } catch {
    return { ...DEFAULT_CONFIG }
  }
}

function saveConfig(cfg: SoundScheduleConfig) {
  try { localStorage.setItem(SCHEDULER_KEY, JSON.stringify(cfg)) } catch { /* noop */ }
}

/** 弹桌面通知（绕过 isOsNotificationBlocked 时静默跳过） */
async function tryNotify(title: string, body: string) {
  if (isOsNotificationBlocked()) return
  const tauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
  try {
    if (tauri) {
      const { sendNotification } = await import('@tauri-apps/plugin-notification')
      await sendNotification({ title, body })
    } else if (typeof Notification !== 'undefined') {
      if (Notification.permission === 'granted') {
        new Notification(title, { body })
      }
    }
  } catch { /* noop */ }
}

export function useSoundScheduler() {
  const config = ref<SoundScheduleConfig>(loadConfig())
  let _timer: ReturnType<typeof setInterval> | null = null

  /** 启动调度器（纯前端 setInterval，不依赖 Tauri cron） */
  function start() {
    stop()
    if (!config.value.enabled) return
    const ms = Math.max(5, config.value.intervalMin) * 60 * 1000
    _timer = setInterval(tick, ms)
  }

  function stop() {
    if (_timer) { clearInterval(_timer); _timer = null }
  }

  async function tick() {
    const sound = defaultSoundForScene(config.value.scene)
    const sceneLabels: Record<SoundScene, string> = { focus: '专注', rest: '休息', sleep: '睡眠' }
    await tryNotify(
      `🌿 ${sceneLabels[config.value.scene]}一下`,
      sound ? `自动播放「${sound.name}」声场` : '该休息了',
    )
    // 播放由 SoundScenePanel 监听全局事件触发：
    // 派发一个 CustomEvent 让渲染层（有 WebAudio 引擎）接
    window.dispatchEvent(new CustomEvent('hf://sound-scheduler', {
      detail: { scene: config.value.scene, soundId: sound?.id ?? null },
    }))
  }

  async function update(cfg: Partial<SoundScheduleConfig>) {
    config.value = { ...config.value, ...cfg }
    saveConfig(config.value)
    // enabled 或 interval 变化 → 重启
    if (cfg.enabled !== undefined || cfg.intervalMin !== undefined) {
      start()
    }
  }

  onMounted(() => start())
  onUnmounted(() => stop())

  return { config, start, stop, update }
}
