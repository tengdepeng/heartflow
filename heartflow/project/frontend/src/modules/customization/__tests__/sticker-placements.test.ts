// 贴纸墙交互层：覆盖层 KV 持久化 + 重置回 preset + 便签增删
import { describe, expect, it, beforeEach, vi } from 'vitest'

const store: Record<string, unknown> = {}
vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (key: string, def: unknown) => (key in store ? JSON.parse(JSON.stringify(store[key])) : def),
    setKV: (key: string, value: unknown) => { store[key] = JSON.parse(JSON.stringify(value)) },
  },
}))

async function fresh() {
  vi.resetModules()
  return (await import('../sticker-placements')).useStickerPlacements()
}

describe('贴纸墙覆盖层持久化', () => {
  beforeEach(() => { for (const k of Object.keys(store)) delete store[k] })

  it('初始从 A 的 preset 派生：房间卡 + 3 张示例便签', async () => {
    const p = await fresh()
    const items = p.items.value
    expect(items.length).toBeGreaterThanOrEqual(8)
    expect(items.filter((i) => i.kind === 'note').length).toBe(3)
    expect(items.every((i) => typeof i.rotation === 'number' && typeof i.paper === 'number' && typeof i.tape === 'number')).toBe(true)
    expect(p.isCustomized.value).toBe(false)
  })

  it('update 后持久化，重新加载读回', async () => {
    const first = await fresh()
    const target = first.items.value.find((i) => i.kind === 'room')!
    first.update(target.roomId, { x: 123, rotation: 17, paper: 8 })
    expect(first.isCustomized.value).toBe(true)

    const second = await fresh()
    const reloaded = second.items.value.find((i) => i.roomId === target.roomId)!
    expect(reloaded.x).toBe(123)
    expect(reloaded.rotation).toBe(17)
    expect(reloaded.paper).toBe(8)
  })

  it('bringToFront 提到最高层级', async () => {
    const p = await fresh()
    const target = p.items.value[0]
    p.bringToFront(target.roomId)
    const maxZ = Math.max(...p.items.value.map((i) => i.zIndex ?? 1))
    expect(p.items.value.find((i) => i.roomId === target.roomId)!.zIndex).toBe(maxZ)
  })

  it('addNote 新增可编辑便签，remove 删除', async () => {
    const p = await fresh()
    const before = p.items.value.length
    const id = p.addNote({ text: '新便签', paper: 4 })
    expect(p.items.value.length).toBe(before + 1)
    const note = p.items.value.find((i) => i.roomId === id)!
    expect(note.kind).toBe('note')
    expect(note.text).toBe('新便签')
    expect(note.paper).toBe(4)
    p.remove(id)
    expect(p.items.value.length).toBe(before)
  })

  it('addRoom 把任意房间加入画布：去重 + 确定性定位 + 持久化', async () => {
    const first = await fresh()
    const before = first.items.value.length
    first.addRoom('timeline')
    expect(first.items.value.length).toBe(before + 1)
    const added = first.items.value.find((i) => i.roomId === 'timeline')!
    expect(added.kind).toBe('room')
    expect(added.x).toBeGreaterThanOrEqual(0)
    expect(added.x).toBeLessThanOrEqual(600)
    expect(added.y).toBeGreaterThanOrEqual(0)
    expect(added.y).toBeLessThanOrEqual(380)
    // 重复添加同一房间不产生第二张卡
    first.addRoom('timeline')
    expect(first.items.value.length).toBe(before + 1)
    // 重启读回仍在
    const second = await fresh()
    expect(second.items.value.some((i) => i.roomId === 'timeline')).toBe(true)
  })

  it('reset 清空覆盖层回到 preset 出厂摆法', async () => {
    const p = await fresh()
    const origin = JSON.parse(JSON.stringify(p.items.value))
    p.update(p.items.value[0].roomId, { x: 1, y: 1 })
    p.addNote({ text: '临时' })
    expect(p.items.value).not.toEqual(origin)
    p.reset()
    expect(p.items.value).toEqual(origin)
    expect(p.isCustomized.value).toBe(true) // reset 也写了一次 KV（值为 preset）
  })

  it('脏数据（非数组/缺字段）安全回退 preset', async () => {
    store['hf:customization:sticker-board'] = { items: 'not-array' }
    const p = await fresh()
    expect(p.items.value.length).toBeGreaterThanOrEqual(8)
  })

  it('逐项形状校验：过滤缺字段的坏贴纸', async () => {
    store['hf:customization:sticker-board'] = {
      items: [
        { roomId: 'note:ok', x: 10, y: 20, width: 100, height: 80, kind: 'note', text: '好的', rotation: 5, paper: 1, tape: 2 },
        { roomId: 'bad', x: 'oops' },
      ],
    }
    const p = await fresh()
    expect(p.items.value.length).toBe(1)
    expect(p.items.value[0].roomId).toBe('note:ok')
  })
})
