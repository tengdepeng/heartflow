// ============================================================
// T5-5 · RecordLinkPicker 共用关联选择器组件测试
// 聚焦组件逻辑：候选过滤（自身/删除/归档）、点选真调 addRecordLink、emit、空态。
// 依赖用 vi.mock 隔离，不触碰真实存储（数据层已有 record-links.test.ts 覆盖）。
// ============================================================
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'

const state = vi.hoisted(() => ({
  journals: [] as Array<{ id: string; title: string }>,
  notes: [] as Array<{ id: string; title: string; content: string; deletedAt?: string; archived?: boolean }>,
  addRecordLink: vi.fn(() => 'rl_test'),
  journalLoad: vi.fn(),
  studyLoad: vi.fn(),
}))

vi.mock('../../modules/anchor/anchor-journal', () => ({
  useAnchorJournal: () => ({ load: state.journalLoad, getAll: () => state.journals }),
}))
vi.mock('../../modules/study', () => ({
  useStudy: () => ({ load: state.studyLoad, notes: { value: state.notes } }),
}))
vi.mock('../../modules/anchor/record-links', () => ({
  addRecordLink: state.addRecordLink,
}))

import RecordLinkPicker from '../RecordLinkPicker.vue'

function reset() {
  state.journals = []
  state.notes = []
  state.addRecordLink.mockClear()
  state.journalLoad.mockClear()
  state.studyLoad.mockClear()
}

describe('T5-5 · RecordLinkPicker 候选与交互', () => {
  beforeEach(reset)

  it('挂载即刷新手札与笔记（onMounted load）', () => {
    mount(RecordLinkPicker, { props: { from: { kind: 'photo', id: 'p1' } } })
    expect(state.journalLoad).toHaveBeenCalledTimes(1)
    expect(state.studyLoad).toHaveBeenCalledTimes(1)
  })

  it('候选列出全部手札 + 未删除未归档笔记，data-test 锚点正确', () => {
    state.journals = [{ id: 'j1', title: '手札一' }, { id: 'j2', title: '' }]
    state.notes = [
      { id: 'n1', title: '笔记一', content: '' },
      { id: 'n2', title: '', content: '无标题内容' },
      { id: 'n3', title: '已删', content: '', deletedAt: '2026-01-01' },
      { id: 'n4', title: '已归档', content: '', archived: true },
    ]
    const w = mount(RecordLinkPicker, { props: { from: { kind: 'photo', id: 'p1' } } })
    expect(w.find('[data-test="rlp-option-journal-j1"]').exists()).toBe(true)
    expect(w.find('[data-test="rlp-option-journal-j2"]').text()).toContain('无标题手札')
    expect(w.find('[data-test="rlp-option-note-n1"]').exists()).toBe(true)
    expect(w.find('[data-test="rlp-option-note-n2"]').exists()).toBe(true)
    expect(w.find('[data-test="rlp-option-note-n3"]').exists()).toBe(false)
    expect(w.find('[data-test="rlp-option-note-n4"]').exists()).toBe(false)
    expect(w.text()).toContain('无标题内容'.slice(0, 5))
  })

  it('过滤自身：from 指向的手札/笔记不出现在候选', () => {
    state.journals = [{ id: 'j1', title: '手札一' }, { id: 'j2', title: '手札二' }]
    state.notes = [{ id: 'n1', title: '笔记一', content: '' }]
    const w = mount(RecordLinkPicker, { props: { from: { kind: 'journal', id: 'j1' } } })
    expect(w.find('[data-test="rlp-option-journal-j1"]').exists()).toBe(false)
    expect(w.find('[data-test="rlp-option-journal-j2"]').exists()).toBe(true)
    expect(w.find('[data-test="rlp-option-note-n1"]').exists()).toBe(true)

    const w2 = mount(RecordLinkPicker, { props: { from: { kind: 'note', id: 'n1' } } })
    expect(w2.find('[data-test="rlp-option-note-n1"]').exists()).toBe(false)
    expect(w2.find('[data-test="rlp-option-journal-j1"]').exists()).toBe(true)
  })

  it('点选候选：真调 addRecordLink(from,target) 并 emit linked + close', async () => {
    state.journals = [{ id: 'j1', title: '手札一' }]
    const from = { kind: 'photo' as const, id: '2026-01-01#abc' }
    const w = mount(RecordLinkPicker, { props: { from } })
    await w.find('[data-test="rlp-option-journal-j1"]').trigger('click')

    expect(state.addRecordLink).toHaveBeenCalledTimes(1)
    expect(state.addRecordLink).toHaveBeenCalledWith(from, { kind: 'journal', id: 'j1' })
    expect(w.emitted('linked')).toHaveLength(1)
    expect(w.emitted('close')).toHaveLength(1)
  })

  it('关闭按钮 emit close，且不产生关联', async () => {
    state.journals = [{ id: 'j1', title: '手札一' }]
    const w = mount(RecordLinkPicker, { props: { from: { kind: 'photo', id: 'p1' } } })
    await w.find('[data-test="rlp-close"]').trigger('click')
    expect(w.emitted('close')).toHaveLength(1)
    expect(state.addRecordLink).not.toHaveBeenCalled()
  })

  it('空态：无可关联记录时显示中性提示', () => {
    const w = mount(RecordLinkPicker, { props: { from: { kind: 'photo', id: 'p1' } } })
    expect(w.find('[data-test="rlp-root"]').exists()).toBe(true)
    expect(w.text()).toContain('还没有可关联的手札或笔记')
  })
})
