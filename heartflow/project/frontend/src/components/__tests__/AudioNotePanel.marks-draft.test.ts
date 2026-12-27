// 录音文字打点 → 笔记草稿 组件测试（第三轮 K28）
import { describe, expect, it, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import AudioNotePanel from '../AudioNotePanel.vue'

const { createNote, openEdit, noteWithText, noteWithoutText } = vi.hoisted(() => ({
  createNote: vi.fn((title: string, content: string, tags: string[]) => ({
    id: 'note-1', title, content, tags, createdAt: '2026-12-28T00:00:00.000Z',
  })),
  openEdit: vi.fn(),
  noteWithText: {
    id: 'an1', title: '晨会', createdAt: Date.now(), updatedAt: Date.now(),
    sizeBytes: 1024, mimeType: 'audio/webm',
    marks: [{ tMs: 0, label: '开场' }, { tMs: 5000, label: '' }, { tMs: 9000, label: '待办：回信' }],
  },
  noteWithoutText: {
    id: 'an2', title: '空白录音', createdAt: Date.now(), updatedAt: Date.now(),
    sizeBytes: 1024, mimeType: 'audio/webm',
    marks: [{ tMs: 0, label: '' }],
  },
}))

vi.mock('../../modules/audio-note', () => ({
  useLocalRecorder: () => ({
    status: { value: 'idle' }, elapsedMs: { value: 0 }, marks: { value: [] },
    supported: { value: true }, error: { value: '' },
    start: vi.fn(), stop: vi.fn(), mark: vi.fn(),
    pause: vi.fn(), resume: vi.fn(), cancel: vi.fn(),
  }),
  listNotes: vi.fn(() => [noteWithText, noteWithoutText]),
  saveNote: vi.fn(), deleteNote: vi.fn(), renameNote: vi.fn(),
  removeMark: vi.fn(), getNoteUrl: vi.fn(),
  formatDuration: (ms: number) => `${Math.floor(ms / 1000)}:${String(Math.floor((ms % 1000) / 100)).padStart(2, '0')}`,
  formatBytes: (n: number) => `${n} B`,
  activeMarkIndex: vi.fn(() => -1),
  markDisplayText: (m: { tMs: number; label?: string }) => `${Math.floor(m.tMs / 1000)}:${String(Math.floor((m.tMs % 1000) / 100)).padStart(2, '0')} · ${m.label || ''}`,
  buildDraftFromMarks: (marks: { tMs: number; label?: string }[], opts?: { title?: string }) => {
    const withText = marks.filter(m => (m.label || '').trim())
    if (!withText.length) return null
    return {
      title: opts?.title ?? '录音打点草稿',
      content: withText.map(m => `- ${m.tMs} · ${m.label}`).join('\n'),
      tags: ['录音打点'], markCount: withText.length,
    }
  },
}))
vi.mock('../../modules/note', () => ({ getNoteStore: () => ({ create: createNote }) }))
vi.mock('../../modules/note/useNoteEditor', () => ({ useNoteEditor: () => ({ openEdit }) }))
vi.mock('../../modules/constitution/panel-gate', () => ({
  usePanelGate: () => ({ blocked: () => false, guaranteeOf: () => '本地私有' }),
}))

describe('AudioNotePanel 打点转草稿', () => {
  beforeEach(() => {
    createNote.mockClear()
    openEdit.mockClear()
  })

  it('仅有文字打点的录音显示按钮，点击后生成草稿并打开编辑器', async () => {
    const w = mount(AudioNotePanel)
    expect(w.find('[data-test="anp-marks-to-draft-an1"]').exists()).toBe(true)
    expect(w.find('[data-test="anp-marks-to-draft-an2"]').exists()).toBe(false)

    await w.find('[data-test="anp-marks-to-draft-an1"]').trigger('click')
    expect(createNote).toHaveBeenCalledTimes(1)
    expect(createNote.mock.calls[0][0]).toBe('录音打点草稿 · 晨会')
    expect(createNote.mock.calls[0][2]).toEqual(['录音打点'])
    expect(openEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 'note-1' }))
    expect(w.text()).toContain('已沉淀 2 条文字打点')
  })
})
