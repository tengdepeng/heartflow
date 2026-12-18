// ============================================================
// 阅览殿 · 本周微计划状态（模块级单例，读写单一 KV）
// ------------------------------------------------------------
// 负责把 micro-plan 纯函数算出的计划持久化，并暴露给今日台。
// 与 useBookmarks / useReadingHall 同一模式：模块级 ref 单例，
// 显式 load / save；首版只有一个消费者，写入即更新 ref。
// ============================================================

import { computed, ref, type ComputedRef, type Ref } from 'vue'
import { storage } from '../../engine/storage'
import { getLocalDateKey } from '../../utils/time'
import {
  buildMicroPlan, getWeekKey, markMicroPlanDay, microPlanStatus,
  buildMicroPlanNudge,
  type IMicroPlan, type IMicroPlanStatus,
} from './micro-plan'
import type { IPracticeSeed } from './practice-seed'

/** 单一 KV：本周微计划。字面量直写，避免动态调用点登记。 */
export const MICRO_PLAN_KEY = 'hf:reading:micro_plan_v1'

const plan: Ref<IMicroPlan | null> = ref(null)

function readFromStorage(): IMicroPlan | null {
  try {
    const raw = storage.getKV<IMicroPlan | null>('hf:reading:micro_plan_v1', null)
    // 跨周旧计划不再算本周任务；数据不主动删除，只在新周创建时覆盖。
    if (!raw || raw.weekKey !== getWeekKey()) return null
    return raw
  } catch {
    return null
  }
}

function persist(next: IMicroPlan | null): void {
  plan.value = next
  storage.setKV('hf:reading:micro_plan_v1', next)
}

/** 从存储载入本周计划（跨周自动失效） */
function load(): void {
  plan.value = readFromStorage()
}

/** 由练习种子创建本周计划；已有计划时不覆盖（幂等） */
function create(seed: IPracticeSeed | null): IMicroPlan | null {
  if (plan.value) return plan.value
  const next = buildMicroPlan(seed)
  if (!next) return null
  persist(next)
  return next
}

/** 打卡/撤销今天，幂等 */
function toggleToday(now: Date = new Date()): void {
  if (!plan.value) return
  const next = markMicroPlanDay(plan.value, getLocalDateKey(now))
  if (next !== plan.value) persist(next)
}

const status: ComputedRef<IMicroPlanStatus | null> = computed(() => microPlanStatus(plan.value))
const nudge: ComputedRef<string> = computed(() => buildMicroPlanNudge(plan.value))

export function useMicroPlan() {
  return {
    plan,
    status,
    nudge,
    load,
    create,
    toggleToday,
  }
}
