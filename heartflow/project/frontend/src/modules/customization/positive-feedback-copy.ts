// ============================================================
// L1 · 信息性微反馈文案（纯函数，零 DOM / 零 IO）
// ------------------------------------------------------------
// 只陈述用户自己完成的事实；不评价人格、不比较、不制造损失焦虑。
// 文案黑名单来自 docs/reviews/正向反馈-归属与市场调研-2026-12-06.md §3.3。
// ============================================================

const BANNED: RegExp[] = [
  /失败/, /落后/, /中断/, /危险/, /你又/,
  /超过\s*\d+\s*%/, /连胜/, /冻结/, /补偿/, /排行榜/, /击败\s*\d+\s*%/,
]

export function isFactOnlyCopy(text: unknown): text is string {
  if (typeof text !== 'string') return false
  const s = text.trim()
  return s.length > 0 && s.length <= 120 && !BANNED.some(re => re.test(s))
}

function clean(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

export interface CompletionCopyInput {
  action: string
  completions: number
  reward?: string
}

/**
 * 用户可见的完成文案。任何一部分触及黑名单即回落为不含自定义内容的事实句，
 * 避免用户自填的奖励/动作把评价性措辞带进反馈。
 */
export function buildCompletionCopy(input: CompletionCopyInput): string {
  const n = Number.isInteger(input?.completions) && input.completions > 0 ? input.completions : 1
  const action = clean(input?.action, 40)
  const reward = clean(input?.reward, 60)
  const parts: string[] = []
  if (action && isFactOnlyCopy(action)) parts.push(`已完成第 ${n} 次「${action}」`)
  if (reward && isFactOnlyCopy(reward)) parts.push(`记得兑现：${reward}`)
  const copy = parts.length ? parts.join(' · ') : `已完成第 ${n} 次`
  return isFactOnlyCopy(copy) ? copy : `已完成第 ${n} 次`
}
