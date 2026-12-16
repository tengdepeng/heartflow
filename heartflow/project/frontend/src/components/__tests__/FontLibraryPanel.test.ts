// ============================================================
// FontLibraryPanel · 字体库面板（INCR-501）测试
// 覆盖：结构渲染 / 默认激活项 / 正文字体选择落盘 / 恢复默认。
// 依赖真实 font-library 引擎 + 真实 storage（jsdom）。
// ============================================================
import { describe, expect, it, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { storage } from '../../engine/storage'
import {
  reloadFontLibrary,
  FONT_PRESETS,
  FONT_SCALE_STORAGE_KEY,
  FONT_SCALE_CSS_VAR,
} from '../../modules/font-library/font-library'
import FontLibraryPanel from '../FontLibraryPanel.vue'

const KEY = 'hf:font_library'

describe('FontLibraryPanel · 字体库', () => {
  beforeEach(() => {
    storage.setKV(KEY, '')
    storage.setKV(FONT_SCALE_STORAGE_KEY, null)
    reloadFontLibrary()
  })

  it('渲染标题与正文/标题两组各 7 张预设卡', () => {
    const w = mount(FontLibraryPanel)
    expect(w.text()).toContain('字体库')
    expect(w.findAll('.flp-group')).toHaveLength(2)
    expect(w.findAll('.flp-card')).toHaveLength(FONT_PRESETS.length * 2)
  })

  it('默认正文黑体 / 标题宋体各一张激活卡', () => {
    const w = mount(FontLibraryPanel)
    const grids = w.findAll('.flp-grid')
    expect(grids[0].findAll('.flp-card.is-active')).toHaveLength(1)
    expect(grids[1].findAll('.flp-card.is-active')).toHaveLength(1)
    expect(grids[0].find('.flp-card.is-active').text()).toContain('黑体')
    expect(grids[1].find('.flp-card.is-active').text()).toContain('宋体')
  })

  it('选择正文字体落盘并更新当前项', async () => {
    const w = mount(FontLibraryPanel)
    const bodyGrid = w.findAll('.flp-grid')[0]
    const kai = bodyGrid.findAll('.flp-card').find((c) => c.text().includes('楷体'))!
    await kai.trigger('click')
    await w.vm.$nextTick()
    expect(storage.getKV(KEY, null)).toMatchObject({ bodyId: 'kai' })
    expect(w.text()).toContain('当前：楷体')
  })

  it('恢复默认还原正文黑体 / 标题宋体', async () => {
    const w = mount(FontLibraryPanel)
    const bodyGrid = w.findAll('.flp-grid')[0]
    await bodyGrid.findAll('.flp-card').find((c) => c.text().includes('等宽'))!.trigger('click')
    await w.vm.$nextTick()
    await w.find('.flp-reset').trigger('click')
    await w.vm.$nextTick()
    expect(storage.getKV(KEY, null)).toMatchObject({ bodyId: 'sans', headingId: 'serif' })
  })
})

describe('FontLibraryPanel · 字号缩放', () => {
  beforeEach(() => {
    storage.setKV(FONT_SCALE_STORAGE_KEY, null)
    reloadFontLibrary()
  })

  it('滑块范围 0.9–1.5 / 步长 0.05，默认显示 100%', () => {
    const w = mount(FontLibraryPanel)
    expect(w.find('.flp-panel').exists()).toBe(true)
    expect(w.text()).toContain('字号缩放')
    expect(w.text()).toContain('100%')

    const slider = w.find('input.flp-scale-range')
    expect(slider.attributes('type')).toBe('range')
    expect(slider.attributes('min')).toBe('0.9')
    expect(slider.attributes('max')).toBe('1.5')
    expect(slider.attributes('step')).toBe('0.05')
  })

  it('拖动滑块即时更新百分比、CSS 变量并持久化', async () => {
    const w = mount(FontLibraryPanel)
    await w.find('input.flp-scale-range').setValue('1.35')

    expect(w.text()).toContain('135%')
    expect(document.documentElement.style.getPropertyValue(FONT_SCALE_CSS_VAR)).toBe('1.35')
    expect(storage.getKV(FONT_SCALE_STORAGE_KEY, null)).toBe(1.35)
  })

  it('恢复默认同时归零字号缩放', async () => {
    const w = mount(FontLibraryPanel)
    await w.find('input.flp-scale-range').setValue('1.5')
    await w.find('.flp-reset').trigger('click')

    expect(w.text()).toContain('100%')
    expect(document.documentElement.style.getPropertyValue(FONT_SCALE_CSS_VAR)).toBe('1')
    expect(storage.getKV(FONT_SCALE_STORAGE_KEY, null)).toBe(1)
  })

  it('重载后滑块回填已持久化的倍率', () => {
    storage.setKV(FONT_SCALE_STORAGE_KEY, 1.2)
    reloadFontLibrary()
    const w = mount(FontLibraryPanel)

    expect(w.text()).toContain('120%')
    expect((w.find('input.flp-scale-range').element as HTMLInputElement).value).toBe('1.2')
  })
})
