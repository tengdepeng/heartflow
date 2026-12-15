// ============================================================
// 房间日记共享入口 · RoomDiaryEntry 单测（T2）
// 三页签渲染 / study 隐藏笔记 / 照片 intent + 跳转 /
// 手札保存携带 roomId / 笔记入口传递 activeRoomId
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import { useRoomDiaryDailyPrompt } from '../../../modules/anchor/anchor-feature-flags'
import { dailyPromptFor } from '../../../modules/anchor/anchor-journal-templates'
import { getLocalDateKey } from '../../../utils/time'

// ---- hoisted mocks（vi.mock 工厂内可用）----
const { mockPush, mockRequestPhotoCapture, mockCreate, mockGetByRoom, mockRoomNotesToday } = vi.hoisted(() => ({
  mockPush: vi.fn(),
  mockRequestPhotoCapture: vi.fn(),
  mockCreate: vi.fn((_params: unknown) => ({ id: 'j1' })),
  mockGetByRoom: vi.fn((_roomId: string) => [] as unknown[]),
  mockRoomNotesToday: vi.fn((_roomId: string) => 0),
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/', fullPath: '/', query: {}, params: {}, hash: '', name: undefined, matched: [], meta: {} }),
  useRouter: () => ({ push: mockPush }),
}))

vi.mock('../../../modules/anchor/photo-diary-bridge', () => ({
  requestPhotoCapture: mockRequestPhotoCapture,
}))

vi.mock('../../../modules/anchor/anchor-journal', () => ({
  JOURNAL_TYPE_LABELS: { diary: '日记', review: '复盘', insight: '洞见', gratitude: '感恩' },
  useAnchorJournal: () => ({ create: mockCreate, getByRoom: mockGetByRoom }),
}))

vi.mock('../../../modules/home/useRoomActivity', () => ({
  useRoomActivity: () => ({ roomNotesToday: mockRoomNotesToday }),
}))

vi.mock('../../NaturalLanguageCreate.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    default: defineComponent({
      name: 'NaturalLanguageCreate',
      props: {
        compact: { type: Boolean, default: false },
        activeRoomId: { type: String, default: '' },
      },
      emits: ['created'],
      setup() {
        return () => h('div', { class: 'nl-stub', 'data-test': 'nl-create' })
      },
    }),
  }
})

async function mountEntry(roomId: string): Promise<VueWrapper> {
  const { default: RoomDiaryEntry } = await import('../RoomDiaryEntry.vue')
  return mount(RoomDiaryEntry, { props: { roomId } })
}

beforeEach(() => {
  // T5-3 开关：默认关，逐用例复位避免污染
  useRoomDiaryDailyPrompt().setEnabled(false)
  mockPush.mockClear()
  mockRequestPhotoCapture.mockClear()
  mockCreate.mockClear()
  mockGetByRoom.mockClear()
  mockGetByRoom.mockReturnValue([])
  mockRoomNotesToday.mockClear()
  mockRoomNotesToday.mockReturnValue(0)
})

describe('RoomDiaryEntry · 房间日记三形式入口', () => {
  it('普通房间渲染三页签（照片 / 笔记 / 手札）', async () => {
    const wrapper = await mountEntry('living-room')
    await wrapper.find('[data-test="pd-room-diary-open"]').trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="rd-tab-photo"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="rd-tab-note"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="rd-tab-journal"]').exists()).toBe(true)
  })

  it('默认收起：未点击入口前无页签', async () => {
    const wrapper = await mountEntry('living-room')
    expect(wrapper.find('[data-test="rd-tab-photo"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('记日记')
    expect(wrapper.text()).toContain('今日此房间已记 0 条')
  })

  it('roomId=study 隐藏「笔记」页签，仅显示照片/手札', async () => {
    const wrapper = await mountEntry('study')
    await wrapper.find('[data-test="pd-room-diary-open"]').trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="rd-tab-photo"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="rd-tab-journal"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="rd-tab-note"]').exists()).toBe(false)
  })

  it('点照片：发 requestPhotoCapture 且 router.push({name:anchor})', async () => {
    const wrapper = await mountEntry('bedroom')
    await wrapper.find('[data-test="pd-room-diary-open"]').trigger('click')
    await wrapper.find('[data-test="rd-tab-photo"]').trigger('click')
    await nextTick()

    await wrapper.find('[data-test="rd-photo-capture"]').trigger('click')
    await nextTick()

    expect(mockRequestPhotoCapture).toHaveBeenCalledTimes(1)
    expect(mockPush).toHaveBeenCalledWith({ name: 'anchor' })
  })

  it('手札保存：create 收到 roomId / type / content（anchorId 为空）', async () => {
    const wrapper = await mountEntry('living-room')
    await wrapper.find('[data-test="pd-room-diary-open"]').trigger('click')
    await wrapper.find('[data-test="rd-tab-journal"]').trigger('click')
    await nextTick()

    // 内容为空时禁用保存
    const saveBtn = wrapper.find('[data-test="rd-journal-save"]')
    expect(saveBtn.attributes('disabled')).toBeDefined()

    await wrapper.find('[data-test="rd-journal-content"]').setValue('第一行标题\n正文内容')
    await wrapper.find('[data-test="rd-journal-type"]').setValue('insight')
    await nextTick()
    await wrapper.find('[data-test="rd-journal-save"]').trigger('click')
    await nextTick()

    expect(mockCreate).toHaveBeenCalledTimes(1)
    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({
      anchorId: '',
      roomId: 'living-room',
      type: 'insight',
      title: '第一行标题',
      content: '第一行标题\n正文内容',
    }))
  })

  it('笔记页签：NaturalLanguageCreate 收到 active-room-id=roomId', async () => {
    const wrapper = await mountEntry('kitchen')
    await wrapper.find('[data-test="pd-room-diary-open"]').trigger('click')
    await wrapper.find('[data-test="rd-tab-note"]').trigger('click')
    await nextTick()

    const nl = wrapper.findComponent({ name: 'NaturalLanguageCreate' })
    expect(nl.exists()).toBe(true)
    expect(nl.props('activeRoomId')).toBe('kitchen')
    expect(nl.props('compact')).toBe(true)
  })

  it('T5-2 片段插入：手札文本域追加片段内容', async () => {
    const wrapper = await mountEntry('living-room')
    await wrapper.find('[data-test="pd-room-diary-open"]').trigger('click')
    await wrapper.find('[data-test="rd-tab-journal"]').trigger('click')
    await nextTick()

    const textarea = wrapper.find('[data-test="rd-journal-content"]')
    await textarea.setValue('已有正文')
    await nextTick()

    const snippetBtn = wrapper.findComponent({ name: 'SnippetInsertButton' })
    expect(snippetBtn.exists()).toBe(true)
    snippetBtn.vm.$emit('insert', '\n插入的常用片段')
    await nextTick()

    expect((wrapper.find('[data-test="rd-journal-content"]').element as HTMLTextAreaElement).value)
      .toBe('已有正文\n插入的常用片段')
  })

  it('T5-3 开关关：不渲染每日提示块（默认零行为变化）', async () => {
    const wrapper = await mountEntry('living-room')
    await wrapper.find('[data-test="pd-room-diary-open"]').trigger('click')
    await wrapper.find('[data-test="rd-tab-journal"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-test="rd-daily-prompt"]').exists()).toBe(false)
  })

  it('T5-3 开关开：渲染每日提示且「套用」填入当日模板脚手架', async () => {
    useRoomDiaryDailyPrompt().setEnabled(true)
    const wrapper = await mountEntry('living-room')
    await wrapper.find('[data-test="pd-room-diary-open"]').trigger('click')
    await wrapper.find('[data-test="rd-tab-journal"]').trigger('click')
    await nextTick()

    const prompt = wrapper.find('[data-test="rd-daily-prompt"]')
    expect(prompt.exists()).toBe(true)
    expect(prompt.text()).toContain('今日提示')

    await wrapper.find('[data-test="rd-daily-prompt-apply"]').trigger('click')
    await nextTick()
    const content = (wrapper.find('[data-test="rd-journal-content"]').element as HTMLTextAreaElement).value
    // 与当日模板一致：5 个模板里「自由书写」刻意 scaffold:''，
    // 该日「套用」是 no-op（保持空白），断言「非空」会随日期假失败。
    expect(content).toBe(dailyPromptFor(getLocalDateKey()).scaffold)
  })

  it('今日计数 = 今日笔记 + 今日房间手札', async () => {
    mockRoomNotesToday.mockReturnValue(3)
    mockGetByRoom.mockReturnValue([
      { id: 'j2', createdAt: new Date().toISOString(), roomId: 'balcony' },
      { id: 'j1', createdAt: '2020-01-01T00:00:00.000Z', roomId: 'balcony' },
    ])
    const wrapper = await mountEntry('balcony')
    // 计数在展开按钮上即时呈现（computed 依赖 refreshTick）
    expect(wrapper.text()).toContain('今日此房间已记 4 条')
  })
})
