// 四意图真源：平权、无默认项、无诊断评分、落点可核对
import { describe, expect, it } from 'vitest'
import {
  WRITING_INTENTS,
  WRITING_INTENT_PARAM,
  getWritingIntent,
  intentPath,
  isWritingIntentId,
  listWritingIntents,
  readIntentFromQuery,
  type WritingIntentId,
} from '../writing-intents'

const EXPECTED: WritingIntentId[] = ['record', 'receive', 'inquire', 'release']

describe('writing-intents · 四路平权真源', () => {
  it('恰好四条路，id 唯一且无排序/推荐字段', () => {
    const intents = listWritingIntents()
    expect(intents.map(i => i.id)).toEqual(EXPECTED)
    expect(new Set(intents.map(i => i.id)).size).toBe(4)
    for (const intent of intents) {
      expect(Object.keys(intent)).not.toContain('recommended')
      expect(Object.keys(intent)).not.toContain('score')
      expect(Object.keys(intent)).not.toContain('priority')
      expect(Object.isFrozen(intent)).toBe(true)
      expect(intent.kicker).toMatch(/^[ABCD] \/ [A-Z]+$/)
    }
  })

  it('每条路都写清会得到、不会得到、去哪、展开说明', () => {
    for (const intent of WRITING_INTENTS) {
      for (const field of ['intention', 'gains', 'doesNot', 'landing', 'detail', 'cta'] as const) {
        expect(intent[field].trim().length).toBeGreaterThan(0)
      }
    }
  })

  it('写给自己留在当前页，其余三条有真实落点', () => {
    expect(getWritingIntent('receive').path).toBe('')
    expect(intentPath('receive')).toBe('')
    expect(intentPath('record')).toBe('/anchor?intent=record')
    expect(intentPath('inquire')).toBe('/introspection?intent=inquire')
    expect(intentPath('release')).toBe('/sanctuary?intent=release')
  })

  it('非法 query 一律当作用户没选，不兜底成某条路', () => {
    expect(readIntentFromQuery({})).toBeNull()
    expect(readIntentFromQuery({ [WRITING_INTENT_PARAM]: 'unknown' })).toBeNull()
    expect(readIntentFromQuery({ [WRITING_INTENT_PARAM]: ['unknown', 'record'] })).toBeNull()
    expect(readIntentFromQuery({ [WRITING_INTENT_PARAM]: ['release'] })).toBe('release')
    expect(readIntentFromQuery({ [WRITING_INTENT_PARAM]: 'record' })).toBe('record')
    expect(isWritingIntentId('receive')).toBe(true)
    expect(isWritingIntentId(null)).toBe(false)
  })
})
