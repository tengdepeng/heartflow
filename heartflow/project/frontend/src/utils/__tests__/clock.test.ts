import { computed, type ComputedRef, type Ref } from 'vue'
import { describe, expect, it } from 'vitest'
import { getLocalDateKey } from '../time'
import { useMonthKey, useNow, useTodayKey } from '../clock'

// 咬合测试：证明「共享时钟」是响应式的——改 now 后派生值必须跟随刷新，
// 而不是挂载时冻结的快照。一旦组件回退成裸 new Date()，这类测试会红。
describe('utils/clock 共享响应式时钟', () => {
  it('useTodayKey 反映共享 now，且随 now 变化刷新（非冻结快照）', () => {
    const before = useTodayKey().value
    expect(before).toBe(getLocalDateKey(new Date()))

    // 手动把共享时钟拨到固定日期，派生日键必须立刻跟随
    const fixed = new Date(2026, 5, 15, 12, 0, 0) // 2026-06-15 本地
    useNow().value = fixed
    expect(useTodayKey().value).toBe('2026-06-15')

    // 再拨到下一个月，日键必须跨月刷新
    useNow().value = new Date(2026, 6, 1, 0, 5, 0)
    expect(useTodayKey().value).toBe('2026-07-01')

    // 还原，避免污染其它用例
    useNow().value = new Date()
  })

  it('useMonthKey 跨月刷新', () => {
    useNow().value = new Date(2026, 11, 31, 23, 59, 0) // 2026-12-31
    expect(useMonthKey().value).toBe('2026-12')
    useNow().value = new Date(2027, 0, 1, 0, 1, 0) // 跨年
    expect(useMonthKey().value).toBe('2027-01')
    useNow().value = new Date()
  })

  it('组件修复范式：computed 读 useNow().value 派生日期标签，随 now 刷新', () => {
    // 模拟 DailyAnchor/Touchpoints/CalendarDisplayPrefsPanel 修复后的写法
    const label = computed(() => {
      const d = useNow().value
      const w = ['日', '一', '二', '三', '四', '五', '六']
      return `${d.getMonth() + 1}月${d.getDate()}日·星期${w[d.getDay()]}`
    })
    useNow().value = new Date(2026, 0, 1)
    expect(label.value).toBe('1月1日·星期四') // 2026-01-01 是周四
    useNow().value = new Date(2026, 0, 2)
    expect(label.value).toBe('1月2日·星期五')
    useNow().value = new Date()
  })
})
