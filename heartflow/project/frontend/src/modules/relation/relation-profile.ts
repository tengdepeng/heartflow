// ============================================================
// 羁绊之厅 · 联系人档案引擎（relation-profile, INCR-544）
// 结构化档案字段：职位 / 公司 / 所在地 / 生日 / 如何相识 / 联系方式 / 社交账号。
// 对标 Monica / Dex / Clay 的联系人档案卡（本地手填版，不做联网 enrichment）。
// 纯函数、本地计算、零网络出口。
// ============================================================

import type { PersonProfile } from './types'

/** 档案字段元数据（有序；表单与展示共用同一口径） */
export interface ProfileFieldMeta {
  key: keyof PersonProfile
  label: string
  placeholder: string
  icon: string
}

export const PROFILE_FIELDS: ProfileFieldMeta[] = [
  { key: 'title', label: '职位', placeholder: '如：产品经理', icon: '\u{1F4BC}' },
  { key: 'company', label: '公司', placeholder: '如：某某科技', icon: '\u{1F3E2}' },
  { key: 'location', label: '所在地', placeholder: '如：上海', icon: '\u{1F4CD}' },
  { key: 'birthday', label: '生日', placeholder: '如：05-20 或 1995-05-20', icon: '\u{1F382}' },
  { key: 'metVia', label: '如何相识', placeholder: '如：大学同学 / 前同事', icon: '\u{1F91D}' },
  { key: 'contact', label: '联系方式', placeholder: '电话 / 邮箱', icon: '\u{1F4DE}' },
  { key: 'social', label: '社交账号', placeholder: '微信 / 微博 …', icon: '\u{1F4AC}' },
]

/** 档案展示行 */
export interface ProfileLine {
  key: keyof PersonProfile
  label: string
  value: string
  icon: string
}

function clean(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

/**
 * 归一化档案：去首尾空白、丢弃空值。
 * 全部为空时返回 undefined（保持 Person.profile 为「未填写」语义）。
 */
export function normalizeProfile(input?: PersonProfile | null): PersonProfile | undefined {
  if (!input) return undefined
  const out: PersonProfile = {}
  for (const { key } of PROFILE_FIELDS) {
    const v = clean(input[key])
    if (v) out[key] = v
  }
  return Object.keys(out).length > 0 ? out : undefined
}

/** 已填字段数 / 总字段数（0-1），用于档案完整度 */
export function profileCompleteness(profile?: PersonProfile | null): number {
  if (!profile) return 0
  let filled = 0
  for (const { key } of PROFILE_FIELDS) {
    if (clean(profile[key])) filled++
  }
  return filled / PROFILE_FIELDS.length
}

/** 非空档案字段的有序展示行 */
export function profileLines(profile?: PersonProfile | null): ProfileLine[] {
  if (!profile) return []
  const lines: ProfileLine[] = []
  for (const meta of PROFILE_FIELDS) {
    const value = clean(profile[meta.key])
    if (value) lines.push({ key: meta.key, label: meta.label, value, icon: meta.icon })
  }
  return lines
}

/** 一句话摘要：`职位 @ 公司 · 所在地`（缺项自动跳过；全空返回空串） */
export function profileSummary(profile?: PersonProfile | null): string {
  if (!profile) return ''
  const title = clean(profile.title)
  const company = clean(profile.company)
  const location = clean(profile.location)
  const role = title && company ? `${title} @ ${company}` : title || company
  return [role, location].filter(Boolean).join(' · ')
}
