// 兼容层：宽容机制已提升为通用模块 modules/streak/grace.ts，
// 供 light / discipline / checkin / exercise 四个 streak 源共享同一配置单例。
// 原路径保留 re-export，避免既有调用方与历史测试路径断裂。
export {
  STREAK_GRACE_KEY,
  DEFAULT_STREAK_GRACE,
  useStreakGrace,
  isGraceDay,
  streakGapIsGrace,
  remainingFreeze,
} from '../streak/grace'
export type { StreakGraceConfig } from '../streak/grace'
