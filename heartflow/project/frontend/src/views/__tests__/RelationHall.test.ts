// ============================================================
// RelationHall 视图测试
// ============================================================
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'

// 模拟 storage
const mockStore: Record<string, any> = {}
const mockGetKV = vi.fn((_key: string, def: any) => mockStore[_key] ?? def)
const mockSetKV = vi.fn((key: string, val: any) => { mockStore[key] = val })

vi.mock('../../engine/storage', () => ({
  storage: {
    getKV: (...args: any[]) => (mockGetKV as any)(...args),
    setKV: (...args: any[]) => (mockSetKV as any)(...args),
    getConfig: () => ({
      display: {
        trendNoteCount: 20,
        titleTruncateLength: 8,
        excerptTruncateLength: 80,
        tagDisplayCount: 2,
        statsWindowDays: 30,
        searchResultLimit: 10,
        dreamStorageLimit: 100,
        cleanupThresholdDays: 30,
        moveTrajectoryCount: 20,
        healthRecentSleepCount: 14,
        healthRecentExerciseCount: 30,
        healthRecentMealCount: 5,
        noteMaxLength: 100,
      },
      health: {
        exerciseTarget: 150,
        sleepTarget: 7,
        sleepMinThreshold: 6,
        sleepCriticalThreshold: 5,
        sleepExcellentThreshold: 7.5,
      },
      worklog: {
        overtimeRate: 1.5,
        nightRate: 1.3,
        defaultStart: '09:00',
        defaultEnd: '18:00',
        trendDays: 30,
        trendMonths: 6,
        recentShiftLimit: 15,
      },
    }),
  },
}))

// 共享人员列表
const mockPersons = ref<any[]>([])

vi.mock('../../modules/relation', () => ({
  useRelation: () => ({
    persons: mockPersons,
    load: () => {},
    remove: (id: string) => { mockPersons.value = mockPersons.value.filter((p: any) => p.id !== id) },
    create: (name: string, relation: string) => {
      const p = { id: 'p_new', name, relation, color: '#7c5cfc', closeness: 0.3, notes: '', tags: [], importantDates: [], createdAt: '', updatedAt: '' }
      mockPersons.value = [...mockPersons.value, p]
      return p
    },
    update: (id: string, data: Record<string, any>) => {
      const p = mockPersons.value.find((x: any) => x.id === id)
      if (p) Object.assign(p, data)
    },
    replace: (person: any) => {
      const idx = mockPersons.value.findIndex((x: any) => x.id === person.id)
      if (idx !== -1) mockPersons.value[idx] = person
    },
  }),
}))

// 关系可视化洞察（INCR-367）：视图级用 stub 断言挂载；面板逻辑由组件专项测试 + 引擎验证背书
vi.mock('../../components/RelationInsightPanel.vue', () => ({
  default: {
    name: 'RelationInsightPanel',
    template: '<div class="rip-stub" data-test="rip">关系洞察</div>',
    props: ['persons'],
  },
}))

async function getWrapper() {
  const { default: RelationHall } = await import('../RelationHall.vue')
  return mount(RelationHall)
}

describe('RelationHall 视图', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockPersons.value = []
  })

  it('渲染标题', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('羁绊之厅')
  })

  it('空状态显示提示', async () => {
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('还没有记录')
  })

  it('有人员时显示卡片', async () => {
    mockPersons.value = [
      { id: 'p1', name: '张三', relation: 'friend', color: '#7c5cfc', closeness: 0.8, notes: '好朋友', importantDates: [] },
    ]
    const wrapper = await getWrapper()
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('张三')
    expect(wrapper.text()).toContain('朋友')
  })

  it('显示亲密值', async () => {
    mockPersons.value = [
      { id: 'p1', name: '张三', relation: 'friend', color: '#7c5cfc', closeness: 0.75, notes: '', importantDates: [] },
    ]
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('75%')
  })

  it('显示网络图', async () => {
    mockPersons.value = [
      { id: 'p1', name: '张三', relation: 'friend', color: '#7c5cfc', closeness: 0.5, notes: '', importantDates: [], tags: [] },
      { id: 'p2', name: '李四', relation: 'family', color: '#4f8cff', closeness: 0.5, notes: '', importantDates: [], tags: [] },
    ]
    const wrapper = await getWrapper()
    const nodes = wrapper.findAll('.net-node-group')
    expect(nodes).toHaveLength(2)
    expect(nodes[0].text()).toContain('张三')
    // 亲密度弧的 transform 必须绑定真实坐标（此前字面量 p.x/p.y 产生 SVG 解析错误）
    const arc = nodes[0].find('circle[stroke-dasharray]')
    expect(arc.attributes('transform')).toBe('rotate(-90, 200, 60)')
  })

  it('删除人员', async () => {
    mockPersons.value = [
      { id: 'p1', name: '待删除', relation: 'friend', color: '#7c5cfc', closeness: 0.5, notes: '', importantDates: [] },
    ]
    const wrapper = await getWrapper()
    await wrapper.find('.card-del').trigger('click')
    expect(mockPersons.value).toHaveLength(0)
  })

  it('点击"添加"打开创建表单', async () => {
    const wrapper = await getWrapper()
    await wrapper.find('.btn-new').trigger('click')
    await wrapper.vm.$nextTick()
    // 内容通过 Teleport 到 body
    const overlay = document.querySelector('.modal-overlay')
    expect(overlay).not.toBeNull()
    expect(overlay!.textContent).toContain('添加')
  })

  it('显示重要日期', async () => {
    mockPersons.value = [
      { id: 'p1', name: '张三', relation: 'friend', color: '#7c5cfc', closeness: 0.5, notes: '', importantDates: [{ label: '生日', date: '01-01' }] },
    ]
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('生日')
    expect(wrapper.text()).toContain('01-01')
  })

  it('显示备注', async () => {
    mockPersons.value = [
      { id: 'p1', name: '张三', relation: 'friend', color: '#7c5cfc', closeness: 0.5, notes: '多年好友', importantDates: [] },
    ]
    const wrapper = await getWrapper()
    expect(wrapper.text()).toContain('多年好友')
  })

  // ---- 搜索 ----

  it('有数据时显示搜索输入框', async () => {
    mockPersons.value = [
      { id: 'p1', name: '张三', relation: 'friend', color: '#7c5cfc', closeness: 0.5, notes: '', importantDates: [], tags: [] },
    ]
    const wrapper = await getWrapper()
    expect(wrapper.find('.rh-search-input').exists()).toBe(true)
  })

  it('搜索过滤姓名', async () => {
    mockPersons.value = [
      { id: 'p1', name: '张三', relation: 'friend', color: '#7c5cfc', closeness: 0.5, notes: '', importantDates: [], tags: [] },
      { id: 'p2', name: '李四', relation: 'family', color: '#4f8cff', closeness: 0.9, notes: '', importantDates: [], tags: [] },
    ]
    const wrapper = await getWrapper()
    const input = wrapper.find('.rh-search-input')
    await input.setValue('张三')
    // 检查卡片列表而非概览（概览不受搜索影响）
    const grid = wrapper.find('.person-grid')
    expect(grid.text()).toContain('张三')
    expect(grid.text()).not.toContain('李四')
  })

  it('搜索过滤备注', async () => {
    mockPersons.value = [
      { id: 'p1', name: '张三', relation: 'friend', color: '#7c5cfc', closeness: 0.5, notes: '大学同学', importantDates: [], tags: [] },
      { id: 'p2', name: '李四', relation: 'family', color: '#4f8cff', closeness: 0.9, notes: '家人', importantDates: [], tags: [] },
    ]
    const wrapper = await getWrapper()
    const input = wrapper.find('.rh-search-input')
    await input.setValue('大学')
    const grid = wrapper.find('.person-grid')
    expect(grid.text()).toContain('张三')
    expect(grid.text()).not.toContain('李四')
  })

  it('搜索过滤标签', async () => {
    mockPersons.value = [
      { id: 'p1', name: '张三', relation: 'friend', color: '#7c5cfc', closeness: 0.5, notes: '', importantDates: [], tags: ['同事', '项目组'] },
      { id: 'p2', name: '李四', relation: 'family', color: '#4f8cff', closeness: 0.9, notes: '', importantDates: [], tags: ['家人'] },
    ]
    const wrapper = await getWrapper()
    const input = wrapper.find('.rh-search-input')
    await input.setValue('项目')
    const grid = wrapper.find('.person-grid')
    expect(grid.text()).toContain('张三')
    expect(grid.text()).not.toContain('李四')
  })

  // ---- 关系筛选 ----

  it('显示关系筛选按钮', async () => {
    mockPersons.value = [
      { id: 'p1', name: '张三', relation: 'friend', color: '#7c5cfc', closeness: 0.5, notes: '', importantDates: [], tags: [] },
    ]
    const wrapper = await getWrapper()
    const filters = wrapper.findAll('.rh-rel-filter')
    // 全部 + 6种关系类型 = 7
    expect(filters.length).toBe(7)
    expect(filters[0].text()).toBe('全部')
  })

  it('关系筛选只显示对应关系的人', async () => {
    mockPersons.value = [
      { id: 'p1', name: '张三', relation: 'friend', color: '#7c5cfc', closeness: 0.5, notes: '', importantDates: [], tags: [] },
      { id: 'p2', name: '李四', relation: 'family', color: '#4f8cff', closeness: 0.9, notes: '', importantDates: [], tags: [] },
    ]
    const wrapper = await getWrapper()
    const filters = wrapper.findAll('.rh-rel-filter')
    // 第2个按钮是"家人" (全部=0, 家人=1, 伴侣=2, 朋友=3...)
    const familyBtn = filters[1]
    await familyBtn.trigger('click')
    expect(familyBtn.classes()).toContain('active')
    const grid = wrapper.find('.person-grid')
    expect(grid.text()).toContain('李四')
    expect(grid.text()).not.toContain('张三')
  })

  // ---- 亲密度排序 ----

  it('排序选择器默认显示亲密度降序', async () => {
    mockPersons.value = [
      { id: 'p1', name: '张三', relation: 'friend', color: '#7c5cfc', closeness: 0.5, notes: '', importantDates: [], tags: [] },
    ]
    const wrapper = await getWrapper()
    const select = wrapper.find('.rh-sort-select')
    expect(select.exists()).toBe(true)
    expect((select.element as HTMLSelectElement).value).toBe('closeness-desc')
  })

  it('亲密度降序排列', async () => {
    mockPersons.value = [
      { id: 'p1', name: '张三', relation: 'friend', color: '#7c5cfc', closeness: 0.3, notes: '', importantDates: [], tags: [] },
      { id: 'p2', name: '李四', relation: 'family', color: '#4f8cff', closeness: 0.9, notes: '', importantDates: [], tags: [] },
      { id: 'p3', name: '王五', relation: 'colleague', color: '#34d399', closeness: 0.6, notes: '', importantDates: [], tags: [] },
    ]
    const wrapper = await getWrapper()
    await wrapper.vm.$nextTick()
    const cards = wrapper.findAll('.person-card')
    // 默认降序: 李四(0.9) → 王五(0.6) → 张三(0.3)
    expect(cards[0].text()).toContain('李四')
    expect(cards[1].text()).toContain('王五')
    expect(cards[2].text()).toContain('张三')
  })

  // ============================================================
  // Tab 切换
  // ============================================================

  it('渲染3个选项卡', async () => {
    const wrapper = await getWrapper()
    const tabs = wrapper.findAll('.rh-tab')
    expect(tabs).toHaveLength(3)
    expect(tabs[0].text()).toContain('关系网')
    expect(tabs[1].text()).toContain('家脉树')
    expect(tabs[2].text()).toContain('留座')
  })

  it('默认选中关系网选项卡', async () => {
    const wrapper = await getWrapper()
    const tabs = wrapper.findAll('.rh-tab')
    expect(tabs[0].classes()).toContain('active')
  })

  // ============================================================
  // 家脉树 Tab
  // ============================================================

  it('家脉树选项卡显示家人成员', async () => {
    mockPersons.value = [
      { id: 'p1', name: '张三', relation: 'family', color: '#4f8cff', closeness: 0.5, notes: '', importantDates: [] },
      { id: 'p2', name: '李四', relation: 'family', color: '#4f8cff', closeness: 0.9, notes: '', importantDates: [] },
      { id: 'p3', name: '王五', relation: 'friend', color: '#7c5cfc', closeness: 0.5, notes: '', importantDates: [] },
    ]
    const wrapper = await getWrapper()
    const familyBtn = wrapper.findAll('.rh-tab')[1]
    await familyBtn.trigger('click')
    await wrapper.vm.$nextTick()
    // 仅检查家脉树SVG中的成员名称，而非全页文本（全页文本包含概览卡片）
    const memberNames = wrapper.findAll('.ft-member-name')
    expect(memberNames).toHaveLength(2)
    expect(memberNames[0].text()).toBe('张三')
    expect(memberNames[1].text()).toBe('李四')
  })

  it('家脉树无家人时显示空提示', async () => {
    mockPersons.value = [
      { id: 'p1', name: '张三', relation: 'friend', color: '#7c5cfc', closeness: 0.5, notes: '', importantDates: [] },
    ]
    const wrapper = await getWrapper()
    const familyBtn = wrapper.findAll('.rh-tab')[1]
    await familyBtn.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('暂无家人记录')
  })

  it('家脉树显示成员首字', async () => {
    mockPersons.value = [
      { id: 'p1', name: '父亲', relation: 'family', color: '#4f8cff', closeness: 0.9, notes: '', importantDates: [] },
      { id: 'p2', name: '母亲', relation: 'family', color: '#4f8cff', closeness: 0.85, notes: '', importantDates: [] },
    ]
    const wrapper = await getWrapper()
    const familyBtn = wrapper.findAll('.rh-tab')[1]
    await familyBtn.trigger('click')
    await wrapper.vm.$nextTick()
    const initials = wrapper.findAll('.ft-member-initial')
    expect(initials).toHaveLength(2)
    expect(initials[0].text()).toBe('父')
    expect(initials[1].text()).toBe('母')
  })

  it('家脉树显示SVG根节点', async () => {
    mockPersons.value = [
      { id: 'p1', name: '父亲', relation: 'family', color: '#4f8cff', closeness: 0.9, notes: '', importantDates: [] },
    ]
    const wrapper = await getWrapper()
    const familyBtn = wrapper.findAll('.rh-tab')[1]
    await familyBtn.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.ft-svg').exists()).toBe(true)
    expect(wrapper.find('.ft-root-circle').exists()).toBe(true)
    expect(wrapper.find('.ft-root-text').text()).toBe('你')
  })

  // ============================================================
  // 留座 Tab
  // ============================================================

  it('留座选项卡显示添加表单', async () => {
    const wrapper = await getWrapper()
    const memorialBtn = wrapper.findAll('.rh-tab')[2]
    await memorialBtn.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('添加留座')
    expect(wrapper.find('.ms-form').exists()).toBe(true)
  })

  it('留座可以添加新纪念座位', async () => {
    mockGetKV.mockReturnValue([])
    const wrapper = await getWrapper()
    const memorialBtn = wrapper.findAll('.rh-tab')[2]
    await memorialBtn.trigger('click')
    await wrapper.vm.$nextTick()

    // 填写表单
    const nameInput = wrapper.find('.ms-input')
    await nameInput.setValue('怀念的人')

    // 点击提交
    const submitBtn = wrapper.find('.ms-submit')
    await submitBtn.trigger('click')
    await wrapper.vm.$nextTick()

    // 验证留座已添加
    expect(wrapper.text()).toContain('怀念的人')
    // setKV 应该被调用
    expect(mockSetKV).toHaveBeenCalled()
  })

  it('留座添加后显示在列表中', async () => {
    mockGetKV.mockReturnValue([])
    const wrapper = await getWrapper()
    const memorialBtn = wrapper.findAll('.rh-tab')[2]
    await memorialBtn.trigger('click')
    await wrapper.vm.$nextTick()

    const nameInput = wrapper.findAll('.ms-input')[0]
    const relInput = wrapper.findAll('.ms-input')[1]
    await nameInput.setValue('远方的朋友')
    await relInput.setValue('好友')

    const submitBtn = wrapper.find('.ms-submit')
    await submitBtn.trigger('click')
    await wrapper.vm.$nextTick()

    // 检查列表中显示
    const nameEl = wrapper.find('.ms-card-name')
    expect(nameEl.text()).toBe('远方的朋友')
    const relEl = wrapper.find('.ms-card-rel')
    expect(relEl.text()).toBe('好友')
  })

  it('留座选项卡显示原因标签', async () => {
    mockGetKV.mockReturnValue([])
    const wrapper = await getWrapper()
    const memorialBtn = wrapper.findAll('.rh-tab')[2]
    await memorialBtn.trigger('click')
    await wrapper.vm.$nextTick()

    // 默认选中"已故"
    const reasonBtns = wrapper.findAll('.ms-reason-btn')
    expect(reasonBtns).toHaveLength(3)
    expect(reasonBtns[0].classes()).toContain('active')
    expect(reasonBtns[0].text()).toContain('已故')

    // 切换原因
    await reasonBtns[1].trigger('click')
    expect(reasonBtns[1].classes()).toContain('active')
    expect(reasonBtns[0].classes()).not.toContain('active')
  })

  // ============================================================
  // 集成：纪念日与羁绊健康（INCR-277 补挂载孤儿组件 AnniversaryHealthPanel）
  // ============================================================

  describe('集成：纪念日与羁绊健康', () => {
    /** 相对今天偏移 days 天的日期字符串（与引擎 getNextDate 以今天为锚的语义一致） */
    function dateOffset(days: number): string {
      const d = new Date(Date.now() + days * 86400000)
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }

    function seedPersons() {
      mockPersons.value = [
        { id: 'p1', name: '张三', relation: 'friend', color: '#7c5cfc', closeness: 0.8, notes: '好朋友', importantDates: [], tags: [], lastContact: null, createdAt: '2026-01-01', updatedAt: '2026-01-01' },
        { id: 'p2', name: '李四', relation: 'family', color: '#4f8cff', closeness: 0.9, notes: '家人', importantDates: [], tags: [], lastContact: null, createdAt: '2026-01-01', updatedAt: '2026-01-01' },
      ]
    }

    beforeEach(() => {
      // 既有用例会用 mockGetKV.mockReturnValue([]) 替换实现 → 恢复为读 mockStore
      mockGetKV.mockImplementation((_key: string, def: any) => mockStore[_key] ?? def)
      // 清空跨用例残留的 mockStore（既有用例 setKV 写入的键）
      for (const k of Object.keys(mockStore)) delete mockStore[k]
    })

    it('无人物无纪念日时展示标题与空态', async () => {
      const wrapper = await getWrapper()
      expect(wrapper.text()).toContain('纪念日与羁绊健康')
      expect(wrapper.text()).toContain('总纪念日')
      // 空态统一复用共享 EmptyState：主文案与引导语分层呈现
      expect(wrapper.text()).toContain('暂无纪念日')
      expect(wrapper.text()).toContain('在下方添加第一个纪念日。')
      expect(wrapper.text()).toContain('还没有人物数据')
      expect(wrapper.text()).toContain('添加羁绊后，在这里查看关系健康。')
    })

    it('有纪念日时展示统计与列表（标题/人物/日期）', async () => {
      seedPersons()
      mockStore['hf:relation_anniversaries'] = [
        { id: 'a1', personId: 'p1', title: '相识纪念日', date: '2026-05-01', type: 'meet', recurring: true, reminderDays: 3, createdAt: '2026-01-01' },
      ]
      const wrapper = await getWrapper()
      expect(wrapper.text()).toContain('总纪念日')
      const ann = wrapper.find('.ahp-ann')
      expect(ann.text()).toContain('相识纪念日')
      expect(ann.text()).toContain('张三')
      expect(ann.text()).toContain('2026-05-01')
    })

    it('通过表单添加纪念日并落库', async () => {
      seedPersons()
      const wrapper = await getWrapper()
      await wrapper.find('.ahp-select').setValue('p1')
      await wrapper.findAll('.ahp-input')[0].setValue('结缘纪念日')
      await wrapper.findAll('.ahp-input')[1].setValue(dateOffset(30))
      await wrapper.find('.ahp-save').trigger('click')
      await wrapper.vm.$nextTick()
      expect(wrapper.find('.ahp-ann').text()).toContain('结缘纪念日')
      expect(mockStore['hf:relation_anniversaries']).toHaveLength(1)
      expect(mockStore['hf:relation_anniversaries'][0].personId).toBe('p1')
    })

    it('即将到来与需提醒区块展示临近纪念日', async () => {
      seedPersons()
      mockStore['hf:relation_anniversaries'] = [
        { id: 'a1', personId: 'p1', title: '相识纪念日', date: dateOffset(5), type: 'meet', recurring: true, reminderDays: 10, createdAt: '2026-01-01' },
      ]
      const wrapper = await getWrapper()
      expect(wrapper.text()).toContain('即将到来')
      expect(wrapper.text()).toContain('相识纪念日')
      expect(wrapper.text()).toContain('天后')
      expect(wrapper.text()).toContain('需提醒')
    })

    it('关系健康区块展示人物分数与等级', async () => {
      seedPersons()
      mockStore['hf:relation_interactions'] = [
        { id: 'i1', personId: 'p1', kind: 'meeting', date: new Date().toISOString(), mood: 'positive', summary: '见面', tags: [], createdAt: new Date().toISOString() },
      ]
      const wrapper = await getWrapper()
      const health = wrapper.find('.ahp-health')
      expect(health.text()).toContain('张三')
      // 频率 1→10 + 今天互动→30 + 无纪念日→0 + 亲密度 0.8→8 = 48 → 需关注
      expect(health.text()).toContain('48')
      expect(health.text()).toContain('需关注')
    })

    it('删除纪念日后列表回到空态', async () => {
      seedPersons()
      mockStore['hf:relation_anniversaries'] = [
        { id: 'a1', personId: 'p1', title: '待删纪念日', date: '2026-05-01', type: 'custom', recurring: false, reminderDays: 0, createdAt: '2026-01-01' },
      ]
      const wrapper = await getWrapper()
      await wrapper.find('.ahp-ann-del').trigger('click')
      await wrapper.vm.$nextTick()
      expect(wrapper.text()).toContain('暂无纪念日')
      expect(wrapper.text()).toContain('在下方添加第一个纪念日。')
      expect(mockStore['hf:relation_anniversaries']).toHaveLength(0)
    })
  })

  // ============================================================
  // 集成：关系可视化洞察（INCR-367 补挂载孤儿引擎）
  // ============================================================

  describe('集成：关系可视化洞察', () => {
    it('无人物时不渲染关系洞察面板', async () => {
      const wrapper = await getWrapper()
      expect(wrapper.find('[data-test="rip"]').exists()).toBe(false)
    })

    it('有人物时渲染关系洞察面板', async () => {
      mockPersons.value = [
        { id: 'p1', name: '张三', relation: 'friend', color: '#7c5cfc', closeness: 0.8, notes: '好朋友', importantDates: [] },
      ]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      const rip = wrapper.find('[data-test="rip"]')
      expect(rip.exists()).toBe(true)
      expect(rip.text()).toContain('关系洞察')
    })
  })

  // ============================================================
  // 集成：联系节奏（INCR-540）
  // ============================================================

  describe('集成：联系节奏', () => {
    const DAY = 86400000
    function daysAgoIso(n: number): string {
      return new Date(Date.now() - n * DAY).toISOString()
    }
    function personWithCadence(over: Record<string, any> = {}) {
      return {
        id: 'p1',
        name: '张三',
        relation: 'friend',
        color: '#7c5cfc',
        closeness: 0.5,
        notes: '',
        importantDates: [],
        tags: [],
        contactCadenceDays: 7,
        lastContact: daysAgoIso(10),
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        ...over,
      }
    }
    /** 弹窗经 Teleport 到 body，取最后一个 overlay 避免跨用例残留干扰 */
    function lastOverlay(): Element | null {
      const all = document.querySelectorAll('.modal-overlay')
      return all.length ? all[all.length - 1] : null
    }

    it('已逾期的人卡片展示节奏徽标', async () => {
      mockPersons.value = [personWithCadence()]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      const chip = wrapper.find('.card-cadence')
      expect(chip.exists()).toBe(true)
      expect(chip.text()).toContain('已逾期')
      expect(chip.classes()).toContain('cadence-overdue')
    })

    it('未设节奏的人不显示节奏徽标', async () => {
      mockPersons.value = [
        { id: 'p1', name: '张三', relation: 'friend', color: '#7c5cfc', closeness: 0.5, notes: '', importantDates: [], tags: [] },
      ]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('.card-cadence').exists()).toBe(false)
    })

    it('有逾期联系人时展示提醒横幅（含姓名与逾期天数）', async () => {
      mockPersons.value = [personWithCadence()]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      const alert = wrapper.find('.rh-cadence-alert')
      expect(alert.exists()).toBe(true)
      expect(alert.text()).toContain('张三')
      expect(alert.text()).toContain('逾期 3 天')
    })

    it('无逾期联系人不展示提醒横幅', async () => {
      mockPersons.value = [personWithCadence({ lastContact: daysAgoIso(1) })]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('.rh-cadence-alert').exists()).toBe(false)
    })

    it('编辑弹窗展示节奏选择并预选已设节奏', async () => {
      mockPersons.value = [personWithCadence({ contactCadenceDays: 30, lastContact: daysAgoIso(1) })]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      await wrapper.find('.person-card').trigger('click')
      await wrapper.vm.$nextTick()
      const overlay = lastOverlay()
      expect(overlay).not.toBeNull()
      const btns = Array.from(overlay!.querySelectorAll('.cadence-btn')) as HTMLElement[]
      // 不设 + 6 个预设
      expect(btns.length).toBe(7)
      const active = btns.find((b) => b.classList.contains('active'))
      expect(active?.textContent).toContain('每月')
    })

    it('点击节奏预设切换选中态', async () => {
      mockPersons.value = [personWithCadence({ contactCadenceDays: 30, lastContact: daysAgoIso(1) })]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      await wrapper.find('.person-card').trigger('click')
      await wrapper.vm.$nextTick()
      const overlay = lastOverlay()!
      const btns = Array.from(overlay.querySelectorAll('.cadence-btn')) as HTMLElement[]
      const weekly = btns.find((b) => b.textContent?.includes('每周'))!
      weekly.click()
      await wrapper.vm.$nextTick()
      expect(weekly.classList.contains('active')).toBe(true)
      const monthly = btns.find((b) => b.textContent?.includes('每月'))!
      expect(monthly.classList.contains('active')).toBe(false)
    })
  })

  // ============================================================
  // 集成：今日触达（INCR-541）
  // ============================================================

  describe('集成：今日触达', () => {
    const DAY = 86400000
    function daysAgoIso(n: number): string {
      return new Date(Date.now() - n * DAY).toISOString()
    }
    function mkPerson(over: Record<string, any> = {}) {
      return {
        id: 'p1',
        name: '张三',
        relation: 'friend',
        color: '#7c5cfc',
        closeness: 0.5,
        notes: '',
        importantDates: [],
        tags: [],
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        ...over,
      }
    }

    beforeEach(() => {
      // 恢复为读 mockStore，并清空跨用例残留（既有用例 setKV 写入的键）
      mockGetKV.mockImplementation((_key: string, def: any) => mockStore[_key] ?? def)
      for (const k of Object.keys(mockStore)) delete mockStore[k]
    })

    it('无人物时展示标题与空态', async () => {
      const wrapper = await getWrapper()
      expect(wrapper.find('.rh-reachout').exists()).toBe(true)
      expect(wrapper.text()).toContain('今日触达')
      expect(wrapper.find('.ro-empty').exists()).toBe(true)
    })

    it('节奏逾期的人进入今日触达清单', async () => {
      mockPersons.value = [mkPerson({ contactCadenceDays: 7, lastContact: daysAgoIso(10) })]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('.ro-empty').exists()).toBe(false)
      const item = wrapper.find('.ro-item')
      expect(item.exists()).toBe(true)
      expect(item.find('.ro-name').text()).toBe('张三')
      expect(item.find('.ro-tag').text()).toBe('该联系了')
      expect(item.text()).toContain('已逾期 3 天')
    })

    it('长期未联系（无节奏）的人进入清单', async () => {
      mockPersons.value = [mkPerson()]
      mockStore['hf:relation_interactions'] = [
        { id: 'i1', personId: 'p1', kind: 'message', date: daysAgoIso(90), mood: 'positive', summary: '', tags: [], createdAt: daysAgoIso(90) },
      ]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      const item = wrapper.find('.ro-item')
      expect(item.exists()).toBe(true)
      expect(item.find('.ro-tag').text()).toBe('久未联系')
      expect(item.text()).toContain('90 天未联系')
    })

    it('纪念日临近的人进入清单', async () => {
      mockPersons.value = [mkPerson()]
      const d = new Date(Date.now() + 5 * DAY)
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      mockStore['hf:relation_anniversaries'] = [
        { id: 'a1', personId: 'p1', title: '相识纪念日', date: dateStr, type: 'meet', recurring: true, reminderDays: 3, createdAt: '2026-01-01' },
      ]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      const item = wrapper.find('.ro-item')
      expect(item.exists()).toBe(true)
      expect(item.find('.ro-tag').text()).toBe('纪念日临近')
      expect(item.text()).toContain('相识纪念日')
    })

    it('展示各来源命中人数芯片', async () => {
      mockPersons.value = [mkPerson({ contactCadenceDays: 7, lastContact: daysAgoIso(10) })]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      const chips = wrapper.findAll('.ro-chip')
      expect(chips.length).toBe(1)
      expect(chips[0].text()).toContain('该联系了')
      expect(chips[0].text()).toContain('1')
    })

    it('点击触达项打开该人编辑弹窗', async () => {
      mockPersons.value = [mkPerson({ contactCadenceDays: 7, lastContact: daysAgoIso(10) })]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      await wrapper.find('.ro-item').trigger('click')
      await wrapper.vm.$nextTick()
      const overlays = document.querySelectorAll('.modal-overlay')
      const overlay = overlays[overlays.length - 1]
      expect(overlay).not.toBeNull()
      expect(overlay!.textContent).toContain('编辑')
    })

    it('未命中任何来源的人不进清单', async () => {
      mockPersons.value = [mkPerson({ contactCadenceDays: 30, lastContact: daysAgoIso(1) })]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('.ro-item').exists()).toBe(false)
      expect(wrapper.find('.ro-empty').exists()).toBe(true)
    })
  })

  // ============================================================
  // 集成：联系人档案（INCR-544）
  // ============================================================

  describe('集成：联系人档案', () => {
    function mkPerson(over: Record<string, any> = {}) {
      return {
        id: 'p1',
        name: '张三',
        relation: 'friend',
        color: '#7c5cfc',
        closeness: 0.5,
        notes: '',
        importantDates: [],
        tags: [],
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        ...over,
      }
    }
    function lastOverlay(): Element | null {
      const all = document.querySelectorAll('.modal-overlay')
      return all.length ? all[all.length - 1] : null
    }

    it('未填档案的卡片不展示档案区', async () => {
      mockPersons.value = [mkPerson()]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-test="card-profile"]').exists()).toBe(false)
    })

    it('已填档案的卡片展示档案摘要', async () => {
      mockPersons.value = [
        mkPerson({ profile: { title: '产品经理', company: '某某科技', location: '上海' } }),
      ]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      const profile = wrapper.find('[data-test="card-profile"]')
      expect(profile.exists()).toBe(true)
      expect(profile.text()).toContain('产品经理')
      expect(profile.text()).toContain('某某科技')
      expect(profile.text()).toContain('上海')
    })

    it('编辑弹窗展示 7 个档案字段并预填已有值', async () => {
      mockPersons.value = [mkPerson({ profile: { title: '设计师', metVia: '大学同学' } })]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      await wrapper.find('.person-card').trigger('click')
      await wrapper.vm.$nextTick()

      const overlay = lastOverlay()
      expect(overlay).not.toBeNull()
      expect(overlay!.textContent).toContain('档案')

      const inputs = Array.from(overlay!.querySelectorAll('[data-test^="profile-"]')) as HTMLInputElement[]
      expect(inputs).toHaveLength(7)
      expect((overlay!.querySelector('[data-test="profile-title"]') as HTMLInputElement).value).toBe('设计师')
      expect((overlay!.querySelector('[data-test="profile-metVia"]') as HTMLInputElement).value).toBe('大学同学')
      // 未填字段为空
      expect((overlay!.querySelector('[data-test="profile-company"]') as HTMLInputElement).value).toBe('')
    })

    it('保存时档案写回人物（空值被丢弃）', async () => {
      mockPersons.value = [mkPerson()]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      await wrapper.find('.person-card').trigger('click')
      await wrapper.vm.$nextTick()

      const overlay = lastOverlay()!
      const set = async (key: string, val: string) => {
        const el = overlay.querySelector(`[data-test="profile-${key}"]`) as HTMLInputElement
        el.value = val
        el.dispatchEvent(new Event('input'))
      }
      await set('title', ' 产品经理 ')
      await set('company', '某某科技')
      await wrapper.vm.$nextTick()

      const save = overlay.querySelector('.btn-save') as HTMLButtonElement
      save.click()
      await wrapper.vm.$nextTick()

      expect(mockPersons.value[0].profile).toEqual({ title: '产品经理', company: '某某科技' })
      // 保存后卡片出现档案摘要
      expect(wrapper.find('[data-test="card-profile"]').text()).toContain('产品经理')
    })
  })

  // ============================================================
  // 集成：圈子 / 分组（INCR-545）
  // ============================================================

  describe('集成：圈子', () => {
    function mkPerson(over: Record<string, any> = {}) {
      return {
        id: 'p1',
        name: '张三',
        relation: 'friend',
        color: '#7c5cfc',
        closeness: 0.5,
        notes: '',
        importantDates: [],
        tags: [],
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        ...over,
      }
    }
    function lastOverlay(): Element | null {
      const all = document.querySelectorAll('.modal-overlay')
      return all.length ? all[all.length - 1] : null
    }

    it('无人有圈子时不展示圈子筛选行', async () => {
      mockPersons.value = [mkPerson()]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-test="circle-filters"]').exists()).toBe(false)
    })

    it('有圈子时展示筛选行并带人数', async () => {
      mockPersons.value = [
        mkPerson({ id: 'p1', name: '张三', circles: ['大学同学'] }),
        mkPerson({ id: 'p2', name: '李四', circles: ['大学同学'] }),
        mkPerson({ id: 'p3', name: '王五', circles: ['前同事'] }),
      ]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      const filters = wrapper.find('[data-test="circle-filters"]')
      expect(filters.exists()).toBe(true)
      const chips = filters.findAll('.rh-circle-filter')
      // 全部 + 大学同学 + 前同事
      expect(chips).toHaveLength(3)
      const uni = chips.find((c) => c.text().includes('大学同学'))!
      expect(uni.text()).toContain('2')
    })

    it('点击圈子筛选只显示该圈成员', async () => {
      mockPersons.value = [
        mkPerson({ id: 'p1', name: '张三', circles: ['大学同学'] }),
        mkPerson({ id: 'p2', name: '李四', circles: ['前同事'] }),
      ]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      const chip = wrapper
        .find('[data-test="circle-filters"]')
        .findAll('.rh-circle-filter')
        .find((c) => c.text().includes('大学同学'))!
      await chip.trigger('click')
      const grid = wrapper.find('.person-grid')
      expect(grid.text()).toContain('张三')
      expect(grid.text()).not.toContain('李四')
    })

    it('卡片展示圈子芯片', async () => {
      mockPersons.value = [mkPerson({ circles: ['大学同学', '挚友'] })]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      const circles = wrapper.find('[data-test="card-circles"]')
      expect(circles.exists()).toBe(true)
      expect(circles.text()).toContain('大学同学')
      expect(circles.text()).toContain('挚友')
    })

    it('编辑弹窗可切换预设与自定义添加，保存写回 circles', async () => {
      mockPersons.value = [mkPerson({ circles: ['前同事'] })]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      await wrapper.find('.person-card').trigger('click')
      await wrapper.vm.$nextTick()

      const overlay = lastOverlay()!
      // 预选已有圈子
      const presets = Array.from(overlay.querySelectorAll('.circle-preset')) as HTMLElement[]
      const former = presets.find((b) => b.textContent?.includes('前同事'))!
      expect(former.classList.contains('active')).toBe(true)

      // 切换一个预设
      const uni = presets.find((b) => b.textContent?.includes('大学同学'))!
      uni.click()
      await wrapper.vm.$nextTick()
      expect(uni.classList.contains('active')).toBe(true)

      // 自定义添加
      const input = overlay.querySelector('[data-test="circle-input"]') as HTMLInputElement
      input.value = '读书会'
      input.dispatchEvent(new Event('input'))
      await wrapper.vm.$nextTick()
      ;(overlay.querySelector('[data-test="circle-add"]') as HTMLButtonElement).click()
      await wrapper.vm.$nextTick()

      ;(overlay.querySelector('.btn-save') as HTMLButtonElement).click()
      await wrapper.vm.$nextTick()

      expect(mockPersons.value[0].circles).toEqual(['前同事', '大学同学', '读书会'])
    })
  })

  // ============================================================
  // 集成：聊点什么 / 会话建议（INCR-546）
  // ============================================================

  describe('集成：聊点什么', () => {
    function mkPerson(over: Record<string, any> = {}) {
      return {
        id: 'p1',
        name: '张三',
        relation: 'friend',
        color: '#7c5cfc',
        closeness: 0.5,
        notes: '',
        importantDates: [],
        tags: [],
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        ...over,
      }
    }

    it('卡片展示「聊点什么」按钮且默认收起', async () => {
      mockPersons.value = [mkPerson()]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-test="prompt-toggle"]').exists()).toBe(true)
      expect(wrapper.find('[data-test="card-prompts"]').exists()).toBe(false)
    })

    it('点击展开显示开场与话题建议', async () => {
      mockPersons.value = [mkPerson()]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      await wrapper.find('[data-test="prompt-toggle"]').trigger('click')
      await wrapper.vm.$nextTick()
      const panel = wrapper.find('[data-test="card-prompts"]')
      expect(panel.exists()).toBe(true)
      expect(panel.text()).toContain('开场')
      expect(panel.text()).toContain('话题')
      // 无任何数据时兜底开场
      expect(panel.find('[data-test="prompt-opener"]').text()).toContain('最近有什么新鲜事')
    })

    it('带标签的人展示共同兴趣话题', async () => {
      mockPersons.value = [mkPerson({ tags: ['摄影'] })]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      await wrapper.find('[data-test="prompt-toggle"]').trigger('click')
      await wrapper.vm.$nextTick()
      const topics = wrapper.findAll('[data-test="prompt-topic"]')
      expect(topics.some((t) => t.text().includes('摄影'))).toBe(true)
    })

    it('再次点击收起建议', async () => {
      mockPersons.value = [mkPerson()]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      const toggle = wrapper.find('[data-test="prompt-toggle"]')
      await toggle.trigger('click')
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-test="card-prompts"]').exists()).toBe(true)
      await toggle.trigger('click')
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-test="card-prompts"]').exists()).toBe(false)
    })
  })

  // ============================================================
  // 集成：低摩擦互动速记（INCR-548）
  // ============================================================

  describe('集成：低摩擦速记', () => {
    function mkPerson(over: Record<string, any> = {}) {
      return {
        id: 'p1',
        name: '张三',
        relation: 'friend',
        color: '#7c5cfc',
        closeness: 0.5,
        notes: '',
        importantDates: [],
        tags: [],
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        ...over,
      }
    }
    /** 速记面板经 Teleport 到 body；取最后一个避免跨用例残留干扰 */
    function quickOverlay(): HTMLElement | null {
      const all = document.querySelectorAll('[data-test="quicklog-overlay"]')
      return all.length ? (all[all.length - 1] as HTMLElement) : null
    }
    async function openPanel(wrapper: any) {
      await wrapper.find('[data-test="quicklog-fab"]').trigger('click')
      await wrapper.vm.$nextTick()
      return quickOverlay()!
    }

    beforeEach(() => {
      // 恢复为读 mockStore，并清空跨用例残留（既有用例 setKV 写入的键）
      mockGetKV.mockImplementation((_key: string, def: any) => mockStore[_key] ?? def)
      for (const k of Object.keys(mockStore)) delete mockStore[k]
    })

    it('无人物时不渲染速记悬浮按钮', async () => {
      const wrapper = await getWrapper()
      expect(wrapper.find('[data-test="quicklog-fab"]').exists()).toBe(false)
    })

    it('有人物时渲染速记悬浮按钮并可打开面板', async () => {
      mockPersons.value = [mkPerson()]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-test="quicklog-fab"]').exists()).toBe(true)

      const overlay = await openPanel(wrapper)
      expect(overlay).not.toBeNull()
      expect(overlay.textContent).toContain('快速记录')
    })

    it('面板展示候选人物与全部速记类型', async () => {
      mockPersons.value = [mkPerson(), mkPerson({ id: 'p2', name: '李四' })]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      const overlay = await openPanel(wrapper)

      expect(overlay.querySelectorAll('[data-test^="quicklog-person-"]')).toHaveLength(2)
      // 7 类速记类型（QUICK_LOG_KINDS）
      expect(overlay.querySelectorAll('[data-test^="quicklog-kind-"]')).toHaveLength(7)
    })

    it('未选人或未填一句话时「记下」按钮禁用', async () => {
      mockPersons.value = [mkPerson()]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      const overlay = await openPanel(wrapper)

      const save = overlay.querySelector('[data-test="quicklog-save"]') as HTMLButtonElement
      expect(save.disabled).toBe(true)

      // 只选人仍禁用
      ;(overlay.querySelector('[data-test="quicklog-person-p1"]') as HTMLButtonElement).click()
      await wrapper.vm.$nextTick()
      expect(save.disabled).toBe(true)
    })

    it('选人 + 类型 + 一句话 → 记下落库并提示已记录', async () => {
      mockPersons.value = [mkPerson()]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      const overlay = await openPanel(wrapper)

      ;(overlay.querySelector('[data-test="quicklog-person-p1"]') as HTMLButtonElement).click()
      ;(overlay.querySelector('[data-test="quicklog-kind-call"]') as HTMLButtonElement).click()
      const summary = overlay.querySelector('[data-test="quicklog-summary"]') as HTMLTextAreaElement
      summary.value = '  聊了最近的近况  '
      summary.dispatchEvent(new Event('input'))
      await wrapper.vm.$nextTick()

      const save = overlay.querySelector('[data-test="quicklog-save"]') as HTMLButtonElement
      expect(save.disabled).toBe(false)
      save.click()
      await wrapper.vm.$nextTick()

      const stored = mockStore['hf:relation_interactions']
      expect(stored).toHaveLength(1)
      expect(stored[0].personId).toBe('p1')
      expect(stored[0].kind).toBe('call')
      expect(stored[0].mood).toBe('neutral')
      expect(stored[0].summary).toBe('聊了最近的近况')

      // 已记录提示 + 最近记录出现新条目
      expect(overlay.querySelector('[data-test="quicklog-saved"]')).not.toBeNull()
      const recent = overlay.querySelectorAll('[data-test="quicklog-recent-item"]')
      expect(recent).toHaveLength(1)
      expect(recent[0].textContent).toContain('张三')
      expect(recent[0].textContent).toContain('聊了最近的近况')
    })

    it('打开面板即回显已有最近记录', async () => {
      mockPersons.value = [mkPerson()]
      mockStore['hf:relation_interactions'] = [
        { id: 'i1', personId: 'p1', kind: 'meal', date: new Date().toISOString(), mood: 'neutral', summary: '一起吃了饭', tags: [], createdAt: new Date().toISOString() },
      ]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      const overlay = await openPanel(wrapper)

      const recent = overlay.querySelectorAll('[data-test="quicklog-recent-item"]')
      expect(recent).toHaveLength(1)
      expect(recent[0].textContent).toContain('一起吃了饭')
      expect(recent[0].textContent).toContain('今天')
    })

    it('超过 8 人时可展开全部候选', async () => {
      mockPersons.value = Array.from({ length: 10 }, (_, i) => mkPerson({ id: `p${i}`, name: `人${i}` }))
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      const overlay = await openPanel(wrapper)

      expect(overlay.querySelectorAll('[data-test^="quicklog-person-"]')).toHaveLength(8)
      ;(overlay.querySelector('[data-test="quicklog-more"]') as HTMLButtonElement).click()
      await wrapper.vm.$nextTick()
      expect(overlay.querySelectorAll('[data-test^="quicklog-person-"]')).toHaveLength(10)
    })
  })

  // ============================================================
  // 集成：重复联系人检测 / 合并（INCR-549）
  // ============================================================

  describe('集成：重复联系人合并', () => {
    function mkPerson(over: Record<string, any> = {}) {
      return {
        id: 'p1',
        name: '张三',
        relation: 'friend',
        color: '#7c5cfc',
        closeness: 0.5,
        notes: '',
        importantDates: [],
        tags: [],
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        ...over,
      }
    }
    function mergeOverlay(): HTMLElement | null {
      const all = document.querySelectorAll('[data-test="merge-overlay"]')
      return all.length ? (all[all.length - 1] as HTMLElement) : null
    }

    beforeEach(() => {
      mockGetKV.mockImplementation((_key: string, def: any) => mockStore[_key] ?? def)
      for (const k of Object.keys(mockStore)) delete mockStore[k]
    })

    it('无重复时不渲染「可能的重复」区块', async () => {
      mockPersons.value = [mkPerson({ id: 'p1', name: '张三' }), mkPerson({ id: 'p2', name: '李四' })]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-test="dupe-section"]').exists()).toBe(false)
    })

    it('同名联系人显示为候选并带理由', async () => {
      mockPersons.value = [
        mkPerson({ id: 'p1', name: '张三', notes: '老同学', tags: ['x'] }),
        mkPerson({ id: 'p2', name: '张三' }),
      ]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      const section = wrapper.find('[data-test="dupe-section"]')
      expect(section.exists()).toBe(true)
      const items = wrapper.findAll('[data-test="dupe-item"]')
      expect(items).toHaveLength(1)
      expect(items[0].text()).toContain('同名')
    })

    it('点击合并打开确认弹窗，展示保留方与并入方', async () => {
      mockPersons.value = [
        mkPerson({ id: 'p1', name: '张三', notes: '老同学', tags: ['x'] }),
        mkPerson({ id: 'p2', name: '张三' }),
      ]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      await wrapper.find('[data-test="dupe-merge"]').trigger('click')
      await wrapper.vm.$nextTick()

      const overlay = mergeOverlay()
      expect(overlay).not.toBeNull()
      expect(overlay!.textContent).toContain('合并联系人')
      expect(overlay!.textContent).toContain('保留')
      expect(overlay!.textContent).toContain('并入')
      expect(overlay!.textContent).toContain('张三')
    })

    it('确认合并 → 迁移互动/纪念日、删除被并入方、区块消失', async () => {
      mockPersons.value = [
        mkPerson({ id: 'p1', name: '张三', notes: '老同学', tags: ['x'] }),
        mkPerson({ id: 'p2', name: '张三' }),
      ]
      const now = new Date().toISOString()
      mockStore['hf:relation_interactions'] = [
        { id: 'i1', personId: 'p2', kind: 'call', date: now, mood: 'neutral', summary: 's', tags: [], createdAt: now },
      ]
      mockStore['hf:relation_anniversaries'] = [
        { id: 'a1', personId: 'p2', title: '生日', date: '01-01', type: 'birthday', recurring: true, reminderDays: 3, createdAt: now },
      ]

      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      await wrapper.find('[data-test="dupe-merge"]').trigger('click')
      await wrapper.vm.$nextTick()

      ;(mergeOverlay()!.querySelector('[data-test="merge-confirm"]') as HTMLButtonElement).click()
      await wrapper.vm.$nextTick()

      // 被并入方 p2 被删除，保留 p1
      expect(mockPersons.value).toHaveLength(1)
      expect(mockPersons.value[0].id).toBe('p1')
      // 互动与纪念日改挂到 p1
      expect(mockStore['hf:relation_interactions'][0].personId).toBe('p1')
      expect(mockStore['hf:relation_anniversaries'][0].personId).toBe('p1')
      // 合并后无重复候选，区块消失
      expect(wrapper.find('[data-test="dupe-section"]').exists()).toBe(false)
    })

    it('留座 / 逝者不参与重复检测', async () => {
      mockPersons.value = [
        mkPerson({ id: 'p1', name: '张三' }),
        mkPerson({ id: 'p2', name: '张三', isSeat: true }),
      ]
      const wrapper = await getWrapper()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-test="dupe-section"]').exists()).toBe(false)
    })
  })
})