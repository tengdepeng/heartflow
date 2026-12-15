// ============================================================
// 弱社交认可 · 「今日被看见」只读聚合（纯函数）
// ------------------------------------------------------------
// 对标 Finch 陪伴感 / Strava kudos 的轻认可，但去掉排行榜与攀比：
// 只呈现"自己走过的足迹被记得"，不比较、不打分、不制造稀缺焦虑。
//
// 铁律：
//   1. 不写新算法：事件图标/标签复用 WITNESS_EVENT_META；里程碑判定复用
//      redemptionMilestones；收获文案复用 buildHarvestFeedbackCopy（由调用方传入）；
//   2. 不读 storage、不写 KV：输入是一份快照，由组件从各模块单例读真实数据后传入；
//   3. 不存感受：反应文案即时生成、绝不落盘（遵从宪法"记录简化原则"）。
// ============================================================

import { WITNESS_EVENT_META, type WitnessEventType } from '../advisor/types'
import type { AdvisorWitnessRecord } from '../advisor/types'

export interface RecognitionMoment {
  id: string
  icon: string
  /** 事件标签，如「首次专注」 */
  label: string
  /** 中性事实标题（原样来自见证记录，不掺入评价/感受） */
  title: string
  /** 相对时间文案，如「今天」「3 天前」 */
  when: string
}

export interface QuietRecognition {
  /** 今日被看见的条数 */
  todayCount: number
  /** 累计被见证总数 */
  totalCount: number
  /** 最新若干条认可瞬间（最多 limit 条） */
  moments: RecognitionMoment[]
  /** 尚未查看的见证数（供宿主决定是否强调） */
  unviewedCount: number
  /** 一句话立场说明，固定强调"没有人在给你打分" */
  stance: string
  /** 若有可兑现的犒赏，给出中性提示；否则为空 */
  rewardHint: string
  /** 今日专注完成序号对应的事实反馈（由调用方传入） */
  harvestCopy: string
}

export interface QuietRecognitionSnapshot {
  /** 今天日期键 YYYY-MM-DD */
  today: string
  /** 见证记录（来自 useAdvisorWitness）；调用方传入只读副本 */
  witnesses: readonly AdvisorWitnessRecord[]
  /** 已见证总数（可等于 witnesses.length，调用方可传真实统计值） */
  totalWitnessed?: number
  /** 尚未查看数 */
  unviewedCount?: number
  /** 犒赏里程碑：已达成次数（来自 redemptionMilestones） */
  redeemedCount?: number
  /** 下一个犒赏里程碑次数；无则 null */
  nextMilestone?: number | null
  /** 今日专注完成序号（>0 才有收获文案） */
  todayFocusCount?: number
  /** 由调用方用 buildHarvestFeedbackCopy 生成的事实文案 */
  harvestCopy?: string
  /** 最多展示几条，默认 3 */
  limit?: number
}

function localDateOf(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function relativeDay(iso: string, today: string): string {
  const date = localDateOf(iso)
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return ''
  const a = new Date(date + 'T00:00:00').getTime()
  const b = new Date(today + 'T00:00:00').getTime()
  if (!Number.isFinite(a) || !Number.isFinite(b)) return ''
  const diff = Math.max(0, Math.round((b - a) / 86_400_000))
  if (diff === 0) return '今天'
  if (diff === 1) return '昨天'
  if (diff < 7) return `${diff} 天前`
  return date.slice(5)
}

/** 聚合"今日被看见"：事实、克制、不攀比 */
export function buildQuietRecognition(snapshot: QuietRecognitionSnapshot): QuietRecognition {
  const { today, witnesses } = snapshot
  const list = Array.isArray(witnesses) ? [...witnesses] : []
  const limit = Number.isInteger(snapshot.limit) && (snapshot.limit as number) > 0
    ? snapshot.limit as number
    : 3

  // 按时间倒序取最近若干条；不按权重排序（权重排序会隐含"谁更重要"的评价）
  list.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
  const todayCount = list.filter(w => localDateOf(w.timestamp) === today).length
  const moments: RecognitionMoment[] = list.slice(0, limit).map(w => {
    const meta = WITNESS_EVENT_META[w.eventType as WitnessEventType]
    return {
      id: w.id,
      icon: meta?.icon ?? '✦',
      label: meta?.label ?? '一段足迹',
      title: w.title || '一段被记下的足迹',
      when: relativeDay(w.timestamp, today),
    }
  })

  const redeemed = Number.isInteger(snapshot.redeemedCount) && (snapshot.redeemedCount as number) > 0
    ? snapshot.redeemedCount as number
    : 0
  const next = Number.isInteger(snapshot.nextMilestone) ? snapshot.nextMilestone as number : null
  const rewardHint = next && redeemed > 0
    ? `已自己兑现 ${redeemed} 次，下一次留到第 ${next} 次，随意。`
    : ''

  return {
    todayCount,
    totalCount: Number.isInteger(snapshot.totalWitnessed) && (snapshot.totalWitnessed as number) >= 0
      ? snapshot.totalWitnessed as number
      : list.length,
    moments,
    unviewedCount: Number.isInteger(snapshot.unviewedCount) && (snapshot.unviewedCount as number) > 0
      ? snapshot.unviewedCount as number
      : 0,
    stance: '只是把走过的路记下来，没有人在给你打分。',
    rewardHint,
    harvestCopy: snapshot.harvestCopy ?? '',
  }
}
