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
  ],
  push: vi.fn(),
}))

// 接上此前悬空的 useKnowledgeBridge(knowledge 侧)：验证视图确实消费它并渲染数据
vi.mock('../../modules/knowledge/knowledge-bridge', () => ({
  useKnowledgeBridge: () => ({
    graphData: { value: { nodes: fixture.nodes, edges: fixture.edges } },
    applyLayout: () => ({ nodes: [], edges: [], iterations: 0, converged: true, finalDisplacement: 0, convergenceHistory: [] }),
    getNodes: () => fixture.knowledgeNodes,
  }),
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: fixture.push }),
}))

beforeEach(() => {
  fixture.push.mockClear()
})

describe('KnowledgeGraph（经略阁关系图谱 · 上盘孤儿链路）', () => {
  it('渲染：消费 bridge 数据画出节点与关系边', () => {
    const wrapper = mount(KnowledgeGraph)
    expect(wrapper.findComponent({ name: 'EmptyState' }).exists()).toBe(false)
    expect(wrapper.findAll('.kg-node').length).toBe(2)
    expect(wrapper.findAll('line').length).toBe(1)
  })

  it('交互：重新布局按钮可点击且不报错', async () => {
    const wrapper = mount(KnowledgeGraph)
    const btn = wrapper.findAll('button').find((b) => b.text() === '重新布局')
    expect(btn).toBeTruthy()
    await btn!.trigger('click')
  })

  it('未选中节点时不渲染详情面板', () => {
    const wrapper = mount(KnowledgeGraph)
    expect(wrapper.find('.kg-detail').exists()).toBe(false)
  })

  it('点击节点后显示详情面板：标题/分类/标签/描述/邻居数', async () => {
    const wrapper = mount(KnowledgeGraph)
    await wrapper.findAll('.kg-node')[0].trigger('click')

    expect(wrapper.find('.kg-detail').exists()).toBe(true)
    expect(wrapper.find('.kg-detail-title').text()).toBe('知识A')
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
})
