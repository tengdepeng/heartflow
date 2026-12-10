import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useCompanionInteraction } from '../use-companion-interaction'
import { TAP_LINES } from '../tap-feedback'

describe('幕僚交互共享能力层 · 三形态单一真源', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('轻点产出共享台词 + 动作 class，气泡与动作各自按时长收起', () => {
    const preferred = ref<'snarky' | undefined>(undefined)
    const orb = ref('orb-night')
    const itc = useCompanionInteraction({ preferredMood: preferred, orbState: orb })

    expect(itc.tapLineShow.value).toBe(false)
    expect(itc.tapReaction.value).toBe('')

    itc.triggerTap()
    // 未显式气质 + 夜间 ⇒ 回落 sleepy，台词取共享表第一句
    expect(itc.tapLine.value).toBe(TAP_LINES.sleepy[0])
    expect(itc.tapReaction.value).toBe('ms-tap-react ms-tap-react--sleepy')
    expect(itc.tapLineShow.value).toBe(true)
    expect(itc.tapSeq.value).toBe(1)

    // 动作先收（500ms），气泡后收（2600ms）
    vi.advanceTimersByTime(500)
    expect(itc.tapReaction.value).toBe('')
    expect(itc.tapLineShow.value).toBe(true)
    vi.advanceTimersByTime(2100)
    expect(itc.tapLineShow.value).toBe(false)
    itc.dispose()
  })

  it('连点按会话内序号轮换台词，用户显式气质优先', () => {
    const itc = useCompanionInteraction({
      preferredMood: () => 'gentle',
      orbState: () => 'orb-night',
    })
    itc.triggerTap()
    const first = itc.tapLine.value
    itc.triggerTap()
    expect(itc.tapLine.value).not.toBe(first)
    expect(itc.tapMood.value).toBe('gentle')
    itc.triggerTap()
    itc.triggerTap()
    expect(itc.tapLine.value).toBe(TAP_LINES.gentle[0]) // 四句表：0,1,2,3→0
    itc.dispose()
  })

  it('宿主定制台词（桌面窗带名字招呼）覆盖共享台词，但动作仍同源', () => {
    const itc = useCompanionInteraction({
      preferredMood: () => 'lively',
      orbState: () => 'orb-day',
    })
    itc.triggerTap('小满，我在呢。')
    expect(itc.tapLine.value).toBe('小满，我在呢。')
    expect(itc.tapReaction.value).toBe('ms-tap-react ms-tap-react--lively')
    expect(itc.tapSeq.value).toBe(1) // 定制台词也消耗序号，保证下次轮换对齐
    itc.dispose()
  })

  it('reactionDuration/lineDuration 可覆盖，dispose 清理所有定时器', () => {
    const itc = useCompanionInteraction({
      preferredMood: () => undefined,
      orbState: () => 'orb-day',
      lineDuration: 1000,
      reactionDuration: 200,
    })
    itc.triggerTap()
    itc.dispose()
    vi.advanceTimersByTime(5000)
    // dispose 后定时器已清，状态停在触发时刻（不再变化）
    expect(itc.tapReaction.value).toBe('ms-tap-react ms-tap-react--gentle')
    expect(itc.tapLineShow.value).toBe(true)
  })
})
