// ============================================================
// 濒危仪式岁环组件测试
// 默认开 / 暗点渲染 / 岁时未定区 / 可关持久化 / 空态不造假 / 只读不回写
// ============================================================
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'
import type { FolkloreEntry } from '../../modules/traditions'

function entry(id: string, name: string, extra: Partial<FolkloreEntry> = {}): FolkloreEntry {
  return {
    id, name, category: 'custom', region: '', description: '',
    steps: [], materials: [], meanings: [], tags: [], endangered: true,
    source: 'personal', mediaUrls: [], recordedAt: '2026-01-01T00:00:00Z', practiceCount: 0,
    ...extra,
  }
}

function installStorage(entries: FolkloreEntry[], kv: Record<string, any> = {}) {
  const s = createMockStorage()
  s.setItem('heartflow:storage', JSON.stringify({
    version: 10,
    kvStore: { 'hf:folklore_entries': entries, ...kv },
    sessions: [], crystals: [],
  }))
  ;(globalThis as any).localStorage = s
  invalidateCache()
}

let RingMod: any
let getKVNow: (k: string, d: any) => any
beforeEach(() => { vi.resetModules() })

async function load(entries: FolkloreEntry[], kv: Record<string, any> = {}) {
  installStorage(entries, kv)
  getKVNow = (await import('../../engine/storage/kv')).getKV
  // 动态 import 触发模块级 entries = loadEntries() 读到刚注入的数据
  RingMod = await import('../EndangeredRing.vue')
  return mount(RingMod.default)
}

describe('EndangeredRing 濒危仪式岁环', () => {
  it('默认开：按真实节日渲染暗点，aria-label 含项数', async () => {
    const w = await load([
      entry('a', '端午龙舟', { description: '五月初五' }),
      entry('b', '中秋赏月', { tags: ['团圆'] }),
    ])
    expect(w.find('[data-test="endangered-ring"]').exists()).toBe(true)
    expect(w.findAll('.er-dot').length).toBe(2)
    expect(w.find('svg').attributes('aria-label')).toContain('2 项')
    expect(w.find('[data-test="er-toggle"]').text()).toContain('已显示')
  })

  it('匹配不到节日的条目进「岁时未定」区，不造暗点', async () => {
    const w = await load([entry('a', '祖母针法', { description: '家族女红' })])
    expect(w.findAll('.er-dot').length).toBe(0)
    expect(w.find('[data-test="er-undated"]').exists()).toBe(true)
    expect(w.find('[data-test="er-undated"]').text()).toContain('祖母针法')
  })

  it('暗点 title 含仪式名/农历月/真实节日依据（可追溯）', async () => {
    const w = await load([entry('a', '端午龙舟', {})])
    const title = w.find('.er-dot title').text()
    expect(title).toContain('端午龙舟')
    expect(title).toContain('五月')
    expect(title).toContain('端午')
  })

  it('开关：点击收起后岁环消失并持久化 KV', async () => {
    const w = await load([entry('a', '端午', {})])
    await w.find('[data-test="er-toggle"]').trigger('click')
    expect(w.find('[data-test="er-toggle"]').text()).toContain('已收起')
    expect(w.find('.er-svg').exists()).toBe(false)
    expect(getKVNow('hf:seasonal:endangered-ring-on', true)).toBe(false)
  })

  it('默认关：KV=false 时初始即收起', async () => {
    const w = await load([entry('a', '端午', {})], { 'hf:seasonal:endangered-ring-on': false })
    expect(w.find('.er-svg').exists()).toBe(false)
    expect(w.find('.er-off').exists()).toBe(true)
  })

  it('空濒危条目：不渲染 SVG，显示等待提示（不造假数据）', async () => {
    const w = await load([entry('a', '端午', { endangered: false })])
    expect(w.findAll('.er-dot').length).toBe(0)
    expect(w.find('.er-empty').exists()).toBe(true)
  })
})
