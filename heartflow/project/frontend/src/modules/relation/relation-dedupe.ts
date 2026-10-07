// ============================================================
// 羁绊之厅 · 重复联系人检测 / 合并（relation-dedupe, INCR-549）
// 检测同名 / 姓名相近 / 联系方式相同 / 同生日的联系人，产出合并计划。
// 对标市面个人 CRM 的「数据卫生」（Dex dedupe · Monica merge contacts）。
// 纯函数、本地计算、零网络出口；不自动合并，须用户确认。
// ============================================================

import type { Person, PersonProfile } from './types'
import { normalizeCircles } from './relation-circles'

/** 重复可能性等级 */
export type DupLevel = 'exact' | 'likely' | 'possible'

export const DUP_LEVEL_META: Record<DupLevel, { label: string; color: string; min: number }> = {
  exact: { label: '几乎相同', color: '#ef4444', min: 85 },
  likely: { label: '很可能重复', color: '#f59e0b', min: 65 },
  possible: { label: '可能重复', color: '#94a3b8', min: 50 },
}

/** 进入候选的最低相似度 */
export const DUP_THRESHOLD = 50

/** 姓名权重（占相似度总分） */
const NAME_WEIGHT = 70

/** 重复候选（一对联系人 + 相似度 + 理由） */
export interface DuplicateCandidate {
  aId: string
  bId: string
  aName: string
  bName: string
  /** 相似度 0-100 */
  score: number
  level: DupLevel
  /** 命中理由（同名 / 联系方式相同 …） */
  reasons: string[]
}

/** 归一化姓名：去首尾空白、标点、间隔号，转小写 */
export function normalizeName(name: string): string {
  return (name ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s\-_.·・,，。.、()（）'"“”]/g, '')
}

/** 归一化联系方式（电话 / 邮箱）：去空白与常见分隔符，转小写 */
function normalizeContact(s?: string): string {
  return (s ?? '').trim().toLowerCase().replace(/[\s\-()（）]/g, '')
}

/** Levenshtein 编辑距离 */
function editDistance(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)
    }
    prev = cur
  }
  return prev[b.length]
}

/** 姓名相似度 0-1：归一化后相等为 1，否则按编辑距离折算 */
export function nameSimilarity(a: string, b: string): number {
  const x = normalizeName(a)
  const y = normalizeName(b)
  if (!x || !y) return 0
  if (x === y) return 1
  const maxLen = Math.max(x.length, y.length)
  if (maxLen === 0) return 0
  return Math.max(0, 1 - editDistance(x, y) / maxLen)
}

/** 相似度等级 */
export function dupLevelOf(score: number): DupLevel {
  if (score >= DUP_LEVEL_META.exact.min) return 'exact'
  if (score >= DUP_LEVEL_META.likely.min) return 'likely'
  return 'possible'
}

/**
 * 两人相似度与命中理由。
 * 姓名占 70 分；联系方式 / 社交账号 / 生日 / 同圈子 / 同关系类型 为加分项。
 */
export function personSimilarity(a: Person, b: Person): { score: number; reasons: string[] } {
  const reasons: string[] = []
  const ns = nameSimilarity(a.name, b.name)
  let score = ns * NAME_WEIGHT
  if (ns === 1) reasons.push('同名')
  else if (ns >= 0.6) reasons.push('姓名相近')

  const ca = normalizeContact(a.profile?.contact)
  const cb = normalizeContact(b.profile?.contact)
  if (ca && ca === cb) {
    score += 30
    reasons.push('联系方式相同')
  }

  const sa = normalizeContact(a.profile?.social)
  const sb = normalizeContact(b.profile?.social)
  if (sa && sa === sb) {
    score += 20
    reasons.push('社交账号相同')
  }

  const ba = (a.profile?.birthday ?? '').trim()
  const bb = (b.profile?.birthday ?? '').trim()
  if (ba && ba === bb) {
    score += 10
    reasons.push('生日相同')
  }

  const bCircles = normalizeCircles(b.circles)
  const shared = normalizeCircles(a.circles).filter((c) => bCircles.includes(c))
  if (shared.length > 0) {
    score += 5
    reasons.push(`同圈子「${shared[0]}」`)
  }

  if (a.relation === b.relation) score += 3

  return { score: Math.min(100, Math.round(score)), reasons }
}

/**
 * 检测重复联系人。留座 / 逝者不参与（它们是纪念位，不参与合并）。
 * 返回按相似度降序的候选对。
 */
export function findDuplicates(persons: Person[], threshold = DUP_THRESHOLD): DuplicateCandidate[] {
  const out: DuplicateCandidate[] = []
  for (let i = 0; i < persons.length; i++) {
    const a = persons[i]
    if (a.deceased || a.isSeat) continue
    for (let j = i + 1; j < persons.length; j++) {
      const b = persons[j]
      if (b.deceased || b.isSeat) continue
      const { score, reasons } = personSimilarity(a, b)
      if (score < threshold) continue
      out.push({
        aId: a.id,
        bId: b.id,
        aName: a.name,
        bName: b.name,
        score,
        level: dupLevelOf(score),
        reasons,
      })
    }
  }
  return out.sort((x, y) => y.score - x.score)
}

/** 数据丰富度：用于挑选「保留哪一方」 */
export function richnessOf(p: Person): number {
  let s = 0
  s += (p.notes ?? '').trim().length > 0 ? 10 : 0
  s += (p.tags ?? []).length * 2
  s += (p.circles ?? []).length * 2
  s += (p.importantDates ?? []).length * 3
  s += Object.values(p.profile ?? {}).filter((v) => (v ?? '').trim()).length * 2
  s += p.contactCadenceDays ? 2 : 0
  s += Math.round((p.closeness ?? 0) * 5)
  return s
}

/** 建议保留的一方：资料更丰富者；并列时取更早创建者 */
export function suggestKeeper(a: Person, b: Person): { keep: Person; drop: Person } {
  const ra = richnessOf(a)
  const rb = richnessOf(b)
  if (ra > rb) return { keep: a, drop: b }
  if (rb > ra) return { keep: b, drop: a }
  return a.createdAt <= b.createdAt ? { keep: a, drop: b } : { keep: b, drop: a }
}

function mergeProfile(a?: PersonProfile, b?: PersonProfile): PersonProfile | undefined {
  const keys: (keyof PersonProfile)[] = [
    'title', 'company', 'location', 'birthday', 'metVia', 'contact', 'social',
  ]
  const out: PersonProfile = {}
  let any = false
  for (const k of keys) {
    const v = ((a?.[k] ?? '').trim()) || ((b?.[k] ?? '').trim())
    if (v) {
      out[k] = v
      any = true
    }
  }
  return any ? out : undefined
}

function laterIso(a: string | null | undefined, b: string | null | undefined): string | null {
  if (!a) return b ?? null
  if (!b) return a
  return a >= b ? a : b
}

/**
 * 合并两人为一人（纯函数）：以 keep 为主体，drop 的非空字段补齐；
 * tags / circles / 重要日期 取并集；notes 拼接去重；closeness 取较大；
 * lastContact 取较近；createdAt 取较早。互动与纪念日的迁移由调用方负责。
 */
export function mergePersons(keep: Person, drop: Person, now: Date = new Date()): Person {
  const tags = Array.from(new Set([...(keep.tags ?? []), ...(drop.tags ?? [])]))
  const circles = normalizeCircles([...(keep.circles ?? []), ...(drop.circles ?? [])])

  const dates = [...(keep.importantDates ?? [])]
  for (const d of drop.importantDates ?? []) {
    if (!dates.some((x) => x.label === d.label && x.date === d.date)) dates.push({ ...d })
  }

  const notes = Array.from(
    new Set([(keep.notes ?? '').trim(), (drop.notes ?? '').trim()].filter(Boolean)),
  ).join('\n')

  return {
    ...keep,
    tags,
    circles,
    importantDates: dates,
    profile: mergeProfile(keep.profile, drop.profile),
    notes,
    closeness: Math.max(keep.closeness ?? 0, drop.closeness ?? 0),
    contactCadenceDays: keep.contactCadenceDays ?? drop.contactCadenceDays,
    lastContact: laterIso(keep.lastContact, drop.lastContact),
    memorial: keep.memorial ?? drop.memorial,
    seatReason: keep.seatReason ?? drop.seatReason,
    deceased: keep.deceased ?? drop.deceased,
    isSeat: keep.isSeat ?? drop.isSeat,
    createdAt: keep.createdAt <= drop.createdAt ? keep.createdAt : drop.createdAt,
    updatedAt: now.toISOString(),
  }
}
