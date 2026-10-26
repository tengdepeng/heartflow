// ============================================================
// QA 专用：把「墙上时钟」整体前移 N 天，用于**实测**找出日期炸弹
// ------------------------------------------------------------
// 原理：所有被测代码与测试夹具都读 globalThis.Date；把它整体偏移后，
//       任何「硬编码过去日期 / 相对窗口（保留期、今日过滤）」的假设都会暴露。
// 用法：QA_SHIFT_DAYS=45 npx vitest run --config vitest.qa-shift.config.ts
// ⚠️ 仅 QA 验证用，不参与构建；不改任何实现文件。
// ============================================================
const SHIFT_DAYS = Number(process.env.QA_SHIFT_DAYS || 0)
if (SHIFT_DAYS !== 0) {
  const RealDate = Date
  const OFFSET = SHIFT_DAYS * 86_400_000
  function ShiftedDate(this: any, ...args: any[]) {
    if (args.length === 0) return new RealDate(RealDate.now() + OFFSET)
    // @ts-ignore - 透传构造参数
    return new RealDate(...args)
  }
  ShiftedDate.prototype = RealDate.prototype
  const S: any = ShiftedDate
  S.now = () => RealDate.now() + OFFSET
  S.parse = RealDate.parse
  S.UTC = RealDate.UTC
  ;(globalThis as any).Date = S
  // eslint-disable-next-line no-console
  console.log(`[qa-date-shift] 墙上时钟 +${SHIFT_DAYS} 天（${new Date().toISOString()}）`)
}
export {}
