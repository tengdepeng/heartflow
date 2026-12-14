// ============================================================
// 身体温室 · KV 键单一真源（#115 回归修复）
// ------------------------------------------------------------
// 这些键原先定义在 Pinia store（stores/health.ts）里。store 在大量视图测试
// 中被 vi.mock 整体替换，导致只读时间轴层 import 运行时常量时拿不到导出。
// 抽成无依赖的常量模块后，store 与投影层都从这里取，键值只有一处。
// ============================================================

export const BODY_LOGS_KEY = 'hf:body_logs'
export const CYCLE_KEY = 'hf:cycle_data'
export const MERIDIAN_KEY = 'hf:meridian_logs'
export const MEDICATION_DOSES_KEY = 'hf:body:medication_doses'
export const SIDE_EFFECTS_KEY = 'hf:body:side_effects'
export const RESTING_HR_KEY = 'hf:body:resting_hr'
export const FASTING_KEY = 'hf:body:fasting_sessions'
/** 今日决策动作打卡（#116） */
export const ACTION_LOG_KEY = 'hf:body:action_logs'
