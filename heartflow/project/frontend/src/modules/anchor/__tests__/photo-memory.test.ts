// E1：回忆频率 + 排除项——纯函数层（零 DOM / 零 KV），
// 覆盖三态过滤、自然周边界、文本包含匹配、归一化 fail-soft、提醒判定。
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_MEMORY_FREQUENCY,
  MEMORY_EXCLUDE_LIMITS,
  buildMemoryFields,
  filterByExcludes,
  filterByFrequency,
  isMemoryFrequency,
  isValidDateKey,
  matchesExclude,
  normalizeExcludes,
  normalizeMemoryFrequency,
  shouldRemind,
  weekStartKey,
} from '../photo-memory'

const TODAY = '2026-12-03' // 周四，所在自然周 = 2026-11-30(周一) ~ 2026-12-06(周日)

interface Item { date: string }
const item = (date: string): Item => ({ date })

describe('频率白名单与归一化', () => {
  it('只认 daily/weekly/off，原型键与脏值一律回落 daily', () => {
    expect(isMemoryFrequency('daily')).toBe(true)
    expect(isMemoryFrequency('weekly')).toBe(true)
    expect(isMemoryFrequency('off')).toBe(true)
    for (const bad of ['DAILY', 'toString', '__proto__', '', 1, null, undefined]) {
      expect(isMemoryFrequency(bad)).toBe(false)
      expect(normalizeMemoryFrequency(bad)).toBe(DEFAULT_MEMORY_FREQUENCY)
    }
  })
})

describe('日期键与自然周边界', () => {
  it('只认定长真实日历日期', () => {
    expect(isValidDateKey(TODAY)).toBe(true)
    for (const bad of ['2026-12-3', '2026-13-01', '2026-02-30', 'abcd-ef-gh', '2026-00-10', '', 123]) {
      expect(isValidDateKey(bad)).toBe(false)
    }
  })

  it('weekStartKey：周四/周日归本周一，周一归自身，跨周正确', () => {
    expect(weekStartKey(TODAY)).toBe('2026-11-30')
    expect(weekStartKey('2026-12-06')).toBe('2026-11-30') // 周日
    expect(weekStartKey('2026-12-07')).toBe('2026-12-07') // 周一
    expect(weekStartKey('bad')).toBe('')
  })
})

describe('normalizeExcludes fail-soft', () => {
  it('非数组 → 空；空串/空白/非字符串丢弃；大小写不敏感去重、保持顺序', () => {
    expect(normalizeExcludes(null)).toEqual([])
    expect(normalizeExcludes('bad')).toEqual([])
    expect(normalizeExcludes([1, '', '   ', ' 旅行 ', '旅行', 'A', 'a', 'b']) )
      .toEqual(['旅行', 'A', 'b'])
  })

  it('单条超长截断到 maxLength、条数超上限截断到 maxItems', () => {
    const long = normalizeExcludes(['x'.repeat(MEMORY_EXCLUDE_LIMITS.maxLength + 10)])
    expect(long[0]).toHaveLength(MEMORY_EXCLUDE_LIMITS.maxLength)
    const many = normalizeExcludes(Array.from({ length: MEMORY_EXCLUDE_LIMITS.maxItems + 5 }, (_, i) => `w${i}`))
    expect(many).toHaveLength(MEMORY_EXCLUDE_LIMITS.maxItems)
  })
})

describe('filterByFrequency 三态', () => {
  const list = [item('2026-11-29'), item('2026-11-30'), item(TODAY), item('2026-12-05'), item('bad')]

  it('daily 原样返回同一引用', () => {
    expect(filterByFrequency(list, 'daily', TODAY)).toBe(list)
  })

  it('weekly 只保留 [本周一, today]，未来/非法/上周丢弃', () => {
    expect(filterByFrequency(list, 'weekly', TODAY).map(x => x.date))
      .toEqual(['2026-11-30', TODAY])
  })

  it('off 返回空数组；非法 today 下 weekly 也为空', () => {
    expect(filterByFrequency(list, 'off', TODAY)).toEqual([])
    expect(filterByFrequency(list, 'weekly', 'bad')).toEqual([])
  })

  it('不修改入参', () => {
    const snapshot = list.map(x => x.date)
    filterByFrequency(list, 'weekly', TODAY)
    expect(list.map(x => x.date)).toEqual(snapshot)
  })
})

describe('matchesExclude / filterByExcludes', () => {
  it('四类字段任一包含即排除，大小写不敏感', () => {
    const fields = { tags: ['旅行', '美食'], location: '东京', event: '樱花季', caption: 'Hello World' }
    expect(matchesExclude(fields, ['樱花'])).toBe(true)
    expect(matchesExclude(fields, ['hello'])).toBe(true)
    expect(matchesExclude(fields, ['东京'])).toBe(true)
    expect(matchesExclude(fields, ['美食'])).toBe(true)
    expect(matchesExclude(fields, ['不存在'])).toBe(false)
    expect(matchesExclude(fields, [])).toBe(false)
    expect(matchesExclude({}, ['x'])).toBe(false)
  })

  it('空排除返回同一引用；非空排除按 fieldsOf 解析后过滤', () => {
    const list = [item('2026-11-30'), item(TODAY)]
    expect(filterByExcludes(list, [], () => ({}))).toBe(list)
    const out = filterByExcludes(list, ['东京'], x => (x.date === TODAY ? { location: '东京' } : {}))
    expect(out.map(x => x.date)).toEqual(['2026-11-30'])
  })
})

describe('buildMemoryFields 合并口径', () => {
  it('同日条目 + 检索索引按日期合并，去空去重', () => {
    const entries = [{
      date: TODAY, caption: '整条说明',
      captions: ['第一张', '第二张'],
      tags: [['旅行', '美食'], ['美食']],
      locationName: '东京',
    }]
    const docs = [{
      key: `${TODAY}#0`, date: TODAY, caption: '第一张', tags: ['旅行'],
      location: '东京', event: '樱花季',
    }]
    const map = buildMemoryFields(entries, docs)
    const f = map.get(TODAY)
    expect(f?.tags).toEqual(['旅行', '美食'])
    expect(f?.location).toBe('东京')
    expect(f?.event).toBe('樱花季')
    expect(f?.caption).toContain('整条说明')
    expect(f?.caption).toContain('第一张')
  })
})

describe('shouldRemind 同日同周判定', () => {
  it('daily：同日不提醒，异日提醒', () => {
    expect(shouldRemind('daily', TODAY, TODAY)).toBe(false)
    expect(shouldRemind('daily', '2026-12-02', TODAY)).toBe(true)
  })

  it('weekly：同周不提醒，跨周提醒', () => {
    expect(shouldRemind('weekly', '2026-12-02', TODAY)).toBe(false)
    expect(shouldRemind('weekly', '2026-11-30', TODAY)).toBe(false)
    expect(shouldRemind('weekly', '2026-11-29', TODAY)).toBe(true)
  })

  it('off / 非法日期不提醒；无历史提醒视为需提醒', () => {
    expect(shouldRemind('off', '', TODAY)).toBe(false)
    expect(shouldRemind('daily', '', 'bad')).toBe(false)
    expect(shouldRemind('daily', '', TODAY)).toBe(true)
    expect(shouldRemind('weekly', 'bad', TODAY)).toBe(true)
  })
})
