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
 * canHarvest=种子闭环是否开启：开则提示可去收成，关则只陈述花园长了一寸。
 */
export function buildHarvestFeedbackCopy(count: number, canHarvest = true): string {
  const n = Number.isInteger(count) && count > 0 ? count : 1
  const base = `第 ${n} 次专注已落定 · 花园又长了一寸`
  const copy = canHarvest ? `${base}，此刻可去收成一颗种子` : base
  return isFactOnlyCopy(copy) ? copy : '本轮专注已落定 · 花园又长了一寸'
}
