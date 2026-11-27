// ============================================================
// B2 搜索闭环回归 · 产品检验（2026-11-28 入库）
// ------------------------------------------------------------
// 链路：真实 schema 样本 → 前端真实加密成双密文信封 → 两条解密路径往返 →
//       mock IPC 边界 → 真实 queryEncryptedHits / normalizeHits /
//       collectEncryptedKnowledge → 断言命中可读、域映射正确、不越权。
//
// 边界声明（不夸大）：
//  · web 环境存储永远是 localStorage 明文，B2 加密 IPC 仅 Tauri 存在；
//    本测试只在 tauri-bridge 的 IPC 边界打桩，不假装在 web 里跑 Rust。
//  · Rust 侧解密等价性由 audit/verify_wire_vectors.mjs（D1–D6）背书；
//    snippet 可读性由 index.rs 的 extract_searchable_text 单测背书。
//  · 本测试负责的是「前端拿到解密后的命中 → UI 消费」这一段真码。
//
// 改搜索时跑：npm run check:search
// ============================================================

import { describe, expect, it, vi, beforeEach } from 'vitest'

const ipc = vi.hoisted(() => ({
  ok: true as boolean,
  hits: [] as unknown[],
  calls: [] as Array<{ query: string; passphrase?: string; limit?: number }>,
}))

vi.mock('../../../engine/tauri-bridge', () => ({
  encryptedIndexSearch: vi.fn(async (query: string, passphrase?: string, limit?: number) => {
    ipc.calls.push({ query, passphrase, limit })
    if (!ipc.ok) return { success: false, error: 'VAULT_DECRYPT_FAILED' }
    return { success: true, data: ipc.hits }
  }),
}))

vi.mock('../../../engine/storage/unlock-state', () => ({
  passphrase: { value: null as string | null },
}))

import { passphrase } from '../../../engine/storage/unlock-state'
import {
  encryptEnvelope,
  decryptWithPassphrase,
  decryptWithDeviceKey,
} from '../../safety/storage-encryption'
import {
  normalizeHits,
  queryEncryptedHits,
  collectEncryptedKnowledge,
} from '../encrypted-search'

/** 测试夹具：结构贴合 schema 域值（notes 为顶层数组），非用户真实数据。 */
const SCHEMA_SAMPLE = {
  notes: [
    {
      id: 'n1',
      title: '晨间笔记',
      content: '今天在星盘里整理专注与呼吸的节奏，四拍吸气六拍呼气。',
      tags: ['专注', '呼吸'],
    },
    {
      id: 'n2',
      title: '夜里的一点想法',
      content: '把白天的笔记互相引起来，找事情之间的关联。',
      tags: ['复盘'],
    },
  ],
  anchors: [{ id: 'a1', title: '呼吸心锚', text: '四拍吸气六拍呼气' }],
  __hf_storage_envelope: { shouldNeverAppear: true },
}

/** 模拟 Rust 命令返回的 snippet：文本必须来自刚解密出的 schema，不能另造。 */
function readableSnippetFrom(schemaText: string): string {
  const schema = JSON.parse(schemaText)
  const parts: string[] = []
  for (const field of ['notes', 'anchors'] as const) {
    for (const item of schema[field] ?? []) {
      for (const key of ['title', 'content', 'text'] as const) {
        const value = item?.[key]
        if (typeof value === 'string' && value) parts.push(value)
      }
    }
  }
  return parts.join(' ')
}

beforeEach(() => {
  ipc.ok = true
  ipc.hits = []
  ipc.calls = []
  passphrase.value = null
})

describe('闭环 1 · 双密文信封往返', () => {
  it('同一 schema 明文经口令与设备两条路径解密，字节完全一致', async () => {
    const plaintext = JSON.stringify(SCHEMA_SAMPLE)
    const pw = '闭环回归口令 passphrase 123'
    const deviceKey = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt'],
    )

    const envelope = await encryptEnvelope(plaintext, pw, deviceKey)
    const viaPassphrase = await decryptWithPassphrase(envelope.primary, pw)
    const viaDevice = await decryptWithDeviceKey(envelope.device, deviceKey)

    expect(viaPassphrase).toBe(plaintext)
    expect(viaDevice).toBe(plaintext)
    expect(new TextEncoder().encode(viaPassphrase).byteLength).toBe(
      new TextEncoder().encode(plaintext).byteLength,
    )
  })
})

describe('闭环 2 · 解密结果驱动星盘搜索命中', () => {
  it('snippet 可读、域映射正确、未知域被丢弃', async () => {
    const plaintext = JSON.stringify(SCHEMA_SAMPLE)
    const deviceKey = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt'],
    )
    const envelope = await encryptEnvelope(plaintext, 'pw', deviceKey)
    const decrypted = await decryptWithPassphrase(envelope.primary, 'pw')
    const snippet = readableSnippetFrom(decrypted)

    // 只有解密成功才会产出 snippet；若解密链路断了，这里会拿到空串并断言失败。
    expect(snippet).toContain('晨间笔记')
    expect(snippet).not.toMatch(/[{}\[\]"]/)

    ipc.hits = [
      { doc_key: 'schema:notes', score: 2, snippet },
      { doc_key: 'schema:anchors', score: 1, snippet: '呼吸心锚' },
      { doc_key: 'schema:__hf_storage_envelope', score: 9, snippet: '密文不应出现在搜索里' },
    ]

    const hits = await queryEncryptedHits('专注')
    expect(hits.map((h) => h.domain)).toEqual(['notes', 'anchors'])
    expect(hits[0].label).toBe('笔记')
    expect(hits[0].roomId).toBe('word-mirror')
    expect(hits[0].snippet).toContain('四拍吸气六拍呼气')
    expect(JSON.stringify(hits)).not.toContain('密文不应出现在搜索里')
  })

  it('锁定态不传口令，Rust 走 device 兜底', async () => {
    ipc.hits = [{ doc_key: 'schema:notes', score: 1, snippet: '晨间笔记' }]
    passphrase.value = null
    await queryEncryptedHits('专注')
    expect(ipc.calls).toHaveLength(1)
    expect(ipc.calls[0].passphrase).toBeUndefined()
  })
})

describe('闭环 3 · 幕僚消费不越权', () => {
  it('渲染可读痕迹，manual 模式返回空串', async () => {
    ipc.hits = [
      { doc_key: 'schema:notes', score: 1, snippet: '晨间笔记 关于专注' },
      { doc_key: 'schema:emotions', score: 1, snippet: '平静 喜悦' },
    ]
    const text = await collectEncryptedKnowledge('专注', { mode: 'all' })
    expect(text).toContain('[笔记] 晨间笔记')
    expect(text).toContain('[情绪] 平静')

    expect(
      await collectEncryptedKnowledge('专注', { mode: 'manual', itemIds: ['note:n1'] }),
    ).toBe('')
  })

  it('命令失败时原提示词逐字不变（返回空串）', async () => {
    ipc.ok = false
    ipc.hits = [{ doc_key: 'schema:notes', score: 1, snippet: '晨间笔记' }]
    expect(await collectEncryptedKnowledge('专注')).toBe('')
    expect(normalizeHits(null)).toEqual([])
  })
})
