// ============================================================
// 沉浸阅读器 · 状态栏簇（时钟 / 电量 / 主题变量）
// 从 ImmersiveReaderPanel.vue 抽出（注入式，无隐式 store 依赖）
// ============================================================
import { computed, ref, type Ref } from 'vue'

export interface IReaderThemeLike {
  bg: string
  text: string
  muted: string
  accent: string
}

interface IBatteryLike {
  level: number
  charging: boolean
  addEventListener?: (type: string, listener: () => void) => void
}

interface INavigatorWithBattery extends Navigator {
  getBattery?: () => Promise<IBatteryLike>
}

/** 电量 API 缺失 / 拒绝时静默降级：不显示电量，不影响阅读 */
export function useReaderStatus(theme: Ref<IReaderThemeLike>) {
  const nowTick = ref(Date.now())
  let clockTimer: number | undefined
  const batteryLevel = ref<number | null>(null)
  const batteryCharging = ref(false)

  const themeVars = computed(() => ({
    '--ird-bg': theme.value.bg,
    '--ird-text': theme.value.text,
    '--ird-muted': theme.value.muted,
    '--ird-accent': theme.value.accent,
  }))

  const clockLabel = computed(() => {
    const d = new Date(nowTick.value)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`
  })

  const batteryLabel = computed(() => {
    if (batteryLevel.value === null) return ''
    const pct = Math.round(batteryLevel.value * 100)
    return batteryCharging.value ? `充电 ${pct}%` : `${pct}%`
  })

  function loadBattery(): void {
    const nav = navigator as INavigatorWithBattery
    if (typeof nav.getBattery !== 'function') return
    nav
      .getBattery()
      .then((b) => {
        batteryLevel.value = typeof b.level === 'number' ? b.level : null
        batteryCharging.value = !!b.charging
        b.addEventListener?.('levelchange', () => {
          batteryLevel.value = typeof b.level === 'number' ? b.level : null
        })
        b.addEventListener?.('chargingchange', () => {
          batteryCharging.value = !!b.charging
        })
      })
      .catch(() => {
        /* 电量 API 不可用：静默降级，不显示电量 */
      })
  }

  function startClock(): void {
    if (clockTimer !== undefined) return
    clockTimer = window.setInterval(() => {
      nowTick.value = Date.now()
    }, 30_000)
  }

  function stopClock(): void {
    if (clockTimer !== undefined) window.clearInterval(clockTimer)
    clockTimer = undefined
  }

  return {
    nowTick,
    batteryLevel,
    batteryCharging,
    themeVars,
    clockLabel,
    batteryLabel,
    loadBattery,
    startClock,
    stopClock,
  }
}
