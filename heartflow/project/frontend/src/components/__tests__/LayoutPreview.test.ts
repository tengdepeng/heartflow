import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import LayoutPreview from '../LayoutPreview.vue'
import { generateLayoutPositions } from '../../modules/customization/layout-geometry'

const ROOMS = ['home', 'garden', 'study', 'craft', 'relation', 'archive']

describe('布局坐标预览', () => {
  it('按坐标渲染真实房间块', () => {
    const positions = generateLayoutPositions('radial', ROOMS)
    const w = mount(LayoutPreview, { props: { positions, layoutName: '核心放射' } })
    expect(w.findAll('.lp-room').length).toBe(ROOMS.length)
    expect(w.text()).toContain('核心放射')
    expect(w.text()).toContain('6 个房间')
  })

  it('房间块位置由坐标百分比驱动', () => {
    const positions = generateLayoutPositions('grid', ROOMS, { columns: 3 })
    const w = mount(LayoutPreview, { props: { positions } })
    const first = w.findAll('.lp-room')[0].attributes('style') || ''
    expect(first).toContain('left:')
    expect(first).toContain('top:')
    expect(first).toContain('width:')
    expect(first).toContain('height:')
  })

  it('空坐标显示空态', () => {
    const w = mount(LayoutPreview, { props: { positions: [] } })
    expect(w.text()).toContain('暂无房间坐标')
  })
})
