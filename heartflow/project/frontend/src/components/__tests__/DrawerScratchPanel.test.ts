// ============================================================
// 抽屉临时存储空间（T4）· DrawerScratchPanel
// 复用 useClipboard 数据层，不新建存储；验证空态 / 新增排序 / 删除 / 取用。
// ============================================================
import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createMockStorage } from '../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../engine/storage/core'

let writeText: ReturnType<typeof vi.fn>
let flushStorage: () => Promise<void>

async function mountPanel(kvStore: Record<string, any> = {}) {
  vi.resetModules()
  const storageMock = createMockStorage()
  storageMock.setItem('heartflow:storage', JSON.stringify({
    version: 10,
    kvStore,
    sessions: [],
    crystals: [],
  }))
  ;(globalThis as any).localStorage = storageMock
  invalidateCache()
  // useSnippet / copyBack 走系统剪贴板；happy-dom 无 clipboard，显式桩掉
  writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  const mod = await import('../DrawerScratchPanel.vue')
  // 与组件共用同一模块实例的 flush：存储层写入是 300ms 防抖落盘，读盘前须先 flush pending
  const core = await import('../../engine/storage/core')
  flushStorage = core.flushStorage
  const wrapper = mount(mod.default)
  await wrapper.vm.$nextTick()
  return wrapper
}

function makeSnippet(id: string, title: string, content: string, usageCount: number, updatedAt: string) {
  return { id, title, content, createdAt: updatedAt, updatedAt, usageCount }
}

async function readSnippets() {
  await flushStorage()
  const saved = JSON.parse((globalThis as any).localStorage.getItem('heartflow:storage'))
  return (saved.kvStore['hf:output:snippets'] ?? []) as any[]
}

describe('DrawerScratchPanel 抽屉临时存储', () => {
  it('空态渲染：不造假数据，显示中性提示', async () => {
    const wrapper = await mountPanel()
    expect(wrapper.find('[data-test="ds-panel"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="ds-empty"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-test="ds-snippet"]').length).toBe(0)
    expect(wrapper.find('[data-test="ds-pinned"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('还没有常用片段')
  })

  it('新增片段后列表出现，并按 usageCount 降序排列', async () => {
    const wrapper = await mountPanel({
      'hf:output:snippets': [
        makeSnippet('low', '低频', '低频内容', 1, '2026-01-01T00:00:00.000Z'),
        makeSnippet('high', '高频', '高频内容', 5, '2026-01-02T00:00:00.000Z'),
      ],
    })
    expect(wrapper.findAll('[data-test="ds-snippet"]').length).toBe(2)

    const content = '新存内容12345678901234567890'
    await wrapper.find('[data-test="ds-input"]').setValue(content)
    await wrapper.find('[data-test="ds-add"]').trigger('click')
    await wrapper.vm.$nextTick()

    // 新增片段 usageCount=0 ⇒ 排在最后；标题留空时取内容首 20 字
    const titles = wrapper.findAll('[data-test="ds-snippet-title"]').map((n) => n.text())
    expect(titles).toEqual(['高频', '低频', content.slice(0, 20)])
    expect(wrapper.findAll('[data-test="ds-snippet"]').length).toBe(3)
    expect(await readSnippets()).toHaveLength(3)
  })

  it('删除片段后从列表和存储中移除', async () => {
    const wrapper = await mountPanel()
    await wrapper.find('[data-test="ds-input"]').setValue('待删除')
    await wrapper.find('[data-test="ds-add"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('[data-test="ds-snippet"]').length).toBe(1)
    expect(await readSnippets()).toHaveLength(1)

    await wrapper.find('[data-test="ds-remove"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('[data-test="ds-snippet"]').length).toBe(0)
    expect(wrapper.find('[data-test="ds-empty"]').exists()).toBe(true)
    expect(await readSnippets()).toHaveLength(0)
  })

  it('点「用一下」调用 useSnippet：复制到系统剪贴板并累计 usageCount', async () => {
    const wrapper = await mountPanel()
    await wrapper.find('[data-test="ds-input"]').setValue('取用测试内容')
    await wrapper.find('[data-test="ds-add"]').trigger('click')
    await wrapper.vm.$nextTick()

    await wrapper.find('[data-test="ds-use"]').trigger('click')
    await flushPromises()
    await wrapper.vm.$nextTick()

    expect(writeText).toHaveBeenCalledWith('取用测试内容')
    expect((await readSnippets())[0].usageCount).toBe(1)
    expect(wrapper.text()).toContain('复用 1 次')
  })

  it('最近暂存只展示已固定条目，点「复制」写回系统剪贴板', async () => {
    const now = '2026-01-03T00:00:00.000Z'
    const wrapper = await mountPanel({
      'hf:output:clipboard': [
        { id: 'p1', type: 'text', text: '置顶暂存', copiedAt: now, isPinned: true, tags: [] },
        { id: 'p2', type: 'text', text: '普通历史', copiedAt: now, isPinned: false, tags: [] },
      ],
    })
    expect(wrapper.findAll('[data-test="ds-pinned-item"]').length).toBe(1)
    expect(wrapper.text()).toContain('置顶暂存')
    expect(wrapper.text()).not.toContain('普通历史')

    await wrapper.find('[data-test="ds-pinned-use"]').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith('置顶暂存')
  })
})
