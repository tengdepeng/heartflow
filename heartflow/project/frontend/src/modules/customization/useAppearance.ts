// ============================================================
// 超级自定义 · 视觉强度组合式（宪法第二条）
// 将「粒子画布 / 环境辉光 / 环境颗粒 / 漂浮微尘 / 全局背景」的各项不透明度
// （0–100%）持久化到本地 KV，并以 CSS 变量写入 :root，供壳层与各视图消费。
//
// 设计要点：
// - 模块级单例 ref：所有视图（Settings 滑块、CanvasRoom 快速切换、壳层渲染）
//   共享同一份状态，互不冲突。
// - 数值语义：0 = 完全隐藏（透出下方图层），100 = 满强度（沿用现状默认）。
// - 与宪法 --hf-* 软效果倍率（particle-density / animate-speed 等 enable/disable
//   型开关）相互独立、乘法叠加，不抢占其语义。
// - 可扩展：新增一项强度控制只需在 createAlphaControl 下加一行 + 一处滑块。
// ============================================================

import { ref, type Ref, type UnwrapRef } from 'vue'
import { storage } from '../../engine/storage'

interface AlphaControl {
  state: Ref<number>
  set: (value: number) => void
}

function createAlphaControl(
  storageKey: string,
  cssVar: string,
  def: number,
): AlphaControl {
  const state = ref<number>(storage.getKV<number>(storageKey, def))

  const set = (value: number): void => {
    const clamped = Math.min(100, Math.max(0, Math.round(value)))
    state.value = clamped
    if (typeof document !== 'undefined') {
      document.documentElement.style.setProperty(cssVar, String(clamped / 100))
    }
    storage.setKV(storageKey, clamped)
  }

  // 模块加载即把已持久化的值写入 :root（首屏即生效，无需等待设置页打开）
  set(state.value)
  return { state, set }
}

// ---- 带单位的 CSS 数值控制（玻璃模糊 px / 饱和度 %）----
// 与 createAlphaControl 的区别：值本身就是带单位的物理量（非 0–100 比例），
// 写入 :root 时必须补单位 —— 无单位的 blur()/saturate() 是无效 CSS（回退 initial），
// 这正是「CSS 自定义属性当时间值必须带单位」事故的同型坑。
function createCssNumberControl(
  storageKey: string,
  cssVar: string,
  def: number,
  unit: string,
  min: number,
  max: number,
): AlphaControl {
  const state = ref<number>(storage.getKV<number>(storageKey, def))
  const set = (value: number): void => {
    const clamped = Math.min(max, Math.max(min, Math.round(value)))
    state.value = clamped
    if (typeof document !== 'undefined') {
      document.documentElement.style.setProperty(cssVar, `${clamped}${unit}`)
    }
    storage.setKV(storageKey, clamped)
  }
  set(state.value)
  return { state, set }
}

// ---- 通用简单设置（无 CSS 变量副作用，由消费方自行映射） ----
// 用于侧边栏宽度 / 通透度 / 背景模式 / 默认折叠 / 密度 / 空闲时长等：
// 仅持久化到本地 KV + 模块级单例，具体 CSS 变量由 App.vue 的 shellStyle 派生注入。
interface SimpleControl<T> {
  state: Ref<UnwrapRef<T>>
  set: (value: T) => void
}

function createSimple<T>(storageKey: string, def: T): SimpleControl<T> {
  const state = ref<T>(storage.getKV<T>(storageKey, def))
  const set = (value: T): void => {
    state.value = value
    storage.setKV(storageKey, value)
  }
  return { state: state as Ref<UnwrapRef<T>>, set }
}

// ---- 动效速度三档预设（--hf-animate-speed 的用户侧 owner） ----
// 宪法层写 --hf-animate-speed-constitution，本控件只写 --hf-animate-speed-user；
// 两者在 design-tokens.css 的 :root 相乘合成消费端只读的 --hf-animate-speed。
// 语义为速度倍率：值越大动画越快（时长 = 基时长 ÷ 合成倍率）。
type AnimateSpeedPreset = 'calm' | 'standard' | 'brisk'

const ANIMATE_SPEED_VALUES: Record<AnimateSpeedPreset, number> = {
  calm: 0.8,
  standard: 1,
  brisk: 1.25,
}

function createSpeedControl(storageKey: string, def: AnimateSpeedPreset) {
  const state = ref<AnimateSpeedPreset>(storage.getKV<AnimateSpeedPreset>(storageKey, def))
  const set = (value: AnimateSpeedPreset): void => {
    state.value = value
    if (typeof document !== 'undefined') {
      document.documentElement.style.setProperty(
        '--hf-animate-speed-user',
        String(ANIMATE_SPEED_VALUES[value]),
      )
    }
    storage.setKV(storageKey, value)
  }
  // 模块加载即写入 :root（首屏生效，无需等待设置页打开）
  set(state.value)
  return { state, set }
}

// ---- 各项视觉强度控制（storageKey → CSS 变量 → 默认值） ----
const canvasAlphaCtrl = createAlphaControl('ui:canvas-alpha', '--canvas-alpha', 100)
const ambientGlowAlphaCtrl = createAlphaControl('ui:ambient-glow-alpha', '--ambient-glow-alpha', 100)
const ambientGrainAlphaCtrl = createAlphaControl('ui:ambient-grain-alpha', '--ambient-grain-alpha', 50)
const ambientDustAlphaCtrl = createAlphaControl('ui:ambient-dust-alpha', '--ambient-dust-alpha', 30)
const appBgAlphaCtrl = createAlphaControl('ui:app-bg-alpha', '--app-bg-alpha', 100)
// 背景遮罩透出度（超级自定义 · 图1 样图底与图4 自定义壁纸蒙版统一为一层）：
// 0 = 现状（veil 满强度 + 图片 brightness 0.55 压暗），零行为变化；
// 100 = 遮罩完全透明，壁纸原图透出（像看相册）。writes --bg-veil-transparency 0..1。
const bgVeilTransparencyCtrl = createAlphaControl('ui:bg-veil-transparency', '--bg-veil-transparency', 0)

// ---- 琉璃通透度（净透琉璃材质主控 · 统管全部玻璃面） ----
// 一个滑块统管：镜我对话框 / 状态面板 / 流星标签 / 侧边栏 / 悬浮浮岛。
// 写入 :root 的 --glass-clear-alpha（0–1，默认 0.45），各面基底 alpha = 基底系数 × 此值 × 该面叠加倍率。
// 0 = 近乎全透（仅余描边与上缘反射）；100 = 最实（仍为半透玻璃，不回到实底磨砂）。
const glassClearAlphaCtrl = createAlphaControl('ui:glass-clear-alpha', '--glass-clear-alpha', 45)

// ---- 玻璃材质细项（超级自定义 · 默认值严格 = 现状硬编码，零行为变化）----
// blur 20px / saturate 140% 原写死在 popover-unify.css；三项面倍率原为 calc 里的
// 0.60 / 0.68 / 0.30 常量。提为 KV 设置后，CSS 改用 var(--glass-*, 原值) 消费，
// 未设置时仍走原值 ⇒ 老配置零行为变化。
const glassBlurCtrl = createCssNumberControl('ui:glass-blur', '--glass-blur', 20, 'px', 0, 40)
const glassSaturateCtrl = createCssNumberControl('ui:glass-saturate', '--glass-saturate', 140, '%', 100, 200)
// 面倍率存 0–100 整数，经 alpha 语义写 CSS 0–1 小数（如 60 → 0.6）。
const glassMulSurfaceCtrl = createAlphaControl('ui:glass-mul-surface', '--glass-mul-surface', 60)
const glassMulChipCtrl = createAlphaControl('ui:glass-mul-chip', '--glass-mul-chip', 68)
const glassMulWhiteCtrl = createAlphaControl('ui:glass-mul-white', '--glass-mul-white', 30)

// ---- 桌面内容宽度（超级自定义 · 宪法第二条）----
// 全部窄栏房在 >=1024px 统一消费 --hf-content-width-wide。默认 860px = 当前试点值；
// 用户可调 600-1200px，写 :root inline 覆盖令牌定义并持久化，刷新后双保险重放。
const wideContentWidthCtrl = createCssNumberControl('ui:wide-content-width', '--hf-content-width-wide', 860, 'px', 600, 1200)

// ---- 底部浮动栏避让（超级自定义 · 全局统一）----
// 22 处 padding-bottom 曾散落 72/80/90/100px 四种值，6 房内部还自相矛盾。
// 统一消费 --hf-bottom-safe（默认 80px = 原最多房间用的值），用户可调 40-160px。
const bottomSafeSpaceCtrl = createCssNumberControl('ui:bottom-safe-space', '--hf-bottom-safe', 80, 'px', 40, 160)

// ---- 幕僚小人大小（超级自定义 · 80%–320%，默认 200% 解决手机/桌面都过小，可自由缩放）----
const companionSizeCtrl = createCssNumberControl('ui:companion-size', '--hf-companion-size', 200, '', 80, 320)

// ---- 预置模板卡桌面版式（超级自定义 · 六版全做、可关回现状）----
// 仅 >=1024px 生效；窄屏固定两列纵向（390px 破版修复后的形态），不受此设置影响。
// flex = 原始自然排布（关闭态，零行为变化），其余五版由 :root 的
// dataset.presetLayout 驱动 SpaceCustomizer 的 scoped CSS 规则。
export type PresetCardLayout = 'flex' | 'two-vertical' | 'two-horizontal' | 'three' | 'four' | 'auto'
export const PRESET_CARD_LAYOUT_OPTIONS: { value: PresetCardLayout; label: string }[] = [
  { value: 'flex', label: '自然排布' },
  { value: 'two-vertical', label: '两列纵向' },
  { value: 'two-horizontal', label: '两列横向' },
  { value: 'three', label: '三列' },
  { value: 'four', label: '四列紧凑' },
  { value: 'auto', label: '自适应列' },
]
const PRESET_CARD_LAYOUTS = PRESET_CARD_LAYOUT_OPTIONS.map((o) => o.value)

function createPresetCardLayoutCtrl() {
  const raw = storage.getKV<PresetCardLayout | null>('ui:preset-card-layout', null)
  const initial: PresetCardLayout = raw !== null && PRESET_CARD_LAYOUTS.includes(raw) ? raw : 'two-horizontal'
  const state = ref<PresetCardLayout>(initial) as Ref<PresetCardLayout>
  const apply = (v: PresetCardLayout): void => {
    if (typeof document !== 'undefined') document.documentElement.dataset.presetLayout = v
  }
  const set = (value: PresetCardLayout): void => {
    const next = PRESET_CARD_LAYOUTS.includes(value) ? value : 'two-horizontal'
    state.value = next
    apply(next)
    storage.setKV('ui:preset-card-layout', next)
  }
  apply(initial)
  // 非法档位 fail-soft 归一化写回，杜绝后续读到脏值
  if (raw !== null && raw !== initial) storage.setKV('ui:preset-card-layout', initial)
  return { state, set }
}
const presetCardLayoutCtrl = createPresetCardLayoutCtrl()

// ---- 瓦片减负（实验性 · 三档预设，默认 off 零行为变化）----
// 背景实底透明度：性能档下以 --bg-primary-rgb 为基色铺一层实底，值越高越不透明，
// 用于在关掉 backdrop-filter 合成层后仍保住面板文字对比度。0–100%，默认 85%。
// 档位本身不写 CSS 变量，由 App.vue 消费为 .tile-lite / .tile-lite-deep 类（见 assets/tile-lite.css）。
// off   = 不降级（默认，零行为变化）
// balanced = 分层降级：只停装饰层（画布/装饰动画/涟漪/浮尘），保留信息层毛玻璃与侧栏玻璃
// performance = 全量降级：在 balanced 上再摘全部 backdrop-filter + 实底托文字
// 侧栏玻璃是分层渐变（无 backdrop-filter，滑动卡顿根因已移除），两档均可安全保留，
// 故旧的独立「侧栏保留玻璃」开关已并入档位语义，不再单列。
type TileLiteMode = 'off' | 'balanced' | 'performance'
const TILE_LITE_MODES: TileLiteMode[] = ['off', 'balanced', 'performance']
function createTileLiteMode(): SimpleControl<TileLiteMode> {
  const raw = storage.getKV<TileLiteMode | null>('ui:tile-lite-mode', null)
  let mode: TileLiteMode = raw !== null && TILE_LITE_MODES.includes(raw) ? raw : 'off'
  // 旧布尔键一次性迁移：旧开→performance（保留全量降级语义），旧关→off；迁移后写回新键。
  if (raw === null) {
    const legacy = storage.getKV<boolean | null>('ui:tile-lite', null)
    if (legacy === true) mode = 'performance'
    if (legacy !== null) storage.setKV('ui:tile-lite-mode', mode)
  } else if (raw !== mode) {
    // 非法档位 fail-soft 归一化写回，杜绝后续读到脏值
    storage.setKV('ui:tile-lite-mode', mode)
  }
  const state = ref<TileLiteMode>(mode) as Ref<TileLiteMode>
  const set = (value: TileLiteMode): void => {
    const next = TILE_LITE_MODES.includes(value) ? value : 'off'
    state.value = next
    storage.setKV('ui:tile-lite-mode', next)
  }
  return { state, set }
}
const tileLiteModeCtrl = createTileLiteMode()
const tileLiteBgAlphaCtrl = createAlphaControl('ui:tile-lite-bg-alpha', '--tile-lite-bg-alpha', 85)

// ---- 界面自动隐藏（侧边栏 + 悬浮按钮）开关：默认开启（沉浸式默认隐藏） ----
const autoHideChromeState = ref<boolean>(storage.getKV<boolean>('ui:auto-hide-chrome', true))
function setAutoHideChrome(value: boolean): void {
  autoHideChromeState.value = value
  storage.setKV('ui:auto-hide-chrome', value)
}

// ---- 自动隐藏空闲时长（毫秒）：默认 3000，设置页可调（1s–10s） ----
const autoHideDelayCtrl = createSimple<number>('ui:auto-hide-delay', 3000)

// ---- 沉浸首次提示（超级自定义 · 信息性微反馈）----
// 首次因空闲进入沉浸时给一次 toast 告知「移动鼠标唤出导航」，降低新用户 onboarding 成本。
// 默认开（信息性提示，不改变任何行为/不强制）；可在设置关闭。shown 持久化为一次性标记，
// 看过一次后永不再弹（重置需清 KV）。二者独立：关 hint 后 shown 不再变化。
const immersiveHintCtrl = createSimple<boolean>('ui:immersive-hint', true)
const immersiveHintShownCtrl = createSimple<boolean>('ui:immersive-hint-shown', false)

// ---- 侧边栏自定义（超级自定义 · 侧边栏子组） ----
// 宽度（px）：默认 220；可选 180 / 220 / 260 / 300
const sidebarWidthCtrl = createSimple<number>('ui:sidebar-width', 220)
// 侧栏毛玻璃叠加倍率（0–100）：仅“毛玻璃”背景模式下生效；现为「琉璃通透度」的叠加倍率
// （100 = 完全跟随主控 --glass-clear-alpha；越低越透）。
const sidebarGlassCtrl = createSimple<number>('ui:sidebar-glass', 100)
// 背景模式：solid 独立深色实底 / glass 净透琉璃 + 毛玻璃（默认，与全局「琉璃通透度」同源）
const sidebarBgModeCtrl = createSimple<string>('ui:sidebar-bg-mode', 'glass')
// 桌面端启动默认状态：true=默认进入沉浸（侧栏收起）/ false=启动即展开
const sidebarDefaultCollapsedCtrl = createSimple<boolean>('ui:sidebar-default-collapsed', true)
// 项目组密度：compact / standard / relaxed
const sidebarDensityCtrl = createSimple<string>('ui:sidebar-density', 'standard')
// ---- 侧栏边框自定义（超级自定义 · 侧边栏子组）----
// 四项默认值严格 = 现状（有边框 / 跟随主题色 / 1px / 16px 圆角），关闭开关即弱化隐藏。
// - enabled：总开关，关闭后 border-width=0 且右侧光条透明（零强制，可随时关掉回到无边框）。
// - tone：theme=跟随主题（现状 --border-light / --glass-clear-rim）；其余为固定色相。
// - width：边框粗细 px（0/1/2）；radius：吸附圆角 px（0/8/16/24）。
const sidebarBorderEnabledCtrl = createSimple<boolean>('ui:sidebar-border-enabled', true)
const sidebarBorderToneCtrl = createSimple<string>('ui:sidebar-border-tone', 'theme')
const sidebarBorderWidthCtrl = createSimple<number>('ui:sidebar-border-width', 1)
const sidebarBorderRadiusCtrl = createSimple<number>('ui:sidebar-border-radius', 16)
// ---- 边缘悬停唤出（超级自定义 · 默认关闭，零行为变化）----
// 开启后：侧栏空闲自动贴边隐藏，鼠标移到吸附边（左/右/上/下）窄热区才滑出；
// 关闭时沿用现状「任意鼠标移动即唤出」。
const sidebarEdgePeekCtrl = createSimple<boolean>('ui:sidebar-edge-peek', false)

// 桌面端：用户主动收起/展开态（汉堡 ≡ 切换，跨刷新保留）
const sidebarCollapsedCtrl = createSimple<boolean>('ui:sidebar-collapsed', false)
// 收起形态（超级自定义 · 侧边栏子组）：hidden 完全隐藏(默认·现状) / rail-flyout 图标栏·悬停浮出标签
// / rail-expand 图标栏·悬停整栏展开 / rail-text 常驻窄栏·始终文字 / three-state 三态循环(展开↔窄栏↔隐藏)。
// 仅桌面端(≥1024)生效；移动/平板与 hidden 同语义，保持现状。
const sidebarCollapseModeCtrl = createSimple<string>('ui:sidebar-collapse-mode', 'hidden')
// 桌面端悬浮侧栏自由坐标（px；拖动后落盘；null=交 CSS 边缘吸附）
const sidebarFloatPosCtrl = createSimple<{ x: number; y: number } | null>('ui:sidebar-float-pos', null)
// 桌面端悬浮侧栏吸附边（拖动松手后落盘）
const sidebarFloatEdgeCtrl = createSimple<string>('ui:sidebar-float-edge', 'left')
// 悬浮液态栏自由坐标（px 中心；floating 模式拖动后落盘；null=贴底 docked）
const navFloatPosCtrl = createSimple<{ x: number; y: number } | null>('ui:nav-float-pos', null)

// ---- 悬浮浮岛（底栏）玻璃通透度（超级自定义 · 与全局「琉璃通透度」同源） ----
// 接管 FloatingNavBar 双浮岛玻璃：1 = 完全跟随全局主控，越低越透（0.95 = 接近原磨砂观感）。
// 原「上下边栏」死控件改造而来：.mobile-top-bar/.mobile-bottom-nav 从未实装，故改接真实存在的底栏浮岛。
const edgeBarAlphaCtrl = createSimple<number>('ui:edge-bar-alpha', 95)

// ---- 背景视频播放速度（超级自定义 · 背景介质） ----
// 应用到全局背景视频与设置页预览：0.5 / 0.75 / 1 / 1.25 / 1.5 / 2，默认 1。
const bgVideoRateCtrl = createSimple<number>('ui:bg-video-rate', 1)

// ---- 动效速度三档预设：calm 0.8 / standard 1 / brisk 1.25（默认 standard = 现状） ----
const animateSpeedPresetCtrl = createSpeedControl('ui:animate-speed-preset', 'standard')

// ---- 正向反馈（超级自定义 · 默认关闭的例外：零强制原则） ----
// 用户明确要求默认关闭。开启后仅在本地呈现 if-then 奖励契约与完成时轻庆祝：
// 不联网、不积分排行、不焦虑通知、不自动开启、不预设物质奖励清单。
// 两个控件均为 createSimple —— 模块加载时只读 KV，不写 KV、不注入 CSS 变量、
// 不启 timer，故开关关闭时零行为变化（开关自身除外）。
export interface RewardContract {
  id: string
  taskLabel: string
  rewardText: string
  createdAt: number
  paused: boolean
  completions: number
  lastCompletedAt?: number
}

const positiveFeedbackCtrl = createSimple<boolean>('ui:positive-feedback', false)
const rewardContractsCtrl = createSimple<RewardContract[]>('ui:reward-contracts', [])

// ---- 悬浮液态栏 · 呼吸动画（超级自定义 · 液态玻璃 sheen） ----
// 玻璃通透度改由「悬浮浮岛通透度」(edgeBarAlpha) 统管，与全局「琉璃通透度」同源。
// 呼吸动画开关（默认开启）
const barBreathEnabledCtrl = createSimple<boolean>('ui:bar-breath-enabled', true)
// 呼吸速度（0.5–2，默认 1）
const barBreathSpeedCtrl = createSimple<number>('ui:bar-breath-speed', 1)

// ---- 导航布局模式：floating（悬浮双浮岛，默认）/ docked（桌面端上下固定栏） ----
const navModeCtrl = createSimple<string>('ui:nav-mode', 'floating')

// ---- 空间布局侧栏直达入口：被造物工坊收编后无独立侧栏项，用户可主动加回（默认关，零行为变化） ----
const spaceCustomizerShortcutCtrl = createSimple<boolean>('ui:space-customizer-nav-shortcut', false)

// ---- 安卓系统状态栏（超级自定义 · 默认隐藏，可关回）----
// 仅 Android WebView 生效：通过 Tauri 原生插件调 WindowInsetsController 隐藏状态栏；
// 桌面/Web 端只读写 KV、不产生任何副作用。关闭后原生层立即 show(statusBars)，
// 重启后由 App.vue 重放该偏好，零强制。
const androidStatusBarHiddenCtrl = createSimple<boolean>('ui:android-status-bar-hidden', true)

// ---- 幕僚悬浮球（超级自定义 · 默认关，零行为变化）----
// 桌面 / 安卓双端总闸，与 App 内镜我球、系统 widget 共用 preset-jingwo 身份。
// 桌面端：置顶小组件窗渲染程序化动画立绘；安卓端：用户授权「显示在其他应用上层」后
// 前台服务保活、桌面常驻可拖动小球；关闭即停服务移除。Web 端只读写 KV。
const advisorFloatCtrl = createSimple<boolean>('ui:advisor-float-on', false)

// 安卓悬浮球默认用林晓满立绘；关闭则沿用用户自定义载体几何（可换皮肤，非硬编码身份）
const androidFloatPortraitCtrl = createSimple<boolean>('ui:android-float-portrait', true)

// ---- 常驻状态条 HUD（超级自定义 · 默认关，零行为变化）----
// 开启后 widget_data.json 快照下发 hud 三行（专注/心锚/情绪），
// 桌面 widget 窗与 Android 悬浮球同源显示；关闭时快照无 hud 字段，
// 原生侧维持旧版单行状态，桌面窗不渲染状态条。仅本地 KV，不联网。
const persistentHudCtrl = createSimple<boolean>('ui:persistent-hud-on', false)

// ---- 时钟形态（沉浸模式可切换）：bead 玉珠内数字 / minimal 极简数字 / ring 环形进度 / analog 指针模拟钟 ----
const clockModeCtrl = createSimple<string>('ui:clock-mode', 'bead')
// ---- 常驻沉浸（专注模式）：常显隐藏全部壳层 chrome，计时器固定居中全屏（可持久化，与 autoHideChrome 独立） ----
const immersiveTimerCtrl = createSimple<boolean>('ui:immersive-timer', false)

// ---- 对话框形态（宪法第二条超级自定义 · 非方盒） ----
// bubble 对话泡(带尾) / blob 有机斑团 / arc 弧顶卡 / capsule 极简胶囊
const dialogueShapeCtrl = createSimple<string>('ui:dialogue-shape', 'bubble')

// ---- 结晶渲染风格（宪法第二条超级自定义） ----
// facet 真实切面宝石 / glass 玻璃光球+辉光 / line 极简线晶 / prism 极光棱镜
// motif 图标形象(花草星月) / pixel 像素角色 / translucent 通透水晶(透明玻璃质)
const crystalStyleCtrl = createSimple<string>('ui:crystal-style', 'translucent')

// ---- 收纳空间进入动效（超级自定义 · 默认关闭，零行为变化）----
// 开启后进入收纳空间时：主色光晕扩散 + 图标错落入场；尊重 prefers-reduced-motion。
// 关闭时完全不注入动效类，行为与现状一致。
const deskEnterAnimCtrl = createSimple<boolean>('ui:desk-enter-anim', false)

// ---- 小组件时段智能轮换（默认关闭，零行为变化）----
// 开启后：晨间一言 / 日间心锚 / 夜间回顾，按本地时段切换一言卡显示内容。
// 关闭时 quoteText/quoteAuthor 保持原有「按日期取一言」，行为不变。
const widgetPeriodSwapCtrl = createSimple<boolean>('ui:widget-period-swap', false)

// ---- 小组件书架卡（静读天下借鉴清单 P3 · 默认关闭，零行为变化）----
// 开启后向 widget_data.json 下发 shelf 字段（最近 3 本在读），原生注册第 11 张卡；
// 关闭时不下发该字段，原生与旧包体零兼容负担。
const widgetShelfOnCtrl = createSimple<boolean>('ui:widget-shelf-on', false)

// ---- 手机端氛围画布（默认关闭挂载；可开回）----
// 真机证据：手机端 ambient 画布在侧栏开合时触发 103 次布局 / 导航时新增 1214 DOM 节点，
// 而瓦片减负隐藏画布后同动作仅 2 次布局、+3 节点。它是纯装饰背景，
// 手机端默认不挂载即可消除卡顿；用户可在设置里打开恢复原行为。
const mobileAmbientCanvasCtrl = createSimple<boolean>('ui:mobile-ambient-canvas', false)

export function useAppearance() {
  return {
    // ---- 状态（Ref，模板自动解包） ----
    canvasAlpha: canvasAlphaCtrl.state,
    ambientGlowAlpha: ambientGlowAlphaCtrl.state,
    ambientGrainAlpha: ambientGrainAlphaCtrl.state,
    ambientDustAlpha: ambientDustAlphaCtrl.state,
    appBgAlpha: appBgAlphaCtrl.state,
    bgVeilTransparency: bgVeilTransparencyCtrl.state,
    glassClearAlpha: glassClearAlphaCtrl.state,
    glassBlur: glassBlurCtrl.state,
    glassSaturate: glassSaturateCtrl.state,
    glassMulSurface: glassMulSurfaceCtrl.state,
    glassMulChip: glassMulChipCtrl.state,
    glassMulWhite: glassMulWhiteCtrl.state,
    wideContentWidth: wideContentWidthCtrl.state,
    bottomSafeSpace: bottomSafeSpaceCtrl.state,
    companionSize: companionSizeCtrl.state,
    presetCardLayout: presetCardLayoutCtrl.state,
    tileLiteMode: tileLiteModeCtrl.state,
    tileLiteBgAlpha: tileLiteBgAlphaCtrl.state,
    autoHideChrome: autoHideChromeState,
    autoHideDelay: autoHideDelayCtrl.state,
    immersiveHint: immersiveHintCtrl.state,
    immersiveHintShown: immersiveHintShownCtrl.state,
    sidebarWidth: sidebarWidthCtrl.state,
    sidebarGlass: sidebarGlassCtrl.state,
    sidebarBgMode: sidebarBgModeCtrl.state,
    sidebarDefaultCollapsed: sidebarDefaultCollapsedCtrl.state,
    sidebarDensity: sidebarDensityCtrl.state,
    sidebarBorderEnabled: sidebarBorderEnabledCtrl.state,
    sidebarBorderTone: sidebarBorderToneCtrl.state,
    sidebarBorderWidth: sidebarBorderWidthCtrl.state,
    sidebarBorderRadius: sidebarBorderRadiusCtrl.state,
    sidebarEdgePeek: sidebarEdgePeekCtrl.state,
    sidebarCollapsed: sidebarCollapsedCtrl.state,
    sidebarCollapseMode: sidebarCollapseModeCtrl.state,
    sidebarFloatPos: sidebarFloatPosCtrl.state,
    sidebarFloatEdge: sidebarFloatEdgeCtrl.state,
    navFloatPos: navFloatPosCtrl.state,
    edgeBarAlpha: edgeBarAlphaCtrl.state,
    bgVideoRate: bgVideoRateCtrl.state,
    animateSpeedPreset: animateSpeedPresetCtrl.state,
    barBreathEnabled: barBreathEnabledCtrl.state,
    barBreathSpeed: barBreathSpeedCtrl.state,
    positiveFeedbackEnabled: positiveFeedbackCtrl.state,
    rewardContracts: rewardContractsCtrl.state,
    navMode: navModeCtrl.state,
    spaceCustomizerShortcut: spaceCustomizerShortcutCtrl.state,
    androidStatusBarHidden: androidStatusBarHiddenCtrl.state,
    advisorFloatOn: advisorFloatCtrl.state,
    androidFloatPortrait: androidFloatPortraitCtrl.state,
    persistentHudOn: persistentHudCtrl.state,
    clockMode: clockModeCtrl.state,
    immersiveTimer: immersiveTimerCtrl.state,
    dialogueShape: dialogueShapeCtrl.state,
    crystalStyle: crystalStyleCtrl.state,
    deskEnterAnim: deskEnterAnimCtrl.state,
    widgetPeriodSwap: widgetPeriodSwapCtrl.state,
    widgetShelfOn: widgetShelfOnCtrl.state,
    mobileAmbientCanvas: mobileAmbientCanvasCtrl.state,
    // ---- 设置器（写入 CSS 变量 + 持久化） ----
    setCanvasAlpha: canvasAlphaCtrl.set,
    setAmbientGlowAlpha: ambientGlowAlphaCtrl.set,
    setAmbientGrainAlpha: ambientGrainAlphaCtrl.set,
    setAmbientDustAlpha: ambientDustAlphaCtrl.set,
    setAppBgAlpha: appBgAlphaCtrl.set,
    setBgVeilTransparency: bgVeilTransparencyCtrl.set,
    setGlassClearAlpha: glassClearAlphaCtrl.set,
    setGlassBlur: glassBlurCtrl.set,
    setGlassSaturate: glassSaturateCtrl.set,
    setGlassMulSurface: glassMulSurfaceCtrl.set,
    setGlassMulChip: glassMulChipCtrl.set,
    setGlassMulWhite: glassMulWhiteCtrl.set,
    setWideContentWidth: wideContentWidthCtrl.set,
    setBottomSafeSpace: bottomSafeSpaceCtrl.set,
    setCompanionSize: companionSizeCtrl.set,
    setPresetCardLayout: presetCardLayoutCtrl.set,
    setTileLiteMode: tileLiteModeCtrl.set,
    setTileLiteBgAlpha: tileLiteBgAlphaCtrl.set,
    setAutoHideChrome,
    setAutoHideDelay: autoHideDelayCtrl.set,
    setImmersiveHint: immersiveHintCtrl.set,
    setImmersiveHintShown: immersiveHintShownCtrl.set,
    setSidebarWidth: sidebarWidthCtrl.set,
    setSidebarGlass: sidebarGlassCtrl.set,
    setSidebarBgMode: sidebarBgModeCtrl.set,
    setSidebarDefaultCollapsed: sidebarDefaultCollapsedCtrl.set,
    setSidebarDensity: sidebarDensityCtrl.set,
    setSidebarBorderEnabled: sidebarBorderEnabledCtrl.set,
    setSidebarBorderTone: sidebarBorderToneCtrl.set,
    setSidebarBorderWidth: sidebarBorderWidthCtrl.set,
    setSidebarBorderRadius: sidebarBorderRadiusCtrl.set,
    setSidebarEdgePeek: sidebarEdgePeekCtrl.set,
    setSidebarCollapsed: sidebarCollapsedCtrl.set,
    setSidebarCollapseMode: sidebarCollapseModeCtrl.set,
    setSidebarFloatPos: sidebarFloatPosCtrl.set,
    setSidebarFloatEdge: sidebarFloatEdgeCtrl.set,
    setNavFloatPos: navFloatPosCtrl.set,
    setEdgeBarAlpha: edgeBarAlphaCtrl.set,
    setBgVideoRate: bgVideoRateCtrl.set,
    setAnimateSpeedPreset: animateSpeedPresetCtrl.set,
    setBarBreathEnabled: barBreathEnabledCtrl.set,
    setBarBreathSpeed: barBreathSpeedCtrl.set,
    setPositiveFeedbackEnabled: positiveFeedbackCtrl.set,
    setRewardContracts: rewardContractsCtrl.set,
    setNavMode: navModeCtrl.set,
    setSpaceCustomizerShortcut: spaceCustomizerShortcutCtrl.set,
    setAndroidStatusBarHidden: androidStatusBarHiddenCtrl.set,
    setAdvisorFloatOn: advisorFloatCtrl.set,
    setAndroidFloatPortrait: androidFloatPortraitCtrl.set,
    setPersistentHudOn: persistentHudCtrl.set,
    setClockMode: clockModeCtrl.set,
    setImmersiveTimer: immersiveTimerCtrl.set,
    setDialogueShape: dialogueShapeCtrl.set,
    setCrystalStyle: crystalStyleCtrl.set,
    setDeskEnterAnim: deskEnterAnimCtrl.set,
    setWidgetPeriodSwap: widgetPeriodSwapCtrl.set,
    setWidgetShelfOn: widgetShelfOnCtrl.set,
    setMobileAmbientCanvas: mobileAmbientCanvasCtrl.set,
  }
}

// 幂等重放：App.vue onMounted 调用，确保首屏变量就位
// （防御性 —— 模块加载时已写过一次，此处防止任何延迟导入场景）
export function initAppearance(): void {
  canvasAlphaCtrl.set(canvasAlphaCtrl.state.value)
  ambientGlowAlphaCtrl.set(ambientGlowAlphaCtrl.state.value)
  ambientGrainAlphaCtrl.set(ambientGrainAlphaCtrl.state.value)
  ambientDustAlphaCtrl.set(ambientDustAlphaCtrl.state.value)
  appBgAlphaCtrl.set(appBgAlphaCtrl.state.value)
  bgVeilTransparencyCtrl.set(bgVeilTransparencyCtrl.state.value)
  glassClearAlphaCtrl.set(glassClearAlphaCtrl.state.value)
  glassBlurCtrl.set(glassBlurCtrl.state.value)
  glassSaturateCtrl.set(glassSaturateCtrl.state.value)
  glassMulSurfaceCtrl.set(glassMulSurfaceCtrl.state.value)
  glassMulChipCtrl.set(glassMulChipCtrl.state.value)
  glassMulWhiteCtrl.set(glassMulWhiteCtrl.state.value)
  wideContentWidthCtrl.set(wideContentWidthCtrl.state.value)
  bottomSafeSpaceCtrl.set(bottomSafeSpaceCtrl.state.value)
  companionSizeCtrl.set(companionSizeCtrl.state.value)
  // 版式只重放 dataset，不重复写 KV（模块加载已 apply 一次）
  if (typeof document !== 'undefined') document.documentElement.dataset.presetLayout = presetCardLayoutCtrl.state.value
  tileLiteBgAlphaCtrl.set(tileLiteBgAlphaCtrl.state.value)
  animateSpeedPresetCtrl.set(animateSpeedPresetCtrl.state.value)
}
