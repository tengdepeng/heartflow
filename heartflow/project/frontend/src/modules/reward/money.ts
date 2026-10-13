/**
 * 金额精度工具
 *
 * 劳酬域的金额以 number 浮点存储。经典陷阱：
 *  - 浮点累加喂阈值比较（`currentValue >= threshold`）可能因误差落到阈值下方，
 *    导致「实际已达标」的里程碑静默不颁发（例：10×0.1 = 0.9999999999999999 < 1.0）。
 *  - `Math.round(x * 100) / 100` 在 x = 2.675 这类值上半进位 bug（2.675*100 = 267.5 时
 *    多数引擎恰为 267.5 不触发，但 2.445*100 = 244.49999999999997 会向下取整）。
 *
 * 这里用「先按分缩放、加 epsilon 微调避开半进位边界、再 round」的方式稳定归整到分。
 */

/** 归整金额到分（2 位小数），规避半进位 bug 与非零有限值异常。 */
export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0
  const scaled = value * 100
  // 半进位微调：让 244.49999999999997 这类被浮点向左推的值回到正中心的右半，
  // 同时不影响真正的 244.5（它会因为浮点误差变成 244.50000000000003 已偏右）。
  const nudge = scaled >= 0 ? 1e-9 : -1e-9
  return Math.round(scaled + nudge) / 100
}

/** 金额累加，每步归整到分，避免长串误差累积（如 10×0.1 最终稳定为 1.0）。 */
export function sumMoney(values: number[]): number {
  let acc = 0
  for (const v of values) acc = roundMoney(acc + v)
  return acc
}
