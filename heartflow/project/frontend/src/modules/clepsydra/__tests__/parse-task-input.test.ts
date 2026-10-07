import { describe, it, expect } from 'vitest'
import { parseTaskInput } from '../time-block'

// 固定基准日：2026-10-08（周四），使日期断言可确定
const BASE = new Date(2026, 9, 8)

describe('parseTaskInput (INCR-533)', () => {
  it('解析「明天下午3点 写周报 60分钟 !高」→ 日期/时长/优先级/起始时间', () => {
    const r = parseTaskInput('明天下午3点 写周报 60分钟 !高', { baseDate: BASE })
    expect(r.title).toBe('写周报')
    expect(r.estimatedMinutes).toBe(60)
    expect(r.priority).toBe('high')
    expect(r.startTime).toBe(15 * 60) // 900
    expect(r.date).toBe('2026-10-09')
  })

  it('无 token 时回退 defaultMinutes 与基准日期', () => {
    const r = parseTaskInput('写周报', { baseDate: BASE, defaultMinutes: 45 })
    expect(r.title).toBe('写周报')
    expect(r.estimatedMinutes).toBe(45)
    expect(r.priority).toBe('none')
    expect(r.startTime).toBeUndefined()
    expect(r.date).toBe('2026-10-08')
  })

  it('小时单位换算为分钟', () => {
    const r = parseTaskInput('读书 2小时', { baseDate: BASE })
    expect(r.estimatedMinutes).toBe(120)
  })

  it('后天 + 晚上时段', () => {
    const r = parseTaskInput('后天 晚上8点 复盘 30分钟', { baseDate: BASE })
    expect(r.date).toBe('2026-10-10')
    expect(r.startTime).toBe(20 * 60) // 1200
    expect(r.estimatedMinutes).toBe(30)
    expect(r.title).toBe('复盘')
  })

  it('周一下午 → 下一个周一', () => {
    const r = parseTaskInput('周一下午2点 开会', { baseDate: BASE })
    expect(r.date).toBe('2026-10-12')
    expect(r.startTime).toBe(14 * 60)
  })

  it('下周一 → 再下一周', () => {
    const r = parseTaskInput('下周一 周报', { baseDate: BASE })
    expect(r.date).toBe('2026-10-19')
  })

  it('优先级 !中 / !低', () => {
    expect(parseTaskInput('健身 30分钟 !中', { baseDate: BASE }).priority).toBe('mid')
    expect(parseTaskInput('散步 !低', { baseDate: BASE }).priority).toBe('low')
  })

  it('西式时间 3:30 与 9am', () => {
    expect(parseTaskInput('晨会 3:30', { baseDate: BASE }).startTime).toBe(3 * 60 + 30)
    expect(parseTaskInput('站会 9am', { baseDate: BASE }).startTime).toBe(9 * 60)
  })

  it('M月D日 跨年回退', () => {
    const r = parseTaskInput('体检 10月5日', { baseDate: BASE })
    expect(r.date).toBe('2027-10-05')
  })

  it('M/D 不跨年', () => {
    const r = parseTaskInput('圣诞 12/25', { baseDate: BASE })
    expect(r.date).toBe('2026-12-25')
  })

  it('中午 12 点不误加 12', () => {
    const r = parseTaskInput('中午12点 吃饭', { baseDate: BASE })
    expect(r.startTime).toBe(12 * 60)
  })

  it('纯标题兜底为「未命名任务」', () => {
    const r = parseTaskInput('!高', { baseDate: BASE })
    expect(r.title).toBe('未命名任务')
    expect(r.priority).toBe('high')
  })
})
