import { describe, expect, it, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'

const { addRitualMock, bookmarksMock, loadBookmarksMock } = vi.hoisted(() => {
  type TTestBookmark = {
    bookmark_id: string
    url: string
    title: string
    description: string
    folder: string
    folder_color: string
    favicon: string
    tags: string[]
    created_at: string
    last_visited_at: string
    visit_count: number
    related_room_ids: string[]
    related_note_ids: string[]
    note: string
    status: 'active' | 'archived'
    content_type?: string
  }
  return {
    addRitualMock: vi.fn(
      (title: string, desc: string, icon: string, steps: string[], minutes: number, when: string) => {
        void title; void desc; void icon; void steps; void minutes; void when
        return { id: 'r1' }
      },
    ),
    bookmarksMock: { value: [] as TTestBookmark[] },
    loadBookmarksMock: vi.fn(),
  }
})

vi.mock('../../modules/discipline/workshop', () => ({
  useDisciplineWorkshop: () => ({ addRitual: addRitualMock }),
}))
vi.mock('../../modules/bookmarks/bookmarks', () => ({
  useBookmarks: () => ({ bookmarks: bookmarksMock, load: loadBookmarksMock }),
}))

import PracticeSeedPanel from '../PracticeSeedPanel.vue'
import { useReadingHall } from '../../modules/reading/hall'
import { useBookmarks } from '../../modules/bookmarks/bookmarks'

describe('PracticeSeedPanel 读后成习', () => {
  beforeEach(() => {
    addRitualMock.mockClear()
    loadBookmarksMock.mockClear()
    const hall = useReadingHall()
    hall.books.value = []
    const bm = useBookmarks()
    bm.bookmarks.value = []
  })

  it('挂载时主动读取书签单例，未访问书签页也能拿到收藏视频', () => {
    mount(PracticeSeedPanel)
    expect(loadBookmarksMock).toHaveBeenCalledTimes(1)
  })

  it('无命中内容时不渲染（零行为变化）', () => {
    useReadingHall().addBook('三体', '刘慈欣', 300, [])
    const w = mount(PracticeSeedPanel)
    expect(w.find('[data-test="practice-seed"]').exists()).toBe(false)
  })

  it('书 + 站桩视频命中：展示幕僚对话、来源、三阶段与 DEFER 提示', () => {
    useReadingHall().addBook('八段锦养生', '佚名', 200, ['养生'])
    useBookmarks().bookmarks.value = [{
      bookmark_id: 'v1', url: '', title: '站桩教学', description: '', folder: '', folder_color: '',
      favicon: '', tags: [], created_at: '2026-12-15T20:00:00', last_visited_at: '', visit_count: 0,
      related_room_ids: [], related_note_ids: [], note: '', status: 'active', content_type: 'video',
    }]
    const w = mount(PracticeSeedPanel)
    expect(w.find('[data-test="practice-seed"]').exists()).toBe(true)
    expect(w.find('[data-test="psp-topic"]').text()).toContain('八段锦')
    const nudge = w.find('[data-test="psp-nudge"]').text()
    expect(nudge).toContain('站桩教学')
    expect(nudge).toContain('通用安全提示')
    expect(nudge).toContain('没逐条核实')
    expect(w.find('[data-test="psp-books"]').text()).toContain('八段锦养生')
    expect(w.find('[data-test="psp-videos"]').text()).toContain('站桩教学')
    expect(w.findAll('.psp-step')).toHaveLength(3)
    const deferred = w.find('[data-test="psp-deferred"]')
    expect(deferred.text()).toContain('未逐条核实')
    expect(deferred.text()).toContain('来源：')
    expect(deferred.findAll('a').length).toBeGreaterThan(0)
    expect(deferred.find('a').attributes('href')).toContain('https://')
    expect(deferred.find('a').attributes('target')).toBe('_blank')
    expect(w.text()).toContain('非个体医嘱')
  })

  it('一键排成日常仪式：复用 workshop.addRitual，不新增存储键', async () => {
    useReadingHall().addBook('八段锦', '佚名', 200, [])
    const w = mount(PracticeSeedPanel)
    const cta = w.find('[data-test="psp-create-ritual"]')
    expect(cta.attributes('disabled')).toBeUndefined()
    await cta.trigger('click')
    expect(addRitualMock).toHaveBeenCalledTimes(1)
    const args = addRitualMock.mock.calls[0]
    expect(args[0]).toContain('八段锦')
    expect(args[3]).toHaveLength(3) // 三阶段步骤
    expect(w.find('[data-test="psp-create-ritual"]').attributes('disabled')).toBeDefined()
  })

  it('重复点击不会创建第二条仪式', async () => {
    useReadingHall().addBook('八段锦', '佚名', 200, [])
    const w = mount(PracticeSeedPanel)
    await w.find('[data-test="psp-create-ritual"]').trigger('click')
    await w.find('[data-test="psp-create-ritual"]').trigger('click')
    expect(addRitualMock).toHaveBeenCalledTimes(1)
  })
})
