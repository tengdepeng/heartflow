import { describe, expect, it } from 'vitest'
import {
  TAP_FEEDBACK_ARIA,
  TAP_FEEDBACK_HINT,
  TAP_LINES,
  isNonCoerciveTapCopy,
  pickTapLine,
  resolveTapMood,
  tapReactionClass,
} from '../tap-feedback'

const MOODS = ['gentle', 'clingy', 'lively', 'cool', 'snarky', 'sleepy'] as const

describe('幕僚轻点反馈 · 市面深调落地', () => {
  it('六档气质各三句，且不含依恋/愧疚/游戏化话术', () => {
    for (const mood of MOODS) {
      const lines = TAP_LINES[mood]
      expect(lines.length).toBeGreaterThanOrEqual(3)
      for (const line of lines) expect(isNonCoerciveTapCopy(line)).toBe(true)
    }
  })

  it('连点顺序轮换并在一轮后回到第一句', () => {
    const first = TAP_LINES.gentle[0]
    expect(pickTapLine('gentle', 0)).toBe(first)
    expect(pickTapLine('gentle', 1)).not.toBe(first)
    expect(pickTapLine('gentle', TAP_LINES.gentle.length)).toBe(first)
    expect(pickTapLine('gentle', -1)).toBe(TAP_LINES.gentle[TAP_LINES.gentle.length - 1])
  })

  it('用户气质优先于时段，未设置按晨昼/黄昏/夜间回落', () => {
    expect(resolveTapMood('snarky', 'orb-night')).toBe('snarky')
    expect(resolveTapMood(undefined, 'orb-night')).toBe('sleepy')
    expect(resolveTapMood(undefined, 'orb-dusk')).toBe('lively')
    expect(resolveTapMood(undefined, 'orb-day')).toBe('gentle')
  })

  it('一次性动作类与可访问性提示稳定', () => {
    expect(tapReactionClass('lively')).toBe('ms-tap-react ms-tap-react--lively')
    expect(TAP_FEEDBACK_HINT).toContain('轻点回应')
    expect(TAP_FEEDBACK_HINT).toContain('按住拖动')
    expect(TAP_FEEDBACK_ARIA).toContain('再点收起')
  })
})
