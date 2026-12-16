// 批量补全坐标 · 视图层独立测试（mock RoomLayout 隔离并发 room-state 污染）
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'

vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/', fullPath: '/', query: {}, params: {}, hash: '', name: undefined, matched: [], meta: {} }),
 useRouter: () => ({ push: vi.fn() }) }))
vi.mock('../../components/RoomLayout.vue', () => ({
  default: { template: '<div><slot /></div>' },
}))

const KEY = 'hf:map_places_v2'

function seed() {
  return [
    { id: 'a', name: '故宫', city: '北京', type: 'city', note: '', visitCount: 1, at: '2026-12-13T00:00:00.000Z' },
    { id: 'b', name: '手填点', city: '北京', type: 'city', note: '', visitCount: 1, at: '2026-12-13T00:00:00.000Z', lng: 999, lat: 999 },
    { id: 'c', name: '火星基地', city: '火星', type: 'city', note: '', visitCount: 1, at: '2026-12-13T00:00:00.000Z' },
    { id: 'd', name: '西湖', city: '杭州市西湖区', type: 'city', note: '', visitCount: 1, at: '2026-12-13T00:00:00.000Z' },
  ]
}

async function readPlaces(): Promise<any[]> {
  const core = await import('../../engine/storage/core')
  await core.flushStorage()
  const schema = JSON.parse(localStorage.getItem('heartflow:storage') || '{}')
  return schema.kvStore?.[KEY] || []
}

describe('地图室 · 批量补全地点坐标', () => {
  beforeEach(async () => {
    const core = await import('../../engine/storage/core')
    await core.flushStorage()
    localStorage.clear()
    core.invalidateCache()
    const { useCoordIgnore } = await import('../../modules/map/coord-ignore')
    useCoordIgnore().load()
  })

  it('预览后可确认补全：只写命中地点，已有坐标不被覆盖', async () => {
    const { storage } = await import('../../engine/storage')
    storage.setKV(KEY, seed())

    const { default: MapRoom } = await import('../MapRoom.vue')
    const w = mount(MapRoom)
    await flushPromises()

    expect(w.findAll('.map-point').length).toBe(1)
    const btn = w.get('[data-testid="map-fill-coords-btn"]')
    expect(btn.attributes('disabled')).toBeUndefined()
    expect(btn.text()).toContain('3')

    await btn.trigger('click')
    const preview = w.get('[data-testid="map-fill-coords-preview"]')
    expect(preview.text()).toContain('可补全 2 个')
    expect(preview.text()).toContain('待手填 1 个')
    expect(preview.text()).toContain('已有坐标 1 个')
    expect(preview.text()).toContain('未能匹配：火星基地')
    // 预览阶段绝不落盘
    expect((await readPlaces()).find(p => p.id === 'a')?.lng).toBeUndefined()

    await w.get('[data-testid="map-fill-coords-confirm"]').trigger('click')
    await flushPromises()

    const after = await readPlaces()
    expect(after.find(p => p.id === 'a')?.lng).toBe(116.41)
    expect(after.find(p => p.id === 'd')?.lat).toBe(30.27)
    expect(after.find(p => p.id === 'b')).toMatchObject({ lng: 999, lat: 999 })
    expect(after.find(p => p.id === 'c')?.lng).toBeUndefined()
    expect(w.findAll('.map-point').length).toBe(3)
    expect(w.find('[data-testid="map-fill-coords-preview"]').exists()).toBe(false)
  })

  it('没有待补地点时按钮禁用，补完后再次进入保持禁用', async () => {
    const { storage } = await import('../../engine/storage')
    storage.setKV(KEY, seed().filter(p => p.id === 'b'))

    const { default: MapRoom } = await import('../MapRoom.vue')
    const w = mount(MapRoom)
    await flushPromises()
    expect(w.get('[data-testid="map-fill-coords-btn"]').attributes('disabled')).toBeDefined()
  })

  it('未匹配地点可「不再提示」并恢复，忽略只写独立 KV 不改地点', async () => {
    const { storage } = await import('../../engine/storage')
    storage.setKV(KEY, seed().filter(p => p.id === 'a' || p.id === 'c'))

    const { default: MapRoom } = await import('../MapRoom.vue')
    const w = mount(MapRoom)
    await flushPromises()
    await w.get('[data-testid="map-fill-coords-btn"]').trigger('click')

    expect(w.get('[data-testid="map-fill-coords-preview"]').text()).toContain('待手填 1 个')
    await w.get('[data-testid="map-fill-ignore-c"]').trigger('click')
    await nextTick()

    const afterIgnore = w.get('[data-testid="map-fill-coords-preview"]').text()
    expect(afterIgnore).toContain('待手填 0 个')
    expect(afterIgnore).toContain('已忽略 1 个')
    expect(afterIgnore).not.toContain('火星基地 · 火星')
    expect((await readPlaces()).find(p => p.id === 'c')?.lng).toBeUndefined()

    await w.get('[data-testid="map-fill-unignore-c"]').trigger('click')
    await nextTick()
    expect(w.get('[data-testid="map-fill-coords-preview"]').text()).toContain('待手填 1 个')

    // 再次忽略后只确认一次：北京补全，火星仍无坐标
    await w.get('[data-testid="map-fill-ignore-c"]').trigger('click')
    await nextTick()
    await w.get('[data-testid="map-fill-coords-confirm"]').trigger('click')
    await flushPromises()
    const after = await readPlaces()
    expect(after.find(p => p.id === 'a')?.lng).toBe(116.41)
    expect(after.find(p => p.id === 'c')?.lng).toBeUndefined()

    // 新挂载仍记得忽略（持久化）
    const w2 = mount(MapRoom)
    await flushPromises()
    await w2.get('[data-testid="map-fill-coords-btn"]').trigger('click')
    expect(w2.get('[data-testid="map-fill-coords-preview"]').text()).toContain('已忽略 1 个')
  })
})
