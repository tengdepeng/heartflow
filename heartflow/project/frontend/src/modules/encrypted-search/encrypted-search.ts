// ============================================================
// B2 · 加密索引搜索的 UI 消费层（单一真源）
// ------------------------------------------------------------
// 把 Rust 侧「解密信封→内存分词」的 3 条命令接进真实 UI：
//   星盘搜索（内容命中） + 幕僚（情境提示词补充）。
//
// 设计铁律：
//  1. 原行为零变化：命令不可用 / 非加密态 / 解密失败 / 无命中 → 一律返回空，
//     调用方据此完全跳过新增段落，原有搜索与提示词逐字不变。
//  2. 锁定态可恢复：passphrase 为 null 时不传口令，Rust 自动走 device 兜底。
//  3. 不落盘明文：Rust 只返回域级 doc_key + 200 字 snippet，本层不写任何存储。
//  4. 输入即转义：snippet 仅作为纯文本 rendering，禁止 v-html 直出。
// ============================================================

import { passphrase } from '../../engine/storage/unlock-state'
import { encryptedIndexSearch, type CommandResult } from '../../engine/tauri-bridge'
import type { DomainKey } from '../association/types'

/** Rust DOMAIN_KEYS（encrypted_view.rs）→ 中文标签 + 星盘房间 id。 */
export interface DomainMeta {
  label: string
  roomId: string | null
}

export const ENCRYPTED_DOMAIN_META: Record<string, DomainMeta> = {
  sessions: { label: '专注', roomId: 'timeline' },
  crystals: { label: '时间结晶', roomId: null },
  carriers: { label: '载体', roomId: null },
  constitution: { label: '宪法', roomId: 'guard' },
  advisors: { label: '幕僚', roomId: null },
  config: { label: '设置', roomId: null },
  emotions: { label: '情绪', roomId: 'garden' },
  notes: { label: '笔记', roomId: 'word-mirror' },
  anchors: { label: '心锚', roomId: 'anchor' },
  goals: { label: '目标', roomId: 'goals' },
  relations: { label: '关系', roomId: 'relations' },
  advisorMessages: { label: '幕僚对话', roomId: null },
  ledger: { label: '账本', roomId: null },
  tagCategories: { label: '标签', roomId: null },
  scenePresets: { label: '场景', roomId: null },
  kvStore: { label: '存储', roomId: null },
  version: { label: '版本', roomId: null },
}

/** schema 域 → association DomainKey（用于幕僚知识库范围过滤）。 */
const SCHEMA_TO_ASSOCIATION: Record<string, DomainKey> = {
  sessions: 'session',
  crystals: 'crystal',
  carriers: 'carrier',
  emotions: 'emotion',
  notes: 'note',
  anchors: 'anchor',
  goals: 'goal',
  relations: 'relation',
  ledger: 'ledger',
  advisors: 'advisor',
}

/** Rust 返回的单条命中（doc_key 形如 `schema:notes`）。 */
export interface EncryptedHit {
  docKey: string
  domain: string
  label: string
  roomId: string | null
  score: number
  snippet: string
}

interface RawHit {
  doc_key?: string
  score?: number
  snippet?: string
}

/** 归一化原始命中，过滤脏数据与未知域。 */
export function normalizeHits(data: unknown): EncryptedHit[] {
  if (!Array.isArray(data)) return []
  const out: EncryptedHit[] = []
  for (const raw of data as RawHit[]) {
    if (!raw || typeof raw.doc_key !== 'string') continue
    const domain = raw.doc_key.startsWith('schema:')
      ? raw.doc_key.slice('schema:'.length)
      : raw.doc_key
    const meta = ENCRYPTED_DOMAIN_META[domain]
    if (!meta) continue
    out.push({
      docKey: raw.doc_key,
      domain,
      label: meta.label,
      roomId: meta.roomId,
      score: Number.isFinite(raw.score) ? Number(raw.score) : 0,
      snippet: typeof raw.snippet === 'string' ? raw.snippet : '',
    })
  }
  return out
}

/**
 * 查询加密索引。任何失败（非 Tauri / 明文态 / 解密失败 / 无命中）→ 空数组。
 * @param query 查询词（空串直接返回空，不发命令）
 * @param limit 上限，默认 8
 */
export async function queryEncryptedHits(query: string, limit = 8): Promise<EncryptedHit[]> {
  const q = query.trim()
  if (!q) return []
  try {
    const res: CommandResult<any[]> = await encryptedIndexSearch(
      q,
      passphrase.value ?? undefined,
      limit,
    )
    if (!res.success || !res.data) return []
    return normalizeHits(res.data)
  } catch {
    return []
  }
}

export interface KnowledgeScope {
  mode: 'all' | 'domains' | 'manual'
  domains?: string[]
  itemIds?: string[]
}

/**
 * 幕僚提示词补充：把加密命中渲染成「近期相关痕迹」，并按知识库范围过滤。
 *
 * 注意：这里只做**域级**过滤（Rust 返回的是域级 doc_key，无条目 id）。
 * manual 模式（精确到条目）无法在域级结果上安全还原 → 返回空串，
 * 原 collectHallKnowledge 的精确过滤继续生效，绝不越权取材。
 *
 * @returns 渲染好的多行文本；无命中 / 无权限 / 命令失败 → 空串
 */
export async function collectEncryptedKnowledge(
  query: string,
  scope?: KnowledgeScope | null,
  limit = 6,
): Promise<string> {
  const hits = await queryEncryptedHits(query, limit)
  if (!hits.length) return ''

  const mode = scope?.mode ?? 'all'
  if (mode === 'manual') return ''

  let allowed: Set<DomainKey> | null = null
  if (mode === 'domains' && Array.isArray(scope?.domains) && scope.domains.length) {
    allowed = new Set<DomainKey>(scope.domains as DomainKey[])
  }
  if (allowed) {
    const filtered = hits.filter((h) => {
      const d = SCHEMA_TO_ASSOCIATION[h.domain]
      return d ? allowed!.has(d) : false
    })
    if (!filtered.length) return ''
    return renderHits(filtered)
  }
  return renderHits(hits)
}

function renderHits(hits: EncryptedHit[]): string {
  const lines = hits.map((h) => {
    const snippet = h.snippet.replace(/\s+/g, ' ').trim().slice(0, 120)
    return `- [${h.label}] ${snippet || '（相关痕迹）'}`
  })
  return lines.join('\n')
}
