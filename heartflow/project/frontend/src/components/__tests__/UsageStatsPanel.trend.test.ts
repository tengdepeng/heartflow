// 用机记录 7 日趋势接线守卫：默认关 + 本地累积 + 只呈现不评判，桌面/关闭态零行为变化。
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const panel = readFileSync('src/components/UsageStatsPanel.vue', 'utf8')
const mod = readFileSync('src/modules/customization/usage-history.ts', 'utf8')

describe('用机记录 7 日趋势接线', () => {
  it('总开关默认关（旧安装零行为变化）', () => {
    expect(mod).toMatch(/USAGE_TREND_ON_KEY = 'ui:usage-trends-on'/)
    expect(mod).toMatch(/getKV<boolean>\(USAGE_TREND_ON_KEY, false\)/)
    expect(mod).toMatch(/if \(!enabled\.value\) return/)
  })

  it('历史只存日期→总分钟，不含包名明细（隐私最小化）', () => {
    expect(mod).toMatch(/USAGE_HISTORY_KEY = 'hf:usage-history-daily'/)
    expect(mod).toMatch(/type UsageDayMap = Record<string, number>/)
    expect(mod).not.toMatch(/package.*minutes/s) // 模块层不碰包名
  })

  it('面板置顶趋势条受开关门控，含均/环比/累积提示，只呈现不评判', () => {
    expect(panel).toMatch(/v-if="trendOn" class="us-trend"/)
    expect(panel).toContain('7 日日均')
    expect(panel).toContain('较前 7 日')
    expect(panel).toContain('累积中')
    // 不出现目标/建议类评判词（只呈现不评判）
    expect(panel).not.toMatch(/建议.*少用|目标分钟|应减少/)
  })

  it('读取成功后按今日日键累积，关闭态 recordToday 内部忽略', () => {
    expect(panel).toMatch(/recordToday\(totalMinutes\.value, todayKey\(\)\)/)
    expect(panel).toMatch(/onToggleTrend/)
  })

  it('关闭用机读取不清空趋势历史（用户数据不误删）', () => {
    const disable = panel.slice(panel.indexOf('async function onDisable'))
    expect(disable).not.toMatch(/clear\(\)/)
  })
})
