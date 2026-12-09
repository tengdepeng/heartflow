// 房间排版统一偏好层：单一 KV 对象 + 模块级单例 + 零行为变化
import { describe, expect, it, beforeEach, vi } from 'vitest'

const store: Record<string, unknown> = {}
vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (key: string, def: unknown) => (key in store ? JSON.parse(JSON.stringify(store[key])) : def),
    setKV: (key: string, value: unknown) => { store[key] = JSON.parse(JSON.stringify(value)) },
  },
}))

describe('房间排版统一偏好层', () => {
  beforeEach(() => {
    for (const k of Object.keys(store)) delete store[k]
  })

  it('未设置时用 fallback，零行为变化', async () => {
    vi.resetModules()
    const { useRoomLayoutPrefs } = await import('../room-layout-prefs')
    const p = useRoomLayoutPrefs()
    expect(p.getRoomView('bookmarks', 'drawer')).toBe('drawer')
    expect(p.applyGlobalLayout.value).toBe(false)
  })

  it('房间视图写入后持久化并可刷新读回', async () => {
    vi.resetModules()
    const first = (await import('../room-layout-prefs')).useRoomLayoutPrefs()
    first.setRoomView('bookmarks', 'tagcloud')
    first.setRoomView('homeSpace', '3d')
    expect(first.getRoomView('bookmarks', 'drawer')).toBe('tagcloud')
    expect(first.getRoomView('homeSpace', '2d')).toBe('3d')

    // 模拟刷新：重新加载模块
    vi.resetModules()
    const second = (await import('../room-layout-prefs')).useRoomLayoutPrefs()
    expect(second.getRoomView('bookmarks', 'drawer')).toBe('tagcloud')
    expect(second.getRoomView('homeSpace', '2d')).toBe('3d')
  })

  it('未设置过的房间仍回退各自默认值', async () => {
    vi.resetModules()
    const p = (await import('../room-layout-prefs')).useRoomLayoutPrefs()
    p.setRoomView('bookmarks', 'list')
    expect(p.getRoomView('bookmarks', 'drawer')).toBe('list')
    expect(p.getRoomView('dictionary', 'list')).toBe('list')
    expect(p.getRoomView('homeSpace', '2d')).toBe('2d')
  })

  it('resetRoomView 只清指定房间，不影响其它', async () => {
    vi.resetModules()
    const p = (await import('../room-layout-prefs')).useRoomLayoutPrefs()
    p.setRoomView('bookmarks', 'tagcloud')
    p.setRoomView('dictionary', 'shelf')
    p.resetRoomView('bookmarks')
    expect(p.getRoomView('bookmarks', 'drawer')).toBe('drawer')
    expect(p.getRoomView('dictionary', 'list')).toBe('shelf')
  })

  it('全局布局应用开关持久化', async () => {
    vi.resetModules()
    const first = (await import('../room-layout-prefs')).useRoomLayoutPrefs()
    first.setApplyGlobalLayout(true)
    expect(first.applyGlobalLayout.value).toBe(true)

    vi.resetModules()
    const second = (await import('../room-layout-prefs')).useRoomLayoutPrefs()
    expect(second.applyGlobalLayout.value).toBe(true)
  })

  it('存储被写脏成数组/非对象时安全回退', async () => {
    store['hf:room-layout:prefs'] = [] as unknown
    vi.resetModules()
    const p = (await import('../room-layout-prefs')).useRoomLayoutPrefs()
    expect(p.applyGlobalLayout.value).toBe(false)
    expect(p.getRoomView('bookmarks', 'drawer')).toBe('drawer')
  })

  it('统一面板登记了房间视图切换点', async () => {
    vi.resetModules()
    const { ROOM_VIEW_REGISTRY } = await import('../room-layout-prefs')
    const keys = ROOM_VIEW_REGISTRY.map((r) => r.key)
    for (const k of ['bookmarks', 'dictionary', 'emotionGarden', 'homeSpace', 'studyRoom', 'cognitionHall', 'launcher']) {
      expect(keys, `应登记 ${k}`).toContain(k)
    }
    for (const item of ROOM_VIEW_REGISTRY) {
      expect(item.labels[item.fallback], `${item.name} 默认值应有中文标签`).toBeTruthy()
    }
  })
})
