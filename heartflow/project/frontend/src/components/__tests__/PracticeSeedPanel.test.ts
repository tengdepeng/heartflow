import { describe, expect, it, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'

const { addRitualMock, bookmarksMock, loadBookmarksMock, microMock } = vi.hoisted(() => {
  // 用真正的 Vue ref 包装，保证组件 computed 能响应 mock 的状态变化
  const vue = require('vue') as typeof import('vue')
  const ref = vue.ref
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
  type TTestPlan = {
    topicId: string
    topicLabel: string
    action: { title: string; cue: string; note: string }
    sources: { label: string; url?: string }[]
  }
  type TTestStatus = {
    done: number
    target: number
    remaining: number
    completed: boolean
    weekDays: { key: string; label: string; done: boolean; isToday: boolean; future: boolean }[]
  }
  const plan = ref<TTestPlan | null>(null)
  const status = ref<TTestStatus | null>(null)
  const nudge = ref('')
  return {
    addRitualMock: vi.fn(
      (title: string, desc: string, icon: string, steps: string[], minutes: number, when: string) => {
        void title; void desc; void icon; void steps; void minutes; void when
        return { id: 'r1' }
      },
    ),
    bookmarksMock: { value: [] as TTestBookmark[] },
    loadBookmarksMock: vi.fn(),
    microMock: {
      plan,
      status,
      nudge,
      loadMock: vi.fn(),
      createMock: vi.fn((seed: { topicId: string; topicLabel: string } | null) => {
        if (!seed || seed.topicId !== 'baduanjin') return null
        plan.value = {
          topicId: 'baduanjin',
          topicLabel: seed.topicLabel,
          action: {
            title: '本周找 4 天，把最熟的一式练一遍',
            cue: '练完微微发热、精神舒畅就停，不硬撑。',
            note: '不设固定时长；具体频率按你身体的实际感觉调整。',
          },
          sources: [{ label: '人民日报/人民网', url: 'https://app.people.cn/h5/detail/normal/7049417451357184' }],
        }
        status.value = {
          done: 0, target: 4, remaining: 4, completed: false,
          weekDays: [
            { key: '2026-12-14', label: '一', done: false, isToday: false, future: false },
            { key: '2026-12-15', label: '二', done: false, isToday: false, future: false },
            { key: '2026-12-16', label: '三', done: false, isToday: true, future: false },
            { key: '2026-12-17', label: '四', done: false, isToday: false, future: true },
            { key: '2026-12-18', label: '五', done: false, isToday: false, future: true },
            { key: '2026-12-19', label: '六', done: false, isToday: false, future: true },
            { key: '2026-12-20', label: '日', done: false, isToday: false, future: true },
          ],
        }
        nudge.value = '本周任 4 天就算达成；没做到也算信息，不算失败。'
        return plan.value
      }),
      toggleMock: vi.fn(),
    },
  }
})

vi.mock('../../modules/discipline/workshop', () => ({
  useDisciplineWorkshop: () => ({ addRitual: addRitualMock }),
}))
vi.mock('../../modules/bookmarks/bookmarks', () => ({
  useBookmarks: () => ({ bookmarks: bookmarksMock, load: loadBookmarksMock }),
}))
vi.mock('../../modules/reading/use-micro-plan', () => ({
  useMicroPlan: () => ({
    plan: microMock.plan,
    status: microMock.status,
    nudge: microMock.nudge,
    load: microMock.loadMock,
    create: microMock.createMock,
    toggleToday: microMock.toggleMock,
  }),
}))

import PracticeSeedPanel from '../PracticeSeedPanel.vue'
import { useReadingHall } from '../../modules/reading/hall'
import { useBookmarks } from '../../modules/bookmarks/bookmarks'

describe('PracticeSeedPanel 读后成习 · 八段锦主路径', () => {
  beforeEach(() => {
    addRitualMock.mockClear()
    loadBookmarksMock.mockClear()
    microMock.loadMock.mockClear()
    microMock.createMock.mockClear()
    microMock.toggleMock.mockClear()
    microMock.plan.value = null
    microMock.status.value = null
    microMock.nudge.value = ''
    const hall = useReadingHall()
    hall.books.value = []
    const bm = useBookmarks()
    bm.bookmarks.value = []
  })

  it('挂载时主动读取书签单例与本周计划', () => {
    mount(PracticeSeedPanel)
    expect(loadBookmarksMock).toHaveBeenCalledTimes(1)
    expect(microMock.loadMock).toHaveBeenCalledTimes(1)
  })

  it('无命中内容时不渲染（零行为变化）', () => {
    useReadingHall().addBook('三体', '刘慈欣', 300, [])
    const w = mount(PracticeSeedPanel)
    expect(w.find('[data-test="practice-seed"]').exists()).toBe(false)
  })

  it('八段锦命中：展示动态日期、本周一件事、来源折叠与 DEFER', () => {
    useReadingHall().addBook('八段锦养生', '佚名', 200, ['养生'])
    useBookmarks().bookmarks.value = [{
      bookmark_id: 'v1', url: '', title: '站桩教学', description: '', folder: '', folder_color: '',
      favicon: '', tags: [], created_at: '2026-12-10T20:00:00', last_visited_at: '', visit_count: 0,
      related_room_ids: [], related_note_ids: [], note: '', status: 'active', content_type: 'video',
    }]
    const w = mount(PracticeSeedPanel)
    const nudge = w.find('[data-test="psp-nudge"]').text()
    expect(nudge).toContain('站桩教学')
    expect(nudge).toContain('按主题把书和这条视频放在一起看了')
    expect(nudge).not.toContain('昨天')
    expect(nudge).not.toContain('对了一遍')
    expect(w.find('[data-test="psp-action-title"]').text()).toContain('4 天')
    expect(w.find('[data-test="psp-source-summary"]').text()).toContain('依据：')
    const deferred = w.find('[data-test="psp-deferred"]')
    expect(deferred.text()).toContain('未逐条核实')
    expect(deferred.find('a').attributes('href')).toContain('https://')
    expect(w.text()).toContain('非个体医嘱')
  })

  it('排成本周微计划：只写 micro-plan，不写 workshop，不写死 15 分钟', async () => {
    useReadingHall().addBook('八段锦', '佚名', 200, [])
    const w = mount(PracticeSeedPanel)
    const cta = w.find('[data-test="psp-create-ritual"]')
    expect(cta.text()).toContain('本周微计划')
    await cta.trigger('click')
    expect(microMock.createMock).toHaveBeenCalledTimes(1)
    expect(addRitualMock).not.toHaveBeenCalled()
    expect(w.find('[data-test="psp-week"]').exists()).toBe(true)
    expect(w.find('[data-test="psp-week-done"]').text()).toContain('0 天')
    expect(w.find('[data-test="psp-source-summary"]').text()).toContain('↗')
  })

  it('打卡与软恢复：不清零、不显示完成率', async () => {
    useReadingHall().addBook('八段锦', '佚名', 200, [])
    const w = mount(PracticeSeedPanel)
    await w.find('[data-test="psp-create-ritual"]').trigger('click')
    await w.find('[data-test="psp-toggle-day"]').trigger('click')
    expect(microMock.toggleMock).toHaveBeenCalledTimes(1)
    await w.find('[data-test="psp-soft-skip"]').trigger('click')
    expect(w.find('[data-test="psp-recovery"]').text()).toContain('明天从轻开始')
    expect(w.text()).not.toMatch(/\d+%/)
  })

  it('其它主题保持原仪式路径，minutes 传 0 不再写死 15', async () => {
    useReadingHall().addBook('拉伸入门', '佚名', 200, [])
    const w = mount(PracticeSeedPanel)
    expect(w.find('[data-test="psp-action-title"]').exists()).toBe(false)
    expect(w.findAll('.psp-step')).toHaveLength(3)
    const cta = w.find('[data-test="psp-create-ritual"]')
    expect(cta.text()).toContain('日常仪式')
    await cta.trigger('click')
    expect(addRitualMock).toHaveBeenCalledTimes(1)
    expect(addRitualMock.mock.calls[0][4]).toBe(0)
    expect(microMock.createMock).not.toHaveBeenCalled()
  })
})
