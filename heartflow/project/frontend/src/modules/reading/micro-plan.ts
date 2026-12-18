// ============================================================
// 阅览殿 · 本周微计划（读后成习的最小执行闭环）
// ------------------------------------------------------------
// 把「读后成习」的练习种子落成一周可执行的轻量目标：
//   书/视频 → 1 个本周微行动 → 来源脚注 → 4/7 周目标 → 断签软恢复
//
// 纪律：
//   1) 纯函数、零 IO、零 KV；输入全部由调用方注入。
//   2) 4/7 是「本周任 4 天」不是连续打卡；断签不清零、不排名、不显示完成率。
//   3) 不写死分钟数，不代医嘱；具体口径进 DEFER（practice-seed 已处理）。
//   4) 日期键全部走本地 getLocalDateKey，禁止裸 UTC 切日。
//   5) 幕僚即时文案不落盘，状态由调用方持久化。
// ============================================================

import { getLocalDateKey } from '../../utils/time'
import type { IPracticeSeed } from './practice-seed'

/** 本周微行动的来源脚注（短标签 + 可点开原文） */
export interface IMicroPlanSource {
  label: string
  url?: string
}

/** 本周唯一一件事：动作 + 触发线索 + 非医嘱说明 */
export interface IMicroPlanAction {
  title: string
  cue: string
  note: string
}

/** 微计划锚点：来自哪本书或哪条视频 */
export interface IMicroPlanAnchor {
  kind: 'book' | 'video'
  id: string
  title: string
  /** 本地日期键 YYYY-MM-DD（视频是收藏日，书是生成日） */
  when: string
}

/** 可持久化的微计划状态 */
export interface IMicroPlan {
  id: string
  topicId: string
  topicLabel: string
  anchor: IMicroPlanAnchor
  /** 本地自然周的周一日期键 */
  weekKey: string
  /** 本周目标天数（固定 4，非连续） */
  target: number
  /** 已完成的本地日期键，升序 */
  doneDays: string[]
  action: IMicroPlanAction
  sources: IMicroPlanSource[]
  /** 生成本地日期键 */
  createdAt: string
}

/** 本周目标：任 4 天即可，不连续、不清零 */
export const MICRO_PLAN_WEEK_TARGET = 4

/**
 * 本周微行动模板：首版只接八段锦/站桩主路径。
 * 其它主题暂不生成计划（返回 null），避免未核对口径被写成行动。
 */
const ACTION_BY_TOPIC: Record<string, { action: IMicroPlanAction; sources: IMicroPlanSource[] }> = {
  baduanjin: {
    action: {
      title: '本周找 4 天，把最熟的一式练一遍',
      cue: '练完微微发热、精神舒畅就停，不硬撑。',
      note: '不设固定时长；具体频率按你身体的实际感觉调整。',
    },
    sources: [
      {
        label: '人民日报/人民网《动静相宜，八段锦这样练》',
        url: 'https://app.people.cn/h5/detail/normal/7049417451357184',
      },
      {
        label: '国家体育总局《八段锦有了团体标准》',
        url: 'https://www.sport.gov.cn/n20001280/n20001265/n20066978/c29671881/content.html',
      },
    ],
  },
}

/** 取本地自然周的周一日期键（周一为一周起点） */
export function getWeekKey(date: Date = new Date()): string {
  const day = date.getDay()
  const daysFromMonday = (day + 6) % 7
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - daysFromMonday)
  return getLocalDateKey(monday)
}

/** 由练习种子生成本周微计划；未接模板的主题返回 null（零行为变化） */
export function buildMicroPlan(seed: IPracticeSeed | null, now: Date = new Date()): IMicroPlan | null {
  if (!seed) return null
  const tpl = ACTION_BY_TOPIC[seed.topicId]
  if (!tpl) return null

  const todayKey = getLocalDateKey(now)
  const weekKey = getWeekKey(now)
  const video = seed.videos[0]
  const book = seed.books[0]
  const anchor: IMicroPlanAnchor = video
    ? { kind: 'video', id: video.id, title: video.title, when: video.when }
    : { kind: 'book', id: book?.id ?? '', title: book?.title ?? seed.topicLabel, when: todayKey }

  return {
    id: `mp_${seed.topicId}_${weekKey}`,
    topicId: seed.topicId,
    topicLabel: seed.topicLabel,
    anchor,
    weekKey,
    target: MICRO_PLAN_WEEK_TARGET,
    doneDays: [],
    action: tpl.action,
    sources: tpl.sources,
    createdAt: todayKey,
  }
}

/** 打卡/撤销某一天，幂等；非法日期键原样返回（不改状态） */
export function markMicroPlanDay(plan: IMicroPlan, dateKey: string): IMicroPlan {
  if (!plan || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey ?? '')) return plan
  const doneDays = plan.doneDays.includes(dateKey)
    ? plan.doneDays.filter(d => d !== dateKey)
    : [...plan.doneDays, dateKey].sort()
  return { ...plan, doneDays }
}

export interface IMicroPlanDay {
  key: string
  label: string
  done: boolean
  isToday: boolean
  future: boolean
}

export interface IMicroPlanStatus {
  /** 本周内已完成的天数（跨周 doneDays 不计入） */
  done: number
  target: number
  remaining: number
  completed: boolean
  weekDays: IMicroPlanDay[]
}

const WEEK_LABELS = ['一', '二', '三', '四', '五', '六', '日']

/** 计算本周 4/7 状态；跨周旧记录自然失效，不删除历史 */
export function microPlanStatus(plan: IMicroPlan | null, now: Date = new Date()): IMicroPlanStatus | null {
  if (!plan) return null
  const todayKey = getLocalDateKey(now)
  const mondayOffset = (now.getDay() + 6) % 7
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayOffset)

  const weekDays: IMicroPlanDay[] = WEEK_LABELS.map((label, i) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)
    const key = getLocalDateKey(d)
    return {
      key,
      label,
      done: plan.doneDays.includes(key),
      isToday: key === todayKey,
      future: key > todayKey,
    }
  })

  const done = weekDays.filter(d => d.done).length
  const target = plan.target
  return {
    done,
    target,
    remaining: Math.max(0, target - done),
    completed: done >= target,
    weekDays,
  }
}

/**
 * 幕僚即时文案：不落盘、不评判、不显示完成率。
 * 断签后不提「失败/中断」，只给低压力提示。
 */
export function buildMicroPlanNudge(plan: IMicroPlan | null, now: Date = new Date()): string {
  if (!plan) return ''
  const todayKey = getLocalDateKey(now)
  const status = microPlanStatus(plan, now)
  if (!status) return ''

  if (status.completed) return '这周已经够了，剩下的日子随意。'
  if (plan.doneDays.includes(todayKey)) return '今天记下了。做到多少都算数。'
  if (status.done === 0) return '本周任 4 天就算达成；没做到也算信息，不算失败。'
  return `本周已记 ${status.done} 天，什么时候方便什么时候来。`
}

/** 断签软恢复文案：不承诺、不惩罚、不落盘 */
export function buildSoftRecoveryLine(): string {
  return '好，明天从轻开始。今天没做到不算失败。'
}

/** 外部链接提示语（统一 affordance） */
export function buildSourceHint(sources: IMicroPlanSource[]): string {
  if (!sources.length) return ''
  return `依据：${sources.map(s => s.label).join('、')} ↗`
}

/** 未创建计划时也能展示的主题来源（供折叠摘要用） */
export function getMicroPlanSources(topicId: string): IMicroPlanSource[] {
  return ACTION_BY_TOPIC[topicId]?.sources ?? []
}
