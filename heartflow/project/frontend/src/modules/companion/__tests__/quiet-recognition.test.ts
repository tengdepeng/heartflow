// 弱社交认可 · 纯函数测试
import { describe, expect, it } from 'vitest'
import { buildQuietRecognition, type QuietRecognitionSnapshot } from '../quiet-recognition'
import type { AdvisorWitnessRecord, WitnessEventType } from '../../advisor/types'

const today = '2026-12-16'

function witness(id: string, type: WitnessEventType, when: string, title = '一段足迹'): AdvisorWitnessRecord {
  return { id, advisorId: 'a1', eventType: type, title, timestamp: `${when}T10:00:00.000Z`, viewed: false }
}

function snap(patch: Partial<QuietRecognitionSnapshot> = {}): QuietRecognitionSnapshot {
  return { today, witnesses: [], ...patch }
}

describe('buildQuietRecognition · 不攀比的轻认可', () => {
  it('无见证时零数据、无臆造，立场说明仍在', () => {
    const out = buildQuietRecognition(snap())
    expect(out.todayCount).toBe(0)
    expect(out.totalCount).toBe(0)
    expect(out.moments).toEqual([])
    expect(out.stance).toContain('没有人在给你打分')
  })

  it('按时间倒序取最近 limit 条，带真实图标与相对时间', () => {
    const list = [
      witness('w1', 'first-focus', '2026-12-10', '第一次专注'),
      witness('w2', 'streak-record', '2026-12-15', '连续 7 天'),
      witness('w3', 'personal-growth', '2026-12-16', '一次突破'),
    ]
    const out = buildQuietRecognition(snap({ witnesses: list, limit: 2 }))
    expect(out.moments.map(m => m.id)).toEqual(['w3', 'w2'])
    expect(out.moments[0].label).toBe('个人成长')
    expect(out.moments[0].icon).toBe('🌱')
    expect(out.moments[0].when).toBe('今天')
    expect(out.moments[1].when).toBe('昨天')
    expect(out.todayCount).toBe(1)
    expect(out.totalCount).toBe(3)
  })

  it('总数用调用方传入的真实统计值，不被 limit 截断', () => {
    const out = buildQuietRecognition(snap({
      witnesses: [witness('w1', 'first-focus', '2026-12-01')],
      totalWitnessed: 42,
      unviewedCount: 5,
      limit: 1,
    }))
    expect(out.totalCount).toBe(42)
    expect(out.unviewedCount).toBe(5)
    expect(out.moments.length).toBe(1)
  })

  it('犒赏提示中性克制，无攀比无稀缺焦虑', () => {
    const out = buildQuietRecognition(snap({ redeemedCount: 3, nextMilestone: 5 }))
    expect(out.rewardHint).toContain('第 5 次')
    expect(out.rewardHint).toContain('随意')
    expect(out.rewardHint).not.toMatch(/别人|排名|错过|奖励你/)
  })

  it('收获文案与未读计数原样透传，不改字不改数', () => {
    const out = buildQuietRecognition(snap({
      harvestCopy: '第 2 次专注已落定 · 花园又长了一寸',
      unviewedCount: 0,
    }))
    expect(out.harvestCopy).toBe('第 2 次专注已落定 · 花园又长了一寸')
    expect(out.unviewedCount).toBe(0)
  })

  it('未知事件类型走中性兜底，不抛错', () => {
    const out = buildQuietRecognition(snap({
      witnesses: [witness('wx', 'unknown-type' as WitnessEventType, '2026-12-16')],
    }))
    expect(out.moments[0].label).toBe('一段足迹')
    expect(out.moments[0].icon).toBe('✦')
  })
})
