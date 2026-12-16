// ============================================================
// RoomHeader 单测 · 面包屑图标统一渲染
// ----------------------------------------------------------
// 超级自定义 · 图标可定制：面包屑项带 roomId 时图标经 RoomGlyph 渲染
// （内置矢量字形优先，icon 字段作为 emoji 兜底）；不带 roomId 的
// 普通字符图标保持原样（不套 RoomGlyph，避免查表未命中丢语义）。
// ============================================================
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import RoomHeader from '../RoomHeader.vue'

describe('RoomHeader · 面包屑图标', () => {
  it('带 roomId 的面包屑图标经 RoomGlyph 渲染（内置矢量字形优先）', () => {
    const w = mount(RoomHeader, {
      props: {
        breadcrumb: [{ label: '家', icon: '🏠', to: 'home-space', roomId: 'home-space' }],
      },
    })
    expect(w.find('.rh-crumb-icon .room-glyph').exists()).toBe(true)
    expect(w.find('.rh-crumb-icon svg.room-glyph__svg').exists()).toBe(true)
  })

  it('无 roomId 的面包屑图标保持普通字符渲染（不套 RoomGlyph）', () => {
    const w = mount(RoomHeader, {
      props: { breadcrumb: [{ label: '任意', icon: '📖' }] },
    })
    expect(w.find('.rh-crumb-icon .room-glyph').exists()).toBe(false)
    expect(w.find('.rh-crumb-icon').text()).toBe('📖')
  })

  it('当前项（无 to）同样支持 RoomGlyph', () => {
    const w = mount(RoomHeader, {
      props: {
        breadcrumb: [{ label: '匠庐', icon: '🔨', roomId: 'craft' }],
      },
    })
    expect(w.find('.rh-crumb--current .rh-crumb-icon .room-glyph').exists()).toBe(true)
  })
})

// 真机 411px 实测：21/55 房 Header 标题被 .rh-actions 挤成 0 宽竖排、按钮溢出屏幕。
// 窄屏改纵向布局 + actions 可横向滑动；用源码断言固化，防未来覆写回退。
describe('RoomHeader · 窄屏防挤压布局', () => {
  const src = readFileSync('src/components/RoomHeader.vue', 'utf8')

  it('含 <=720px 断点覆写 rh-main 为纵向', () => {
    const m = src.match(/@media \(max-width: 720px\)\s*\{([\s\S]*?)\n\}/)
    expect(m).toBeTruthy()
    expect(m![1]).toMatch(/\.rh-main\s*\{[^}]*flex-direction:\s*column/s)
  })

  it('窄屏下标题组占满宽且不再收缩', () => {
    const block = src.match(/@media \(max-width: 720px\)[\s\S]*?\n\}/)![0]
    expect(block).toMatch(/\.rh-titles\s*\{[^}]*width:\s*100%[^}]*flex:\s*0 0 auto/s)
  })

  it('窄屏下操作区独占一行，邻接导航换行而非横滑（末位按钮不被裁出屏）', () => {
    const block = src.match(/@media \(max-width: 720px\)[\s\S]*?\n\}/)![0]
    expect(block).toMatch(/\.rh-actions\s*\{[^}]*overflow-x:\s*auto/s)
    // 2026-12-16 P0-2：原 width:max-content + nowrap 横滑把末位「成长庭院」裁出 390px 视口，
    // 改为占满父宽并 wrap，所有按钮默认可达。
    expect(block).toMatch(/\.rh-actions \.adj-nav\s*\{[^}]*flex-wrap:\s*wrap/s)
    expect(block).toMatch(/\.rh-actions \.adj-nav\s*\{[^}]*width:\s*100%/s)
  })
})

// 真机 411px 修复后的遗留项：宽视口下的窄房间（/knowledge 容器仅 536px）仍把标题挤成 0 宽、
// actions 宽 649px 溢出容器约 200px（820/1440 稳定复现，非动画瞬态）。
// 全局改容器级鲁棒布局：允许换行 + 标题保底 + 操作区不越界可滚动。
describe('RoomHeader · 窄容器防挤压布局', () => {
  const src = readFileSync('src/components/RoomHeader.vue', 'utf8')
  const block = (cls: string) => src.match(new RegExp(`(?:^|\\n)\\.${cls}\\s*\\{[^}]*\\}`))![0]

  it('主行允许换行，超宽操作区不再挤掉标题', () => {
    expect(block('rh-main')).toMatch(/flex-wrap:\s*wrap/)
  })

  it('标题组有最小宽度保底', () => {
    expect(block('rh-titles')).toMatch(/min-width:\s*min\(200px,\s*100%\)/)
  })

  it('操作区不越出容器且可横向滚动', () => {
    const a = block('rh-actions')
    expect(a).toMatch(/max-width:\s*100%/)
    expect(a).toMatch(/overflow-x:\s*auto/)
  })

  it('窄屏纵向布局不被全局换行规则反转成多列', () => {
    const narrow = src.match(/@media \(max-width: 720px\)[\s\S]*?\n\}/)![0]
    expect(narrow).toMatch(/\.rh-main\s*\{[^}]*flex-wrap:\s*nowrap/s)
  })
})
