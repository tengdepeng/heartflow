// ============================================================
// 传承光丝组件测试
// 默认开 / 世代节点+光丝渲染 / 失传暗色 / 可关持久化 / 空态不造假
// ============================================================
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'

const GENS = [
  { id: 'g1', label: '第1代 · 初代', endedAt: '2026-01-01T00:00:00Z', seedCount: 2, willCount: 1 },
  { id: 'g2', label: '第2代 · 二代', endedAt: null, seedCount: 3, willCount: 2 },
]

function installStorage(kv: Record<string, any> = {}) {
  const s = createMockStorage()
  s.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore: kv, sessions: [], crystals: [] }))
  ;(globalThis as any).localStorage = s
  invalidateCache()
}

function mountThreads(generations = GENS) {
  return mount(LegacyThreadsMod.default, { props: { generations } })
}

let LegacyThreadsMod: any
let getKVNow: (k: string, d: any) => any
beforeEach(async () => {
  vi.resetModules()
  installStorage()
  // 与组件同一 resetModules 周期内取 kv 模块，避免实例分叉假失败
  getKVNow = (await import('../../engine/storage/kv')).getKV
  LegacyThreadsMod = await import('../LegacyThreads.vue')
})

describe('LegacyThreads 传承光丝', () => {
  it('默认开：渲染世代节点与光丝连线', () => {
    const w = mountThreads()
    expect(w.find('[data-test="legacy-threads"]').exists()).toBe(true)
    expect(w.findAll('.lt-node').length).toBe(2)
    expect(w.findAll('.lt-path').length).toBe(1) // 2 节点 1 条光丝
    expect(w.find('[data-test="lt-toggle"]').text()).toContain('已显示')
  })

  it('失传世代暗色、当前世代高亮', () => {
    const w = mountThreads()
    const nodes = w.findAll('.lt-node')
    expect(nodes[0].classes()).toContain('faded')
    expect(nodes[1].classes()).toContain('current')
  })

  it('开关：点击收起后光丝节点消失并持久化', async () => {
    const w = mountThreads()
    await w.find('[data-test="lt-toggle"]').trigger('click')
    expect(w.find('[data-test="lt-toggle"]').text()).toContain('已收起')
    expect(w.find('.lt-svg').exists()).toBe(false)
    // saveSchema 防抖异步落盘，内存态 getKV 是即时权威读数（真机探针另验磁盘）
    expect(getKVNow('hf:world_life:legacy_threads_on', true)).toBe(false)
  })

  it('空世代：不渲染 SVG，显示等待提示（不造假数据）', () => {
    const w = mountThreads([])
    expect(w.find('.lt-svg').exists()).toBe(false)
    expect(w.find('.lt-empty').exists()).toBe(true)
  })
})
