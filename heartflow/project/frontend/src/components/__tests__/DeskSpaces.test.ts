// ============================================================
// 桌面收纳空间（DeskSpaces）集成测试
// 覆盖：空桌面只有「新建空间」/ 新建即开面板 / 从候选收纳房间 /
//       移出 / 点击直达房间路由 / 改名换图标 / 删除空间
// 依赖：真实 room-graph（房间图全量作候选）+ storage mock 持久化；
//       模块级单例 → 每例 vi.resetModules + 动态导入隔离。
// ============================================================

import { describe, expect, it, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { getAllRooms } from '../../engine/room-graph'

const { store, mockGetKV, mockSetKV, push } = vi.hoisted(() => {
  const store: Record<string, any> = {}
  const mockGetKV = vi.fn((k: string, d: any) => (k in store ? store[k] : d))
  const mockSetKV = vi.fn((k: string, v: any) => { store[k] = v })
  const push = vi.fn(async () => {})
  return { store, mockGetKV, mockSetKV, push }
})

vi.mock('@/engine/storage', () => ({
  storage: {
    getKV: (...a: any[]) => (mockGetKV as any)(...a),
    setKV: (...a: any[]) => (mockSetKV as any)(...a),
  },
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: (...a: any[]) => (push as any)(...a) }),
  // 桌面快捷方式深链（?desk=<id>）需要读 query
  useRoute: () => ({ query: {} as Record<string, unknown> }),
}))

async function prepare() {
  vi.resetModules()
  Object.keys(store).forEach((k) => delete store[k])
  const mod = await import('../DeskSpaces.vue')
  return mount(mod.default)
}

const firstRoom = getAllRooms()[0]

describe('DeskSpaces · 桌面收纳空间', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('空桌面只给「＋ 空间」入口，没有收纳文件夹', async () => {
    const w = await prepare()
    expect(w.find('.ds-new').exists()).toBe(true)
    expect(w.findAll('.ds-folder').length).toBe(0)
    expect(w.find('.ds-panel').exists()).toBe(false)
  })

  it('新建空间：桌面出现文件夹，并直接打开该空间', async () => {
    const w = await prepare()
    await w.find('.ds-new').trigger('click')

    expect(w.findAll('.ds-folder').length).toBe(1)
    expect(w.find('.ds-panel').exists()).toBe(true)
    expect(w.find('.ds-empty').exists()).toBe(true) // 空空间引导
    expect(mockSetKV).toHaveBeenCalled()
  })

  it('从候选里收纳房间：进入空间网格并持久化为 ID 引用', async () => {
    const w = await prepare()
    await w.find('.ds-new').trigger('click')

    const picks = w.findAll('.ds-pick')
    expect(picks.length).toBeGreaterThan(0)
    // 候选按房间图顺序，首项即 getAllRooms()[0]
    await picks[0].trigger('click')

    expect(w.findAll('.ds-item').length).toBe(1)
    expect(w.find('.ds-item-name').text()).toBe(firstRoom.name)
    // 存的是 ID 引用，不是房间数据副本
    const calls = mockSetKV.mock.calls
    const saved = calls[calls.length - 1][1] as any[]
    expect(saved[0].roomIds).toEqual([firstRoom.id])
  })

  it('点收纳项直达对应房间路由', async () => {
    const w = await prepare()
    await w.find('.ds-new').trigger('click')
    await w.findAll('.ds-pick')[0].trigger('click')
    await w.find('.ds-item').trigger('click')

    expect(push).toHaveBeenCalledWith(firstRoom.path)
    expect(w.find('.ds-panel').exists()).toBe(false) // 跳走即关闭
  })

  it('可把房间移出空间，回到空态引导', async () => {
    const w = await prepare()
    await w.find('.ds-new').trigger('click')
    await w.findAll('.ds-pick')[0].trigger('click')
    expect(w.findAll('.ds-item').length).toBe(1)

    await w.find('.ds-item-out').trigger('click')
    expect(w.findAll('.ds-item').length).toBe(0)
    expect(w.find('.ds-empty').exists()).toBe(true)
  })

  it('移除按钮是打开按钮的兄弟节点，而非嵌套其中（避免非法 button>button）', async () => {
    const w = await prepare()
    await w.find('.ds-new').trigger('click')
    await w.findAll('.ds-pick')[0].trigger('click')
    expect(w.findAll('.ds-item').length).toBe(1)

    // 移除按钮（.ds-item-out）不能是 .ds-item 的子元素
    expect(w.find('.ds-item').find('.ds-item-out').exists()).toBe(false)
    // 二者应是同一 .ds-cell-wrap 下的兄弟
    const wrap = w.find('.ds-item').element.parentElement
    expect(wrap?.classList.contains('ds-cell-wrap')).toBe(true)
    expect(wrap?.querySelector('.ds-item-out') !== null).toBe(true)
  })

  it('改名与换图标即时生效，删除空间回到空桌面', async () => {
    const w = await prepare()
    await w.find('.ds-new').trigger('click')

    // 改名
    const input = w.find('.ds-name')
    await input.setValue('晨间')
    await input.trigger('change')
    expect(w.find('.ds-folder-name').text()).toBe('晨间')

    // 换图标（样式面板第一个 emoji）
    await w.findAll('.ds-foot-btn')[1].trigger('click')
    const emoji = w.findAll('.ds-emoji')[1]
    const picked = emoji.text()
    await emoji.trigger('click')
    expect(w.find('.ds-head-icon').text()).toBe(picked)

    // 删除：二次确认后才生效（误点 🗑 不会删数据）
    await w.find('.hf-btn.hf-btn--danger').trigger('click')
    expect(w.find('.ds-del-confirm').exists()).toBe(true)
    expect(w.findAll('.ds-folder').length).toBe(1)
    await w.find('.ds-del-no').trigger('click')
    expect(w.find('.ds-del-confirm').exists()).toBe(false)
    expect(w.findAll('.ds-folder').length).toBe(1)

    await w.find('.hf-btn.hf-btn--danger').trigger('click')
    await w.find('.ds-del-yes').trigger('click')
    expect(w.findAll('.ds-folder').length).toBe(0)
    expect(w.find('.ds-panel').exists()).toBe(false)
    expect(w.find('.ds-undo').exists()).toBe(true)
    w.unmount()
  })

  it('删除后可撤销：空间按原位置恢复且装扮不丢', async () => {
    const w = await prepare()
    await w.find('.ds-new').trigger('click')
    const input = w.find('.ds-name')
    await input.setValue('临时空间')
    await input.trigger('change')

    await w.find('.hf-btn.hf-btn--danger').trigger('click')
    await w.find('.ds-del-yes').trigger('click')
    expect(w.findAll('.ds-folder').length).toBe(0)

    await w.find('.ds-undo-btn').trigger('click')
    await nextTick()
    expect(w.findAll('.ds-folder').length).toBe(1)
    expect(w.find('.ds-folder-name').text()).toBe('临时空间')
    expect(w.find('.ds-undo').exists()).toBe(false)
    const calls = mockSetKV.mock.calls
    const saved = calls[calls.length - 1][1] as any[]
    expect(saved[0].name).toBe('临时空间')
    w.unmount()
  })

  it('Esc 关闭契约：打开的空间面板可被 Esc 收起', async () => {
    const w = await prepare()
    expect(w.find('.ds-panel').exists()).toBe(false)

    await w.find('.ds-new').trigger('click')
    expect(w.find('.ds-panel').exists()).toBe(true)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()

    expect(w.find('.ds-panel').exists()).toBe(false)
    w.unmount()  // 契约层是模块级栈，不卸载会串扰后续用例
  })

  it('外观装扮：壁纸与布局即时生效并持久化', async () => {
    const w = await prepare()
    await w.find('.ds-new').trigger('click')
    await w.findAll('.ds-foot-btn')[1].trigger('click') // 🎨 空间样式

    const walls = w.findAll('.ds-wallpaper')
    expect(walls.length).toBeGreaterThan(1)
    await walls[2].trigger('click') // 墨云
    await w.findAll('.ds-seg')[1].trigger('click') // 列表布局
    await nextTick()

    const panel = w.find('.ds-panel')
    expect(panel.classes().some(c => c.startsWith('ds-layout-'))).toBe(true)
    expect(panel.attributes('style')).toContain('background-image')

    const calls = mockSetKV.mock.calls
    const saved = calls[calls.length - 1][1] as any[]
    expect(saved[0].look?.layout).toBe('list')
    expect(saved[0].look?.wallpaper).toContain('gradient')
    w.unmount()
  })

  it('单项配置：置顶 / 备注 / 专属色写入 itemConfigs 并即时渲染', async () => {
    const w = await prepare()
    await w.find('.ds-new').trigger('click')
    await w.findAll('.ds-pick')[0].trigger('click')
    await w.find('.ds-item-cfg').trigger('click')
    expect(w.find('.ds-config').exists()).toBe(true)

    await w.find('.ds-config-row .ds-seg').trigger('click') // 置顶
    const note = w.find('.ds-note-input')
    await note.setValue('常用')
    await note.trigger('change')
    await w.find('.ds-config .ds-swatch').trigger('click') // 专属色
    await nextTick()

    expect(w.find('.ds-item-pin').exists()).toBe(true)
    expect(w.find('.ds-item-note').text()).toBe('常用')

    const calls = mockSetKV.mock.calls
    const saved = calls[calls.length - 1][1] as any[]
    const cfg = saved[0].itemConfigs[`room:${firstRoom.id}`]
    expect(cfg).toMatchObject({ pinned: true, note: '常用' })
    expect(cfg.color).toMatch(/^#/)
    w.unmount()
  })

  it('一键收纳常用：按最近访问批量加入并过滤 home/失效 ID', async () => {
    const w = await prepare()
    await w.find('.ds-new').trigger('click')
    // home / home-space 是壳层房间，一键收纳按设计过滤；取两个真实房间做验证
    const realRooms = getAllRooms().filter(r => r.id !== 'home' && r.id !== 'home-space')
    const [roomA, roomB] = realRooms
    // 星盘最近访问的真实存储键（模拟历史访问，含 home/失效/重复项）
    store['heartflow:astrolabe:recent'] = [
      'home', roomA.id, 'no-such-room', roomB.id, 'home-space', roomA.id,
    ]
    await w.find('.ds-quick-btn').trigger('click')
    await nextTick()

    expect(w.findAll('.ds-item').length).toBe(2)
    const calls = mockSetKV.mock.calls
    const saved = calls[calls.length - 1][1] as any[]
    expect(saved[0].roomIds).toEqual([roomA.id, roomB.id])
    expect(w.find('.ds-picker .ds-style-hint').text()).toContain('已收纳 2 个常去房间')
    w.unmount()
  })

  it('搜索框可一键清空，图标按钮均有无障碍名称', async () => {
    const w = await prepare()
    await w.find('.ds-new').trigger('click')
    expect(w.find('.ds-search-clear').exists()).toBe(false)

    const search = w.find('.ds-search')
    await search.setValue('不存在的房间xyz')
    expect(w.findAll('.ds-pick').length).toBe(0)
    expect(w.find('.ds-search-clear').exists()).toBe(true)
    await w.find('.ds-search-clear').trigger('click')
    await nextTick()
    expect(w.find('.ds-search').element).toHaveProperty('value', '')
    expect(w.findAll('.ds-pick').length).toBeGreaterThan(0)

    // 图标化按钮（删除/关闭/常用收纳）必须有 aria-label，键盘读屏可辨
    expect(w.find('.hf-btn.hf-btn--danger').attributes('aria-label')).toBe('删除空间')
    const headerBtns = w.findAll('.hf-btn')
    expect(headerBtns[headerBtns.length - 1]?.attributes('aria-label')).toBe('关闭空间')
    expect(w.find('.ds-quick-btn').attributes('aria-label')).toBe('一键收纳常用房间')
    w.unmount()
  })

  it('空间样式面板提供本地分享导出/导入入口', async () => {
    const w = await prepare()
    await w.find('.ds-new').trigger('click')
    const styleBtn = w.findAll('.ds-foot-btn').find(b => b.text().includes('空间样式'))
    expect(styleBtn).toBeDefined()
    await styleBtn!.trigger('click')
    await nextTick()

    expect(w.findAll('.ds-share-row .ds-seg').length).toBe(4) // 导出/导入/复制/粘贴
    expect(w.find('.ds-file-input').attributes('accept')).toContain('json')
    w.unmount()
  })
})
