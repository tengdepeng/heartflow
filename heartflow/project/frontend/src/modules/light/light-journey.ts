/**
 * INCR-663 · 21 天光行旅程引擎
 * 对标 Headspace Progressive Journey（重设计）
 *
 * 宪法重设计：旅程是参考线，不命令用户。
 *   不是"你应该完成下一课"，而是"今天可以看看这个方向"。
 *   用"可以" · "不妨" · "试试" 替代命令式措辞。
 *
 * 核心：复用已有数据（meditations + practiceHistory + LIGHT_PRACTICE_TEMPLATES）
 * 零新存储键 · 零新 Pinia store · 引擎层纯函数
 */

import type { MeditationRecord } from './types'
import { isForbiddenPatternsEnabled } from '../../engine/compliance-gate'

/** 旅程单天 */
export interface JourneyDay {
  /** 1~21 */
  day: number
  /** 温和引导语（不命令式） */
  prompt: string
  /** 推荐光行模板 id（匹配 LIGHT_PRACTICE_TEMPLATES[i].id） */
  recommendedTemplateId: 'morning' | 'noon' | 'dusk' | 'night'
  /** 建议冥想类型 id（可选） */
  suggestedMeditationType?: string
}

/** 旅程完整 21 天（温和不命令式） */
export const JOURNEY_DAYS: JourneyDay[] = [
  { day: 1, prompt: '从一次晨光开始就好。5 分钟，也够。', recommendedTemplateId: 'morning' },
  { day: 2, prompt: '不妨试试静坐 3 分钟，看看呼吸的节奏。', recommendedTemplateId: 'morning', suggestedMeditationType: 'breath' },
  { day: 3, prompt: '午光的窗口很短。一次 2 分钟的观想，或许就能让下午轻一些。', recommendedTemplateId: 'noon' },
  { day: 4, prompt: '身体扫描。从头到脚，一处一处。', recommendedTemplateId: 'dusk', suggestedMeditationType: 'body_scan' },
  { day: 5, prompt: '试试呼吸 4-7-8：吸气 4 · 屏息 7 · 呼气 8。', recommendedTemplateId: 'morning', suggestedMeditationType: 'breath' },
  { day: 6, prompt: '今天可以做一次慈悲练习。对自己。', recommendedTemplateId: 'noon', suggestedMeditationType: 'loving_kindness' },
  { day: 7, prompt: '一周了。光痕的第一道光在这里。', recommendedTemplateId: 'morning' },
  { day: 8, prompt: '试试开放监控——不跟随念头，只是看着。', recommendedTemplateId: 'noon', suggestedMeditationType: 'open_monitoring' },
  { day: 9, prompt: '晚光窗口。让一天的碎片落定。', recommendedTemplateId: 'dusk' },
  { day: 10, prompt: '行走冥想。很慢地走，慢慢呼吸。', recommendedTemplateId: 'night', suggestedMeditationType: 'walking' },
  { day: 11, prompt: '正念进食。吃一口，慢下来。', recommendedTemplateId: 'morning', suggestedMeditationType: 'mindful_eating' },
  { day: 12, prompt: '试试持咒或一个重复的声音。', recommendedTemplateId: 'noon', suggestedMeditationType: 'mantra' },
  { day: 13, prompt: '第二周过半。感受一下身体里的变化。', recommendedTemplateId: 'dusk', suggestedMeditationType: 'body_scan' },
  { day: 14, prompt: '今天可以做一次比较长的静坐——15 分钟试试。', recommendedTemplateId: 'morning', suggestedMeditationType: 'sitting' },
  { day: 15, prompt: '慈悲练习，这一次给一个你不那么熟悉的人。', recommendedTemplateId: 'noon', suggestedMeditationType: 'loving_kindness' },
  { day: 16, prompt: '看看光之庭的生长。它有没有变化？', recommendedTemplateId: 'morning' },
  { day: 17, prompt: '午光窗口。5 分钟呼吸。', recommendedTemplateId: 'noon', suggestedMeditationType: 'breath' },
  { day: 18, prompt: '观想一个让你安心的画面。', recommendedTemplateId: 'dusk', suggestedMeditationType: 'visualization' },
  { day: 19, prompt: '第三周。不妨试试 20 分钟。', recommendedTemplateId: 'morning', suggestedMeditationType: 'sitting' },
  { day: 20, prompt: '回顾这 20 天。光痕、生长、呼吸。', recommendedTemplateId: 'noon' },
  { day: 21, prompt: '21 天了。今天做一次你最想做的。旅程是参考，你自己选。', recommendedTemplateId: 'dusk' },
]

/**
 * 计算当前旅程天数
 * 逻辑：取冥想次数 + 光行次数的较小值（旅程是两者共同的参考线）
 *   冥想 < 1 → day 0（旅程未开始）
 *   冥想 ≥ 21 → day 21（旅程走完）
 */
export function computeJourneyDay(
  meditations: MeditationRecord[],
  practiceHistory: { templateId: string }[],
): number {
  const medCount = Array.isArray(meditations) ? meditations.length : 0
  const pracCount = Array.isArray(practiceHistory) ? practiceHistory.length : 0
  const progress = Math.min(medCount, pracCount)
  return Math.min(21, Math.max(0, progress))
}

/** 获取第 N 天（1~21） */
export function getJourneyDayMeta(day: number): JourneyDay | null {
  if (day < 1 || day > 21) return null
  return JOURNEY_DAYS[day - 1]
}

/** 旅程完成状态 */
export interface JourneySnapshot {
  currentDay: number
  isComplete: boolean
  progressPercent: number
  today?: JourneyDay | null
  tomorrow?: JourneyDay | null
}

export function computeJourneySnapshot(
  meditations: MeditationRecord[],
  practiceHistory: { templateId: string }[],
): JourneySnapshot {
  const currentDay = computeJourneyDay(meditations, practiceHistory)
  const today = getJourneyDayMeta(Math.max(1, currentDay))
  // tomorrow: currentDay=0 → 2；currentDay=N → N+1；封顶 21
  const tomorrowDay = currentDay === 0 ? 2 : Math.min(21, currentDay + 1)
  return {
    currentDay,
    isComplete: currentDay >= 21,
    progressPercent: Math.round((currentDay / 21) * 100),
    today,
    tomorrow: currentDay >= 21 ? null : getJourneyDayMeta(tomorrowDay),
  }
}

/**
 * 宪法合规检查：prompt 不得含命令式措辞
 * banned words: /应该|必须|你需要|你得|你应该|一定要/
 */
export const JOURNEY_BANNED = /应该|必须|你需要|你得|你应该|一定要|请你/

export function checkJourneyCompliance(): { day: number; prompt: string; ok: boolean }[] {
  // 弹性宪法闸门：规则关闭时 ok 全部为 true（用户不关心命令式）
  if (!isForbiddenPatternsEnabled()) {
    return JOURNEY_DAYS.map(d => ({ day: d.day, prompt: d.prompt, ok: true }))
  }
  return JOURNEY_DAYS.map(d => ({
    day: d.day,
    prompt: d.prompt,
    ok: !JOURNEY_BANNED.test(d.prompt),
  }))
}
