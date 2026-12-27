import { describe, expect, it } from 'vitest'
import { buildMeaningSources } from '../meaning-sources'
import type { HanziEntry } from '../hanzi-data'

function mkEntry(extra: Partial<HanziEntry> = {}): HanziEntry {
  return {
    char: '日',
    pinyin: 'rì',
    noTone: 'ri',
    initial: 'r',
    radical: '日',
    radicalStrokes: 4,
    strokes: 4,
    structure: '象形',
    meaning: '太阳；一昼夜；白天',
    words: ['日子', '生日'],
    ...extra,
  }
}

describe('本地多源释义对照 meaning-sources', () => {
  it('收录字并列多个带来源标签的本地字段', () => {
    const sources = buildMeaningSources(mkEntry({ etymology: '象日之形' }))
    expect(sources.map(s => s.id)).toEqual(['definition', 'etymology', 'glyph', 'usage'])
    expect(sources[0].label).toBe('本体释义')
    expect(sources[0].text).toBe('太阳；一昼夜；白天')
    expect(sources[1].text).toBe('象形 · 象日之形')
    expect(sources[2].label).toBe('字形演变')
    expect(sources[2].text).toContain('甲骨文')
    expect(sources[3].text).toBe('日子、生日')
  })

  it('无字形数据、无字源、无组词时优雅回退到单一释义', () => {
    const sources = buildMeaningSources(mkEntry({
      char: '龘',
      structure: '',
      words: [],
      etymology: undefined,
    }))
    expect(sources).toEqual([{ id: 'definition', label: '本体释义', text: '太阳；一昼夜；白天' }])
  })

  it('仅有构字字源也作为独立来源展示', () => {
    const sources = buildMeaningSources(mkEntry({
      char: '龘',
      meaning: '龙行貌',
      structure: '会意',
      words: [],
    }))
    expect(sources.map(s => s.id)).toEqual(['definition', 'etymology'])
    expect(sources[1].text).toBe('会意')
  })

  it('不伪造外部词典来源', () => {
    const text = buildMeaningSources(mkEntry()).map(s => s.label + s.text).join(' ')
    expect(text).not.toMatch(/汉典|词典网|欧路|牛津|现代汉语词典/)
  })
})
