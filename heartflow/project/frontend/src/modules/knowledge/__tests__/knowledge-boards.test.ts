// ============================================================
// G3 · 知识白板一卡多板数据层测试
// mock storage 隔离；验证卡片正文不复制、板间坐标隔离、删除引用不伤正文。
// ============================================================

import { describe, expect, it, vi, beforeEach } from 'vitest'

const { mockGetKV, mockSetKV, store } = vi.hoisted(() => {
  const store: Record<string, any> = {}
  const mockGetKV = vi.fn((k: string, d: any) => store[k] ?? d)
  const mockSetKV = vi.fn((k: string, v: any) => { store[k] = v })
  return { mockGetKV, mockSetKV, store }
})

vi.mock('../../../engine/storage', () => ({
  storage: {
    getKV: (...a: any[]) => (mockGetKV as any)(...a),
    setKV: (...a: any[]) => (mockSetKV as any)(...a),
  },
}))

import {
  useKnowledgeBoards,
  pruneCardRefs,
  addNodeToFirstBoard,
  KB_BOARDS_KEY,
  KB_POSITIONS_KEY,
} from '../knowledge-boards'
import type { BoardPositions } from '../knowledge-boards'

describe('G3 知识白板 · 一卡多板', () => {
  beforeEach(() => {
    for (const k of Object.keys(store)) delete store[k]
    mockGetKV.mockClear()
    mockSetKV.mockClear()
  })

  it('默认无板：读写为空，零行为变化', () => {
    const api = useKnowledgeBoards()
    api.reload()
    expect(api.boards.value).toEqual([])
    expect(api.cardsOfBoard('missing')).toEqual([])
    expect(api.boardsOfCard('card1')).toEqual([])
  })

  it('建板 → 同一卡片放入两板各有独立坐标，正文不复制', () => {
    const api = useKnowledgeBoards()
    api.reload()
    const b1 = api.createBoard('工作板')
    const b2 = api.createBoard('学习板')
    expect(api.boards.value).toHaveLength(2)

    api.placeCard(b1.id, 'card-1', 10, 20)
    api.placeCard(b2.id, 'card-1', 300, 400)
    expect(api.cardsOfBoard(b1.id)).toEqual([{ cardId: 'card-1', x: 10, y: 20 }])
    expect(api.cardsOfBoard(b2.id)).toEqual([{ cardId: 'card-1', x: 300, y: 400 }])
    expect(api.boardsOfCard('card-1').sort()).toEqual([b1.id, b2.id].sort())

    // 只写位置键，不碰 hf:knowledge 正文键
    expect(store[KB_BOARDS_KEY]).toBeTruthy()
    expect(store[KB_POSITIONS_KEY]).toBeTruthy()
    expect(store['hf:knowledge']).toBeUndefined()
  })

  it('移卡/移板不影响其它板，删板清理该板位置', () => {
    const api = useKnowledgeBoards()
    api.reload()
    const b1 = api.createBoard('A')
    const b2 = api.createBoard('B')
    api.placeCard(b1.id, 'c1', 1, 1)
    api.placeCard(b2.id, 'c1', 2, 2)

    expect(api.moveCard(b1.id, 'c1', 9, 9)).toBe(true)
    expect(api.cardsOfBoard(b1.id)[0]).toMatchObject({ x: 9, y: 9 })
    expect(api.cardsOfBoard(b2.id)[0]).toMatchObject({ x: 2, y: 2 })

    expect(api.removeBoard(b1.id)).toBe(true)
    expect(api.cardsOfBoard(b1.id)).toEqual([])
    expect(api.cardsOfBoard(b2.id)).toHaveLength(1) // 另一板不受影响
  })

  it('pruneCardRefs 清所有板的卡片引用但保留板本身', () => {
    const pos: BoardPositions = {
      b1: { c1: { x: 1, y: 1 }, c2: { x: 2, y: 2 } },
      b2: { c1: { x: 3, y: 3 } },
    }
    const next = pruneCardRefs(pos, 'c1')
    expect(next.b1).toEqual({ c2: { x: 2, y: 2 } })
    expect(next.b2).toEqual({})
    expect(Object.keys(next)).toEqual(['b1', 'b2'])
  })

  it('addNodeToFirstBoard：无板返回 null；有板加入第一板并落盘', () => {
    expect(addNodeToFirstBoard('card-x')).toBeNull()
    const api = useKnowledgeBoards()
    api.createBoard('主板')
    const id = addNodeToFirstBoard('card-x')
    expect(id).toBeTruthy()
    expect(api.cardsOfBoard(id!)).toHaveLength(1)
    expect(api.cardsOfBoard(id!)[0]!.cardId).toBe('card-x')
  })

  it('坏数据 fail-soft：非法板记录被过滤，位置非对象落空', () => {
    store[KB_BOARDS_KEY] = [{ id: 'ok', name: '好板' }, { nope: 1 }]
    store[KB_POSITIONS_KEY] = 'not-an-object'
    const api = useKnowledgeBoards()
    api.reload()
    expect(api.boards.value).toEqual([{ id: 'ok', name: '好板' }])
    expect(api.cardsOfBoard('ok')).toEqual([])
  })
})
