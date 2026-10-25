// ============================================================
// 时间工具函数
// ============================================================

/**
 * 将日期格式化为设备本地日历日期键（YYYY-MM-DD）。
 * 业务日期不能使用 UTC ISO 日期，以避免本地午夜附近跨日。
 */
export function getLocalDateKey(date: Date = new Date()): string {
  // ⚠️ 防御 Invalid Date：传入 `new Date('')` / `new Date('garbage')` 会令
  // getFullYear 等返回 NaN，拼出 'NaN-NaN-NaN' 误命中日期分组 / 过滤。
  // 与同文件 getLocalMonthKey 的 NaN 防御保持一致。
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return ''
  const year = date.getFullYear()
  // 年份必须落在 [1, 9999]：日期键是**定长 4 位**的 'YYYY-MM-DD'，
  // 消费方大量依赖它的字典序 == 时间序（timeline-index / guided-meditation /
  // productivity-prediction / Timeline.vue 等直接 .sort()）。
  //   - 公元 999 年 → getFullYear() 返回 999 → '999-12-31'（3 位），
  //     变长字典序下 '999-12-31' > '1000-01-01' ⇒ 排序错乱。
  //   - 公元 10000 年 → '10000-01-01'（5 位），同样破坏定长与排序。
  //   - 负年份（公元前）→ '-00001'，带符号更无法与定长键比较。
  // 这些都在业务日期区间之外，故与 Invalid Date 同构地「显式失效」返回空串，
  // 而不是产出一个会静默错排的键。
  // ⚠️ 不可改成补零到更长宽度：那会让存量 4 位键（'2026-10-25'）与新键
  //    宽度不一致，字典序依旧错，且历史数据全部失配。
  if (year < 1 || year > 9999) return ''
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${String(year).padStart(4, '0')}-${month}-${day}`
}

/**
 * 本地日历月键（YYYY-MM），业务「月分组 / 月视图 / 月度趋势」专用。
 *
 * 与 getLocalDateKey 同源（getFullYear / getMonth 走本地时区），绝不能拿
 * toISOString() 的结果 slice(0, 7)：UTC+8 下本地 00:00–08:00 产生的记录
 * 会被算进「上个月」，直接让月视图 / 预算 / 对账单分组错一月。
 *
 * 入参可以是 Date / 'YYYY-MM-DD' 本地键 / 任意时间戳串（包括跨设备序列化的
 * UTC ISO）——一律先 new Date() 再按本地时区取年月；非法输入返回空串，
 * 保证比较类用法（=== / startsWith）不会误命中成 'NaN-NaN'。
 */
export function getLocalMonthKey(input: Date | string | number = new Date()): string {
  // ⚠️ 必须先挡 null / ''：`new Date(null)` 不是 Invalid Date，而是 1970 纪元，
  //    会静默产出 '1970-01'；`new Date('')` 同理。
  if (input === null || input === undefined || input === '') return ''
  const d = input instanceof Date ? input : new Date(input)
  if (Number.isNaN(d.getTime())) return ''
  // 年份必须落在 [1, 9999]：月份键是定长 'YYYY-MM'，消费方（BudgetPanel 等）
  // 依赖其字典序 == 时间序；区间外显式失效（理由同 getLocalDateKey）。
  const year = d.getFullYear()
  if (year < 1 || year > 9999) return ''
  return `${String(year).padStart(4, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/**
 * 将「日期范围」边界串规范化为完整 ISO 时刻，供绝对时间比较（>= / <=）使用。
 *
 * 背景：存储时间戳（createdAt / updatedAt / at …）是完整 UTC ISO 串，而 UI 的
 * 日期范围选择器常给出裸本地日历键 'YYYY-MM-DD'。若直接把裸键和 UTC ISO 做
 * 字典序比较，结束日整天会被漏掉（'2026-03-07T19:00Z' <= '2026-03-08' 为 false），
 * 本地 00:00–08:00 的记录在开始日也会错档——静默缺陷。
 *
 * 规则：
 * - 入参长度 > 10（已是完整 ISO 时刻）：原样返回，保持「绝对时间范围」语义。
 * - 入参长度 ≤ 10（裸本地日历键 'YYYY-MM-DD'）：按本地时区展开为当日
 *   00:00:00.000（isStart=true）或 23:59:59.999（isStart=false）的完整 ISO，
 *   实现「按本地日历日包含」。
 * - 非法 / 空串：原样返回，交由比较侧自然处理。
 */
export function normalizeRangeBound(bound: string, isStart: boolean): string {
  if (typeof bound !== 'string' || bound.length === 0) return bound
  if (bound.length > 10) return bound
  const y = Number(bound.slice(0, 4))
  const mo = Number(bound.slice(5, 7))
  const da = Number(bound.slice(8, 10))
  if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(da)) return bound
  const d = isStart
    ? new Date(y, mo - 1, da, 0, 0, 0, 0)
    : new Date(y, mo - 1, da, 23, 59, 59, 999)
  return d.toISOString()
}

/** 格式化秒数为 mm:ss */
export function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/** 格式化日期 */
export function formatDate(ts: number | string, fmt: 'short' | 'full' | 'weekday' = 'short'): string {
  const d = typeof ts === 'string' ? new Date(ts) : new Date(ts)
  if (fmt === 'short') {
    return `${d.getMonth() + 1}/${d.getDate()}`
  }
  if (fmt === 'full') {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  if (fmt === 'weekday') {
    return ['日', '一', '二', '三', '四', '五', '六'][d.getDay()]
  }
  return d.toLocaleDateString('zh-CN')
}

/**
 * 将时间戳（epoch ms）或 ISO 字符串格式化为 HH:mm（24 小时制时钟）。
 * 统一替代各组件内散落的 `formatTime(ts: number)` / `formatTimeShort(iso)` 本地副本。
 */
export function formatClockTime(input: number | string): string {
  const d = new Date(input)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/**
 * 将时间戳（epoch ms）或 ISO 字符串格式化为 YYYY-MM-DD HH:mm。
 * 统一替代各视图内散落的 `formatTime(iso: string)` / `formatTime(ts: number)` 本地副本。
 */
export function formatDateTime(input: number | string): string {
  const d = new Date(input)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** 格式化时长为可读文本 */
export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}秒`
  const m = Math.floor(seconds / 60)
  if (m < 60) return `${m}分钟`
  const h = Math.floor(m / 60)
  const remain = m % 60
  return remain ? `${h}小时${remain}分钟` : `${h}小时`
}

/** 获取本周的周一~周日范围 */
export function getWeekRange(date: Date = new Date()): { monday: Date; sunday: Date } {
  const d = new Date(date)
  const day = d.getDay()
  const diff = d.getDate() - day + (day === 0 ? -6 : 1)
  const monday = new Date(d.setDate(diff))
  monday.setHours(0, 0, 0, 0)
  const sunday = new Date(monday)
  sunday.setDate(monday.getDate() + 6)
  sunday.setHours(23, 59, 59, 999)
  return { monday, sunday }
}

/** 获取某个月的所有日期（含前后 padding） */
export function getMonthDays(year: number, month: number): { date: Date; isCurrentMonth: boolean }[] {
  const first = new Date(year, month, 1)
  const last = new Date(year, month + 1, 0)
  const days: { date: Date; isCurrentMonth: boolean }[] = []
  // pad with prev month
  const startPad = first.getDay()
  for (let i = startPad - 1; i >= 0; i--) {
    const d = new Date(year, month, -i)
    days.push({ date: d, isCurrentMonth: false })
  }
  for (let i = 1; i <= last.getDate(); i++) {
    const d = new Date(year, month, i)
    days.push({ date: d, isCurrentMonth: true })
  }
  // pad to fill last row
  while (days.length % 7 !== 0) {
    const lastDay = days[days.length - 1].date
    const d = new Date(lastDay)
    d.setDate(d.getDate() + 1)
    days.push({ date: d, isCurrentMonth: false })
  }
  return days
}
