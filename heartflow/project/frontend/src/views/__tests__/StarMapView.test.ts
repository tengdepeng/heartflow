// ============================================================
// 知识星图视图 · StarMap3D 孤儿 3D 接线验证
// 断言：真实 KV 知识节点能灌入 StarMap3D 并渲染 3D 节点；
// 空数据时显示空态而非报错；只读提示与跨房间跳转入口存在。
// ============================================================
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import StarMapView from '../StarMapView.vue'
import { storage } from '@/engine/storage'
import { useKnowledgeTower } from '@/modules/knowledge/knowledge-tower'
import type { KNode } from '@/modules/knowledge/knowledge-tower'
import type { KnowledgeRelation } from '@/modules/knowledge/types'

const push = vi.hoisted(() => vi.fn())

vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/', fullPath: '/', query: {}, params: {}, hash: '', name: undefined, matched: [], meta: {} }),
  useRouter: () => ({ push }),
}))

const NODES_KEY = 'hf:knowledge'
const RELATIONS_KEY = 'hf:knowledge_relations'

// 真源结构：KNode（无 tags/createdAt/updatedAt）
function makeNode(id: string, title: string, cat: string): KNode {
  return { id, title, desc: `${title} 的描述`, cat, links: [] }
}

function seed(nodes: KNode[], relations: KnowledgeRelation[] = []): void {
  storage.setKV(NODES_KEY, nodes)
  storage.setKV(RELATIONS_KEY, relations)
}

beforeEach(() => {
  seed([], [])
  push.mockClear()
})

describe('StarMapView', () => {
  it('有知识节点时渲染对应数量的 3D 节点', async () => {
    seed(
      [
        makeNode('n1', '心流', 'concept'),
        makeNode('n2', '专注', 'rule'),
        makeNode('n3', '复盘', 'insight'),
      ],
      [{ id: 'r1', sourceId: 'n1', targetId: 'n2', type: 'related', label: '关联', createdAt: new Date().toISOString() }],
    )

    const wrapper = mount(StarMapView)
    await flushPromises()
    const rendered = wrapper.findAll('.sm3d-node')
    expect(rendered.length).toBe(3)
  })

  it('点击 3D 节点后显示详情面板', async () => {
    seed([makeNode('n1', '心流', 'concept'), makeNode('n2', '专注', 'rule')])

    const wrapper = mount(StarMapView)
    await flushPromises()
    await wrapper.find('.sm3d-node').trigger('click')
    expect(wrapper.find('.smv-detail-title').exists()).toBe(true)
    expect(wrapper.find('.smv-detail-title').text()).toBe('心流')
  })

  it('无知识节点时显示空态且不渲染 3D 节点', async () => {
    const wrapper = mount(StarMapView)
    await flushPromises()
    expect(wrapper.findComponent({ name: 'EmptyState' }).exists()).toBe(true)
    expect(wrapper.find('.sm3d-node').exists()).toBe(false)
  })

  it('显示单一数据源提示与常驻关系图谱入口', async () => {
    seed([makeNode('n1', '心流', 'concept')])
    const wrapper = mount(StarMapView)
    await flushPromises()

    expect(wrapper.find('.smv-hint').text()).toBe('本房可编辑 · 与经略阁共享同一份知识数据，保存后两房一致')
    const graphBtn = wrapper.findAll('button').find((b) => b.text() === '关系图谱')
    expect(graphBtn).toBeTruthy()
    await graphBtn!.trigger('click')
    expect(push).toHaveBeenCalledWith('/knowledge-graph')
  })

  it('选中节点详情卡含编辑表单与关系图谱跳转按钮', async () => {
    seed([makeNode('n1', '心流', 'concept')])
    const wrapper = mount(StarMapView)
    await flushPromises()
    await wrapper.find('.sm3d-node').trigger('click')

    const edit = wrapper.findAll('button').find((b) => b.text() === '在经略阁查看')
    const graph = wrapper.findAll('button').find((b) => b.text() === '查看关系图谱')
    expect(edit).toBeTruthy()
    expect(graph).toBeTruthy()

    await edit!.trigger('click')
    expect(push).toHaveBeenCalledWith('/knowledge')
    await graph!.trigger('click')
    expect(push).toHaveBeenCalledWith('/knowledge-graph')
  })

  // ---- T5-T9：星图编辑闭环与双源收敛 ----

  it('T5：点击 3D 节点后详情区出现编辑表单与保存/删除按钮', async () => {
    seed([makeNode('n1', '心流', 'concept')])
    const wrapper = mount(StarMapView)
    await flushPromises()
    await wrapper.find('.sm3d-node').trigger('click')

    expect(wrapper.find('[data-test="node-editor"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="edit-title"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="edit-cat"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="edit-tags"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="edit-desc"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="save-edit"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="delete-node"]').exists()).toBe(true)
  })

  it('T6：保存走真源写入，3D 标签/详情即时更新并落盘 hf:knowledge', async () => {
    seed([makeNode('n1', '心流', 'concept')])
    const wrapper = mount(StarMapView)
    await flushPromises()
    await wrapper.find('.sm3d-node').trigger('click')

    await wrapper.find('[data-test="edit-title"]').setValue('心流·改')
    await wrapper.find('[data-test="edit-cat"]').setValue('insight')
    await wrapper.find('[data-test="edit-tags"]').setValue('专注, 复盘')
    await wrapper.find('[data-test="edit-desc"]').setValue('更新后的描述')
    await wrapper.find('[data-test="save-edit"]').trigger('click')
    await flushPromises()

    const persisted = storage.getKV<KNode[]>(NODES_KEY, [])
    expect(persisted).toHaveLength(1)
    expect(persisted[0]).toMatchObject({ id: 'n1', title: '心流·改', cat: 'insight', desc: '更新后的描述', links: ['专注', '复盘'] })
    expect(wrapper.find('[data-test="node-editor"] .smv-detail-title').text()).toBe('心流·改')
    expect(wrapper.find('.sm3d-node-label').text()).toBe('心流·改')
    expect(wrapper.find('[data-test="edit-feedback"]').text()).toContain('已保存')

    // 经略阁真源单例读到同一变更
    expect(useKnowledgeTower().nodes.value[0].title).toBe('心流·改')
  })

  it('T7：删除需二次确认；取消不删，确认后删节点并级联清关系', async () => {
    const rel = { id: 'r1', sourceId: 'n1', targetId: 'n2', type: 'related' as const, label: '关联', createdAt: new Date().toISOString() }
    seed([makeNode('n1', '心流', 'concept'), makeNode('n2', '复盘', 'rule')], [rel])
    const wrapper = mount(StarMapView)
    await flushPromises()
    await wrapper.find('.sm3d-node').trigger('click')

    await wrapper.find('[data-test="delete-node"]').trigger('click')
    expect(wrapper.find('[data-test="delete-confirm"]').exists()).toBe(true)
    await wrapper.find('[data-test="cancel-delete"]').trigger('click')
    expect(wrapper.find('[data-test="delete-confirm"]').exists()).toBe(false)
    expect(storage.getKV<KNode[]>(NODES_KEY, [])).toHaveLength(2)

    await wrapper.find('[data-test="delete-node"]').trigger('click')
    await wrapper.find('[data-test="confirm-delete"]').trigger('click')
    await flushPromises()
    expect(storage.getKV<KNode[]>(NODES_KEY, [])).toHaveLength(1)
    expect(storage.getKV<KnowledgeRelation[]>(RELATIONS_KEY, [])).toHaveLength(0)
    expect(wrapper.find('[data-test="node-editor"]').exists()).toBe(false)
  })

  it('T8：空名称禁用保存；无节点时显示 EmptyState 且无编辑表单', async () => {
    seed([makeNode('n1', '心流', 'concept')])
    const wrapper = mount(StarMapView)
    await flushPromises()
    await wrapper.find('.sm3d-node').trigger('click')
    await wrapper.find('[data-test="edit-title"]').setValue('')
    expect((wrapper.find('[data-test="save-edit"]').element as HTMLButtonElement).disabled).toBe(true)
    expect(wrapper.find('[data-test="edit-error"]').exists()).toBe(true)

    seed([])
    const empty = mount(StarMapView)
    await flushPromises()
    expect(empty.findComponent({ name: 'EmptyState' }).exists()).toBe(true)
    expect(empty.find('[data-test="node-editor"]').exists()).toBe(false)
  })

  it('T9 守卫：星图与经略阁读同一 storage 键，写操作从不写 hf:knowledge_nodes', async () => {
    const setSpy = vi.spyOn(storage, 'setKV')
    seed([makeNode('n1', '心流', 'concept')])
    const wrapper = mount(StarMapView)
    await flushPromises()
    await wrapper.find('.sm3d-node').trigger('click')
    await wrapper.find('[data-test="edit-title"]').setValue('心流·改')
    await wrapper.find('[data-test="save-edit"]').trigger('click')
    await wrapper.find('[data-test="delete-node"]').trigger('click')
    await wrapper.find('[data-test="confirm-delete"]').trigger('click')
    await flushPromises()

    expect(setSpy).toHaveBeenCalled()
    const keys = setSpy.mock.calls.map((call) => String(call[0]))
    expect(keys).toContain(NODES_KEY)
    expect(keys.every((key) => key !== 'hf:knowledge_nodes')).toBe(true)
    expect(useKnowledgeTower().nodes.value).toEqual(storage.getKV<KNode[]>(NODES_KEY, []))
    setSpy.mockRestore()
  })

})
