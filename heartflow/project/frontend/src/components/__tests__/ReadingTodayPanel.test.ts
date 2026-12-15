import { describe, expect, it, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import ReadingTodayPanel from '../ReadingTodayPanel.vue'
import { useReadingHall } from '../../modules/reading/hall'

const tabs = [
  { key: 'today', label: '今日' },
  { key: 'book', label: '书卷' },
  { key: 'inbox', label: '待读箱' },
  { key: 'quote', label: '金句' },
]

describe('ReadingTodayPanel 阅读今日台', () => {
  beforeEach(() => {
    const hall = useReadingHall()
    hall.books.value = []
    hall.sessions.value = []
  })

  it('无数据时仍渲染完整一屏骨架与全部入口', () => {
    const w = mount(ReadingTodayPanel, { props: { tabs, active: 'today' } })
    expect(w.text()).toContain('阅读今日台')
    expect(w.text()).toContain('今天读什么、复习什么、又沉淀了什么')
    expect(w.text()).toContain('读完之后，留下了什么')
    expect(w.find('[data-test="rtp-week"]').exists()).toBe(true)
    expect(w.find('[data-test="rtp-deposit"]').exists()).toBe(true)
    expect(w.findAll('.rtp-entry')).toHaveLength(4)
    expect(w.text()).toContain('还没有在读的书')
  })

  it('正在读的书显示进度，点「接着读」向上 emit 书 id', async () => {
    const hall = useReadingHall()
    const created = hall.addBook('三体', '刘慈欣', 300, [])
    hall.updateBookStatus(created.id, 'reading')
    hall.updateBook(created.id, { currentPage: 75 })
    const w = mount(ReadingTodayPanel, { props: { tabs, active: 'today' } })

    const current = w.find('[data-test="rtp-current"]')
    expect(current.text()).toContain('三体')
    expect(current.text()).toContain('25%')
    await w.find('[data-test="rtp-open-book"]').trigger('click')
    expect(w.emitted('open-book')).toEqual([[created.id]])
  })

  it('快捷入口与全部模块入口都 emit goto', async () => {
    const w = mount(ReadingTodayPanel, { props: { tabs, active: 'today' } })
    await w.find('[data-test="rtp-goto-inbox"]').trigger('click')
    await w.find('[data-test="rtp-deposit-quote"]').trigger('click')
    await w.find('[data-test="rtp-entry-book"]').trigger('click')
    expect(w.emitted('goto')).toEqual([['inbox'], ['quote'], ['book']])
  })

  it('active 高亮当前模块', () => {
    const w = mount(ReadingTodayPanel, { props: { tabs, active: 'quote' } })
    expect(w.find('[data-test="rtp-entry-quote"]').classes()).toContain('active')
    expect(w.find('[data-test="rtp-entry-today"]').classes()).not.toContain('active')
  })
})
