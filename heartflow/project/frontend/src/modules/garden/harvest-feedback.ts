// ============================================================
// 专注完成 · 收成反馈文案（纯函数，零 DOM / 零 IO）
// ------------------------------------------------------------
// 信息性反馈：只陈述用户自己完成的事实，不评价人格、不比较、
// 不制造损失焦虑、不承诺物质奖励。文案复用正向反馈的事实性守卫。
// 门控归组件：三株展示默认开 ⇒ 默认可见；种子闭环关时文案不提收成（避免指向不存在的功能）。
// ============================================================

import { isFactOnlyCopy } from '../customization/positive-feedback-copy'

/**
 * 完成时的一句话反馈；count 为今日完成序号（>0），非法值回落中性叙述。
 * canHarvest=当前照料的花株是否真的满一轮可收成；plantLabel=当前照料事项名。
 * 只有当这株真的可收时才提收成，避免指向还没发生的事。
 */
export function buildHarvestFeedbackCopy(count: number, canHarvest = false, plantLabel?: string): string {
  const n = Number.isInteger(count) && count > 0 ? count : 1
  const garden = plantLabel ? `「${plantLabel}」又长了一寸` : '花园又长了一寸'
  const base = `第 ${n} 次专注已落定 · ${garden}`
  const copy = canHarvest ? `${base}，已可收成一颗种子` : base
  return isFactOnlyCopy(copy) ? copy : '本轮专注已落定 · 花园又长了一寸'
}
