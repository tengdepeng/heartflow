// ============================================================
// 阅览殿 · 金句墙 组件测试
// ============================================================
import { describe, expect, it, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import ReadingQuoteWallPanel from '../ReadingQuoteWallPanel.vue'
import { useReading, DRAFTED_EXCERPTS_KEY } from '../../modules/reading'
import type { Excerpt } from '../../modules/reading'
import { removeKV } from '../../engine/storage/kv'

const createNote = vi.fn((title: string, content: string, tags: string[]) => ({
  id: 'draft-1', title, content, tags, createdAt: '2026-09-26T10:00:00.000Z',
}))
const openEdit = vi.fn()
vi.mock('../../modules/note', () => ({ getNoteStore: () => ({ create: createNote }) }))
vi.mock('../../modules/note/useNoteEditor', () => ({ useNoteEditor: () => ({ openEdit }) }))

function makeExcerpt(id: string, text: string, note = '', source = '三体'): Excerpt {
  return { id, source, text, note, createdAt: '2026-09-26T10:00:00.000Z' }
}

describe('ReadingQuoteWallPanel 金句墙', () => {
  beforeEach(() => {
    const reading = useReading()
    reading.excerpts.value = []
    removeKV(DRAFTED_EXCERPTS_KEY)
    createNote.mockClear()
    openEdit.mockClear()
  })

  it('空摘录时显示空状态', () => {
    const w = mount(ReadingQuoteWallPanel)
    expect(w.text()).toContain('金句墙还空着')
    expect(w.findAll('.rqw-card')).toHaveLength(0)
  })

  it('摘录渲染为卡片墙，含金句/批注/来源/时间', () => {
    const reading = useReading()
    reading.excerpts.value = [
      makeExcerpt('e1', '给岁月以文明，而非给文明以岁月。', '宇宙级浪漫', '三体'),
      makeExcerpt('e2', '弱小和无知不是生存的障碍，傲慢才是。'),
    ]
    const w = mount(ReadingQuoteWallPanel)
    expect(w.findAll('.rqw-card')).toHaveLength(2)
    expect(w.find('[data-test="rqw-card-e1"] .rqw-quote').text()).toContain('给岁月以文明')
    expect(w.find('[data-test="rqw-card-e1"] .rqw-note').text()).toContain('宇宙级浪漫')
    expect(w.find('[data-test="rqw-card-e1"] .rqw-source').text()).toContain('三体')
    expect(w.find('[data-test="rqw-card-e1"] .rqw-time').text()).toContain('2026-09-26')
    // 无批注的卡片不渲染批注块
    expect(w.find('[data-test="rqw-card-e2"] .rqw-note').exists()).toBe(false)
  })

  it('删除卡片即时从墙与数据中移除', async () => {
    const reading = useReading()
    reading.excerpts.value = [
      makeExcerpt('e1', '第一句'),
      makeExcerpt('e2', '第二句'),
    ]
    const w = mount(ReadingQuoteWallPanel)
    expect(w.findAll('.rqw-card')).toHaveLength(2)
    await w.find('[data-test="rqw-del-e1"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.findAll('.rqw-card')).toHaveLength(1)
    expect(w.find('[data-test="rqw-card-e1"]').exists()).toBe(false)
    expect(reading.excerpts.value).toHaveLength(1)
    expect(reading.excerpts.value[0].id).toBe('e2')
  })

  it('勾选高亮可转为笔记草稿并打开编辑器，原摘录不变', async () => {
    const reading = useReading()
    reading.excerpts.value = [
      makeExcerpt('e1', '给岁月以文明。', '宇宙级浪漫', '三体'),
      makeExcerpt('e2', '弱小和无知不是障碍。'),
    ]
    const w = mount(ReadingQuoteWallPanel)
    const btn = w.find('[data-test="rqw-to-draft"]')
    expect(btn.attributes('disabled')).toBeDefined()

    await w.find('[data-test="rqw-pick-e1"]').setValue(true)
    expect(btn.attributes('disabled')).toBeUndefined()
    await btn.trigger('click')

    expect(createNote).toHaveBeenCalledTimes(1)
    const [title, content, tags] = createNote.mock.calls[0]
    expect(title).toBe('阅读草稿 · 三体')
    expect(content).toContain('> 给岁月以文明。')
    expect(content).toContain('**想法：** 宇宙级浪漫')
    expect(content).not.toContain('弱小和无知不是障碍')
    expect(tags).toEqual(['阅读摘录'])
    expect(openEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 'draft-1' }))
    expect(w.find('[data-test="rqw-draft-status"]').text()).toContain('已沉淀 1 条')
    expect(reading.excerpts.value).toHaveLength(2)
    expect(btn.attributes('disabled')).toBeDefined()
  })

  it('K27 重复点击不生成重复草稿，已沉淀卡片显示标记', async () => {
    const reading = useReading()
    reading.excerpts.value = [makeExcerpt('e1', '给岁月以文明。'), makeExcerpt('e2', '弱小不是障碍。')]
    const w = mount(ReadingQuoteWallPanel)
    await w.find('[data-test="rqw-pick-e1"]').setValue(true)
    await w.find('[data-test="rqw-to-draft"]').trigger('click')
    expect(createNote).toHaveBeenCalledTimes(1)
    expect(w.find('[data-test="rqw-drafted-e1"]').exists()).toBe(true)
    expect(w.find('[data-test="rqw-drafted-e2"]').exists()).toBe(false)

    await w.find('[data-test="rqw-pick-e1"]').setValue(true)
    await w.find('[data-test="rqw-to-draft"]').trigger('click')
    expect(createNote).toHaveBeenCalledTimes(1)
    expect(w.find('[data-test="rqw-draft-status"]').text()).toContain('已沉淀过')
    expect(reading.excerpts.value).toHaveLength(2)
  })

  it('K26 删除后可一键按原位置撤销，原摘录一字不改', async () => {
    const reading = useReading()
    const a = makeExcerpt('e1', '第一句', '想法', '三体')
    const b = makeExcerpt('e2', '第二句')
    reading.excerpts.value = [a, b]
    const w = mount(ReadingQuoteWallPanel)
    await w.find('[data-test="rqw-del-e1"]').trigger('click')
    await w.vm.$nextTick()
    expect(reading.excerpts.value.map(x => x.id)).toEqual(['e2'])
    expect(w.find('[data-test="rqw-undo-delete"]').exists()).toBe(true)

    await w.find('[data-test="rqw-undo-delete"] button').trigger('click')
    await w.vm.$nextTick()
    expect(reading.excerpts.value).toEqual([a, b])
    expect(w.find('[data-test="rqw-undo-delete"]').exists()).toBe(false)
  })
})
