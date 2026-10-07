// ============================================================
// 羁绊之厅 · 会话开场 / 跟进建议引擎（relation-prompts, INCR-546）
// 基于互动历史 + 纪念日 + 档案 + 标签，生成模板化开场白 / 话题 / 跟进提醒。
// 对标 Dex AI Assist / Folk follow-up drafting —— 本地化为**纯规则模板**，
// 非联网 AI、零网络出口（对齐 §六 红线「不引入云端 AI」）。
// ============================================================

import type { Person } from './types'
import type { InteractionEntry, Anniversary, InteractionKind } from './interaction-journal'
import { INTERACTION_KIND_META } from './interaction-journal'
import { computeCadenceStatus } from './relation-cadence'
import { daysUntilAnniversary } from './relation-reachout'

/** 建议类型：opener=开场白；topic=话题；followup=跟进提醒 */
export type PromptKind = 'opener' | 'topic' | 'followup'

export interface PromptLine {
  kind: PromptKind
  /** 建议文案 */
  text: string
  /** 依据来源标签（如「久未联系」「生日临近」） */
  source: string
}

/** 超过该天数未联系 → 提示「好久没联系」开场 */
export const LONG_GAP_DAYS = 30
/** 纪念日临近窗口（天）——比触达提醒（7 天）更宽，留出准备时间 */
export const PROMPT_ANNIVERSARY_WINDOW = 14
/** 跟进窗口：最近互动在该天数内才提示「跟进」 */
export const FOLLOWUP_WINDOW_DAYS = 21

const MAX_OPENERS = 3
const MAX_TOPICS = 4

export interface PromptContext {
  interactions?: InteractionEntry[]
  anniversaries?: Anniversary[]
  now?: Date
}

/** 一句话摘要截断 */
function truncate(s: string, n = 16): string {
  const t = (s ?? '').trim()
  return t.length > n ? `${t.slice(0, n)}…` : t
}

/** 该人互动按时间降序（最新在前） */
function interactionsOf(personId: string, interactions: InteractionEntry[]): InteractionEntry[] {
  return interactions
    .filter((i) => i.personId === personId)
    .slice()
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
}

/** 该人最近的即将到来纪念日（窗口内取最近一次）；无则 null */
function nearestAnniversary(
  personId: string,
  anniversaries: Anniversary[],
  now: Date,
  windowDays: number,
): { title: string; days: number; type: Anniversary['type'] } | null {
  let best: { title: string; days: number; type: Anniversary['type'] } | null = null
  for (const a of anniversaries) {
    if (a.personId !== personId) continue
    const d = daysUntilAnniversary(a, now)
    if (d < 0 || d > windowDays) continue
    if (!best || d < best.days) best = { title: a.title, days: d, type: a.type }
  }
  return best
}

function kindLabel(kind: InteractionKind): string {
  return INTERACTION_KIND_META[kind]?.label ?? '互动'
}

/** 去重（按文案）并截断到上限 */
function dedupeCap(lines: PromptLine[], cap: number): PromptLine[] {
  const seen = new Set<string>()
  const out: PromptLine[] = []
  for (const line of lines) {
    const key = line.text.trim()
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push(line)
    if (out.length >= cap) break
  }
  return out
}

/**
 * 开场白建议：纪念日临近 → 久未联系 → 上次互动话题 → 相识背景 → 通用兜底。
 * 按优先级取前 MAX_OPENERS 条。
 */
export function suggestOpeners(person: Person, ctx: PromptContext = {}): PromptLine[] {
  const now = ctx.now ?? new Date()
  const interactions = ctx.interactions ?? []
  const anniversaries = ctx.anniversaries ?? []
  const lines: PromptLine[] = []

  const upcoming = nearestAnniversary(person.id, anniversaries, now, PROMPT_ANNIVERSARY_WINDOW)
  if (upcoming) {
    lines.push({
      kind: 'opener',
      source: '纪念日临近',
      text:
        upcoming.days === 0
          ? `今天是「${upcoming.title}」，记得说一声。`
          : upcoming.type === 'birthday'
            ? `快到生日了（还有 ${upcoming.days} 天），先道声祝福？`
            : `「${upcoming.title}」还有 ${upcoming.days} 天，可以提前聊聊。`,
    })
  }

  const cadence = computeCadenceStatus(person, interactions, now)
  if (cadence.daysSinceLast !== null && cadence.daysSinceLast > LONG_GAP_DAYS) {
    lines.push({
      kind: 'opener',
      source: '久未联系',
      text: `好久没联系了（${cadence.daysSinceLast} 天），最近过得怎么样？`,
    })
  }

  const recent = interactionsOf(person.id, interactions)[0]
  if (recent && recent.summary.trim()) {
    lines.push({
      kind: 'opener',
      source: '延续上次',
      text: `上次${kindLabel(recent.kind)}聊到「${truncate(recent.summary)}」，可以接着问问后来怎样了。`,
    })
  }

  const metVia = person.profile?.metVia?.trim()
  if (metVia) {
    lines.push({
      kind: 'opener',
      source: '相识背景',
      text: `你们因「${metVia}」相识，可以聊聊当初的趣事。`,
    })
  }

  lines.push({ kind: 'opener', source: '通用', text: '最近有什么新鲜事？' })

  return dedupeCap(lines, MAX_OPENERS)
}

/**
 * 话题建议：工作/所在地（档案）→ 共同标签 → 延续互动标签 → 相识纪念 → 通用兜底。
 */
export function suggestTopics(person: Person, ctx: PromptContext = {}): PromptLine[] {
  const interactions = ctx.interactions ?? []
  const lines: PromptLine[] = []

  const title = person.profile?.title?.trim()
  const company = person.profile?.company?.trim()
  const role = title && company ? `${title} @ ${company}` : title || company
  if (role) {
    lines.push({ kind: 'topic', source: '工作', text: `聊聊近况：${role} 最近忙些什么。` })
  }

  const location = person.profile?.location?.trim()
  if (location) {
    lines.push({ kind: 'topic', source: '所在地', text: `问问在 ${location} 的生活。` })
  }

  const tags = (person.tags ?? []).map((t) => t.trim()).filter(Boolean)
  if (tags.length > 0) {
    lines.push({ kind: 'topic', source: '共同标签', text: `共同兴趣：${tags.slice(0, 3).join('、')}。` })
  }

  const recent = interactionsOf(person.id, interactions)[0]
  const recentTags = (recent?.tags ?? []).map((t) => t.trim()).filter(Boolean)
  if (recentTags.length > 0) {
    lines.push({ kind: 'topic', source: '延续话题', text: `延续话题：${recentTags.slice(0, 3).join('、')}。` })
  }

  lines.push({ kind: 'topic', source: '通用', text: '最近的兴趣与计划。' })

  return dedupeCap(lines, MAX_TOPICS)
}

/**
 * 跟进提醒：最近一次互动在跟进窗口内且有摘要时，提示记得跟进；否则 null。
 */
export function followUpFor(person: Person, ctx: PromptContext = {}): PromptLine | null {
  const now = ctx.now ?? new Date()
  const interactions = ctx.interactions ?? []
  const recent = interactionsOf(person.id, interactions)[0]
  if (!recent || !recent.summary.trim()) return null

  const days = Math.max(0, Math.round((now.getTime() - new Date(recent.date).getTime()) / 86_400_000))
  if (days > FOLLOWUP_WINDOW_DAYS) return null

  return {
    kind: 'followup',
    source: days === 0 ? '今日互动' : `${days} 天前`,
    text: `上次${kindLabel(recent.kind)}提到「${truncate(recent.summary)}」，记得跟进。`,
  }
}

/** 聚合某人全部建议（开场 + 话题 + 跟进），供视图一次取用 */
export function promptsFor(
  person: Person,
  ctx: PromptContext = {},
): { openers: PromptLine[]; topics: PromptLine[]; followUp: PromptLine | null } {
  return {
    openers: suggestOpeners(person, ctx),
    topics: suggestTopics(person, ctx),
    followUp: followUpFor(person, ctx),
  }
}
