// ============================================================
// B2 · 加密索引 UI 消费层测试
// 重点：失败回退（原行为零变化）+ 幕僚范围过滤（不越权取材）
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'

const state = vi.hoisted(() => ({
  ok: true as boolean,
  hits: [] as any[],
  lastCall: null as any,
}))

vi.mock('../../../engine/tauri-bridge', () => ({
  encryptedIndexSearch: vi.fn(async (query: string, passphrase?: string, limit?: number) => {
    state.lastCall = { query, passphrase, limit }
    if (!state.ok) return { success: false, error: 'decrypt failed' }
    return { success: true, data: state.hits }
  }),
}))

vi.mock('../../../engine/storage/unlock-state', () => ({
  passphrase: { value: null as string | null },
}))

import { passphrase } from '../../../engine/storage/unlock-state'
import {
  normalizeHits,
  queryEncryptedHits,
  collectEncryptedKnowledge,
} from '../encrypted-search'

beforeEach(() => {
  state.ok = true
  state.hits = []
  state.lastCall = null
  passphrase.value = null
})

const RAW = [
  { doc_key: 'schema:notes', score: 2, snippet: '晨间笔记 关于专注' },
  { doc_key: 'schema:emotions', score: 1, snippet: '平静 喜悦' },
  { doc_key: 'schema:__hf_storage_envelope', score: 9, snippet: '应被过滤' },
]

describe('normalizeHits · 脏数据 fail-soft', () => {
  it('未知域（含信封键）被丢弃，合法域归一化', () => {
    const hits = normalizeHits(RAW)
    expect(hits.map((h) => h.domain)).toEqual(['notes', 'emotions'])
    expect(hits[0].label).toBe('笔记')
    expect(hits[0].roomId).toBe('word-mirror')
    expect(hits[0].score).toBe(2)
  })

  it('非数组 / 缺 doc_key → 空', () => {
    expect(normalizeHits(null)).toEqual([])
    expect(normalizeHits([{}, { snippet: 'x' }])).toEqual([])
  })
})

describe('queryEncryptedHits · 锁定态与失败回退', () => {
  it('锁定态（passphrase=null）：不传口令，Rust 走 device 兜底', async () => {
    state.hits = RAW
    await queryEncryptedHits('专注')
    expect(state.lastCall.passphrase).toBeUndefined()
  })

  it('已解锁：透传口令', async () => {
    passphrase.value = 'secret'
    state.hits = RAW
    await queryEncryptedHits('专注')
    expect(state.lastCall.passphrase).toBe('secret')
  })

  it('空查询不发命令', async () => {
    await queryEncryptedHits('   ')
    expect(state.lastCall).toBeNull()
  })

  it('命令失败 / 明文态 → 空数组（调用方据此跳过整段）', async () => {
    state.ok = false
    state.hits = RAW
    expect(await queryEncryptedHits('专注')).toEqual([])
  })
})

describe('collectEncryptedKnowledge · 幕僚范围过滤', () => {
  it('全殿堂：渲染所有合法命中', async () => {
    state.hits = RAW
    const text = await collectEncryptedKnowledge('专注', { mode: 'all' })
    expect(text).toContain('晨间笔记')
    expect(text).toContain('平静')
    expect(text).not.toContain('应被过滤')
  })

  it('限定领域：只给该域痕迹（证明范围真的生效）', async () => {
    state.hits = RAW
    const text = await collectEncryptedKnowledge('专注', { mode: 'domains', domains: ['note'] })
    expect(text).toContain('晨间笔记')
    expect(text).not.toContain('平静')
  })

  it('manual 模式：域级结果无法精确到条目 → 返回空，绝不越权', async () => {
    state.hits = RAW
    expect(await collectEncryptedKnowledge('专注', { mode: 'manual', itemIds: ['note:n1'] })).toBe('')
  })

  it('无命中 / 命令失败 → 空串（原提示词逐字不变）', async () => {
    expect(await collectEncryptedKnowledge('专注')).toBe('')
    state.ok = false
    state.hits = RAW
    expect(await collectEncryptedKnowledge('专注')).toBe('')
  })
})
