// ============================================================
// 文明根系 · 查询与推算（纯函数层）
//
// 宪法口径：内核仅第 1 条（本地私有）+ 第 2 条（超级自定义）。
//  ① 本地私有：数据全部内置静态表，无任何网络请求。
//  ② 超级自定义：筛选/展示项均可由 UI 开关控制。
// 「只呈现不评判；不推送、不弹窗打断」出自第 3 条心流第一 / 第 4 条数据驱动自我探索，
//   属弹性条款、不在内核；用户可在宪法面板自由增删改弹性条款。
// ============================================================

import { XINGGUAN, THREE_ENCLOSURES, type XingguanItem } from './xingguan-data'
import { DYNASTIES, type Dynasty, type HistoryEvent } from './history-data'
import { MERIDIAN_HEALTH, type MeridianHealth } from './health-data'

export type { XingguanItem, Dynasty, HistoryEvent, MeridianHealth }
export { XINGGUAN, THREE_ENCLOSURES, DYNASTIES, MERIDIAN_HEALTH }

// ------------------------------------------------------------
// 星官对照表
// ------------------------------------------------------------

/** 按星宿分组（key = 星宿名，value = 该宿下的星官） */
export function xingguanByMansion(): Record<string, XingguanItem[]> {
  const out: Record<string, XingguanItem[]> = {}
  for (const x of XINGGUAN) {
    ;(out[x.mansion] ??= []).push(x)
  }
  return out
}

/** 全部星宿名（去重，保持二十八宿顺序） */
export function mansionNames(): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const x of XINGGUAN) {
    if (!seen.has(x.mansion)) {
      seen.add(x.mansion)
      out.push(x.mansion)
    }
  }
  return out
}

/** 按名称或所属星宿搜索星官（大小写不敏感，支持中文子串） */
export function searchXingguan(q: string): XingguanItem[] {
  const s = q.trim().toLowerCase()
  if (!s) return [...XINGGUAN]
  return XINGGUAN.filter((x) => x.name.toLowerCase().includes(s) || x.mansion.toLowerCase().includes(s))
}

/** 按星宿名取该宿全部星官 */
export function xingguanOfMansion(mansion: string): XingguanItem[] {
  return XINGGUAN.filter((x) => x.mansion === mansion)
}

// ------------------------------------------------------------
// 历朝年表
// ------------------------------------------------------------

/** 按朝代名取年表 */
export function dynastyOf(name: string): Dynasty | undefined {
  return DYNASTIES.find((d) => d.name === name)
}

/** 全年表（自上古至今） */
export function allDynasties(): readonly Dynasty[] {
  return DYNASTIES
}

/** 今日历史事件（按月日匹配，如「10-14」）；无数据返回空数组 */
export function historyOn(month: number, day: number): HistoryEvent[] {
  const out: HistoryEvent[] = []
  for (const d of DYNASTIES) {
    for (const e of d.events) {
      // 事件日期常见形态：「约公元前21世纪」「618年」「1911年」
      const m = e.date.match(/(\d{1,2})月(\d{1,2})日/)
      if (m && Number(m[1]) === month && Number(m[2]) === day) {
        out.push({ date: `${d.name} · ${e.date}`, text: e.text })
      }
    }
  }
  return out
}

/** 检索历史事件（按文本） */
export function searchHistory(q: string, limit = 50): HistoryEvent[] {
  const s = q.trim()
  if (!s) return []
  const out: HistoryEvent[] = []
  for (const d of DYNASTIES) {
    for (const e of d.events) {
      if (e.text.includes(s) || e.date.includes(s)) {
        out.push({ date: `${d.name} · ${e.date}`, text: e.text })
        if (out.length >= limit) return out
      }
    }
  }
  return out
}

// ------------------------------------------------------------
// 时辰养生
// ------------------------------------------------------------

/** 按时辰地支取对应经脉养生（子丑寅卯…对应胆肝心脾肺肾胃等，仅取已有数据者） */
export function meridianHealthOf(name: string): MeridianHealth | undefined {
  return MERIDIAN_HEALTH.find((m) => m.name === name)
}