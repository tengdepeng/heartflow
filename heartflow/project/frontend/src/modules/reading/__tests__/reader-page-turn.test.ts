import { describe, expect, it } from 'vitest'
import {
  TURN_EFFECTS, TURN_SPEEDS, normalizeTurnEffect, normalizeTurnSpeed,
  turnEffectVars, turnAnimationDisabled, DEFAULT_HARDWARE_KEYS,
  normalizeHardwareKeys, hardwareKeyBindings,
} from '../reader-page-turn'

describe('翻页效果档位', () => {
  it('归一化：合法值保留，非法值回落到现状 slide', () => {
    expect(normalizeTurnEffect('curl')).toBe('curl')
    expect(normalizeTurnEffect('fade')).toBe('fade')
    expect(normalizeTurnEffect('bogus')).toBe('slide')
    expect(normalizeTurnEffect(null)).toBe('slide')
    expect(TURN_EFFECTS.map(e => e.id)).toEqual(['curl', 'slide', 'fade', 'none'])
  })

  it('动画速度档位含 0（交给系统默认），非法回落 220ms', () => {
    expect(TURN_SPEEDS[0]).toBe(0)
    expect(normalizeTurnSpeed(0)).toBe(0)
    expect(normalizeTurnSpeed(520)).toBe(520)
    expect(normalizeTurnSpeed(999)).toBe(220)
    expect(normalizeTurnSpeed('fast')).toBe(220)
  })

  it('样式片段只给 CSS 变量，none 档零变量', () => {
    expect(turnEffectVars('slide', 360)).toEqual({
      '--ird-turn-duration': '360ms', '--ird-turn-effect': 'slide',
    })
    expect(turnEffectVars('curl', 0)).toEqual({
      '--ird-turn-duration': '220ms', '--ird-turn-effect': 'curl',
    })
    expect(turnEffectVars('none', 520)).toEqual({})
    expect(turnAnimationDisabled('none')).toBe(true)
    expect(turnAnimationDisabled('slide')).toBe(false)
  })
})

describe('硬件键位映射', () => {
  it('默认音量上=上一页、下=下一页', () => {
    expect(DEFAULT_HARDWARE_KEYS).toEqual({ volumeUp: 'prev', volumeDown: 'next' })
  })

  it('归一化剔除非法动作并补缺位', () => {
    expect(normalizeHardwareKeys({ volumeUp: 'next', volumeDown: 'bogus' })).toEqual({
      volumeUp: 'next', volumeDown: 'next',
    })
    expect(normalizeHardwareKeys(null)).toEqual(DEFAULT_HARDWARE_KEYS)
    expect(normalizeHardwareKeys({ volumeDown: 'none' })).toEqual({
      volumeUp: 'prev', volumeDown: 'none',
    })
  })

  it('关闭时不产生任何键位绑定（零行为变化）', () => {
    expect(hardwareKeyBindings(false, DEFAULT_HARDWARE_KEYS)).toEqual({})
  })

  it('开启时只输出非 none 的键位；none 动作不注册', () => {
    expect(hardwareKeyBindings(true, DEFAULT_HARDWARE_KEYS)).toEqual({
      VolumeUp: 'prev', VolumeDown: 'next',
    })
    expect(hardwareKeyBindings(true, { volumeUp: 'prev', volumeDown: 'none' })).toEqual({
      VolumeUp: 'prev',
    })
  })
})
