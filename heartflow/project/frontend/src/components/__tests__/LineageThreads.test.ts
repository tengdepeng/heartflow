// ============================================================
// 师徒光丝组件测试
// 默认开 / 节点+光丝渲染 / 濒危暗色虚线 / 可关持久化 / 空态不造假
// ============================================================
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'
import type { FolkloreEntry } from '../../modules/traditions'

const ENTRIES: FolkloreEntry[] = [
  {
    id: 'e1', name: '苏绣', category: 'handicraft', region: '江南', description: '',
    steps: [], materials: [], meanings: [], tags: [], endangered: false,
    source: 'personal', mediaUrls: [], recordedAt: '2026-01-01T00:00:00Z', practiceCount: 0,
    lineage: [
      { id: 'l1', fromName: '张师傅', toName: '李徒弟', recordedAt: 'x' },
      { id: 'l2', fromName: '李徒弟', toName: '王小徒', recordedAt: 'x' },
    ],
  },
]

function installStorage(kv: Record<string, any> = {}) {
  const s = createMockStorage()
  s.setItem('heartflow:storage', JSON.stringify({ version: 10, kvStore: kv, sessions: [], crystals: [] }))
  ;(globalThis as any).localStorage = s
  invalidateCache()
}

let LineageThreadsMod: any
let getKVNow: (k: string, d: any) => any
beforeEach(async () => {
  vi.resetModules()
  installStorage()
  getKVNow = (await import('../../engine/storage/kv')).getKV
  LineageThreadsMod = await import('../LineageThreads.vue')
})

function mountThreads(entries = ENTRIES) {
  return mount(LineageThreadsMod.default, { props: { entries } })
}

describe('LineageThreads 师徒光丝', () => {
  it('默认开：渲染传承人节点与师徒光丝', () => {
    const w = mountThreads()
    expect(w.find('[data-test="lineage-threads"]').exists()).toBe(true)
    expect(w.findAll('.lt2-node').length).toBe(3)
    expect(w.findAll('.lt2-path').length).toBe(2)
    expect(w.find('[data-test="lt2-toggle"]').text()).toContain('已显示')
  })

  it('aria-label 含真实人数与光丝数', () => {
    const w = mountThreads()
    expect(w.find('svg').attributes('aria-label')).toContain('3 位传承人')
    expect(w.find('svg').attributes('aria-label')).toContain('2 条师徒光丝')
  })

  it('濒危根系的节点暗色、光丝虚线', () => {
    const w = mountThreads([{ ...ENTRIES[0], endangered: true }])
    expect(w.findAll('.lt2-node.faded').length).toBe(3)
    expect(w.findAll('.lt2-path[stroke-dasharray="4 4"]').length).toBe(2)
  })

  it('开关：点击收起后光丝消失并持久化', async () => {
    const w = mountThreads()
    await w.find('[data-test="lt2-toggle"]').trigger('click')
    expect(w.find('[data-test="lt2-toggle"]').text()).toContain('已收起')
    expect(w.find('.lt2-svg').exists()).toBe(false)
    expect(getKVNow('hf:traditions:lineage_threads_on', true)).toBe(false)
  })

  it('空条目：不渲染 SVG，显示等待提示（不造假数据）', () => {
    const w = mountThreads([])
    expect(w.find('.lt2-svg').exists()).toBe(false)
    expect(w.find('.lt2-empty').exists()).toBe(true)
  })
})
