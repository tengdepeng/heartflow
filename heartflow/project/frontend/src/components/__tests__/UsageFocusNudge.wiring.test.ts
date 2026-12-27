// 用机洞察→行动接线守卫：默认关零 DOM、一次性意图、用户确认才启动（计时器仅 Home）。
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const panel = readFileSync('src/components/UsageStatsPanel.vue', 'utf8')
const home = readFileSync('src/views/Home.vue', 'utf8')
const mod = readFileSync('src/modules/customization/usage-focus-intent.ts', 'utf8')

describe('用机洞察→行动 接线', () => {
  it('总开关默认关，saveFocusIntent 关闭态不落盘', () => {
    expect(mod).toMatch(/USAGE_NUDGE_ON_KEY = 'ui:usage-nudge-on'/)
    expect(mod).toMatch(/getKV<boolean>\(USAGE_NUDGE_ON_KEY, false\)/)
    expect(mod).toMatch(/export function saveFocusIntent[\s\S]*?if \(!enabled\.value\) return/)
  })

  it('意图一次性 + 时效：读后即删、超过 5 分钟作废', () => {
    expect(mod).toMatch(/INTENT_TTL_MS = 5 \* 60 \* 1000/)
    expect(mod).toMatch(/removeKV\(USAGE_FOCUS_INTENT_KEY\)/)
    expect(mod).toMatch(/age > INTENT_TTL_MS/)
  })

  it('面板按钮受开关门控：仅 nudgeOn 时渲染，写意图后导航 Home', () => {
    expect(panel).toMatch(/v-if="nudgeOn"[\s\S]{0,200}us-nudge-btn/)
    expect(panel).toMatch(/saveFocusIntent\(\{/)
    expect(panel).toMatch(/router\.push\('\/'\)/)
  })

  it('面板不在本房间启动计时器（模块边界：计时器仅 Home）', () => {
    expect(panel).not.toMatch(/useTimer|timer\.start|timer\.setMode/)
  })

  it('Home 读意图后只呈现确认条，用户点击才启动计时器', () => {
    expect(home).toMatch(/takeFocusIntent\(\)/)
    expect(home).toMatch(/v-if="focusIntent" class="hf-focus-nudge"/)
    const accept = home.slice(home.indexOf('function acceptFocusIntent'), home.indexOf('function dismissFocusIntent'))
    expect(accept).toMatch(/timer\.setMode\('countdown', intent\.suggestedMinutes\)/)
    expect(accept).toMatch(/timer\.start\(\)/)
  })

  it('Home 的 onMounted 只读意图、不自动 start', () => {
    const mounted = home.slice(home.indexOf('const focusIntent'), home.indexOf('function acceptFocusIntent'))
    expect(mounted).toMatch(/focusIntent\.value = takeFocusIntent\(\)/)
    expect(mounted).not.toMatch(/timer\.start\(\)/)
  })
})
