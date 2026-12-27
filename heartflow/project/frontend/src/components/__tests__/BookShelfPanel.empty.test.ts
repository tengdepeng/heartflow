import { describe, expect, it, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import BookShelfPanel from '../BookShelfPanel.vue'
import { useReadingBridge } from '../../modules/reading/reading-bridge'
import { useShelfOrganizer } from '../../modules/reading/shelf-organizer'

describe('BookShelfPanel 空态引导与继续阅读', () => {
  let bridge: ReturnType<typeof useReadingBridge>

  beforeEach(() => {
    bridge = useReadingBridge()
    bridge.books.value = []
    bridge.sessions.value = []
    useShelfOrganizer().reset()
  })

  it('首次空态：一句教学 + 导入主按钮 + 合并次入口', () => {
    const w = mount(BookShelfPanel)
    const empty = w.find('[data-test="shelf-empty"]')
    expect(empty.exists()).toBe(true)
    expect(empty.text()).toContain('这里放你正在读和想读的书')
    expect(w.find('[data-test="shelf-empty-import"]').exists()).toBe(true)
    expect(empty.text()).toContain('分章合并')
    expect(w.find('[data-test="continue-reading"]').exists()).toBe(false)
  })

  it('筛选无结果空态：书存在但被私密隐藏 → 提示切标签，不显示首次导入按钮', async () => {
    bridge.books.value = [{
      id: 'b1', title: '私密书', author: '', totalPages: 100, currentPage: 0,
      status: 'want_to_read', tags: [], quotes: [], totalReadingTime: 0,
    }]
    useShelfOrganizer().togglePrivate('b1') // 默认 showPrivate=false → 被隐藏
    const w = mount(BookShelfPanel)
    await w.vm.$nextTick()
    const empty = w.find('[data-test="shelf-empty"]')
    expect(empty.exists()).toBe(true)
    expect(empty.text()).toContain('没有符合条件的书')
    expect(empty.text()).toContain('显示私密')
    expect(w.find('[data-test="shelf-empty-import"]').exists()).toBe(false)
  })

  it('在读的书 → 顶部出现继续阅读，点按抛出 open-reading', async () => {
    bridge.books.value = [{
      id: 'b2', title: '在读的书', author: '', totalPages: 100, currentPage: 30,
      lastPosition: 5, status: 'reading', tags: [], quotes: [], totalReadingTime: 10,
    }]
    const w = mount(BookShelfPanel)
    await w.vm.$nextTick()
    const cont = w.find('[data-test="continue-reading"]')
    expect(cont.exists()).toBe(true)
    expect(cont.text()).toContain('在读的书')
    // 进度口径与阅读器续读同源：lastPosition（段落/续读位置）优先于遗留 currentPage，5 / 100 = 5%
    expect(cont.text()).toContain('5%')
    await w.find('[data-test="continue-reading-go"]').trigger('click')
    expect(w.emitted('open-reading')).toEqual([['b2']])
  })
})
