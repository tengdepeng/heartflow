// Sanctuary.vue 桌面静默覆盖 UI 控制簇：从视图抽出，功能守恒（门控文案 + 9 个 handler）
// 覆盖层本体仍是 useDesktopSilentOverlay() 单一实例；本簇只承载视图侧文案与事件转译。
import { computed } from 'vue'
import { useDesktopSilentOverlay } from './useDesktopSilentOverlay'

export function useSanctuaryOverlayControls() {
  const {
    userWantsOverlay,
    lockModeWantsOverlay,
    isAllowed,
    isActive,
    lastError,
    sessionLocked,
    overlayForm,
    overlayForms,
    showBeacon,
    showHint,
    glowIntensity,
    toggle: toggleDesktopOverlay,
    enableLockMode,
    disableLockMode,
    setForm,
    setContent,
  } = useDesktopSilentOverlay()

  const overlayToggleDesc = computed(() => {
    if (!isAllowed.value) return '安全岛开启且为桌面端时可用'
    return userWantsOverlay.value ? '已开启 · 桌面常驻静默暖光' : '开启后桌面常驻一盏静默暖光'
  })

  async function onToggleDesktopOverlay() {
    await toggleDesktopOverlay()
  }

  // 仅锁屏时显示：锁屏模式开关（与常驻模式共用 shouldBeOpen 收敛点）
  const lockModeDesc = computed(() => {
    if (!isAllowed.value) return '安全岛开启且为桌面端时可用'
    if (!lockModeWantsOverlay.value) return '开启后仅在系统锁屏时浮现静默暖光'
    return sessionLocked.value ? '已生效 · 锁屏中已浮现静默暖光' : '已开启 · 锁屏时自动浮现'
  })

  async function onToggleLockMode() {
    if (lockModeWantsOverlay.value) await disableLockMode()
    else await enableLockMode()
  }

  // 覆盖形态（B2-EXT-1）：仅切换视觉，不触碰宪法/平台门控；窗口开启时重建以应用新形态
  async function onSelectForm(id: 'silent' | 'breath' | 'timeline') {
    if (!isAllowed.value) return
    await setForm(id)
  }

  // 覆盖内容（B2-EXT-2）：仅切换视觉（报点/落款/辉光强度），不触碰宪法/平台门控
  async function onToggleBeacon() {
    if (!isAllowed.value) return
    await setContent({ showBeacon: !showBeacon.value })
  }

  async function onToggleHint() {
    if (!isAllowed.value) return
    await setContent({ showHint: !showHint.value })
  }

  // 强度滑杆：拖动中仅本地预览（不重建窗口），松开时一次性重建以让原生覆盖层采纳
  function onIntensityInput(e: Event) {
    const v = parseFloat((e.target as HTMLInputElement).value)
    void setContent({ glowIntensity: v }, false)
  }

  async function onIntensityChange(e: Event) {
    const v = parseFloat((e.target as HTMLInputElement).value)
    await setContent({ glowIntensity: v }, true)
  }

  return {
    // 模板直接消费的覆盖层状态（透传，不复制）
    isAllowed, isActive, lastError,
    lockModeWantsOverlay, overlayForm, overlayForms,
    showBeacon, showHint, glowIntensity,
    // 视图侧文案
    overlayToggleDesc, lockModeDesc,
    // handler
    onToggleDesktopOverlay, onToggleLockMode, onSelectForm,
    onToggleBeacon, onToggleHint, onIntensityInput, onIntensityChange,
  }
}
