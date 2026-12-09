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

describe('全局布局真正应用（可点击房间入口）', () => {
  it('interactive 默认关闭：房间块保持只读 div，不改既有行为', () => {
    const positions = generateLayoutPositions('grid', ROOMS, { columns: 3 })
    const w = mount(LayoutPreview, { props: { positions } })
    const rooms = w.findAll('.lp-room')
    expect(rooms.length).toBe(ROOMS.length)
    for (const r of rooms) {
      expect(r.element.tagName.toLowerCase()).toBe('div')
      expect(r.classes()).not.toContain('lp-room--interactive')
    }
  })

  it('interactive 开启：真实房间渲染为 button 且可点击，未知房保持 div', () => {
    const positions = generateLayoutPositions('grid', ['home', 'garden', 'relation', '__legacy_missing_room__'], { columns: 2 })
    const w = mount(LayoutPreview, { props: { positions, interactive: true } })
    const rooms = w.findAll('.lp-room')
    // home / garden 真实存在；relation → relations 别名命中；missing 不存在
    expect(rooms[0].element.tagName.toLowerCase()).toBe('button')
    expect(rooms[1].element.tagName.toLowerCase()).toBe('button')
    expect(rooms[2].element.tagName.toLowerCase()).toBe('button')
    expect(rooms[2].classes()).toContain('lp-room--interactive')
    expect(rooms[3].element.tagName.toLowerCase()).toBe('div')
    expect(rooms[3].classes()).not.toContain('lp-room--interactive')
  })

  it('源码接线：SpaceCustomizer 有应用开关且传给 LayoutPreview', () => {
    const { readFileSync } = require('node:fs') as typeof import('node:fs')
    const { join } = require('node:path') as typeof import('node:path')
    const src = readFileSync(join(__dirname, '../../views/SpaceCustomizer.vue'), 'utf-8')
    expect(src).toContain('data-test="apply-global-layout"')
    expect(src).toContain(':interactive="applyGlobalLayout"')
    expect(src).toContain('setApplyGlobalLayout')
  })
})

describe('贴纸墙渲染（A 阶段：静态呈现）', () => {
  it('sticker 模式：房间块带旋转 transform 与纸片/胶带样式', () => {
    const positions = generateLayoutPositions('sticker', ROOMS)
    const w = mount(LayoutPreview, { props: { positions, sticker: true } })
    const first = w.findAll('.lp-room')[0]
    expect(first.classes()).toContain('lp-room--sticker')
    const style = first.attributes('style') || ''
    expect(style).toContain('transform:')
    expect(style).toContain('rotate(')
    expect(first.find('.lp-room__tape').exists()).toBe(true)
  })

  it('便签 render 为文字 + 胶带，且即使 interactive 开启也保持只读 div（不进房）', () => {
    const positions = [
      { roomId: 'note:1', x: 10, y: 10, width: 100, height: 80, zIndex: 9, kind: 'note' as const, text: '灵感碎片', paper: 5, tape: 2, rotation: -6 },
    ]
    const w = mount(LayoutPreview, { props: { positions, sticker: true, interactive: true } })
    const note = w.find('.lp-room')
    expect(note.element.tagName.toLowerCase()).toBe('div')
    expect(note.classes()).toContain('lp-room--note')
    expect(note.text()).toContain('灵感碎片')
    expect(note.find('.lp-room__tape').exists()).toBe(true)
  })

  it('非 sticker 布局不受影响：无纸片/胶带 class', () => {
    const positions = generateLayoutPositions('grid', ROOMS, { columns: 3 })
    const w = mount(LayoutPreview, { props: { positions } })
    for (const r of w.findAll('.lp-room')) {
      expect(r.classes()).not.toContain('lp-room--sticker')
      expect(r.find('.lp-room__tape').exists()).toBe(false)
    }
  })

  it('源码接线：SpaceCustomizer 按布局类型传 sticker', () => {
    const { readFileSync } = require('node:fs') as typeof import('node:fs')
    const { join } = require('node:path') as typeof import('node:path')
    const src = readFileSync(join(__dirname, '../../views/SpaceCustomizer.vue'), 'utf-8')
    expect(src).toContain(':sticker="activeLayoutType === \'sticker\'"')
    expect(src).toContain("layoutTemplates.getLayout(activeLayoutId.value)?.type")
  })
})
