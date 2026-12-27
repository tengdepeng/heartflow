// ============================================================
// 殿堂辞典 · 本地多源释义对照（第二轮 P2-7 / K23）
// ------------------------------------------------------------
// 借鉴「汉典 / 词典网 / 欧路」的多源释义并列呈现。
// 诚实边界：本地没有第二套完整可再分发词典语料，**不联网抓释义、不伪造多词典**；
// 只把同一字已存在于本地的不同来源（本体释义、构字字源、字形演变、组词用例）
// 显式标注来源后并列对照，缺来源的字优雅回退到单一释义。
// ============================================================

import type { HanziEntry } from './hanzi-data'
import { GLYPH_STAGES, hasGlyphEvolution } from './glyph-evolution'

export interface MeaningSource {
  id: string
  /** 来源标签（本地数据字段名，不冒充外部词典） */
  label: string
  text: string
}

export function buildMeaningSources(entry: HanziEntry): MeaningSource[] {
  const out: MeaningSource[] = []
  const meaning = entry.meaning?.trim()
  if (meaning) out.push({ id: 'definition', label: '本体释义', text: meaning })

  const structure = entry.structure?.trim()
  const etymology = entry.etymology?.trim()
  const originParts = [structure, etymology].filter((x): x is string => !!x)
  if (originParts.length) {
    out.push({
      id: 'etymology',
      label: '构字与字源',
      text: structure && etymology ? `${structure} · ${etymology}` : originParts[0],
    })
  }

  if (hasGlyphEvolution(entry.char)) {
    const notes = GLYPH_STAGES.map(s => `${s.label}：${s.note}`).join('；')
    out.push({ id: 'glyph', label: '字形演变', text: notes })
  }

  const words = (entry.words ?? []).filter(w => typeof w === 'string' && w.trim())
  if (words.length) {
    out.push({ id: 'usage', label: '组词用例', text: words.join('、') })
  }

  return out
}
