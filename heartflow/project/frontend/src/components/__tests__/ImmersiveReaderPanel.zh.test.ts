// 简繁显示转换 UI 闭环测试（P1-①）：按钮循环 → 正文转换 → 原文不变（可逆）
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'

const store: Record<string, unknown> = {}
vi.mock('../../engine/storage', () => ({
  storage: {
    getKV: (key: string, fallback: unknown) => (key in store ? store[key] : fallback),
    setKV: (key: string, value: unknown) => { store[key] = value },
  },
}))

async function getWrapper(paragraphs: string[]) {
  const { default: ImmersiveReaderPanel } = await import('../ImmersiveReaderPanel.vue')
  return mount(ImmersiveReaderPanel, { props: { paragraphs, title: '简繁测试书' } })
}

function bodyText(w: ReturnType<typeof mount>): string {
  return w.findAll('.ird-paragraph').map(p => p.text()).join('\n')
}

describe('ImmersiveReaderPanel 简繁显示', () => {
  beforeEach(() => {
    vi.resetModules()
    for (const k of Object.keys(store)) delete store[k]
  })

  it('默认原文显示，按钮初始为「繁」', async () => {
    const w = await getWrapper(['发现新大陆', '头发花白'])
    expect(bodyText(w)).toContain('发现新大陆')
    expect(w.find('[data-test="zh-variant-btn"]').text()).toBe('繁')
  })

  it('点「繁」→ 正文转繁体且按钮变「简」', async () => {
    const w = await getWrapper(['发现新大陆', '头发花白'])
    await w.find('[data-test="zh-variant-btn"]').trigger('click')
    await w.vm.$nextTick()
    expect(bodyText(w)).toContain('發現新大陸')
    expect(bodyText(w)).toContain('頭髮花白')
    expect(w.find('[data-test="zh-variant-btn"]').text()).toBe('简')
  })

  it('繁→简→原 循环，回原文逐字一致（可逆）', async () => {
    const w = await getWrapper(['发现新大陆'])
    const btn = w.find('[data-test="zh-variant-btn"]')
    await btn.trigger('click'); await w.vm.$nextTick() // →繁
    expect(bodyText(w)).toBe('發現新大陸')
    await btn.trigger('click'); await w.vm.$nextTick() // →简
    expect(bodyText(w)).toBe('发现新大陆')
    expect(btn.text()).toBe('原')
    await btn.trigger('click'); await w.vm.$nextTick() // →原
    expect(bodyText(w)).toBe('发现新大陆')
    expect(btn.text()).toBe('繁')
  })

  it('切换写入 prefs 持久化', async () => {
    const w = await getWrapper(['春天来了'])
    await w.find('[data-test="zh-variant-btn"]').trigger('click')
    await w.vm.$nextTick()
    expect(store['hf:reading:reader_prefs']).toMatchObject({ zhVariant: 'traditional' })
  })
})
