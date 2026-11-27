import { describe, it, expect } from 'vitest'
import {
  composeWidgetSnapshot, periodOf, resolveQuote, PERIOD_QUOTES,
} from '../snapshot'

describe('小组件时段智能轮换', () => {
  it('periodOf 按时段分四档（与问候引擎同口径）', () => {
    expect(periodOf(5)).toBe('morning')
    expect(periodOf(11)).toBe('morning')
    expect(periodOf(12)).toBe('afternoon')
    expect(periodOf(16)).toBe('afternoon')
    expect(periodOf(17)).toBe('evening')
    expect(periodOf(20)).toBe('evening')
    expect(periodOf(21)).toBe('night')
    expect(periodOf(4)).toBe('night')
  })

  it('开关关闭 → 保持按日期一言，periodLabel 为空（零行为变化）', () => {
    const r = resolveQuote({ periodSwap: false, now: new Date(2026, 0, 1, 8) })
    expect(r.periodLabel).toBe('')
    expect(r.text).toBe(composeWidgetSnapshot.quoteOfDay(new Date(2026, 0, 1, 8).getTime()).text)
  })

  it('开关开启 → 按时段返回对应文案与标签', () => {
    expect(resolveQuote({ periodSwap: true, now: new Date(2026, 0, 1, 8) })).toMatchObject({
      text: PERIOD_QUOTES.morning.text,
      periodLabel: '🌅 晨间',
    })
    expect(resolveQuote({ periodSwap: true, now: new Date(2026, 0, 1, 19) })).toMatchObject({
      text: PERIOD_QUOTES.evening.text,
      periodLabel: '🌇 傍晚',
    })
  })

  it('build 在关闭时 periodLabel 为空、开启时写入时段标签', () => {
    const base = {
      anchors: [],
      timer: { status: '', clock: '00:00', progress: 0 },
    }
    const off = composeWidgetSnapshot.build({ ...base, periodSwap: false })
    expect(off.periodLabel).toBe('')
    expect(off.quoteText).toBe(composeWidgetSnapshot.quoteOfDay().text)

    const on = composeWidgetSnapshot.build({ ...base, periodSwap: true })
    expect(on.periodLabel).not.toBe('')
    expect(Object.values(PERIOD_QUOTES).some(p => p.text === on.quoteText)).toBe(true)
  })
})
