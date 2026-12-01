// ============================================================
// RelationHall 视图逻辑簇 composable 测试（TDD 红灯 → 绿灯）
// 逐簇验证从 RelationHall.vue 迁出的状态与操作，零行为变化。
// ============================================================
import { describe, expect, it, vi } from 'vitest'
import { ref, nextTick } from 'vue'
import type { Person } from '../types'
import { UNCIRCLED_KEY } from '../relation-circles'
import { useRelationHallFilters } from '../use-relation-hall-filters'
import { useRelationHallCadence } from '../use-relation-hall-cadence'
import { useRelationHallQuickLog } from '../use-relation-hall-quick-log'
import { useRelationHallDedupe } from '../use-relation-hall-dedupe'
import { useRelationHallReachOut } from '../use-relation-hall-reachout'
import { useRelationHallNetwork } from '../use-relation-hall-network'
import { useRelationHallMemorial } from '../use-relation-hall-memorial'
import { useRelationHallProfileForm } from '../use-relation-hall-profile-form'

function mkPerson(patch: Partial<Person> = {}): Person {
  return {
    id: 'p1',
    name: '张三',
    relation: 'friend',
    tags: [],
    circles: [],
    notes: '',
    closeness: 0.5,
    color: '#fff',
    lastContact: null,
    importantDates: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...patch,
  }
}

describe('useRelationHallFilters', () => {
  it('搜索 / 关系 / 圈子 / 排序四重筛选组合', () => {
    const persons = ref([
      mkPerson({ id: 'a', name: '张海', relation: 'friend', closeness: 0.4, circles: ['同学'] }),
      mkPerson({ id: 'b', name: '李海', relation: 'family', closeness: 0.8, circles: ['同学'] }),
      mkPerson({ id: 'c', name: '王山', relation: 'friend', closeness: 0.6 }),
    ])
    const f = useRelationHallFilters(persons)
    expect(f.filteredPersons.value.map(p => p.id)).toEqual(['b', 'c', 'a'])

    f.searchQuery.value = '海'
    expect(f.filteredPersons.value.map(p => p.id)).toEqual(['b', 'a'])
    f.activeRelationFilter.value = 'friend'
    expect(f.filteredPersons.value.map(p => p.id)).toEqual(['a'])
    f.activeRelationFilter.value = 'all'
    f.searchQuery.value = ''
    f.activeCircleFilter.value = UNCIRCLED_KEY
    expect(f.filteredPersons.value.map(p => p.id)).toEqual(['c'])
    f.searchQuery.value = ''
    f.sortOrder.value = 'closeness-asc'
    expect(f.filteredPersons.value.map(p => p.id)).toEqual(['c'])
  })

  it('圈子筛选项：未归圈仅在有人时出现', () => {
    const persons = ref([mkPerson({ circles: ['同学'] })])
    const f = useRelationHallFilters(persons)
    expect(f.circleFilterOptions.value.map(o => o.value)).toEqual(['all', '同学'])
    persons.value = [...persons.value, mkPerson({ id: 'z', circles: [] })]
    expect(f.circleFilterOptions.value.map(o => o.value)).toContain(UNCIRCLED_KEY)
    expect(f.relationFilterOptions.map(o => o.value)).toContain('mentor')
  })
})

describe('useRelationHallCadence', () => {
  it('节奏表含未设节奏者，卡片将其归 null 并带档案/圈子/会话建议', () => {
    const persons = ref([
      mkPerson({ id: 'a', name: '甲', contactCadenceDays: 7, circles: ['同学'], profile: { title: '工程师' } }),
      mkPerson({ id: 'b', name: '乙' }),
    ])
    const f = useRelationHallFilters(persons)
    const c = useRelationHallCadence(persons, ref([]), ref([]), f.filteredPersons)
    expect(c.cadenceByPerson.value.get('a')?.state).not.toBe('none')
    expect(c.cadenceByPerson.value.get('b')?.state).toBe('none')
    expect(c.personCards.value).toHaveLength(2)
    expect(c.personCards.value[0].circles).toEqual(['同学'])
    expect(c.personCards.value[1].cadence).toBeNull()
    expect(c.cadenceSummary.value.withCadence).toBe(1)
  })

  it('promptOpenId 同一时刻只展开一张', async () => {
    const persons = ref([mkPerson()])
    const f = useRelationHallFilters(persons)
    const c = useRelationHallCadence(persons, ref([]), ref([]), f.filteredPersons)
    c.togglePrompt('a')
    expect(c.promptOpenId.value).toBe('a')
    c.togglePrompt('b')
    expect(c.promptOpenId.value).toBe('b')
    c.togglePrompt('b')
    expect(c.promptOpenId.value).toBeNull()
    await nextTick()
  })
})

describe('useRelationHallQuickLog', () => {
  it('选人/选类型/保存：落库并同步 lastContact，草稿清空', async () => {
    const persons = ref([mkPerson({ id: 'a', name: '甲', closeness: 0.9 })])
    const interactions = ref<any[]>([])
    const record = vi.fn()
    const sync = vi.fn()
    const q = useRelationHallQuickLog(persons, interactions as any, { record: record as any, syncLastContact: sync })
    expect(q.quickCanSave.value).toBe(false)
    q.openQuickLog()
    q.pickQuickPerson('a')
    q.pickQuickKind('call')
    q.quickDraft.summary = '  通了电话  '
    expect(q.quickCanSave.value).toBe(true)
    q.saveQuickLog()
    expect(record).toHaveBeenCalledWith('a', 'call', 'neutral', '通了电话')
    expect(sync).toHaveBeenCalledWith('a')
    expect(q.quickDraft.personId).toBeNull()
    expect(q.quickSaved.value).toBe(true)
    q.pickQuickPerson('a')
    expect(q.quickSaved.value).toBe(false)
    expect(q.quickCandidates.value).toHaveLength(1)
    expect(q.quickHasMore.value).toBe(false)
    await nextTick()
  })

  it('超过 8 人时默认截断，展开后显示全部', () => {
    const persons = ref(Array.from({ length: 10 }, (_, i) => mkPerson({ id: `p${i}`, name: `人${i}` })))
    const q = useRelationHallQuickLog(persons, ref([]) as any, { record: vi.fn(), syncLastContact: vi.fn() })
    expect(q.quickCandidates.value).toHaveLength(8)
    expect(q.quickHasMore.value).toBe(true)
    q.quickShowAll.value = true
    expect(q.quickCandidates.value).toHaveLength(10)
  })
})

describe('useRelationHallDedupe', () => {
  it('合并：迁移互动/纪念日 → 替换保留方 → 删除并入方 → 清空目标', () => {
    const persons = ref([
      mkPerson({ id: 'a', name: '张三', notes: '老同学', tags: ['x'] }),
      mkPerson({ id: 'b', name: '张三' }),
    ])
    const reassignJournal = vi.fn()
    const reassignAnniversaries = vi.fn()
    const replace = vi.fn()
    const remove = vi.fn()
    const d = useRelationHallDedupe(persons, { reassignJournal, reassignAnniversaries, replace, remove })
    expect(d.duplicateCandidates.value).toHaveLength(1)
    d.confirmMerge(d.duplicateCandidates.value[0])
    expect(d.mergePlan.value?.keep.id).toBe('a')
    expect(d.mergePlan.value?.drop.id).toBe('b')
    d.doMerge()
    expect(reassignJournal).toHaveBeenCalledWith('b', 'a')
    expect(reassignAnniversaries).toHaveBeenCalledWith('b', 'a')
    expect(replace).toHaveBeenCalledTimes(1)
    expect(remove).toHaveBeenCalledWith('b')
    expect(d.mergeTarget.value).toBeNull()
  })
})

describe('useRelationHallReachOut', () => {
  it('聚合触达清单与来源 chip，点击项回调对应人物', () => {
    const persons = ref([mkPerson({ id: 'a', name: '甲', contactCadenceDays: 7 })])
    const interactions = ref<any[]>([])
    const anniversaries = ref<any[]>([])
    const onFocus = vi.fn()
    const r = useRelationHallReachOut(persons, interactions as any, anniversaries as any, onFocus)
    expect(r.reachOutBoard.value).toBeTruthy()
    expect(Array.isArray(r.reachOutChips.value)).toBe(true)
    r.focusReachOut('a')
    expect(onFocus).toHaveBeenCalledWith(persons.value[0])
    r.focusReachOut('missing')
    expect(onFocus).toHaveBeenCalledTimes(1)
  })
})

describe('useRelationHallNetwork', () => {
  it('径向布局坐标 / 家脉过滤 / 成员横坐标', () => {
    const persons = ref([
      mkPerson({ id: 'a', relation: 'family', name: '父' }),
      mkPerson({ id: 'b', relation: 'friend', name: '友' }),
    ])
    const n = useRelationHallNetwork(persons)
    expect(n.networkLayout.value).toHaveLength(2)
    expect(n.networkLayout.value[0]).toMatchObject({ id: 'a', x: 200, y: 60, name: '父' })
    expect(n.familyMembers.value.map(p => p.id)).toEqual(['a'])
    expect(n.memberX(0)).toBe(300)
    expect(n.svgWidth).toBe(600)
    n.hoveredPerson.value = n.networkLayout.value[1]
    expect(n.hoveredPerson.value.id).toBe('b')
  })
})

describe('useRelationHallMemorial', () => {
  it('新增留座：trim 字段、补时间戳、重置表单；空名拒绝', () => {
    const seats = ref<any[]>([])
    const add = vi.fn((s: any) => { seats.value = [...seats.value, s] })
    const m = useRelationHallMemorial({ seats, add } as any)
    expect(m.MEMORIAL_REASONS.map(r => r.value)).toEqual(['passed', 'lost', 'far'])
    m.newMemorial.name = '  外婆  '
    m.newMemorial.relation = '  家人 '
    m.newMemorial.message = '  想念  '
    m.addMemorial()
    expect(add).toHaveBeenCalledTimes(1)
    expect(seats.value[0]).toMatchObject({ name: '外婆', relation: '家人', message: '想念', reason: 'passed' })
    expect(typeof seats.value[0].createdAt).toBe('number')
    expect(m.newMemorial.name).toBe('')
    m.addMemorial()
    expect(add).toHaveBeenCalledTimes(1)
  })
})

describe('useRelationHallProfileForm', () => {
  it('新建 / 编辑 / 保存走原有 rel 接口，圈子增删与预设保持', () => {
    const persons = ref([mkPerson({ id: 'a', name: '旧名', closeness: 0.7 })])
    const create = vi.fn()
    const update = vi.fn()
    const f = useRelationHallProfileForm({ persons, create, update } as any)

    f.editPerson(persons.value[0])
    expect(f.showModal.value).toBe(true)
    expect(f.editing.value).toBe(true)
    expect(f.form.name).toBe('旧名')
    expect(f.form.closeness).toBe(0.7)
    f.form.name = '  新名  '
    f.savePerson()
    expect(update).toHaveBeenCalledWith('a', expect.objectContaining({ name: '  新名  ', circles: [] }))

    f.openCreate()
    expect(f.editing.value).toBe(false)
    expect(f.form.name).toBe('')
    f.newCircle.value = '  同学  '
    f.addCircle()
    expect(f.form.circles).toEqual(['同学'])
    f.toggleCircle('同学')
    expect(f.form.circles).toEqual([])
    f.form.circles.push('同事')
    f.removeCircle('同事')
    expect(f.form.circles).toEqual([])
    f.form.name = '新人'
    f.savePerson()
    expect(create).toHaveBeenCalledWith('新人', 'friend')
    expect(update).toHaveBeenCalledTimes(2)
    expect(f.showModal.value).toBe(false)
  })
})
