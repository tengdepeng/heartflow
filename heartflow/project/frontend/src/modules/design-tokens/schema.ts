// ============================================================
// 设计令牌 · Schema（统一刻度的单一事实源）
// ------------------------------------------------------------
// 宪法第二条「超级自定义」：规则 / 界面 / 交互均可由用户自定义。
// 本模块把「界面尺寸」从各房间的硬编码抽出来，收敛为一套可编辑的令牌刻度，
// 并支持三层作用域：
//   1) 全局 global  —— 所有房间共用（写入 :root）
//   2) 分组 groups   —— 「这几个房间用这套、那几个房间用那套」
//   3) 房间 rooms    —— 每间房间各自不同
// 合并优先级：global → group → room（后者覆盖前者）。
//
// 刻度取自《房间页 UI 尺寸一致性审查报告》的推荐统一规范：
//   圆角 8/10/16 · 间距 4/8/12/16/20/24/32/40/48/64
//   字号 12/13/14/16/18/20/24/28/32/36/40/48
//   控件高 40 · 图标 16/20/24/28/32
// 全部为静态本地数据，不联网、不上传（宪法第一条「本地私有」）。
// ============================================================

export type TokenGroup = 'radius' | 'space' | 'font' | 'control' | 'card' | 'icon' | 'zindex' | 'motion' | 'weight'

export interface TokenDef {
  group: TokenGroup
  /** 刻度键，如 sm / md / lg */
  key: string
  /** CSS 变量名 */
  varName: string
  /** 中文标签（UI 展示） */
  label: string
  /** 缺省值（默认单位 px；unit 为 '' 时为无单位数） */
  default: number
  /**
   * CSS 单位：默认 'px'。
   * z-index / opacity 等**无单位**属性必须显式声明为 ''，
   * 否则 toCssVars 会输出 "1000px" 这类无效值（浏览器会忽略整条声明）。
   */
  unit?: string
  /**
   * 是否为**结构固定档位**（不开放给用户调整）。
   * 层级（z-index）属正确性约束而非审美偏好：层内次序用 calc(档位±偏移) 表达，
   * 若允许改档位基值，偏移量可能跨档越界（如 local 改 20 后 +89 越过 panel 100），
   * 造成遮挡回归。故层级档位固定，面板中只读展示。
   */
  fixed?: boolean
  /** 面板输入框上限（缺省 200）。动效时长 3xl 为 600ms，需放宽。 */
  max?: number
}

/** 统一刻度定义（顺序即 UI 展示顺序） */
export const TOKEN_DEFS: TokenDef[] = [
  // ---- 圆角 8 / 10 / 16（主刻度）+ 语义档（发丝 / 微小 / 徽章 / 设备 / 药丸） ----
  // 语义档不是「不一致」，而是不同形态语义的合法取值：4px 高的进度条若归到
  // 8px 会被 CSS 钳制成药丸；徽章胶囊(20px)、设备外框(32px)、浮层药丸(40px)
  // 归到 16px 会分别变成方角、直角、方块。故单列层级承接，不强行归位，
  // 但仍纳入令牌体系 —— 用户改档位即可全局统一。
  { group: 'radius', key: 'hair', varName: '--hf-r-hair', label: '圆角 · 发丝', default: 2 },
  { group: 'radius', key: 'xs', varName: '--hf-r-xs', label: '圆角 · 微小', default: 4 },
  { group: 'radius', key: 'sm', varName: '--hf-r-sm', label: '圆角 · 小', default: 8 },
  { group: 'radius', key: 'md', varName: '--hf-r-md', label: '圆角 · 中', default: 10 },
  { group: 'radius', key: 'lg', varName: '--hf-r-lg', label: '圆角 · 大', default: 16 },
  { group: 'radius', key: 'badge', varName: '--hf-r-badge', label: '圆角 · 徽章胶囊', default: 20 },
  { group: 'radius', key: 'device', varName: '--hf-r-device', label: '圆角 · 设备外框', default: 32 },
  { group: 'radius', key: 'pill', varName: '--hf-r-pill', label: '圆角 · 药丸', default: 999 },

  // ---- 间距 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48 / 64 + 发丝层 ----
  { group: 'space', key: 'xxs', varName: '--hf-s-xxs', label: '间距 · 发丝', default: 2 },
  { group: 'space', key: 'xs', varName: '--hf-s-xs', label: '间距 · 极小', default: 4 },
  { group: 'space', key: 'sm', varName: '--hf-s-sm', label: '间距 · 小', default: 8 },
  { group: 'space', key: 'md', varName: '--hf-s-md', label: '间距 · 中', default: 12 },
  { group: 'space', key: 'lg', varName: '--hf-s-lg', label: '间距 · 大', default: 16 },
  { group: 'space', key: 'xl', varName: '--hf-s-xl', label: '间距 · 特大', default: 20 },
  { group: 'space', key: '2xl', varName: '--hf-s-2xl', label: '间距 · 2xl', default: 24 },
  { group: 'space', key: '3xl', varName: '--hf-s-3xl', label: '间距 · 3xl', default: 32 },
  { group: 'space', key: '4xl', varName: '--hf-s-4xl', label: '间距 · 4xl', default: 40 },
  { group: 'space', key: '5xl', varName: '--hf-s-5xl', label: '间距 · 5xl', default: 48 },
  { group: 'space', key: '6xl', varName: '--hf-s-6xl', label: '间距 · 6xl', default: 64 },

  // ---- 字号 11 / 12 / 13 / 14 / 16 / 18 / 20 / 24 / 28 / 32 / 36 / 40 / 48 ----
  // 微标档：图注/图表轴标签等次要信息。原为 8px，中文在 1080p 屏上几乎不可读，
  // 2026-12 审美审查定为「可读性下限 11px」；xs=12 作为常规小字档保留层级。
  { group: 'font', key: 'micro', varName: '--hf-f-micro', label: '字号 · 微标', default: 11 },
  { group: 'font', key: 'xs', varName: '--hf-f-xs', label: '字号 · 极小', default: 12 },
  { group: 'font', key: 'sm', varName: '--hf-f-sm', label: '字号 · 小', default: 13 },
  { group: 'font', key: 'base', varName: '--hf-f-base', label: '字号 · 基准', default: 14 },
  { group: 'font', key: 'md', varName: '--hf-f-md', label: '字号 · 中', default: 16 },
  { group: 'font', key: 'lg', varName: '--hf-f-lg', label: '字号 · 大', default: 18 },
  { group: 'font', key: 'xl', varName: '--hf-f-xl', label: '字号 · 特大', default: 20 },
  { group: 'font', key: '2xl', varName: '--hf-f-2xl', label: '字号 · 2xl', default: 24 },
  { group: 'font', key: '3xl', varName: '--hf-f-3xl', label: '字号 · 3xl', default: 28 },
  { group: 'font', key: '4xl', varName: '--hf-f-4xl', label: '字号 · 4xl', default: 32 },
  { group: 'font', key: '5xl', varName: '--hf-f-5xl', label: '字号 · 5xl', default: 36 },
  { group: 'font', key: '6xl', varName: '--hf-f-6xl', label: '字号 · 6xl', default: 40 },
  { group: 'font', key: '7xl', varName: '--hf-f-7xl', label: '字号 · 7xl', default: 48 },

  // ---- 控件高（按钮 / 输入框统一触控目标） ----
  { group: 'control', key: 'button', varName: '--hf-ctrl-btn', label: '按钮高度', default: 40 },
  { group: 'control', key: 'input', varName: '--hf-ctrl-input', label: '输入框高度', default: 40 },
  // 小控件档 26px：密集布局里的图标钮 / chip 标签。一律抬到 40px 会撑破
  // 紧凑排布（如 16×16 的删除钮），故单列一档，用户仍可在模块统一调整。
  { group: 'control', key: 'mini', varName: '--hf-ctrl-mini', label: '小控件高度（图标钮/chip）', default: 26 },

  // ---- 卡片 ----
  // 标准内容卡（overview-card / stat-card 等）统一最小高度。
  // 圆角与内边距不另立令牌，继续复用「圆角 · 大」与「间距」刻度，避免双源漂移。
  { group: 'card', key: 'minHeight', varName: '--hf-card-min-h', label: '卡片 · 标准最小高度', default: 56, max: 240 },

  // ---- 图标刻度（字形） ----
  // 微标档 14px 承接行内小图标（展开箭头、chip 图标等，紧贴 12–14px 正文）。
  // 这类图标一律抬到 16px 会撑破紧凑行内布局，故单列一档，与主刻度并存，
  // 用户仍可在设计管理面板统一调整。
  { group: 'icon', key: 'micro', varName: '--hf-icon-micro', label: '图标 · 行内微标', default: 14 },
  { group: 'icon', key: 'sm', varName: '--hf-icon-sm', label: '图标 · 小', default: 16 },
  { group: 'icon', key: 'md', varName: '--hf-icon-md', label: '图标 · 中', default: 20 },
  { group: 'icon', key: 'lg', varName: '--hf-icon-lg', label: '图标 · 大', default: 24 },
  { group: 'icon', key: 'xl', varName: '--hf-icon-xl', label: '图标 · 特大', default: 28 },
  { group: 'icon', key: '2xl', varName: '--hf-icon-2xl', label: '图标 · 2xl', default: 32 },

  // ---- 层级（z-index）· 无单位 ----
  // 治理前全仓 748 处 z-index / 32 个唯一值，同一语义（遮罩）散落 1~10000 十个层级。
  // 档位按「语义带」切分，映射**保序**（原值越大 → 档位越高），
  // 任意两元素的相对前后关系在治理前后完全一致，不会引入遮挡回归。
  { group: 'zindex', key: 'base', varName: '--hf-z-base', label: '层级 · 基础内容', default: 0, unit: '', fixed: true },
  { group: 'zindex', key: 'raised', varName: '--hf-z-raised', label: '层级 · 浮起（卡内装饰）', default: 1, unit: '', fixed: true },
  { group: 'zindex', key: 'local', varName: '--hf-z-local', label: '层级 · 局部叠层', default: 10, unit: '', fixed: true },
  { group: 'zindex', key: 'panel', varName: '--hf-z-panel', label: '层级 · 面板/抽屉', default: 100, unit: '', fixed: true },
  { group: 'zindex', key: 'dialog', varName: '--hf-z-dialog', label: '层级 · 弹层/下拉', default: 1000, unit: '', fixed: true },
  { group: 'zindex', key: 'overlay', varName: '--hf-z-overlay', label: '层级 · 全屏遮罩', default: 2000, unit: '', fixed: true },
  { group: 'zindex', key: 'toast', varName: '--hf-z-toast', label: '层级 · 通知/强制', default: 10000, unit: '', fixed: true },

  // ---- 动效时长（transition-duration 基名）· 单位 ms ----
  // 治理前全仓 1903 条 transition 声明 / 33 个时长值（200ms 独占 873 处）。
  // 档位取最高频原值：100/150/200/250/300/400/600。
  // 注意：消费端用的是**派生名** --hf-motion-*（见 design-tokens.css）——
  // 派生层把基名与宪法倍率 --hf-animate-speed 合成（calc(基名 ÷ 倍率)，
  // 倍率是速度语义：0.9 = 更从容），使「动画速度」宪法条款真正生效。
  // 基名由本面板调整（三层作用域），派生名供 CSS 消费，二者不可混用。
  { group: 'motion', key: 'xs', varName: '--hf-duration-xs', label: '动效 · 微反馈', default: 100, unit: 'ms' },
  { group: 'motion', key: 'sm', varName: '--hf-duration-sm', label: '动效 · 快速', default: 150, unit: 'ms' },
  { group: 'motion', key: 'md', varName: '--hf-duration-md', label: '动效 · 常规', default: 200, unit: 'ms' },
  { group: 'motion', key: 'lg', varName: '--hf-duration-lg', label: '动效 · 舒缓', default: 250, unit: 'ms' },
  { group: 'motion', key: 'xl', varName: '--hf-duration-xl', label: '动效 · 慢', default: 300, unit: 'ms' },
  { group: 'motion', key: '2xl', varName: '--hf-duration-2xl', label: '动效 · 2xl', default: 400, unit: 'ms' },
  { group: 'motion', key: '3xl', varName: '--hf-duration-3xl', label: '动效 · 3xl', default: 600, unit: 'ms', max: 5000 },

  // ---- 视图入场（data-enter 分段入场）专属刻度 · 用户可调（超级自定义 · G3）----
  // 此前位移距离 / 分段间隔硬编码于 animations.css（translateY(16px) / 60ms 等距），
  // 用户改主题、布局、速度都动不了「入场节奏」→ 第2条消费层断点。
  // 开放为令牌后，可在「设计令牌」面板按 全局 / 分组 / 房间 三层作用域调整、即时生效。
  // 时长沿用 --hf-animate-speed（宪法速度条款）合成，不另立倍率，避免双源漂移。
  { group: 'motion', key: 'enterDist', varName: '--hf-enter-distance', label: '入场 · 位移距离', default: 16, unit: 'px' },
  { group: 'motion', key: 'enterStagger', varName: '--hf-enter-stagger', label: '入场 · 分段间隔', default: 60, unit: 'ms', max: 5000 },
  { group: 'motion', key: 'enterDur', varName: '--hf-enter-duration', label: '入场 · 时长', default: 500, unit: 'ms', max: 5000 },

  // ---- 字重（font-weight）· 无单位 ----
  // 治理前全仓约 2290 处数值字重（600 独占约 1165 处、500 约 636、700 约 241）。
  // 档位取 CSS 标准关键字数值 200-800；命名用 CSS 关键字（thin/light/regular/
  // medium/semibold/bold/extrabold）而非 xs/sm——字重是语义刻度，关键字即自文档。
  // 离群值（450/650 各 2 处，RelationHall/GardenNarrativePanel 可变字体微调）
  // 保留字面量：映射会改渲染值，违背值守恒。
  // unit 必须显式 ''（无单位），否则 toCssVars 输出 "600px" 无效值。
  { group: 'weight', key: 'thin', varName: '--hf-fw-thin', label: '字重 · 极细', default: 200, unit: '', max: 1000 },
  { group: 'weight', key: 'light', varName: '--hf-fw-light', label: '字重 · 细', default: 300, unit: '', max: 1000 },
  { group: 'weight', key: 'regular', varName: '--hf-fw-regular', label: '字重 · 常规', default: 400, unit: '', max: 1000 },
  { group: 'weight', key: 'medium', varName: '--hf-fw-medium', label: '字重 · 中等', default: 500, unit: '', max: 1000 },
  { group: 'weight', key: 'semibold', varName: '--hf-fw-semibold', label: '字重 · 半粗', default: 600, unit: '', max: 1000 },
  { group: 'weight', key: 'bold', varName: '--hf-fw-bold', label: '字重 · 粗', default: 700, unit: '', max: 1000 },
  { group: 'weight', key: 'extrabold', varName: '--hf-fw-extrabold', label: '字重 · 特粗', default: 800, unit: '', max: 1000 },
]

/** 令牌分组的中文名（UI 展示） */
export const TOKEN_GROUP_LABELS: Record<TokenGroup, string> = {
  radius: '圆角',
  space: '间距',
  font: '字号',
  control: '控件高度',
  card: '卡片',
  icon: '图标尺寸',
  zindex: '层级',
  motion: '动效时长',
  weight: '字重',
}

/** 以 CSS 变量名为键的覆盖表；值单位统一为 px */
export type TokenOverrides = Record<string, number>

export interface DesignTokenGroup {
  id: string
  name: string
  /** 归入本组的房间 id 列表 */
  rooms: string[]
  /** 本组的令牌覆盖（只存与默认值不同的项） */
  overrides: TokenOverrides
}

/** 用户自定义令牌档：任意 CSS 变量名 → 原始 CSS 值（默认整体关闭） */
export interface CustomToken {
  varName: string
  value: string
}

export interface CustomTokenState {
  /** 总开关：默认 false，保证老用户/新装零行为变化 */
  enabled: boolean
  tokens: CustomToken[]
}

export interface DesignTokenState {
  /** 全局默认层：所有房间共用 */
  global: TokenOverrides
  /** 分组层 */
  groups: DesignTokenGroup[]
  /** 房间层：每间房间各自不同 */
  rooms: Record<string, TokenOverrides>
  /** 自定义令牌档（第四层，默认关闭，不覆盖内置刻度） */
  custom: CustomTokenState
}

/** 内置令牌前缀：自定义档不得占用，避免把设计系统令牌体系改坏 */
const RESERVED_PREFIXES = [
  '--hf-', '--accent', '--text-', '--bg-', '--border-', '--color-',
  '--radius-', '--spacing-', '--z-', '--shadow', '--transition',
  '--font-', '--glass-', '--brand-', '--success', '--danger',
  '--error', '--warning', '--card-', '--amber-',
]

/** 校验失败时返回错误文案；通过返回 null */
export function validateCustomToken(varName: string, value: string): string | null {
  const name = varName.trim()
  if (!/^--[a-zA-Z][a-zA-Z0-9-]*$/.test(name)) return '变量名须形如 --my-color（字母开头，仅字母/数字/连字符）'
  if (RESERVED_PREFIXES.some(p => name.startsWith(p))) return '该前缀属于内置设计令牌，不可覆盖'
  const v = value.trim()
  if (!v || v.length > 200) return '值不能为空且不得超过 200 字符'
  if (/[;{}@\\]/.test(v) || /url\s*\(|expression\s*\(/i.test(v)) return '值含不允许的字符或函数'
  return null
}

/** 从持久化数据恢复自定义令牌档：非法条目直接丢弃（fail-soft） */
export function normalizeCustomTokenState(raw: unknown): CustomTokenState {
  const obj = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  const tokens: CustomToken[] = []
  const seen = new Set<string>()
  if (Array.isArray(obj.tokens)) {
    for (const item of obj.tokens) {
      if (!item || typeof item !== 'object') continue
      const { varName, value } = item as Record<string, unknown>
      if (typeof varName !== 'string' || typeof value !== 'string') continue
      if (validateCustomToken(varName, value)) continue
      const name = varName.trim()
      if (seen.has(name)) continue
      seen.add(name)
      tokens.push({ varName: name, value: value.trim() })
    }
  }
  return { enabled: obj.enabled === true, tokens }
}

/** 自定义档 → CSS 变量表；关闭时为空（零行为变化） */
export function customVars(state: CustomTokenState): Record<string, string> {
  if (!state.enabled) return {}
  const out: Record<string, string> = {}
  for (const t of state.tokens) out[t.varName] = t.value
  return out
}

export function defaultGlobalTokens(): TokenOverrides {
  const out: TokenOverrides = {}
  for (const d of TOKEN_DEFS) out[d.varName] = d.default
  return out
}

export function defaultDesignTokenState(): DesignTokenState {
  return { global: defaultGlobalTokens(), groups: [], rooms: {}, custom: { enabled: false, tokens: [] } }
}

/** 覆盖表 → CSS 变量值表（px） */
export function toCssVars(overrides: TokenOverrides): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(overrides)) {
    if (typeof v !== 'number' || !Number.isFinite(v)) continue
    // 单位由令牌定义决定：无单位令牌（如 z-index）输出裸数字，其余输出 px。
    const def = TOKEN_DEFS.find((d) => d.varName === k)
    const unit = def && def.unit !== undefined ? def.unit : 'px'
    /* 字号档位是运行时唯一被 --hf-font-scale（font-library 模块持有）乘的族：
       本函数产出的内联值会覆盖 design-tokens.css 的同名静态声明，故此处必须
       同样写成 calc，否则设置页拖字号滑块时用户看到的 computed 值不会变化。
       默认倍率 1 时 calc(Npx * 1) 与原 Npx 逐字等价，零行为变化。 */
    out[k] = def?.group === 'font'
      ? `calc(${v}${unit} * var(--hf-font-scale, 1))`
      : unit === '' ? `${v}` : `${v}${unit}`
  }
  return out
}

/**
 * 三层合并：global → group（可多组，后者在先）→ room。
 * 返回最终 CSS 变量集。
 */
export function effectiveVars(
  state: DesignTokenState,
  opts: { groupIds?: string[]; roomId?: string } = {},
): Record<string, string> {
  const merged: TokenOverrides = { ...defaultGlobalTokens(), ...(state.global || {}) }
  for (const gid of opts.groupIds ?? []) {
    const g = state.groups.find((x) => x.id === gid)
    if (g?.overrides) Object.assign(merged, g.overrides)
  }
  if (opts.roomId && state.rooms?.[opts.roomId]) {
    Object.assign(merged, state.rooms[opts.roomId])
  }
  return toCssVars(merged)
}

// ---- 离群值 → 令牌的映射（供房间页批量改写脚本复用） ----

export type SizeFamily = 'radius' | 'fontsize' | 'spacing'

const FAMILY_TO_GROUP: Record<SizeFamily, TokenGroup> = {
  radius: 'radius',
  fontsize: 'font',
  spacing: 'space',
}

/**
 * 各家族的合法刻度值集合。
 * 直接由 TOKEN_DEFS 派生 —— 单一事实源：刻度只定义一次，
 * 避免「定义表改了、映射表忘了改」导致语义档被强行归位。
 * 键为 SizeFamily（radius / fontsize / spacing），与对外 API 口径一致。
 */
export const FAMILY_SCALES: Record<SizeFamily, number[]> = (() => {
  const out = {} as Record<SizeFamily, number[]>
  for (const [family, group] of Object.entries(FAMILY_TO_GROUP) as [SizeFamily, TokenGroup][]) {
    out[family] = TOKEN_DEFS.filter((d) => d.group === group).map((d) => d.default)
  }
  return out
})()

/** 该家族的可映射区间（超出则属布局级尺寸，不应被令牌吞掉） */
export const FAMILY_RANGE: Record<SizeFamily, [number, number]> = {
  radius: [1, 999],
  fontsize: [6, 48],
  spacing: [1, 64],
}

export function isOnScale(family: SizeFamily, value: number): boolean {
  return FAMILY_SCALES[family].includes(value)
}

export function inFamilyRange(family: SizeFamily, value: number): boolean {
  const [lo, hi] = FAMILY_RANGE[family]
  return value >= lo && value <= hi
}

/** 找到与给定数值最接近的令牌刻度，返回 CSS 变量名与刻度值 */
export function nearestTokenVar(
  family: SizeFamily,
  value: number,
): { varName: string; value: number } {
  const defs = TOKEN_DEFS.filter((d) => d.group === FAMILY_TO_GROUP[family])
  let best = defs[0]
  let bestDiff = Number.POSITIVE_INFINITY
  for (const d of defs) {
    const diff = Math.abs(d.default - value)
    if (diff < bestDiff) {
      bestDiff = diff
      best = d
    }
  }
  return { varName: best.varName, value: best.default }
}

/** 离群值 → 令牌变量；不可映射时返回 null */
export function mapOffScaleToToken(
  family: SizeFamily,
  value: number,
): { varName: string; value: number } | null {
  if (!inFamilyRange(family, value)) return null
  if (isOnScale(family, value)) return null
  return nearestTokenVar(family, value)
}
