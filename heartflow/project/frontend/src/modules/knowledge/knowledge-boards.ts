// ============================================================
// 知识白板 · 一卡多板数据层（G3 · 对标 Heptabase 卡片中心架构）
// ------------------------------------------------------------
// 设计原则（宪法第 1/2 条）：
//   1. 卡片正文唯一真源仍是 hf:knowledge；本模块只存「板」与「板→卡引用 + 坐标」，
//      绝不复制卡片正文，避免多副本漂移。
//   2. 默认无板、无引用 = 零行为变化；全部增删改由用户主动触发，可随时删板/移卡。
//   3. 全本地 KV，不联网；日期/键定长，字典序稳定。
// ============================================================

import { ref } from 'vue'
import { storage } from '../../engine/storage'

export const KB_BOARDS_KEY = 'hf:kb_boards'
export const KB_POSITIONS_KEY = 'hf:kb_positions'

export interface KnowledgeBoard {
  id: string
  name: string
  createdAt: string
}

/** boardId → (cardId → 坐标)。板之间彼此隔离，同一 cardId 可在多板各有坐标。 */
export type BoardPositions = Record<string, Record<string, { x: number; y: number }>>

const boards = ref<KnowledgeBoard[]>(loadBoards())
const positions = ref<BoardPositions>(loadPositions())

function loadBoards(): KnowledgeBoard[] {
  try {
    const raw = storage.getKV<KnowledgeBoard[]>(KB_BOARDS_KEY, [])
    if (!Array.isArray(raw)) return []
    return raw.filter(b => b && typeof b.id === 'string' && typeof b.name === 'string')
  } catch {
    return []
  }
}

function loadPositions(): BoardPositions {
  try {
    const raw = storage.getKV<BoardPositions>(KB_POSITIONS_KEY, {})
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  } catch {
    return {}
  }
}

function saveBoards(): void { storage.setKV(KB_BOARDS_KEY, boards.value) }
function savePositions(): void { storage.setKV(KB_POSITIONS_KEY, positions.value) }

/** 生成板 id：时间戳 + 随机尾，本地唯一即可 */
function newBoardId(): string {
  return `kb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
}

/** 知识白板状态（模块级单例，跨组件共享） */
export function useKnowledgeBoards() {
  function reload(): void {
    boards.value = loadBoards()
    positions.value = loadPositions()
  }

  function createBoard(name: string): KnowledgeBoard {
    const trimmed = name.trim() || '未命名白板'
    const board: KnowledgeBoard = {
      id: newBoardId(),
      name: trimmed,
      createdAt: new Date().toISOString(),
    }
    boards.value = [...boards.value, board]
    positions.value = { ...positions.value, [board.id]: {} }
    saveBoards()
    savePositions()
    return board
  }

  function renameBoard(id: string, name: string): boolean {
    const idx = boards.value.findIndex(b => b.id === id)
    if (idx < 0) return false
    const trimmed = name.trim()
    if (!trimmed) return false
    const next = [...boards.value]
    next[idx] = { ...next[idx]!, name: trimmed }
    boards.value = next
    saveBoards()
    return true
  }

  function removeBoard(id: string): boolean {
    const idx = boards.value.findIndex(b => b.id === id)
    if (idx < 0) return false
    boards.value = boards.value.filter(b => b.id !== id)
    const next = { ...positions.value }
    delete next[id]
    positions.value = next
    saveBoards()
    savePositions()
    return true
  }

  /** 把知识卡片加入某板（引用，不复制正文）；已存在则仅更新坐标 */
  function placeCard(boardId: string, cardId: string, x = 0, y = 0): boolean {
    if (!boards.value.some(b => b.id === boardId)) return false
    const boardPos = { ...(positions.value[boardId] ?? {}) }
    boardPos[cardId] = { x, y }
    positions.value = { ...positions.value, [boardId]: boardPos }
    savePositions()
    return true
  }

  /** 从某板移除卡片引用（不影响卡片正文与其它板） */
  function removeCard(boardId: string, cardId: string): boolean {
    const boardPos = positions.value[boardId]
    if (!boardPos || !(cardId in boardPos)) return false
    const next = { ...boardPos }
    delete next[cardId]
    positions.value = { ...positions.value, [boardId]: next }
    savePositions()
    return true
  }

  function moveCard(boardId: string, cardId: string, x: number, y: number): boolean {
    const boardPos = positions.value[boardId]
    if (!boardPos || !(cardId in boardPos)) return false
    return placeCard(boardId, cardId, x, y)
  }

  /** 卡片被加入的所有板 id（供「此卡在哪些板」反查） */
  function boardsOfCard(cardId: string): string[] {
    return Object.entries(positions.value)
      .filter(([, p]) => cardId in p)
      .map(([id]) => id)
  }

  /** 某板的卡片引用（id + 坐标），卡片正文由调用方从 hf:knowledge 真源解析 */
  function cardsOfBoard(boardId: string): { cardId: string; x: number; y: number }[] {
    const boardPos = positions.value[boardId] ?? {}
    return Object.entries(boardPos).map(([cardId, pos]) => ({ cardId, ...pos }))
  }

  return {
    boards,
    positions,
    reload,
    createBoard,
    renameBoard,
    removeBoard,
    placeCard,
    removeCard,
    moveCard,
    boardsOfCard,
    cardsOfBoard,
  }
}

/**
 * 把知识节点加入「第一块白板」并返回板 id；无板时返回 null。
 * 供星图/图谱的「加入白板」入口复用：先建板由白板页引导，避免视图重复实现。
 */
export function addNodeToFirstBoard(nodeId: string): string | null {
  const api = useKnowledgeBoards()
  api.reload()
  const board = api.boards.value[0]
  if (!board) return null
  const n = api.cardsOfBoard(board.id).length
  api.placeCard(board.id, nodeId, 40 + (n % 4) * 180, 40 + Math.floor(n / 4) * 90)
  return board.id
}

// ---- 纯函数：卡片删除时清理所有板引用（由 deleteNodeAndRelations 调用方接线） ----
export function pruneCardRefs(pos: BoardPositions, cardId: string): BoardPositions {
  const next: BoardPositions = {}
  for (const [boardId, boardPos] of Object.entries(pos)) {
    if (cardId in boardPos) {
      const p = { ...boardPos }
      delete p[cardId]
      next[boardId] = p
    } else {
      next[boardId] = boardPos
    }
  }
  return next
}
