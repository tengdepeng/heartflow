// ============================================================
// 录音笔记 · 文字打点与回放同步单测（P1-3）
// 覆盖：区间高亮 · 空/旧打点兼容 · 时间轴文本 · 排序
// ============================================================
import { describe, expect, it } from 'vitest'
import {
  activeMarkIndex,
  markDisplayText,
  marksToTimelineText,
  buildDraftFromMarks,
} from '../mark-sync'
import type { AudioMark } from '../types'

const marks: AudioMark[] = [
  { tMs: 0, label: '开头' },
  { tMs: 3200, label: '灵感一闪' },
  { tMs: 12500, label: '' },
]

describe('activeMarkIndex', () => {
  it('按最后一个不超过当前时刻的打点定位', () => {
    expect(activeMarkIndex(marks, -1)).toBe(-1)
    expect(activeMarkIndex(marks, 0)).toBe(0)
    expect(activeMarkIndex(marks, 3199)).toBe(0)
    expect(activeMarkIndex(marks, 3200)).toBe(1)
    expect(activeMarkIndex(marks, 99999)).toBe(2)
  })

  it('无打点或负时刻返回 -1', () => {
    expect(activeMarkIndex([], 1000)).toBe(-1)
    expect(activeMarkIndex(marks, -100)).toBe(-1)
  })
})

describe('markDisplayText / marksToTimelineText', () => {
  it('有文字显示时间+文字，旧打点无文字时仅显示时间', () => {
    expect(markDisplayText(marks[0])).toBe('0:00 · 开头')
    expect(markDisplayText(marks[1])).toBe('0:03 · 灵感一闪')
    expect(markDisplayText(marks[2])).toBe('0:12')
  })

  it('按时间排序输出时间轴文本，不改入参', () => {
    const unsorted = [marks[2], marks[0], marks[1]]
    const snapshot = JSON.stringify(unsorted)
    expect(marksToTimelineText(unsorted)).toBe('- 0:00 · 开头\n- 0:03 · 灵感一闪\n- 0:12')
    expect(JSON.stringify(unsorted)).toBe(snapshot)
    expect(marksToTimelineText([])).toBe('')
  })
})

describe('buildDraftFromMarks（K28）', () => {
  it('只搬运手写文字打点，按时间升序生成可编辑草稿，不改入参', () => {
    const input = [marks[2], marks[0], marks[1]]
    const snapshot = JSON.stringify(input)
    const draft = buildDraftFromMarks(input, { title: '会议打点' })
    expect(draft).not.toBeNull()
    expect(draft!.title).toBe('会议打点')
    expect(draft!.tags).toEqual(['录音打点'])
    expect(draft!.markCount).toBe(2)
    expect(draft!.content).toContain('# 会议打点')
    expect(draft!.content).toContain('- 0:00 · 开头')
    expect(draft!.content).toContain('- 0:03 · 灵感一闪')
    expect(draft!.content).not.toContain('0:12')
    expect(draft!.content).not.toContain('转写')
    expect(JSON.stringify(input)).toBe(snapshot)
  })

  it('无文字打点返回 null；默认标题可用', () => {
    expect(buildDraftFromMarks([])).toBeNull()
    expect(buildDraftFromMarks([marks[2]])).toBeNull()
    expect(buildDraftFromMarks([marks[2], { tMs: 1000, label: '  ' }])).toBeNull()
    expect(buildDraftFromMarks([marks[1]])?.title).toBe('录音打点草稿')
  })
})
