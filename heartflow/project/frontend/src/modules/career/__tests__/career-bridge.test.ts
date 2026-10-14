// 业脉 · career-bridge 桥接层单测（深度修：假数据/硬写 null/空实现）
// 判别力：
//   ① achievedMilestones 必须按日期真判定（未来里程碑不该计入），反例=恒等于总数
//   ② skillGapAnalysis 不得恒为 null（有里程碑时应产出缺口档案）
//   ③ initialize/refreshAll 不抛且能重算
import { describe, it, expect, beforeEach } from 'vitest'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../../engine/storage/core'
import { useCareerBridge, isMilestoneAchieved } from '../career-bridge'
import { useCareerMilestones } from '../skill-map'
import type { CareerMilestone } from '../skill-map'

beforeEach(() => {
  const storage = createMockStorage()
  ;(globalThis as any).localStorage = storage
  invalidateCache()
})

/** 造一个里程碑（date 为 ISO 串） */
function milestone(id: string, date: string, relatedSkills: string[] = ['TypeScript']): CareerMilestone {
  return {
    id,
    type: 'project-completion',
    title: `M-${id}`,
    description: '',
    date,
    impact: 5,
    relatedSkills,
    relatedContacts: [],
  }
}

describe('career-bridge · 里程碑达成判定（修 achievedMilestones 假数据）', () => {
  const now = new Date('2026-06-15T00:00:00')

  it('过期里程碑算已达成，未来里程碑不算', () => {
    expect(isMilestoneAchieved(milestone('a', '2026-01-01'), now)).toBe(true)
    expect(isMilestoneAchieved(milestone('b', '2026-12-31'), now)).toBe(false)
  })

  it('非法日期不误判为已达成（NaN 防护）', () => {
    expect(isMilestoneAchieved(milestone('c', 'not-a-date'), now)).toBe(false)
  })

  it('判定函数接受自定义 now（测试不依赖本地时刻）', () => {
    const m = milestone('d', '2026-03-01')
    expect(isMilestoneAchieved(m, new Date('2026-02-01T00:00:00'))).toBe(false)
    expect(isMilestoneAchieved(m, new Date('2026-04-01T00:00:00'))).toBe(true)
  })
})

describe('career-bridge · quickStats 真实统计（有数据时判别力最强）', () => {
  it('造过去+未来里程碑：achieved 只计过去的，严格小于总数', async () => {
    const ms = useCareerMilestones()
    ms.addMilestone('project-completion', '已达成项', '', '2020-01-01', 5)  // 过去
    ms.addMilestone('certification', '未来项', '', '2099-12-31', 5)          // 未来

    const bridge = useCareerBridge()
    await bridge.initialize() // 桥接层须显式加载子模块数据（原缺陷：从不 load）
    const s = bridge.quickStats.value
    expect(s.careerMilestones).toBeGreaterThanOrEqual(2)
    // 判别力：若回退成恒等假数据，achieved 会等于总数 ⇒ 必红
    expect(s.achievedMilestones).toBeGreaterThan(0)
    expect(s.achievedMilestones).toBeLessThan(s.careerMilestones)
  })

  it('无数据时各计数为 0', () => {
    const bridge = useCareerBridge()
    const s = bridge.quickStats.value
    expect(s.totalContacts).toBe(0)
    expect(s.careerMilestones).toBe(0)
    expect(s.achievedMilestones).toBe(0)
  })
})

describe('career-bridge · bridgeState 接入技能缺口（修 null 硬写）', () => {
  it('无里程碑时 skillGapAnalysis 为 null（有据可依，不臆造）', () => {
    const bridge = useCareerBridge()
    expect(bridge.bridgeState.value.skillGapAnalysis).toBeNull()
  })

  it('有里程碑时 skillGapAnalysis 非 null 且含缺口数据（判别力：回退硬写 null 必红）', async () => {
    const ms = useCareerMilestones()
    ms.addMilestone('project-completion', 'M1', '', '2026-01-01', 5)
    const bridge = useCareerBridge()
    await bridge.initialize()
    const st = bridge.bridgeState.value
    expect(st.milestones.length).toBeGreaterThan(0)
    expect(st.skillGapAnalysis).not.toBeNull()
    expect(st.skillGapAnalysis?.gaps).toBeDefined()
  })

  it('bridgeState 结构完整，各字段就位', () => {
    const bridge = useCareerBridge()
    const st = bridge.bridgeState.value
    expect(Array.isArray(st.contacts)).toBe(true)
    expect(Array.isArray(st.skills)).toBe(true)
    expect(Array.isArray(st.milestones)).toBe(true)
    expect(st.networkStats).toBeTruthy()
  })
})

describe('career-bridge · 生命周期', () => {
  it('initialize 是异步的：await 后派生态才拿到子模块数据', async () => {
    const ms = useCareerMilestones()
    ms.addMilestone('project-completion', '初始化前写入', '', '2020-01-01', 5)

    const bridge = useCareerBridge()
    // 未 initialize 前：桥接层未加载数据（这正是原缺陷——从不 load）
    const bridge2 = useCareerBridge()
    await bridge2.initialize()

    // initialize 之后：应能看到里程碑（判别力：原空实现下这里拿不到数据）
    const st = bridge2.bridgeState.value
    expect(st.milestones.length).toBeGreaterThan(0)
    expect(bridge.isLoading.value).toBe(false)
  })

  it('initialize 不抛且结束后 isLoading 复位', async () => {
    const bridge = useCareerBridge()
    await expect(bridge.initialize()).resolves.not.toThrow()
    expect(bridge.isLoading.value).toBe(false)
  })

  it('refreshAll 可重复调用（幂等）', () => {
    const bridge = useCareerBridge()
    expect(() => { bridge.refreshAll(); bridge.refreshAll() }).not.toThrow()
    expect(bridge.quickStats.value).toBeTruthy()
  })

  it('返回 12 个子模块 + 状态 + 生命周期（桥接层契约完整）', () => {
    const bridge = useCareerBridge()
    for (const key of [
      'careerPath', 'skillMap', 'transitionAnalysis', 'interactionTracker',
      'careerMilestones', 'learningPath', 'influenceAnalysis', 'careerVisualization',
      'transitionRecommender', 'skillGapAdvisor', 'careerSimulator', 'gapVisualization',
    ]) {
      expect((bridge as any)[key], `缺少子模块 ${key}`).toBeTruthy()
    }
  })
})