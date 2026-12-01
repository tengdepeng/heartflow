import { describe, it, expect, vi, beforeEach } from 'vitest'
import { computed, ref } from 'vue'
import { usePhotoDiaryMap } from '../use-photo-diary-map'

// usePhotoMap 依赖地图室 store，测试以可变 holder 注入真实 ref，保证 computed 可追踪。
const { holder } = vi.hoisted(() => ({ holder: { current: null as any } }))
vi.mock('../photo-map', () => ({ usePhotoMap: () => holder.current }))

function pinOf(id: string, name = id) {
  return { placeId: id, name, city: '城', visitDate: '2026-12-01', photos: [] } as any
}

function setup(pins: any[] = []) {
  const pinsRef = ref(pins)
  const stats = computed(() => ({
    placeCount: pinsRef.value.length,
    cityCount: 1,
    photoCount: pinsRef.value.length,
  }))
  const refresh = vi.fn()
  holder.current = { pins: pinsRef, stats, refresh }
  return { api: usePhotoDiaryMap(), pinsRef, stats, refresh }
}

describe('usePhotoDiaryMap', () => {
  beforeEach(() => { holder.current = null })

  it('挂载即 refresh，并暴露 pins/stats', () => {
    const { api, pinsRef, stats, refresh } = setup([pinOf('a')])
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(api.mapPins.value).toEqual(pinsRef.value)
    expect(api.mapStats.value).toEqual(stats.value)
  })

  it('初始无选中 pin', () => {
    const { api } = setup([pinOf('a')])
    expect(api.selectedPinId.value).toBeNull()
    expect(api.selectedPin.value).toBeNull()
  })

  it('onSelectPin 选中后再点同一个切换为取消，点另一个则切换', () => {
    const { api } = setup([pinOf('a'), pinOf('b')])
    api.onSelectPin('a')
    expect(api.selectedPinId.value).toBe('a')
    expect(api.selectedPin.value?.name).toBe('a')
    api.onSelectPin('a')
    expect(api.selectedPinId.value).toBeNull()
    expect(api.selectedPin.value).toBeNull()
    api.onSelectPin('a')
    api.onSelectPin('b')
    expect(api.selectedPinId.value).toBe('b')
    expect(api.selectedPin.value?.name).toBe('b')
  })

  it('选中 pin 后 pins 更新，selectedPin 跟随重算', () => {
    const { api, pinsRef } = setup([pinOf('a')])
    api.onSelectPin('a')
    pinsRef.value = [pinOf('a', '甲'), pinOf('b')]
    expect(api.selectedPin.value?.name).toBe('甲')
  })

  it('选不存在的 placeId 时 selectedPin 为空', () => {
    const { api } = setup([pinOf('a')])
    api.onSelectPin('missing')
    expect(api.selectedPinId.value).toBe('missing')
    expect(api.selectedPin.value).toBeNull()
  })
})
