// ============================================================
// 写作意图 · 四路平权真源
// ------------------------------------------------------------
// 用户说「我想写点什么」时，意图可能是四种中的任意一种，也可能同时是几种。
// 这里只把四条路照亮，不排序、不推荐、不诊断、不自动跳转。
// 选择权始终在用户手里；本模块不写任何 KV，不改任何既有数据结构。
// ============================================================

export type WritingIntentId = 'record' | 'receive' | 'inquire' | 'release'

export const WRITING_INTENT_PARAM = 'intent'

export interface WritingIntent {
  /** 稳定 id，用于路由查询参数与测试断言 */
  id: WritingIntentId
  /** 展示用序号 + 英文标签，仅作标识，不代表优先级 */
  kicker: string
  title: string
  /** 这条路的真实意图，一句白话 */
  intention: string
  /** 走这条路会得到什么 */
  gains: string
  /** 走这条路不会得到什么 */
  doesNot: string
  /** 落点房间（人话） */
  landing: string
  /** 落点路由 */
  path: string
  /** 卡片按钮文案 */
  cta: string
  /** 展开后的补充说明；只讲事实，不劝导 */
  detail: string
}

/** 四条路同权：字段齐平、顺序只用于稳定渲染，不存在默认项或推荐项。 */
export const WRITING_INTENTS: readonly WritingIntent[] = Object.freeze([
  Object.freeze({
    id: 'record',
    kicker: 'A / RECORD',
    title: '想记下来，日后回看',
    intention: '想把某一刻留下来，日后能回看。',
    gains: '原文留存：手札按锚点归档，语丝带房间归属，照片日记按日存放。',
    doesNot: '不会即时静默，也不会自动消散。',
    landing: '逐日心锚 /anchor · 手札、语丝与照片日记',
    path: '/anchor',
    cta: '去记录',
    detail: '记录层保留原文，方便回看；它不负责让你安静下来，也不会替你决定该不该。文本留在本地，不上云端。',
  }),
  Object.freeze({
    id: 'receive',
    kicker: 'B / RECEIVE',
    title: '想被接住、被理解',
    intention: '想先把话完整写下来，再读一遍自己写下的文字。',
    gains: '一段只属于你的书写：写完可以再读一遍；是否留存由你决定。',
    doesNot: '没有接听者，没有 AI 或他人的回应，也不做情绪评分。',
    landing: '当前页内 · 写给自己（不自动保存）',
    path: '',
    cta: '写给自己',
    detail: '本产品没有回应者，接住你的只有你写下的文字。写完可以自己选：存成语丝、留到安全岛，或者什么都不留。',
  }),
  Object.freeze({
    id: 'inquire',
    kicker: 'C / INQUIRE',
    title: '想弄清情绪从哪来',
    intention: '想弄懂情绪从哪里来，看见它的结构。',
    gains: '结构化拆解：CBT 情绪拆解，或执着本质自查，把感受拆成可核对的片段。',
    doesNot: '不是按日流水账，也不是一段安静的暂停；不回答「该不该」。',
    landing: '省察室 /introspection',
    path: '/introspection',
    cta: '去省察',
    detail: 'CBT 记录写入本地 hf:introspection:cbt_records，执着自查写入本地 hf:introspection:clinging_records。拆解完想留档、想停下，都由你决定。',
  }),
  Object.freeze({
    id: 'release',
    kicker: 'D / RELEASE',
    title: '写完就放下，不想留',
    intention: '此刻只想安静，把话写完就放下。',
    gains: '静默庇护与暂停恢复；释放便签写完后可自然淡出销毁。',
    doesNot: '不默认留存、不回应；只有主动点「留在这里」才入库，且可一键清空。',
    landing: '安全岛 /sanctuary · 释放便签',
    path: '/sanctuary',
    cta: '去放下',
    detail: '释放便签写完后默认淡出销毁；确实想留时再点「留在这里」。这里刻意不提供回应，也不默认保存。',
  }),
])

export function listWritingIntents(): readonly WritingIntent[] {
  return WRITING_INTENTS
}

export function getWritingIntent(id: WritingIntentId): WritingIntent {
  const found = WRITING_INTENTS.find(intent => intent.id === id)
  if (!found) throw new Error(`未知写作意图: ${id}`)
  return found
}

export function isWritingIntentId(value: unknown): value is WritingIntentId {
  return typeof value === 'string' && WRITING_INTENTS.some(intent => intent.id === value)
}

/** 从路由 query 安全读取意图；非法值一律当作「用户没有选」，绝不兜底成某条路。 */
export function readIntentFromQuery(query: Record<string, unknown>): WritingIntentId | null {
  const raw = query[WRITING_INTENT_PARAM]
  if (Array.isArray(raw)) {
    const first: unknown = raw[0]
    return isWritingIntentId(first) ? first : null
  }
  return isWritingIntentId(raw) ? raw : null
}

/** 带意图参数的落点；写给自己留在当前页，因此没有路由。 */
export function intentPath(id: WritingIntentId): string {
  const intent = getWritingIntent(id)
  if (!intent.path) return ''
  return `${intent.path}?${WRITING_INTENT_PARAM}=${intent.id}`
}
