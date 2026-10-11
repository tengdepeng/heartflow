import { describe, it, expect } from 'vitest'
import {
  generateSanskritVerb,
  analyzeSanskritVerb,
  SANSKRIT_VERB_SEED,
  SANSKRIT_NUMBER_LABELS,
  SANSKRIT_VOICE_LABELS,
  type SanskritVerbParadigm,
} from '../morphology-sanskrit'

describe('古典语引 梵语动词引擎（波次②脚手架）', () => {
  it('SEED 暂为空（权威词形数据留待后续子切片填充）', () => {
    expect(SANSKRIT_VERB_SEED).toHaveLength(0)
  })

  it('generateSanskritVerb 在空 SEED 下返回 []（骨架，填数据后即产出真实词形）', () => {
    const p: SanskritVerbParadigm = { citation: 'अस्', root: 'as' }
    expect(generateSanskritVerb(p)).toEqual([])
  })

  it('analyzeSanskritVerb 在空 SEED 下返回 null（接 √as 等数据后生效）', () => {
    expect(analyzeSanskritVerb('अस्')).toBeNull()
    expect(analyzeSanskritVerb('')).toBeNull()
  })

  it('梵语原生维度标签齐全（双数 dual / 他善·自善·被动）', () => {
    expect(SANSKRIT_NUMBER_LABELS.du).toBe('双数')
    expect(SANSKRIT_VOICE_LABELS.para).toBe('他善（主动）')
    expect(SANSKRIT_VOICE_LABELS.atm).toBe('自善（中动）')
  })
})
