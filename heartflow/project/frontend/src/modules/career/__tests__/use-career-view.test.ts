// Career.vue 逻辑簇抽出 — 功能守恒测试
import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

vi.mock('../../../composables/useEscapeDismiss', () => ({ useEscapeDismiss: vi.fn() }))

const skillFixtures = [
  { id: 's1', name: 'Vue', proficiencyScore: 90, isCore: true },
  { id: 's2', name: 'TS', proficiencyScore: 70, isCore: false },
]
const milestoneFixtures = [
  { id: 'm1', title: '旧', date: '2025-01-01', type: 'promotion' },
  { id: 'm2', title: '新', date: '2026-01-01', type: 'award' },
]

vi.mock('../skill-map', async (importOriginal) => {
  const actual = await importOriginal<any>()
  return {
    ...actual,
    useCareerMilestones: () => ({ milestones: ref(milestoneFixtures), loadMilestones: vi.fn() }),
    useSkillMap: () => ({ skills: ref(skillFixtures), loadSkills: vi.fn() }),
  }
})

import { NODE_TYPE_DEFS, STATUS_LABEL, TIER_DEFS, CONNECTION_TYPES } from '../career-view-data'
import { useCareerFilters } from '../use-career-filters'
import { useCareerContactForm } from '../use-career-contact-form'
import { useCareerProjectForm } from '../use-career-project-form'
import { getTierRadius, getTierNodeSize, useCareerNetwork } from '../use-career-network'
import { useCareerSkillMap } from '../use-career-skill-map'

function contactsFixture() {
  return ref<any>([
    { id: 'c-001', name: '张三', role: '工程师', tier: 'core', nodeType: 'colleague', affinity: 8, tags: ['甲'], note: '' },
    { id: 'c-002', name: '李四', role: '设计', tier: 'core', nodeType: 'peer', affinity: 6, tags: [], note: '' },
    { id: 'c-003', name: '王五', role: '产品', tier: 'active', nodeType: 'mentor', affinity: 4, tags: [], note: '' },
  ])
}

describe('career-view-data 静态定义', () => {
  it('节点类型/状态标签/圈层/连接类型完整', () => {
    expect(NODE_TYPE_DEFS).toHaveLength(11)
    expect(STATUS_LABEL.completed).toBe('已完成')
    expect(TIER_DEFS.map(t => t.id)).toEqual(['core', 'active', 'extended', 'edge'])
    expect(CONNECTION_TYPES).toHaveLength(6)
  })
})

describe('useCareerFilters', () => {
  it('搜索/圈层过滤、亲密度均值与概览统计', () => {
    const f = useCareerFilters(contactsFixture(), ref<any>([{ status: 'active' }, { status: 'paused' }]))
    expect(f.overview.value).toEqual({ totalContacts: 3, activeProjects: 1, networkScore: 25 })
    expect(f.filteredTiers.value[0].contacts).toHaveLength(2)
    expect(f.filteredTiers.value[0].avgAffinityText).toBe('7.0')
    f.searchQuery.value = '张'
    expect(f.filteredTiers.value[0].contacts.map(c => c.name)).toEqual(['张三'])
    f.searchQuery.value = ''
    f.activeTierFilter.value = 'active'
    expect(f.filteredTiers.value).toHaveLength(1)
    expect(f.filteredTiers.value[0].id).toBe('active')
  })
})

describe('useCareerContactForm', () => {
  it('新建/编辑回填、中文逗号标签、空名不落库', () => {
    const contacts = contactsFixture()
    const form = useCareerContactForm(contacts)
    form.openContactForm()
    form.contactForm.name = '   '
    form.saveContactForm()
    expect(contacts.value).toHaveLength(3)
    form.contactForm.name = '新联系人'
    form.contactFormTags.value = '甲,乙，丙'
    form.contactForm.affinity = 7
    form.saveContactForm()
    expect(contacts.value[3]).toMatchObject({ id: 'c-004', name: '新联系人', tags: ['甲', '乙', '丙'], affinity: 7 })
    expect(form.contactFormVisible.value).toBe(false)
    form.openContactForm(contacts.value[0])
    expect(form.editingContactId.value).toBe('c-001')
    expect(form.contactFormTags.value).toBe('甲')
    form.contactForm.name = '张三丰'
    form.saveContactForm()
    expect(contacts.value[0].name).toBe('张三丰')
    expect(contacts.value).toHaveLength(4)
  })
})

describe('useCareerProjectForm', () => {
  it('新建补图标/颜色/状态标签，编辑保留原字段', () => {
    const projects = ref<any>([{ id: 'p-001', name: '旧项目', description: 'd', status: 'active', statusLabel: '进行中', partners: 'p', date: '2026-01', icon: '🏗', color: '#8a9a7a' }])
    const form = useCareerProjectForm(projects)
    form.openProjectForm()
    form.projectForm.name = '新项目'
    form.projectForm.status = 'completed'
    form.projectForm.partners = '合作方'
    form.saveProjectForm()
    expect(projects.value[1]).toMatchObject({
      id: 'p-002', name: '新项目', status: 'completed', statusLabel: '已完成', partners: '合作方',
      icon: '📊', color: '#8ab87a',
    })
    form.openProjectForm(projects.value[0])
    expect(form.editingProjectId.value).toBe('p-001')
    expect(form.projectForm.name).toBe('旧项目')
    form.projectForm.description = '改动'
    form.saveProjectForm()
    expect(projects.value[0]).toMatchObject({ description: '改动', icon: '🏗', color: '#8a9a7a' })
  })
})

describe('useCareerNetwork', () => {
  it('圈层半径/节点尺寸与原实现一致', () => {
    expect(['core', 'active', 'extended', 'edge', 'unknown'].map(getTierRadius)).toEqual([60, 120, 180, 240, 150])
    expect(['core', 'active', 'extended', 'edge', 'unknown'].map(getTierNodeSize)).toEqual([14, 11, 9, 7, 9])
  })

  it('canvas 绘制节点与连线、悬停探照不抛错', () => {
    const calls: any[] = []
    const ctx: any = {
      clearRect: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), closePath: vi.fn(),
      arc: vi.fn(), rect: vi.fn(), fill: vi.fn(), stroke: vi.fn(), save: vi.fn(), restore: vi.fn(),
      translate: vi.fn(), setLineDash: vi.fn(), fillText: vi.fn((t: string) => calls.push(t)),
      createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    }
    const net = useCareerNetwork(contactsFixture(), ref<any>([
      { id: 'l1', fromId: 'c-001', toId: 'c-002', type: 'strong' },
    ]))
    net.canvasEl.value = { getContext: () => ctx, getBoundingClientRect: () => ({ left: 0, top: 0 }) } as any
    net.drawNetwork()
    expect(ctx.clearRect).toHaveBeenCalled()
    expect(calls).toEqual(['张三', '李四', '王五'])
    expect(ctx.stroke).toHaveBeenCalled()
    net.handleCanvasHover({ clientX: 20, clientY: 30 } as any)
    expect(ctx.createRadialGradient).toHaveBeenCalledWith(20, 30, 0, 20, 30, 50)
    net.handleCanvasLeave()
    expect(ctx.clearRect).toHaveBeenCalledTimes(3)
  })
})

describe('useCareerSkillMap', () => {
  it('技能摘要与里程碑按日期倒序取前六', () => {
    const s = useCareerSkillMap()
    expect(s.skillSummary.value).toEqual({ total: 2, avgScore: 80, coreCount: 1 })
    expect(s.milestoneList.value.map(m => m.id)).toEqual(['m2', 'm1'])
    expect(s.skillList.value).toHaveLength(2)
    expect(s.milestoneAll.value).toHaveLength(2)
  })
})
