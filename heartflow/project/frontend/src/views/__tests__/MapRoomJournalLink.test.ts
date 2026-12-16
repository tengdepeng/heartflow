// ============================================================
// G1 · 地图 × 手札联动（独立测试）
// mock RoomLayout 隔离并发线程的 room-state 污染，只验证联动逻辑本身。
// ============================================================
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'

const push = vi.fn()
vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/', fullPath: '/', query: {}, params: {}, hash: '', name: undefined, matched: [], meta: {} }),
  useRouter: () => ({ push }),
}))
vi.mock('../../components/RoomLayout.vue', () => ({
  default: { template: '<div><slot /></div>' },
}))

async function readSchema(): Promise<Record<string, any>> {
  const core = await import('../../engine/storage/core')
  await core.flushStorage()
  return JSON.parse(localStorage.getItem('heartflow:storage') || '{}')
}

async function addPlace(wrapper: any, name: string) {
  await wrapper.find('input[placeholder="地点名称"]').setValue(name)
  await wrapper.find('input[placeholder="城市（可联想）"]').setValue('北京')
  await nextTick()
  await wrapper.find('.add-row button.mr-btn').trigger('click')
  await flushPromises()
}

async function getWrapper() {
  const { default: MapRoom } = await import('../MapRoom.vue')
  return mount(MapRoom)
}

describe('G1 地图 × 手札联动', () => {
  beforeEach(async () => {
    push.mockClear()
    const core = await import('../../engine/storage/core')
    await core.flushStorage()
    localStorage.clear()
    core.invalidateCache()
  })

  it('地点展开区展示关联手札，点击跳到心锚对应 anchorId', async () => {
    // 先经 UI 加一个地点，取持久化 id
    const w1 = await getWrapper()
    await addPlace(w1, '故宫')
    const schema = await readSchema()
    const placeId = schema.kvStore?.['hf:map_places_v2']?.[0]?.id as string
    expect(placeId).toBeTruthy()

    // 写入一条关联该地点的手札（绕过 UI，直接落 KV）
    const { storage } = await import('../../engine/storage')
    storage.setKV('anchor_journals', [{
      anchorId: 'a-journal-1',
      content: '在故宫看雪，红墙很美',
      createdAt: '2026-12-01T08:00:00.000Z',
      updatedAt: '2026-12-01T08:00:00.000Z',
      locationId: placeId,
    }])

    const w2 = await getWrapper()
    await flushPromises()
    await w2.find('.place-toggle').trigger('click')
    await nextTick()
    const items = w2.findAll('.pj-item')
    expect(items.length).toBe(1)
    expect(items[0]!.text()).toContain('在故宫看雪')
    await items[0]!.trigger('click')
    expect(push).toHaveBeenCalledWith({ path: '/anchor', query: { journal: 'a-journal-1' } })
  })

  it('无关联手札的地点不渲染联动区', async () => {
    const w = await getWrapper()
    await addPlace(w, '无关联地点')
    await w.find('.place-toggle').trigger('click')
    await nextTick()
    expect(w.find('.place-journals').exists()).toBe(false)
  })
})
