import { describe, expect, it, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import BookShelfPanel from '../BookShelfPanel.vue'
import { useReadingBridge } from '../../modules/reading/reading-bridge'
import { useShelfOrganizer } from '../../modules/reading/shelf-organizer'

// mock 合并解析：让测试聚焦在 UI 交互（预览→调序→命名→入库），
// parseBookFile 的真实解析由 book-import.test.ts / book-merge.test.ts 覆盖。
const mockParseParts = vi.fn()
vi.mock('../../modules/reading/book-merge', async () => {
  const actual = await vi.importActual<typeof import('../../modules/reading/book-merge')>(
    '../../modules/reading/book-merge',
  )
  return { ...actual, parseMergeParts: (...args: unknown[]) => mockParseParts(...args) }
})

describe('BookShelfPanel 合并分章导入', () => {
  let bridge: ReturnType<typeof useReadingBridge>

  beforeEach(() => {
    bridge = useReadingBridge()
    bridge.books.value = []
    useShelfOrganizer().reset()
    mockParseParts.mockReset()
    mockParseParts.mockResolvedValue({
      parts: [
        { name: '001.txt', text: '第一章内容' },
        { name: '002.txt', text: '第二章内容' },
      ],
      errors: [],
    })
  })

  it('打开合并面板 → 选文件 → 预览按自然序列出 → 命名 → 合并入一本书', async () => {
    const w = mount(BookShelfPanel)
    await w.find('[data-test="merge-import-open"]').trigger('click')
    expect(w.find('[data-test="merge-import-panel"]').exists()).toBe(true)

    const mergeInput = w.find('input[multiple]')
    Object.defineProperty(mergeInput.element, 'files', {
      value: [{ name: '002.txt' }, { name: '001.txt' }],
      configurable: true,
    })
    await mergeInput.trigger('change')
    await new Promise((r) => setTimeout(r, 0))
    await w.vm.$nextTick()

    const names = w.findAll('.bsf-merge-name').map((n) => n.text())
    expect(names).toEqual(['001.txt', '002.txt'])

    await w.find('input[aria-label="合成书名"]').setValue('测试小说')
    await w.find('[data-test="merge-import-confirm"]').trigger('click')
    await w.vm.$nextTick()

    expect(bridge.books.value).toHaveLength(1)
    expect(bridge.books.value[0].title).toBe('测试小说')
    expect(w.text()).toContain('测试小说')
  })

  it('可上移调整章序，移除分章后数量更新', async () => {
    const w = mount(BookShelfPanel)
    await w.find('[data-test="merge-import-open"]').trigger('click')
    const mergeInput = w.find('input[multiple]')
    Object.defineProperty(mergeInput.element, 'files', {
      value: [{ name: '001.txt' }, { name: '002.txt' }],
      configurable: true,
    })
    await mergeInput.trigger('change')
    await new Promise((r) => setTimeout(r, 0))
    await w.vm.$nextTick()

    const items = () => w.findAll('.bsf-merge-name').map((n) => n.text())
    expect(items()).toEqual(['001.txt', '002.txt'])
    await w.findAll('.bsf-merge-mv')[1].trigger('click') // 第二章上移
    await w.vm.$nextTick()
    expect(items()).toEqual(['002.txt', '001.txt'])

    await w.findAll('.bsf-merge-mv')[2].trigger('click') // 移除第一项
    await w.vm.$nextTick()
    expect(items()).toEqual(['001.txt'])
    expect(w.text()).toContain('共 1 章')
  })
})
