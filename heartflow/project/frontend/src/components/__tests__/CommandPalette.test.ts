import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import CommandPalette from '../CommandPalette.vue'
import type { CommandItem } from '../../modules/command-palette/types'

function items(): CommandItem[] {
  return [
    { id: 'act:home', kind: 'action', label: '回到首页', hint: '/', run: vi.fn() },
    { id: 'room:crystal', kind: 'room', label: '结晶阁', keywords: 'crystal /crystal', hint: '/crystal', run: vi.fn() },
    { id: 'page:settings', kind: 'page', label: '设置', keywords: '/settings', hint: '/settings', run: vi.fn() },
  ]
}

// 房间数超过 16 截断上限时（插件房贡献追加注册），空查询也应展示未截断的房间
function manyRooms(): CommandItem[] {
  const rooms: CommandItem[] = Array.from({ length: 20 }, (_, i) => ({
    id: `room:r${i}`,
    kind: 'room',
    label: `房间${i}`,
    keywords: `r${i}`,
    hint: `/r${i}`,
    run: vi.fn(),
  }))
  return [
    ...rooms,
    { id: 'room:plugin-demo', kind: 'room', label: '示例插件房', keywords: 'plugin-demo', hint: '/plugin-demo', run: vi.fn() },
  ]
}

function mountPalette(visible = true) {
  return mount(CommandPalette, {
    props: { visible, items: items() },
    global: { stubs: { teleport: true } },
  })
}

describe('CommandPalette 命令面板', () => {
  it('隐藏时不渲染', () => {
    const wrapper = mountPalette(false)
    expect(wrapper.find('.cp-panel').exists()).toBe(false)
  })

  it('空查询展示动作优先 + 房间/页面的推荐入口', async () => {
    const wrapper = mountPalette()
    expect(wrapper.find('.cp-panel').attributes('aria-label')).toBe('命令面板')
    expect(wrapper.text()).toContain('回到首页')
    expect(wrapper.text()).toContain('结晶阁')
    expect(wrapper.text()).toContain('设置')
    expect(wrapper.find('.cp-item').text()).toContain('动作')
  })

  it('图片型 customIcon 渲染 <img>，字形型仍走 RoomGlyph', () => {
    const withImage = mount(CommandPalette, {
      props: {
        visible: true,
        items: [{
          id: 'room:crystal', kind: 'room', label: '结晶阁', hint: '/crystal',
          customIcon: 'data:image/png;base64,AAAA', run: vi.fn(),
        }],
      },
      global: { stubs: { teleport: true } },
    })
    expect(withImage.find('.cp-icon-img').attributes('src')).toBe('data:image/png;base64,AAAA')
    expect(withImage.find('.cp-icon.room-glyph').exists()).toBe(false)

    const withGlyph = mount(CommandPalette, {
      props: {
        visible: true,
        items: [{
          id: 'room:crystal', kind: 'room', label: '结晶阁', hint: '/crystal',
          roomId: 'crystal', customIcon: '📖', run: vi.fn(),
        }],
      },
      global: { stubs: { teleport: true } },
    })
    expect(withGlyph.find('.cp-icon-img').exists()).toBe(false)
    expect(withGlyph.find('.cp-icon.room-glyph').exists()).toBe(true)
  })

  it('房间超 16 截断时空查询仍展示插件房（追加注册房间不被截断隐藏）', () => {
    const wrapper = mount(CommandPalette, {
      props: { visible: true, items: manyRooms() },
      global: { stubs: { teleport: true } },
    })
    expect(wrapper.text()).toContain('房间0')
    expect(wrapper.text()).toContain('示例插件房')
  })

  it('输入过滤并高亮命中', async () => {
    const wrapper = mountPalette()
    await wrapper.find('input').setValue('结晶')
    const html = wrapper.find('.cp-list').html()
    expect(html).toContain('<mark>结晶</mark>')
    expect(wrapper.text()).toContain('结晶阁')
    expect(wrapper.text()).not.toContain('回到首页')
    expect(wrapper.text()).not.toContain('设置')
  })

  it('无匹配显示空态', async () => {
    const wrapper = mountPalette()
    await wrapper.find('input').setValue('zzz不存在')
    expect(wrapper.text()).toContain('没有匹配项')
  })

  it('Enter 触发选中并 emit select', async () => {
    const wrapper = mountPalette()
    const input = wrapper.find('input')
    await input.trigger('keydown', { key: 'Enter' })
    const emitted = wrapper.emitted('select') as CommandItem[][] | undefined
    expect(emitted).toBeTruthy()
    expect(emitted![0][0].id).toBe('act:home')
  })

  it('↑↓ 键盘导航移动选中', async () => {
    const wrapper = mountPalette()
    const input = wrapper.find('input')
    await input.trigger('keydown', { key: 'ArrowDown' })
    await input.trigger('keydown', { key: 'Enter' })
    const emitted = wrapper.emitted('select') as CommandItem[][] | undefined
    expect(emitted![0][0].id).toBe('room:crystal')
    await input.trigger('keydown', { key: 'ArrowUp' })
    await input.trigger('keydown', { key: 'Enter' })
    expect(emitted![1][0].id).toBe('act:home')
  })

  it('Escape emit close', async () => {
    const wrapper = mountPalette()
    await wrapper.find('input').trigger('keydown', { key: 'Escape' })
    expect(wrapper.emitted('close')).toBeTruthy()
  })

  it('点击选项 emit select', async () => {
    const wrapper = mountPalette()
    await wrapper.findAll('.cp-item')[1].trigger('click')
    const emitted = wrapper.emitted('select') as CommandItem[][] | undefined
    expect(emitted![0][0].id).toBe('room:crystal')
  })

  it('房间条目携带 roomId 时经 RoomGlyph 统一渲染图标（保留 .cp-icon 类）', async () => {
    const withGlyph: CommandItem[] = [
      { id: 'room:home', kind: 'room', label: '心流', keywords: 'home', hint: '/', roomId: 'home', icon: '🏠', run: vi.fn() },
      { id: 'act:demo', kind: 'action', label: '演示动作', run: vi.fn() },
    ]
    const wrapper = mount(CommandPalette, {
      props: { visible: true, items: withGlyph },
      global: { stubs: { teleport: true } },
    })
    // 动作条目无 roomId → 不渲染图标；房间条目有 roomId → 渲染 RoomGlyph
    const glyph = wrapper.find('.cp-icon.room-glyph')
    expect(glyph.exists()).toBe(true)
    // 动作条目不应出现图标
    expect(wrapper.findAll('.cp-item').length).toBe(2)
  })

  it('房间条目携带 customIcon 时优先显示用户选定图标（图标可定制生效）', async () => {
    const withCustom: CommandItem[] = [
      { id: 'room:home', kind: 'room', label: '心流', roomId: 'home', icon: '🏠', customIcon: '📖', run: vi.fn() },
    ]
    const wrapper = mount(CommandPalette, {
      props: { visible: true, items: withCustom },
      global: { stubs: { teleport: true } },
    })
    const glyph = wrapper.find('.cp-icon.room-glyph')
    expect(glyph.exists()).toBe(true)
    expect(glyph.text()).toBe('📖')
  })

  it('书签直达项不污染空查询，输入关键词后命中并可执行', async () => {
    const run = vi.fn()
    const withBookmark: CommandItem[] = [
      ...items(),
      { id: 'bm:1', kind: 'bookmark', label: 'Amber 原生书签同步', keywords: 'https://example.org/amber 浏览器 书签', hint: 'example.org', run },
    ]
    const wrapper = mount(CommandPalette, {
      props: { visible: true, items: withBookmark },
      global: { stubs: { teleport: true } },
    })
    expect(wrapper.text()).not.toContain('Amber 原生书签同步')

    const input = wrapper.find('.cp-search input')
    await input.setValue('amber')
    expect(wrapper.text()).toContain('Amber 原生书签同步')
    expect(wrapper.text()).toContain('书签')
    await input.trigger('keydown', { key: 'Enter' })
    const emitted = wrapper.emitted('select') as CommandItem[][] | undefined
    expect(emitted?.[0][0].id).toBe('bm:1')
    expect(emitted?.[0][0].run).toBe(run)
  })
})
