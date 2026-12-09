// 可交互贴纸墙：渲染、加便签、换色、置顶、删除、键盘移动
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

const store: Record<string, unknown> = {}
vi.mock('../../engine/storage', () => ({
  storage: {
    getKV: (key: string, def: unknown) => (key in store ? JSON.parse(JSON.stringify(store[key])) : def),
    setKV: (key: string, value: unknown) => { store[key] = JSON.parse(JSON.stringify(value)) },
  },
}))
const navigateToRoom = vi.fn()
vi.mock('../../composables/useRoomNavigation', () => ({ navigateToRoom: (id: string) => navigateToRoom(id) }))
vi.mock('../../engine/room-graph', () => ({
  getRoom: (id: string) => (['home', 'garden', 'study', 'relations', 'timeline', 'anchor', 'bookmarks'].includes(id)
    ? { id, name: `房间${id}`, icon: '⌂' } : undefined),
  migrateRoomId: (id: string) => id,
  getAllRooms: () => ['home', 'garden', 'study', 'relations', 'timeline', 'anchor', 'bookmarks']
    .map((id) => ({ id, name: `房间${id}`, icon: '⌂', defaultNavVisible: true })),
}))

async function freshMount() {
  vi.resetModules()
  for (const k of Object.keys(store)) delete store[k]
  const { default: StickerBoard } = await import('../StickerBoard.vue')
  return mount(StickerBoard, { attachTo: document.body })
}

describe('可交互贴纸墙', () => {
  it('渲染 preset 贴纸（房间卡 + 便签）与工具条', async () => {
    const w = await freshMount()
    expect(w.find('[data-test="sticker-board"]').exists()).toBe(true)
    expect(w.findAll('.sb-sticker').length).toBeGreaterThanOrEqual(8)
    expect(w.find('[data-test="sb-add-note"]').exists()).toBe(true)
    expect(w.find('[data-test="sb-reset"]').exists()).toBe(true)
    w.unmount()
  })

  it('加便签：新增可编辑便签并进入编辑态', async () => {
    const w = await freshMount()
    const before = w.findAll('.sb-sticker').length
    await w.find('[data-test="sb-add-note"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.findAll('.sb-sticker').length).toBe(before + 1)
    expect(w.find('.sb-note-input').exists()).toBe(true)
    w.unmount()
  })

  it('选中贴纸出现工具条，可换纸色', async () => {
    const w = await freshMount()
    const first = w.findAll('.sb-sticker')[0]
    await first.trigger('pointerdown', { pointerId: 1, clientX: 100, clientY: 100 })
    await w.vm.$nextTick()
    expect(w.find('.sb-tools').exists()).toBe(true)
    const swatch = w.find('.sb-swatch:not(.sb-swatch--tape)')
    await swatch.trigger('click')
    expect(w.find('.sb-sticker--selected').classes().some((c) => c.startsWith('lp-paper-'))).toBe(true)
    w.unmount()
  })

  it('键盘方向键移动贴纸', async () => {
    const w = await freshMount()
    const first = w.findAll('.sb-sticker')[0]
    const styleBefore = first.attributes('style') || ''
    await first.trigger('keydown', { key: 'ArrowRight' })
    await w.vm.$nextTick()
    const styleAfter = w.findAll('.sb-sticker')[0].attributes('style') || ''
    expect(styleAfter).not.toBe(styleBefore)
    expect(styleAfter).toContain('left:')
    w.unmount()
  })

  it('添加房间：打开选择器，点击把任意真实房间贴到画布', async () => {
    const w = await freshMount()
    const before = w.findAll('.sb-sticker').length
    expect(w.find('[data-test="sb-room-picker"]').exists()).toBe(false)
    await w.find('[data-test="sb-add-room"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sb-room-picker"]').exists()).toBe(true)
    // 已在画布上的房间不出现在列表；选一个未贴的 timeline
    const option = w.find('[data-test="sb-room-option-timeline"]')
    expect(option.exists()).toBe(true)
    await option.trigger('click')
    await w.vm.$nextTick()
    expect(w.findAll('.sb-sticker').length).toBe(before + 1)
    expect(w.find('[data-test="sb-sticker-timeline"]').exists()).toBe(true)
    expect(w.find('[data-test="sb-room-picker"]').exists()).toBe(false)
    w.unmount()
  })

  it('房间搜索框可过滤', async () => {
    const w = await freshMount()
    await w.find('[data-test="sb-add-room"]').trigger('click')
    await w.find('[data-test="sb-room-search"]').setValue('timeline')
    await w.vm.$nextTick()
    expect(w.find('[data-test="sb-room-option-timeline"]').exists()).toBe(true)
    expect(w.find('[data-test="sb-room-option-anchor"]').exists()).toBe(false)
    w.unmount()
  })

  it('重置：回到 preset 数量', async () => {
    const w = await freshMount()
    const before = w.findAll('.sb-sticker').length
    await w.find('[data-test="sb-add-note"]').trigger('click')
    await w.find('[data-test="sb-reset"]').trigger('click')
    await w.vm.$nextTick()
    expect(w.findAll('.sb-sticker').length).toBe(before)
    w.unmount()
  })

  it('源码接线：SpaceCustomizer 在贴纸墙+应用态渲染 StickerBoard', () => {
    const { readFileSync } = require('node:fs') as typeof import('node:fs')
    const { join } = require('node:path') as typeof import('node:path')
    const src = readFileSync(join(__dirname, '../../views/SpaceCustomizer.vue'), 'utf-8')
    expect(src).toContain('<StickerBoard v-if="activeLayoutType === \'sticker\' && applyGlobalLayout"')
    expect(src).toContain('import StickerBoard')
  })
})
