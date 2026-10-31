// ============================================================
// RoomGlyph 单测
// ----------------------------------------------------------
// 验证「房间图标单点解析」三件事：
//   1. 命中内置表 → 渲染矢量 SVG（随主题色，非 emoji）；
//   2. 未命中 → 退化到传入 emoji 兜底（零破坏，旧房间照常显示）；
//   3. 运行时覆盖层（超级自定义）可注入个性化字形并即时生效。
// ============================================================
import { describe, expect, it, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import RoomGlyph from '../RoomGlyph.vue'
import { setRoomGlyphOverride, clearRoomGlyphOverride } from '../roomGlyphs'
import { useRoomManager } from '../../modules/room-manager'

afterEach(() => {
  clearRoomGlyphOverride('__test_room__')
})

describe('RoomGlyph', () => {
  it('命中内置字形时渲染 SVG path（非 emoji）', () => {
    const w = mount(RoomGlyph, { props: { roomId: 'home' } })
    const svg = w.find('svg.room-glyph__svg')
    expect(svg.exists()).toBe(true)
    expect(svg.find('path').attributes('d')).toContain('a8 8')
    expect(w.find('.room-glyph--emoji').exists()).toBe(false)
  })

  it('未命中内置表时退化到 emoji 兜底，零破坏', () => {
    const w = mount(RoomGlyph, { props: { roomId: 'nonexistent-room-xyz', fallback: '🪴' } })
    expect(w.find('svg').exists()).toBe(false)
    expect(w.find('.room-glyph--emoji').text()).toBe('🪴')
  })

  it('缺省兜底为占位星 ✦', () => {
    const w = mount(RoomGlyph, { props: { roomId: 'zzz' } })
    expect(w.find('.room-glyph--emoji').text()).toBe('✦')
  })

  it('glyph 显式传 emoji 时直接渲染该 emoji，忽略查表', () => {
    const w = mount(RoomGlyph, { props: { roomId: 'home', glyph: '🔥' } })
    expect(w.find('svg').exists()).toBe(false)
    expect(w.find('.room-glyph--emoji').text()).toBe('🔥')
  })

  it('运行时覆盖层可注入 SVG path 并即时生效', () => {
    setRoomGlyphOverride('__test_room__', 'M3 3h18v18H3z')
    const w = mount(RoomGlyph, { props: { roomId: '__test_room__' } })
    const svg = w.find('svg.room-glyph__svg')
    expect(svg.exists()).toBe(true)
    expect(svg.find('path').attributes('d')).toBe('M3 3h18v18H3z')
  })

  it('运行时覆盖层可注入 emoji 字形', () => {
    setRoomGlyphOverride('__test_room__', '🌟')
    const w = mount(RoomGlyph, { props: { roomId: '__test_room__' } })
    expect(w.find('svg').exists()).toBe(false)
    expect(w.find('.room-glyph--emoji').text()).toBe('🌟')
  })

  it('默认尺寸为 1em（跟随宿主 font-size，与 emoji 兜底同尺寸）', () => {
    const w = mount(RoomGlyph, { props: { roomId: 'home' } })
    const style = w.find('svg.room-glyph__svg').attributes('style') || ''
    expect(style).toContain('width: 1em')
    expect(style).toContain('height: 1em')
  })

  it('根节点恒为 span 包裹层（承载宿主排版类），矢量 svg 为内层元素', () => {
    const w = mount(RoomGlyph, { props: { roomId: 'home', class: 'nav-icon' } })
    const root = w.find('span.room-glyph')
    expect(root.exists()).toBe(true)
    expect(root.classes()).toContain('nav-icon')
    // 矢量 svg 在包裹层内部，不占据根节点
    expect(root.find('svg.room-glyph__svg').exists()).toBe(true)
    expect(w.find('span.room-glyph > svg').exists()).toBe(true)
  })

  it('用户自定义图标优先于内置矢量字形（图标可定制真正生效）', () => {
    // home 命中内置矢量表；用户选定 📖 时必须压过默认外观
    const w = mount(RoomGlyph, { props: { roomId: 'home', custom: '📖' } })
    expect(w.find('svg').exists()).toBe(false)
    expect(w.find('.room-glyph--emoji').text()).toBe('📖')
  })

  it('自定义图标是图片地址时忽略（交由宿主 img 分支），退回内置字形', () => {
    const w = mount(RoomGlyph, { props: { roomId: 'home', custom: 'data:image/png;base64,AAA' } })
    expect(w.find('svg.room-glyph__svg').exists()).toBe(true)
  })

  it('无自定义时仍走内置矢量字形（默认外观不被破坏）', () => {
    const w = mount(RoomGlyph, { props: { roomId: 'home' } })
    expect(w.find('svg.room-glyph__svg').exists()).toBe(true)
  })

  // ---- 2026-11-01 补强：仅传 roomId 的表面（面包屑/相邻房/星盘/门厅/收藏阁…）也须继承用户自定义图标 ----
  describe('按 roomId 自动读取用户自定义图标（多端生效兜底）', () => {
    const RID = 'home'
    afterEach(() => {
      useRoomManager().updateRoomConfig(RID, { customIcon: null })
    })

    it('仅传 roomId、不传 custom 时，自动继承用户在房间管理器选的自定义图标', () => {
      useRoomManager().updateRoomConfig(RID, { customIcon: '🪐' })
      const w = mount(RoomGlyph, { props: { roomId: RID } })
      // home 命中内置矢量字形；设了自定义图标后应渲染 emoji 而非 SVG（覆盖内置表）
      expect(w.find('svg').exists()).toBe(false)
      expect(w.find('.room-glyph--emoji').text()).toBe('🪐')
    })

    it('显式 custom 仍优先于按 roomId 自动读取', () => {
      useRoomManager().updateRoomConfig(RID, { customIcon: '🪐' })
      const w = mount(RoomGlyph, { props: { roomId: RID, custom: '🔮' } })
      expect(w.find('.room-glyph--emoji').text()).toBe('🔮')
    })

    it('自定义图标为图片地址时忽略，退回内置矢量字形', () => {
      useRoomManager().updateRoomConfig(RID, { customIcon: 'data:image/png;base64,AAA' })
      const w = mount(RoomGlyph, { props: { roomId: RID } })
      expect(w.find('svg.room-glyph__svg').exists()).toBe(true)
    })

    it('自定义图标清空后回到内置矢量字形', () => {
      useRoomManager().updateRoomConfig(RID, { customIcon: '🪐' })
      expect(mount(RoomGlyph, { props: { roomId: RID } }).find('.room-glyph--emoji').exists()).toBe(true)
      useRoomManager().updateRoomConfig(RID, { customIcon: null })
      expect(mount(RoomGlyph, { props: { roomId: RID } }).find('svg.room-glyph__svg').exists()).toBe(true)
    })
  })
})
