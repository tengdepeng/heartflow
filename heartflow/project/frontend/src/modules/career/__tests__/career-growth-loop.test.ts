// ============================================================
// 业脉 · 成长闭环联动引擎测试
// ============================================================

import { describe, it, expect, beforeEach, vi } from 'vitest'

const { kvStore, goalStore } = vi.hoisted(() => ({
  kvStore: {} as Record<string, any>,
  goalStore: [] as any[],
}))

vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (key: string, def: any) => kvStore[key] !== undefined ? kvStore[key] : def,
    setKV: (key: string, val: any) => { kvStore[key] = val },
    getGoals: () => goalStore,
  },
}))

import {
  findGoalSkillLinks, findSkillEvidence, buildCareerGrowthReport, useCareerGrowthLoop,
} from '../career-growth-loop'
import type { SkillNode, CareerMilestone } from '../../career/skill-map'
import type { Goal } from '../../goal/types'
import type { CraftWork } from '../../craft/types'

function skill(id: string, name: string, category: SkillNode['category'] = 'technical'): SkillNode {
  return {
    id, name, category, proficiency: 'advanced', proficiencyScore: 75,
    yearsOfExperience: 3, relatedPositions: [name], prerequisites: [], complements: [],
    isCore: false,
  }
}
function goal(id: string, title: string, domain: Goal['domain'] = 'work'): Goal {
  return {
    id, title, description: title, tier: 'target', status: 'growing', domain, order: 0,
    createdAt: '2026-01-01', updatedAt: '2026-01-01', anchorCount: 0, anchorDone: 0,
  }
}
function work(id: string, name: string, tags: string[]): CraftWork {
  return {
    id, name, icon: '✦', description: name, color: '#fff', status: 'completed',
    type: 'code', date: '2026-01-01', evolution: 70, tags,
    createdAt: '2026-01-01', updatedAt: '2026-01-01',
  }
}
function milestone(id: string, title: string, relatedSkills: string[]): CareerMilestone {
  return {
    id, type: 'project-completion', title, description: title, date: '2026-01-01',
    impact: 7, relatedSkills, relatedContacts: [],
  }
}

describe('findGoalSkillLinks', () => {
  it('话题相近的目标给出技能对齐，无命中目标进缺口', () => {
    const { aligned, gaps } = findGoalSkillLinks(
      [goal('g1', '学习 Vue 前端'), goal('g2', '每天早起散步')],
      [skill('s1', 'Vue前端')],
    )
    expect(aligned).toHaveLength(1)
    expect(aligned[0].title).toBe('学习 Vue 前端')
    expect(aligned[0].detail).toContain('Vue前端')
    expect(gaps).toHaveLength(1)
    expect(gaps[0].to).toBe('/goals')
  })

  it('空技能时所有目标都是缺口，不崩', () => {
    const r = findGoalSkillLinks([goal('g1', '学会做饭')], [])
    expect(r.aligned).toHaveLength(0)
    expect(r.gaps).toHaveLength(1)
  })

  it('多命中技能按重合度降序，只列前三个', () => {
    const skills = [
      skill('s1', 'Vue前端开发工程实践'),
      skill('s2', 'Vue前端'),
      skill('s3', '前端'),
      skill('s4', '前端架构设计'),
    ]
    const r = findGoalSkillLinks([goal('g1', 'Vue前端开发工程实践')], skills)
    expect(r.aligned).toHaveLength(1)
    expect(r.aligned[0].detail).toContain('Vue前端开发工程实践')
    expect(r.aligned[0].strength).toBeGreaterThan(0)
  })
})

describe('findSkillEvidence', () => {
  it('作品标签命中技能话题成为证据', () => {
    const r = findSkillEvidence([skill('s1', '产品设计')], [work('w1', '作品集', ['产品设计'])], [])
    expect(r).toHaveLength(1)
    expect(r[0].to).toBe('/craft')
    expect(r[0].detail).toContain('已完成')
  })

  it('里程碑点名技能 id 时证据最强', () => {
    const r = findSkillEvidence(
      [skill('s1', 'Vue前端')], [],
      [milestone('m1', '上线新站点', ['s1'])],
    )
    expect(r).toHaveLength(1)
    expect(r[0].strength).toBe(100)
    expect(r[0].to).toBe('/career')
  })

  it('无关联时零证据，且最多 8 条', () => {
    expect(findSkillEvidence([skill('s1', 'Vue前端')], [work('w1', '做饭', ['美食'])], [])).toEqual([])
    const works = Array.from({ length: 12 }, (_, i) => work(`w${i}`, 'Vue前端', ['Vue前端']))
    expect(findSkillEvidence([skill('s1', 'Vue前端')], works, [])).toHaveLength(8)
  })
})

describe('buildCareerGrowthReport', () => {
  it('空数据给出引导文案且对齐度为 0', () => {
    const r = buildCareerGrowthReport([], [], [], [])
    expect(r.hasData).toBe(false)
    expect(r.summary).toContain('先记录')
    expect(r.alignment).toBe(0)
  })

  it('有数据时汇总计数、关联与证据', () => {
    const r = buildCareerGrowthReport(
      [skill('s1', 'Vue前端')],
      [milestone('m1', '上线', ['s1'])],
      [goal('g1', '学习 Vue前端'), goal('g2', ' unrelated topic')],
      [work('w1', '站点', ['Vue前端'])],
    )
    expect(r.counts).toEqual({ skills: 1, goals: 2, works: 1, milestones: 1 })
    expect(r.hasData).toBe(true)
    expect(r.aligned.length).toBeGreaterThan(0)
    expect(r.gaps.length).toBeGreaterThan(0)
    expect(r.evidence.length).toBeGreaterThan(0)
    expect(r.alignment).toBeGreaterThan(0)
    expect(r.alignment).toBeLessThanOrEqual(100)
    expect(r.summary).toContain('目标中')
  })
})

describe('useCareerGrowthLoop', () => {
  beforeEach(() => {
    for (const k of Object.keys(kvStore)) delete kvStore[k]
    goalStore.length = 0
  })

  it('默认关闭且开关写入 KV', () => {
    const loop = useCareerGrowthLoop()
    expect(loop.enabled.value).toBe(false)
    loop.setEnabled(true)
    expect(kvStore['hf:career:growth-loop-on']).toBe('true')
    expect(useCareerGrowthLoop().enabled.value).toBe(true)
  })

  it('refresh 读四房原始键，单源脏数据不崩', () => {
    kvStore['hf:career:skills'] = 'not-an-array'
    kvStore['hf:craft:works'] = [{ id: 'w1', name: 'Vue前端', tags: ['Vue前端'], description: '', status: 'completed', type: 'code' }]
    goalStore.push(goal('g1', '学习 Vue前端'))
    const loop = useCareerGrowthLoop()
    const r = loop.refresh()
    expect(r.hasData).toBe(false)
    expect(r.counts.goals).toBe(1)
    expect(r.evidence.length).toBe(0)
    expect(loop.report.value).not.toBeNull()
  })
})
