import type { HabitDifficulty } from './types'
import { HABIT_DIFFICULTY_META } from './types'

/** 自律工坊展示元数据（纯数据） */
export const TABS = [
  { key: 'checkin', icon: '📋', label: '今日打卡' },
  { key: 'challenges', icon: '⚔️', label: '挑战赛' },
  { key: 'badges', icon: '🏅', label: '徽章墙' },
  { key: 'stats', icon: '📊', label: '统计' },
  { key: 'calendar', icon: '🗓', label: '打卡日历' },
  { key: 'forest', icon: '🌳', label: '番茄树园' },
  { key: 'meditation', icon: '🧘', label: '冥想工坊' },
  { key: 'tasks', icon: '🗂️', label: '任务看板' },
  { key: 'rituals', icon: '🕯️', label: '每日仪式' },
  { key: 'reminder', icon: '⏰', label: '多时段提醒' },
]
export const BADGE_CATEGORIES = [
  { key: 'all', label: '全部' }, { key: 'streak', label: '连续' },
  { key: 'milestone', label: '里程碑' }, { key: 'variety', label: '多样' },
  { key: 'challenge', label: '挑战' }, { key: 'special', label: '特殊' },
]
export const HABIT_CATEGORIES = [
  { key: 'health', label: '健康', color: '#8a9a7a' },
  { key: 'learning', label: '学习', color: '#6b9fc4' },
  { key: 'productivity', label: '效率', color: '#f59e0b' },
  { key: 'mindfulness', label: '正念', color: '#a07c8c' },
  { key: 'social', label: '社交', color: '#b5707a' },
  { key: 'creative', label: '创造', color: '#5ab8a0' },
]
const HABIT_ICONS: Record<string, string> = {
  health: '💪', learning: '📚', productivity: '⚡',
  mindfulness: '🧘', social: '🤝', creative: '🎨',
}
const CHALLENGE_ICONS: Record<string, string> = {
  easy: '🌟', medium: '🔥', hard: '💎', extreme: '👑',
}
export function habitIconOf(category: string, fallback: string): string {
  return HABIT_ICONS[category] || fallback || '📌'
}
export function challengeIconOf(difficulty: string): string {
  return CHALLENGE_ICONS[difficulty] || '⚔️'
}
export function diffLabel(d: HabitDifficulty): string {
  return HABIT_DIFFICULTY_META[d]?.label ?? d
}
