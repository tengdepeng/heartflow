// 幕僚球独立置顶窗：只渲染她本人 + 可隐藏；不加载 SPA 壳
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const { mockHide, mockSetAdvisorFloatOn, mockEmitCommand } = vi.hoisted(() => ({
  mockHide: vi.fn(),
  mockSetAdvisorFloatOn: vi.fn(),
  mockEmitCommand: vi.fn().mockResolvedValue(true),
}))

vi.mock('../../engine/storage', () => ({
  storage: {
    getKV: <T>(_k: string, def: T): T => def,
    setKV: vi.fn(),
  },
  storageVersion: { value: 0 },
}))

vi.mock('../../stores/advisor', () => ({
  useAdvisorStore: () => ({ onTap: vi.fn(), advisors: [] }),
}))

vi.mock('../../modules/desktop-companion/window', () => ({
  hideDesktopCompanion: mockHide,
}))

vi.mock('../../modules/customization/useAppearance', () => ({
  useAppearance: () => ({ setAdvisorFloatOn: mockSetAdvisorFloatOn }),
}))

vi.mock('../../modules/companion/cross-window', () => ({
  emitCompanionCommand: (...a: unknown[]) => mockEmitCommand(...a),
}))

import DesktopCompanionWindowView from '../DesktopCompanionWindowView.vue'
import { useDesktopCompanion } from '../../modules/desktop-companion'

describe('DesktopCompanionWindowView', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockHide.mockClear()
    mockSetAdvisorFloatOn.mockClear()
    mockEmitCommand.mockClear()
    document.body.innerHTML = ''
    useDesktopCompanion().reloadCompanionState()
  })

  it('渲染幕僚球立绘，不渲染房间壳层', () => {
    const w = mount(DesktopCompanionWindowView)
    expect(w.find('.cs-img').attributes('src')).toBe('/companion/linxiaoman.png')
    expect(w.find('.app-shell').exists()).toBe(false)
    // 整窗拖拽：角色不在窗内位移，避免被 180×270 边界截断
    expect(w.find('.dcw-shell').attributes('data-tauri-drag-region')).toBe('')
    expect(w.find('.cs-root').attributes('role')).toBeUndefined()
  })

  it('关闭按钮回写总闸并隐藏原生窗（冷启动不复活）', async () => {
    const w = mount(DesktopCompanionWindowView)
    await w.find('.dcw-close').trigger('click')
    expect(mockSetAdvisorFloatOn).toHaveBeenCalledWith(false)
    expect(mockHide).toHaveBeenCalledTimes(1)
  })

  it('点立绘展开流星菜单（8 项），再点收起', async () => {
    const w = mount(DesktopCompanionWindowView, { attachTo: document.body })
    expect(document.querySelectorAll('.ms-meteor').length).toBe(0)
    await w.find('.cs-root').trigger('click')
    expect(document.querySelectorAll('.ms-meteor').length).toBe(8)
    expect(w.find('.dcw-shell').classes()).toContain('is-menu-open')
    await w.find('.cs-root').trigger('click')
    expect(document.querySelectorAll('.ms-meteor').length).toBe(0)
    w.unmount()
  })

  it('跳转类流星项走跨窗通道（focus/emotion/note/echo/room）', async () => {
    const w = mount(DesktopCompanionWindowView, { attachTo: document.body })
    await w.find('.cs-root').trigger('click')
    // 顺序：dialogue/status/focus/emotion/note/echo/room/hide
    const items = document.querySelectorAll('.ms-meteor') as NodeListOf<HTMLElement>
    await items[2].click() // focus
    expect(mockEmitCommand).toHaveBeenCalledWith('focus')
    w.unmount()
  })

  it('hide 就地关总闸；status 就地气泡不 emit', async () => {
    const w = mount(DesktopCompanionWindowView, { attachTo: document.body })
    await w.find('.cs-root').trigger('click')
    const items = document.querySelectorAll('.ms-meteor') as NodeListOf<HTMLElement>
    await items[7].click() // hide
    expect(mockHide).toHaveBeenCalledTimes(1)
    expect(mockSetAdvisorFloatOn).toHaveBeenCalledWith(false)
    expect(mockEmitCommand).not.toHaveBeenCalled()
    w.unmount()
  })
})
