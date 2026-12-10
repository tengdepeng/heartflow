// 流星径向菜单的纯几何与样式映射：无响应式依赖，可独立测试
export interface IMeteorItem {
  key: string
  name: string
  desc: string
  /** 菜单项 emoji 图标（三形态共享真源；CSS 变量 --micon 注入 label 伪元素） */
  icon: string
  i: number
  cx: number
  cy: number
  dx: number
  dy: number
  ix: number
  iy: number
  ccx: number
  ccy: number
  sx1: number
  sy1: number
  sx2: number
  sy2: number
  leftSide: boolean
  bobDur: string
  bobDelay: string
  bobX: string
  bobY: string
  bobRot: string
}

// 文案与图标真源：三形态（应用内球/桌面窗/养成面板）共用，无任何宿主副本。
// 图标沿用项目 emoji 惯例（Timeline.vue typeFilters 同款语义：对话💬/笔记📝/情绪🌷/专注⏱️）。
export const METEOR_FUNCS = [
  { key: 'dialogue', name: '对话', desc: '唤出幕僚对话', icon: '💬' },
  { key: 'status', name: '状态', desc: '今日笔记 / 锚点 / 花房', icon: '📊' },
  { key: 'focus', name: '专注', desc: '心流页·计时器', icon: '⏱️' },
  { key: 'emotion', name: '情绪', desc: '情绪花房', icon: '🌷' },
  { key: 'note', name: '笔记', desc: '思绪书房', icon: '📝' },
  { key: 'echo', name: '回响', desc: '共鸣图谱', icon: '⌁' },
  { key: 'room', name: '切房', desc: '切换所在房间', icon: '🚪' },
  { key: 'hide', name: '隐藏', desc: '隐藏幕僚', icon: '🙈' },
]
export const METEOR_R = 88
/** 桌面独立窗（180×340）专用半径：88 会贴边，缩到 66 留出命中区余量。 */
export const METEOR_R_COMPACT = 66

/**
 * @param radius 菜单环半径；缺省 88 保持应用内球行为零变化，桌面窗传 METEOR_R_COMPACT。
 */
export function meteorItemsOf(radius: number = METEOR_R): IMeteorItem[] {
  const N = METEOR_FUNCS.length
  const startA = -Math.PI / 2
  return METEOR_FUNCS.map((f, i) => {
    const a = startA + (Math.PI * 2 * i) / N
    const px = Math.cos(a) * radius
    const py = Math.sin(a) * radius
    const tx = Math.sin(a)
    const ty = -Math.cos(a)
    const ox = Math.cos(a)
    const oy = Math.sin(a)
    const ld = 44
    const li = 32
    const dx = tx * ld
    const dy = ty * ld
    const ix = ox * li
    const iy = oy * li
    const ccx = tx * ld * 0.5 - oy * 12
    const ccy = ty * ld * 0.5 + ox * 12
    const sx1 = tx * ld * 0.42
    const sy1 = ty * ld * 0.42
    const sx2 = tx * ld * 0.72
    const sy2 = ty * ld * 0.72
    const leftSide = Math.cos(a) < 0
    // bob 随机值在记忆化结果里只算一次，避免每次重渲染重掷导致空闲浮动动画被重置
    const bobDur = (2.6 + Math.random() * 1.6).toFixed(2) + 's'
    const bobDelay = (Math.random() * 2).toFixed(2) + 's'
    const bobX = ((Math.random() * 2 - 1) * 4).toFixed(1) + 'px'
    const bobY = (11 + Math.random() * 5).toFixed(1) + 'px'
    const bobRot = ((Math.random() * 2 - 1) * 3.5).toFixed(2) + 'deg'
    return { ...f, i, cx: px, cy: py, dx, dy, ix, iy, ccx, ccy, sx1, sy1, sx2, sy2, leftSide, bobDur, bobDelay, bobX, bobY, bobRot }
  })
}

export function meteorStyleOf(m: IMeteorItem): Record<string, string> {
  return {
    '--cx': m.cx.toFixed(1) + 'px',
    '--cy': m.cy.toFixed(1) + 'px',
    // emoji 作为 CSS content 必须是带引号的字符串：content: var(--micon) → "💬"
    '--micon': JSON.stringify(m.icon),
    '--i': String(m.i),
    '--bobdur': m.bobDur,
    '--bobdelay': m.bobDelay,
    '--bobx': m.bobX,
    '--boby': m.bobY,
    '--bobrot': m.bobRot,
  }
}
