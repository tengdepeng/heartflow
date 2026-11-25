import { loadSchema, saveSchema, snapshotList } from './core'
import type { LedgerRecord } from '../../types'
export function getLedger(): LedgerRecord[] { return snapshotList(loadSchema().ledger) }
export function addLedgerRecord(record: LedgerRecord): void { const s = loadSchema(); if (!s.ledger) s.ledger = []; s.ledger.push(record); saveSchema(s) }

/**
 * 批量追加流水：**一次** saveSchema 落盘，而非逐条 addLedgerRecord。
 *
 * 动机：setKV / addLedgerRecord 每次都要 loadSchema + saveSchema，而
 * saveSchema 会对整库做一次 JSON.stringify + 落盘（本地存储是单键全量）。
 * importJSON 做 additive merge 时若逐条调用 addLedgerRecord，N 条流水
 * 就是 N 次全库序列化 + N 次落盘 = **O(N²)**。数据量涨上去后一次导入
 * 能把主线程卡死几十秒。批量接口把写次数从 N 压到 1。
 *
 * 注意：调用方需自行去重（此函数不做 merge 语义，只负责高效追加）。
 */
export function addLedgerRecords(records: LedgerRecord[]): void {
  if (records.length === 0) return
  const s = loadSchema()
  if (!s.ledger) s.ledger = []
  s.ledger.push(...records)
  saveSchema(s)
}
export function removeLedgerRecord(id: string): void { const s = loadSchema(); if (!s.ledger) return; s.ledger = s.ledger.filter(r => r.id !== id); saveSchema(s) }