import type { useAppearance } from '../customization/useAppearance'
import { applyAdvisorFloat, openAdvisorFloatPermission } from '../customization/android-advisor-float'

type TAppearance = ReturnType<typeof useAppearance>

// 通用强度滑块处理器：range 输入实时写入对应 CSS 变量 + 持久化
export function onAlpha(setter: (v: number) => void, e: Event) {
  setter(+(e.target as HTMLInputElement).value)
}

export function useSettingsAppearanceControls(a: TAppearance) {
  // ---- 对话框形态 / 结晶风格可选项（宪法第二条超级自定义 · 全部保留、设置可切换） ----
  const dialogueShapeOptions = [
    { value: 'bubble', label: '对话泡' },
    { value: 'blob', label: '有机斑团' },
    { value: 'arc', label: '弧顶卡' },
    { value: 'capsule', label: '极简胶囊' },
  ]
  const crystalStyleOptions = [
    { value: 'facet', label: '切面宝石' },
    { value: 'glass', label: '玻璃光球' },
    { value: 'line', label: '极简线晶' },
    { value: 'prism', label: '极光棱镜' },
    { value: 'translucent', label: '通透水晶' },
    { value: 'motif', label: '图标形象' },
    { value: 'pixel', label: '像素角色' },
  ]

  // 界面自动隐藏开关
  function toggleAutoHide() {
    a.setAutoHideChrome(!a.autoHideChrome.value)
  }

  // 安卓系统状态栏：开=隐藏（全屏沉浸），关=恢复；App.vue 的 watch 会即时下发原生
  function toggleAndroidStatusBar() {
    a.setAndroidStatusBarHidden(!a.androidStatusBarHidden.value)
  }

  // 幕僚悬浮球（桌面 / 安卓双端总闸）：关→直接落 KV（App.vue watch 停安卓服务、
  // 桌面置顶窗不再渲染立绘）；开→先写 KV，桌面即时生效；安卓再问原生权限，
  // 无权限则拉起系统授权页，用户返回后 App.vue onResume 重放时真正启服务。
  // 幂等：重复点不会重复拉起授权页之外的副作用。
  async function toggleAdvisorFloat() {
    const next = !a.advisorFloatOn.value
    a.setAdvisorFloatOn(next)
    if (!next) return
    const result = await applyAdvisorFloat(true)
    if (result?.needPermission) await openAdvisorFloatPermission()
  }

  // 安卓悬浮球默认立绘：纯本地 KV；sync 层 watch 即时重推快照，原生球热更新。
  function toggleAndroidFloatPortrait() {
    a.setAndroidFloatPortrait(!a.androidFloatPortrait.value)
  }

  // 常驻状态条 HUD：纯本地 KV 切换；sync 层 watch 即时重推快照，桌面窗即时渲染。
  // 与悬浮球开关独立：未开悬浮球也能开 HUD（桌面 widget 窗同样生效）。
  function togglePersistentHud() {
    a.setPersistentHudOn(!a.persistentHudOn.value)
  }

  // 沉浸首次提示开关：重新开启时重置「已提示」标记，使用户能再看到一次提示
  function toggleImmersiveHint() {
    const next = !a.immersiveHint.value
    a.setImmersiveHint(next)
    if (next) a.setImmersiveHintShown(false)
  }

  // 空闲隐藏时长（滑块实时写入）
  function onAutoHideDelay(e: Event) {
    a.setAutoHideDelay(+(e.target as HTMLInputElement).value)
  }

  // 侧边栏自定义选项
  const sidebarWidthOptions = [180, 220, 260, 300]
  const sidebarDensityOptions = [
    { value: 'compact', label: '紧凑' },
    { value: 'standard', label: '标准' },
    { value: 'relaxed', label: '宽松' },
  ]

  // 侧栏背景实底 / 毛玻璃切换
  function toggleSidebarBgMode() {
    a.setSidebarBgMode(a.sidebarBgMode.value === 'glass' ? 'solid' : 'glass')
  }

  const tileLiteModeOptions: { value: 'off' | 'balanced' | 'performance'; label: string }[] = [
    { value: 'off', label: '关闭' },
    { value: 'balanced', label: '分层' },
    { value: 'performance', label: '全量' },
  ]

  // 侧栏收起形态可选项（超级自定义 · 侧边栏子组）
  const sidebarCollapseModeOptions = [
    { value: 'hidden', label: '完全隐藏' },
    { value: 'rail-flyout', label: '图标栏·浮标' },
    { value: 'rail-expand', label: '图标栏·展开' },
    { value: 'rail-text', label: '窄栏·文字' },
    { value: 'three-state', label: '三态循环' },
  ]

  // 侧栏通透强度（滑块实时写入）
  function onSidebarGlass(e: Event) {
    a.setSidebarGlass(+(e.target as HTMLInputElement).value)
  }

  // 侧栏边框可选项（超级自定义 · 默认值全 = 现状）
  const sidebarBorderToneOptions = [
    { value: 'theme', label: '跟随主题' },
    { value: 'accent', label: '强调色' },
    { value: 'gold', label: '暖金' },
    { value: 'jade', label: '青绿' },
    { value: 'frost', label: '霜白' },
  ]
  const sidebarBorderWidthOptions = [0, 1, 2]
  const sidebarBorderRadiusOptions = [0, 8, 16, 24]

  // 侧栏边框总开关（关闭 = 弱化隐藏边框，可随时开回）
  function toggleSidebarBorderEnabled() {
    a.setSidebarBorderEnabled(!a.sidebarBorderEnabled.value)
  }
  // 边缘悬停唤出开关（默认关闭 → 零行为变化）
  function toggleSidebarEdgePeek() {
    a.setSidebarEdgePeek(!a.sidebarEdgePeek.value)
  }

  // 上下边栏透明度（与侧边栏同级 · 滑块实时写入）
  function onEdgeBarAlpha(e: Event) {
    a.setEdgeBarAlpha(+(e.target as HTMLInputElement).value)
  }

  // 背景视频播放速度（滑块实时写入，作用于全局背景视频）
  function onBgVideoRate(e: Event) {
    a.setBgVideoRate(+(e.target as HTMLInputElement).value)
  }

  // 侧栏启动默认折叠切换
  function toggleSidebarDefaultCollapsed() {
    a.setSidebarDefaultCollapsed(!a.sidebarDefaultCollapsed.value)
  }

  return {
    dialogueShapeOptions,
    crystalStyleOptions,
    sidebarWidthOptions,
    sidebarDensityOptions,
    tileLiteModeOptions,
    sidebarCollapseModeOptions,
    sidebarBorderToneOptions,
    sidebarBorderWidthOptions,
    sidebarBorderRadiusOptions,
    toggleAutoHide,
    toggleAndroidStatusBar,
    toggleAdvisorFloat,
    toggleAndroidFloatPortrait,
    togglePersistentHud,
    toggleImmersiveHint,
    onAutoHideDelay,
    toggleSidebarBgMode,
    onSidebarGlass,
    toggleSidebarBorderEnabled,
    toggleSidebarEdgePeek,
    onEdgeBarAlpha,
    onBgVideoRate,
    toggleSidebarDefaultCollapsed,
  }
}
