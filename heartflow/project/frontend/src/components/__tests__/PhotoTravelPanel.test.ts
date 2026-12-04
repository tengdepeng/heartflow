// B4：旅行相册面板——默认关、指派入口、按地点聚合展示
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { clearAll } from '../../engine/storage/core'

const { assignPhotoLocation } = vi.hoisted(() => ({
  assignPhotoLocation: vi.fn(() => true),
}))

vi.mock('../../modules/anchor/photo-diary', () => ({
  usePhotoDiary: () => ({ assignPhotoLocation }),
}))

vi.mock('../../modules/map/map', async () => {
  const { ref } = await import('vue')
  return {
    useMap: () => ({
      places: ref([{ id: 'p1', name: '西湖', city: '杭州', lng: 120.15, lat: 30.25 }]),
      load: vi.fn(),
    }),
  }
})

import PhotoTravelPanel from '../PhotoTravelPanel.vue'

function entry(date: string, patch: Record<string, unknown> = {}): any {
  return {
    id: `e_${date}`,
    date,
    images: ['img0'],
    thumbs: ['thumb0'],
    captions: [''],
    tags: [],
    edits: [],
    createdAt: `${date}T00:00:00.000Z`,
    ...patch,
  }
}

beforeEach(() => {
  clearAll()
  assignPhotoLocation.mockClear()
})

describe('PhotoTravelPanel', () => {
  it('默认关闭时只显示开关，不显示指派与相册区', () => {
    const w = mount(PhotoTravelPanel, { props: { entries: [entry('2026-12-01')] } })
    expect((w.find('[data-test="ptv-toggle"]').element as HTMLInputElement).checked).toBe(false)
    expect(w.find('.ptv-body').exists()).toBe(false)
  })

  it('开启后按日期指派地图地点，调用数据层 API', async () => {
    const w = mount(PhotoTravelPanel, { props: { entries: [entry('2026-12-01')] } })
    await w.find('[data-test="ptv-toggle"]').setValue(true)
    expect(w.find('.ptv-body').exists()).toBe(true)

    await w.find('[data-test="ptv-date"]').setValue('2026-12-01')
    await w.find('[data-test="ptv-place"]').setValue('p1')
    await w.find('[data-test="ptv-assign"]').trigger('click')

    expect(assignPhotoLocation).toHaveBeenCalledWith('2026-12-01', {
      locationId: 'p1',
      locationName: '西湖',
      latlng: { lng: 120.15, lat: 30.25 },
    })
    expect(w.find('[data-test="ptv-report"]').text()).toContain('已指派')
  })

  it('已带地点的条目聚成相册，封面点击向上抛 open', async () => {
    const w = mount(PhotoTravelPanel, {
      props: {
        entries: [entry('2026-12-02', { locationId: 'p1', locationName: '西湖' })],
      },
    })
    await w.find('[data-test="ptv-toggle"]').setValue(true)
    expect(w.find('[data-test="ptv-album"]').exists()).toBe(true)
    expect(w.find('[data-test="ptv-album-name"]').text()).toBe('西湖 · 杭州')
    await w.find('[data-test="ptv-open-2026-12-02"]').trigger('click')
    expect(w.emitted('open')?.[0]).toEqual([{ date: '2026-12-02', index: 0 }])
  })

  it('自定义地点缺坐标时拒绝提交', async () => {
    const w = mount(PhotoTravelPanel, { props: { entries: [entry('2026-12-01')] } })
    await w.find('[data-test="ptv-toggle"]').setValue(true)
    await w.find('[data-test="ptv-date"]').setValue('2026-12-01')
    await w.find('[data-test="ptv-name"]').setValue('海边')
    await w.find('[data-test="ptv-assign"]').trigger('click')
    expect(assignPhotoLocation).not.toHaveBeenCalled()
    expect(w.find('[data-test="ptv-report"]').text()).toContain('经纬度')
  })
})
