import { describe, it, expect } from 'vitest'
import {
  detectClassicalLanguage,
  CLASSICAL_LANGUAGES,
  CLASSICAL_LANGUAGE_LABELS,
  type ClassicalLanguage,
} from '../morphology-langs'

describe('古典语引 多语言判别（波次②脚手架）', () => {
  it('希腊字母 → greek（含扩展区块 εἰμί / ἐστί）', () => {
    expect(detectClassicalLanguage('εἰμί')).toBe('greek')
    expect(detectClassicalLanguage('ἐστί')).toBe('greek')
    expect(detectClassicalLanguage('λόγος')).toBe('greek')
  })

  it('天城体 → sanskrit（अस् / भवति）', () => {
    expect(detectClassicalLanguage('अस्')).toBe('sanskrit')
    expect(detectClassicalLanguage('भवति')).toBe('sanskrit')
  })

  it('拉丁字母 / 罗马化转写 → null（不自动判别拉丁，需调用方显式按语言查）', () => {
    expect(detectClassicalLanguage('sum')).toBeNull()
    expect(detectClassicalLanguage('eimi')).toBeNull() // 罗马化希腊，非原生字母
    expect(detectClassicalLanguage('bhavati')).toBeNull() // 罗马化梵语
  })

  it('空串 → null', () => {
    expect(detectClassicalLanguage('')).toBeNull()
  })

  it('语言枚举与中文标签齐全', () => {
    expect(CLASSICAL_LANGUAGES).toEqual(['latin', 'greek', 'sanskrit'])
    const langs: ClassicalLanguage[] = ['latin', 'greek', 'sanskrit']
    for (const l of langs) expect(CLASSICAL_LANGUAGE_LABELS[l]).toBeTruthy()
  })
})
