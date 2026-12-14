import { mount } from '@vue/test-utils'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import KnowledgeGraph from '../KnowledgeGraph.vue'

const fixture = vi.hoisted(() => ({
  nodes: [
    { id: 'gn-a', label: 'A', knowledgeId: 'a', x: 100, y: 100, radius: 12, color: '#e06b6b', category: 'concept', tags: [], importance: 0.5, degree: 1, selected: false, highlighted: false, pinned: false },
    { id: 'gn-b', label: 'B', knowledgeId: 'b', x: 220, y: 180, radius: 12, color: '#6b9fc4', category: 'rule', tags: [], importance: 0.5, degree: 1, selected: false, highlighted: false, pinned: false },
  ],
  edges: [
    { id: 'ge-1', source: 'gn-a', target: 'gn-b', relationType: 'related', label: '', strength: 0.5, color: '#9aa7b5', highlighted: false },
  ],
  knowledgeNodes: [
    { id: 'a', title: '知识A', desc: 'A 的描述', cat: 'concept', tags: ['标签甲'], createdAt: '', updatedAt: '' },
    { id: 'b', title: '知识B', desc: 'B 的描述', cat: 'rule', tags: [], createdAt: '', updatedAt: '' },
    { id: 'c', title: '知识C', desc: 'C 的描述', cat: 'insight', tags: [], createdAt: '', updatedAt: '' },
  ],
  relations: [
    { id: 'r1', sourceId: 'a', targetId: 'b', type: 'related', label: '', createdAt: '' },
  ],
  push: vi.fn(),
  buildGraph: vi.fn(),
  addRelationSpy: vi.fn(),
  removeRelationSpy: vi.fn(),
}))

// 只 mock bridge，storage 走真实（测试环境隔离 localStorage），
// 否则 RoomLayout→note 模块链会拿到残缺 storage（stickyNotes.value.filter is not a function）。
vi.mock('../../modules/knowledge/knowledge-bridge', () => ({
  useKnowledgeBridge: () => ({
    graphData: { value: { nodes: fixture.nodes, edges: fixture.edges } },
    applyLayout: () => ({ nodes: [], edges: [], iterations: 0, converged: true, finalDisplacement: 0, convergenceHistory: [] }),
    getNodes: () => fixture.knowledgeNodes,
    getRelations: () => fixture.relations,
    getNodeRelations: (id: string) => fixture.relations.filter((r) => r.sourceId === id || r.targetId === id),
    addRelation: (sourceId: string, targetId: string, type: string, label: string) => {
      fixture.addRelationSpy(sourceId, targetId, type, label)
      const relation = {
        id: `r${fixture.relations.length + 1}-test`,
        sourceId, targetId, type, label, createdAt: '',
      }
      fixture.relations.push(relation)
      return relation
    },
    removeRelation: (id: string) => {
      fixture.removeRelationSpy(id)
      const before = fixture.relations.length
      fixture.relations = fixture.relations.filter((r) => r.id !== id)
      return fixture.relations.length < before
    },
    graphVis: {
      buildGraph: (...args: unknown[]) => fixture.buildGraph(...args) ?? { nodes: fixture.nodes, edges: fixture.edges },
    },
  }),
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: fixture.push }),
  useRoute: () => ({ path: '/knowledge', name: 'knowledge', query: {}, params: {} }),
}))

beforeEach(() => {
  fixture.push.mockClear()
  fixture.buildGraph.mockClear()
  fixture.addRelationSpy.mockClear()
  fixture.removeRelationSpy.mockClear()
  fixture.relations.splice(0, fixture.relations.length, {
    id: 'r1', sourceId: 'a', targetId: 'b', type: 'related', label: '', createdAt: '',
  })
  fixture.buildGraph.mockImplementation(() => ({ nodes: fixture.nodes, edges: fixture.edges }))
})

describe('KnowledgeGraph（经略阁关系图谱 · 全量工作台）', () => {
  it('渲染：消费 bridge 数据画出节点与关系边', () => {
    const wrapper = mount(KnowledgeGraph)
    expect(wrapper.findComponent({ name: 'EmptyState' }).exists()).toBe(false)
    expect(wrapper.findAll('.kg-node').length).toBe(2)
    expect(wrapper.findAll('line').length).toBe(1)
  })

  it('接线：onMounted 用 graphVis.buildGraph 重建布局（力导向默认）', () => {
    mount(KnowledgeGraph)
    expect(fixture.buildGraph).toHaveBeenCalled()
    const args = fixture.buildGraph.mock.calls[0] as unknown[]
    expect(args[0]).toBe(fixture.knowledgeNodes)
    expect(args[1]).toBe(fixture.relations)
    expect(args[2]).toBe('force')
  })

  it('布局切换：五种布局按钮均可点击并触发 buildGraph', async () => {
    const wrapper = mount(KnowledgeGraph)
    for (const t of ['radial', 'hierarchical', 'grid', 'circular', 'force']) {
      const btn = wrapper.find(`[data-test="layout-${t}"]`)
      expect(btn.exists()).toBe(true)
      await btn.trigger('click')
    }
    expect(fixture.buildGraph).toHaveBeenCalledTimes(6) // onMounted + 5
    const last = fixture.buildGraph.mock.calls[fixture.buildGraph.mock.calls.length - 1] as unknown[]
    expect(last[2]).toBe('force')
  })

  it('分类筛选：点击概念 chip 触发带 categories 的 buildGraph', async () => {
    const wrapper = mount(KnowledgeGraph)
    await wrapper.find('[data-test="cat-concept"]').trigger('click')
    const last = fixture.buildGraph.mock.calls[fixture.buildGraph.mock.calls.length - 1] as unknown[]
    expect((last[4] as { categories?: string[] }).categories).toEqual(['concept'])
    await wrapper.find('[data-test="cat-concept"]').trigger('click')
    const last2 = fixture.buildGraph.mock.calls[fixture.buildGraph.mock.calls.length - 1] as unknown[]
    expect((last2[4] as { categories?: string[] }).categories).toBeUndefined()
  })

  it('统计条：节点/边/密度/孤立/最大簇渲染', () => {
    const wrapper = mount(KnowledgeGraph)
    expect(wrapper.find('.kg-stat-inline').text()).toContain('密度 1.00')
    expect(wrapper.find('.kg-stat-inline').text()).toContain('孤立 0')
    expect(wrapper.find('.kg-stat-inline').text()).toContain('最大簇 2')
  })

  it('连线：关系标签与箭头 marker 渲染', () => {
    const wrapper = mount(KnowledgeGraph)
    expect(wrapper.find('.kg-edge-label').exists()).toBe(true)
    expect(wrapper.findAll('marker').length).toBeGreaterThan(0)
    expect(wrapper.find('line').attributes('marker-end')).toContain('kg-arrow-')
  })

  it('交互：重新布局按钮可点击且不报错', async () => {
    const wrapper = mount(KnowledgeGraph)
    const btn = wrapper.find('[data-test="relayout"]')
    expect(btn.exists()).toBe(true)
    await btn.trigger('click')
  })

  it('未选中节点时不渲染详情面板', () => {
    const wrapper = mount(KnowledgeGraph)
    expect(wrapper.find('.kg-detail').exists()).toBe(false)
  })

  it('点击节点后显示详情面板：标题/分类/标签/描述/邻居数', async () => {
    const wrapper = mount(KnowledgeGraph)
    await wrapper.findAll('.kg-node')[0].trigger('click')

    expect(wrapper.find('.kg-detail').exists()).toBe(true)
    expect(wrapper.find('.kg-detail-title').text()).toContain('知识A')
    expect(wrapper.find('.kg-detail-cat').text()).toBe('概念')
    expect(wrapper.find('.kg-detail-tag').text()).toBe('标签甲')
    expect(wrapper.find('.kg-detail-desc').text()).toBe('A 的描述')
    expect(wrapper.find('.kg-detail-neighbors').text()).toBe('邻居节点 1')
  })

  it('详情卡两个按钮分别跳转到经略阁与知识星图', async () => {
    const wrapper = mount(KnowledgeGraph)
    await wrapper.findAll('.kg-node')[0].trigger('click')

    const edit = wrapper.findAll('button').find((b) => b.text() === '在经略阁编辑')
    const star = wrapper.findAll('button').find((b) => b.text() === '查看知识星图')
    expect(edit).toBeTruthy()
    expect(star).toBeTruthy()

    await edit!.trigger('click')
    expect(fixture.push).toHaveBeenCalledWith('/knowledge')
    await star!.trigger('click')
    expect(fixture.push).toHaveBeenCalledWith('/star-map')
  })

  it('关系编辑：选中节点后可新建关系并删除现有关系', async () => {
    const wrapper = mount(KnowledgeGraph)
    await wrapper.findAll('.kg-node')[0].trigger('click')

    expect(wrapper.find('[data-test="kg-relation-editor"]').exists()).toBe(true)
    expect(wrapper.find('.kg-rel-row').text()).toContain('知识B')

    await wrapper.find('[data-test="kg-link-toggle"]').trigger('click')
    await wrapper.find('[data-test="kg-link-target"]').setValue('c')
    await wrapper.find('[data-test="kg-link-type"]').setValue('causal')
    await wrapper.find('[data-test="kg-link-label"]').setValue('促成')
    await wrapper.find('[data-test="kg-link-submit"]').trigger('click')
    await wrapper.vm.$nextTick()

    expect(fixture.addRelationSpy).toHaveBeenCalledWith('a', 'c', 'causal', '促成')
    expect(wrapper.findAll('.kg-rel-row').length).toBe(2)
    expect(wrapper.findAll('.kg-rel-label').some((el) => el.text() === '促成')).toBe(true)

    await wrapper.findAll('[data-test="kg-rel-delete"]')[1].trigger('click')
    expect(fixture.removeRelationSpy).toHaveBeenCalled()
    expect(wrapper.findAll('.kg-rel-row').length).toBe(1)
  })
})
