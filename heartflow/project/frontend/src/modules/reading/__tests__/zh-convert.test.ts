import { describe, expect, it } from 'vitest'
import { convertForDisplay, normalizeZhVariant } from '../zh-convert'

describe('zh-convert 简繁显示转换', () => {
  it('auto 逐字不变（可逆性根基）', () => {
    const text = '头发发现里面千里'
    expect(convertForDisplay(text, 'auto')).toBe(text)
  })

  it('词组级简转繁：一字多繁靠上下文', () => {
    // 发现→發現（发→發）；头发→頭髮（发→髮）；里→裡 但 千里→千里（不误转）
    expect(convertForDisplay('发现', 'traditional')).toBe('發現')
    expect(convertForDisplay('头发', 'traditional')).toBe('頭髮')
    expect(convertForDisplay('千里', 'traditional')).toBe('千里')
    expect(convertForDisplay('里面', 'traditional')).toBe('裡面')
  })

  it('繁转简', () => {
    expect(convertForDisplay('頭髮', 'simplified')).toBe('头发')
    expect(convertForDisplay('發現', 'simplified')).toBe('发现')
  })

  it('字数守门：常规中文转换后 UTF-16 长度保持一致', () => {
    for (const t of ['春天来了', '读书笔记', '甲乙丙丁', '心流所至皆是归途']) {
      expect(convertForDisplay(t, 'traditional')).toHaveLength(t.length)
    }
  })

  it('空串 / 纯符号原样返回', () => {
    expect(convertForDisplay('', 'traditional')).toBe('')
    expect(convertForDisplay('123 !?，。', 'traditional')).toBe('123 !?，。')
  })

  it('normalizeZhVariant 非法值回落 auto', () => {
    expect(normalizeZhVariant('traditional')).toBe('traditional')
    expect(normalizeZhVariant('simplified')).toBe('simplified')
    expect(normalizeZhVariant('auto')).toBe('auto')
    expect(normalizeZhVariant('junk')).toBe('auto')
    expect(normalizeZhVariant(null)).toBe('auto')
    expect(normalizeZhVariant(42)).toBe('auto')
  })

  it('往返：简→繁→简回到原文（可逆）', () => {
    const originals = ['发现新大陆', '头发花白', '里面有人', '读书百遍']
    for (const s of originals) {
      const t = convertForDisplay(s, 'traditional')
      expect(convertForDisplay(t, 'simplified')).toBe(s)
    }
  })
})
