// ============================================================
// 贴纸墙交互层（超级自定义 · 2026-12-09 · B 阶段）
// ============================================================
// 贴纸墙的可编辑状态（拖拽/旋转/置顶/换色/便签文字）独立于布局模板 preset：
//   - preset（layouts.ts 的 layout_sticker_wall）是静态只读的"出厂摆法"，永不写脏
//   - 本层是覆盖层 KV：用户改动存这里；重置 = 清空覆盖层回到 preset
// 与 LayoutPreview / StickerBoard 共用 RoomPosition（贴纸字段见 StickerExtras）。
// ============================================================

import { ref, computed, type Ref } from 'vue'
import { storage } from '../../engine/storage'
import { useLayoutTemplates } from './layouts'
import type { RoomPosition, StickerKind } from './layouts'

export const STICKER_PLACEMENTS_KEY = 'hf:customization:sticker-board'

/** 单张贴纸的完整可编辑状态（A/B 共用同一形状） */
export interface StickerPlacement extends RoomPosition {
  kind: StickerKind
  rotation: number
  paper: number
  tape: number
}

interface StickerBoardState {
  items: StickerPlacement[]
}

const templates = useLayoutTemplates()

/** 从 A 的 preset 派生初始摆法：房间卡补默认纸色/胶带色，便签原样保留 */
function fromPreset(): StickerPlacement[] {
  const preset = templates.getLayout('layout_sticker_wall')
  const source: RoomPosition[] = preset?.roomPositions ?? []
  return source.map((p, i) => ({
    ...p,
    roomId: p.roomId,
    kind: p.kind ?? 'room',
    rotation: p.rotation ?? 0,
    paper: p.paper ?? ((i % 9) + 1),
    tape: p.tape ?? (((i + 3) % 9) + 1),
    ...(p.text !== undefined ? { text: p.text } : {}),
  }))
}

function loadState(): StickerBoardState {
  const raw = storage.getKV<StickerBoardState | null>(STICKER_PLACEMENTS_KEY, null)
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items)) {
    return { items: fromPreset() }
  }
  // 逐项做形状校验，脏数据不炸画布
  const items = raw.items
    .filter((it): it is StickerPlacement =>
      !!it && typeof it === 'object' && typeof it.roomId === 'string' &&
      typeof it.x === 'number' && typeof it.y === 'number' &&
      typeof it.width === 'number' && typeof it.height === 'number',
    )
    .map((it) => ({
      ...it,
      kind: (it.kind === 'note' ? 'note' : 'room') as StickerKind,
      rotation: typeof it.rotation === 'number' ? it.rotation : 0,
      paper: typeof it.paper === 'number' ? it.paper : 1,
      tape: typeof it.tape === 'number' ? it.tape : 1,
      ...(typeof it.text === 'string' ? { text: it.text } : {}),
    }))
  return { items: items.length > 0 ? items : fromPreset() }
}

const state: Ref<StickerBoardState> = ref<StickerBoardState>(loadState())

function persist(): void {
  storage.setKV(STICKER_PLACEMENTS_KEY, { items: state.value.items.map((it) => ({ ...it })) })
}

export function useStickerPlacements() {
  /** 当前贴纸列表（只读快照，供画布渲染） */
  const items = computed(() => state.value.items)

  /** 是否已被用户改过（有覆盖层数据 = true） */
  const isCustomized = computed(() => {
    const raw = storage.getKV<StickerBoardState | null>(STICKER_PLACEMENTS_KEY, null)
    return !!(raw && Array.isArray(raw.items) && raw.items.length > 0)
  })

  /** 更新单张贴纸（按 roomId 定位） */
  function update(roomId: string, patch: Partial<StickerPlacement>): void {
    state.value = {
      items: state.value.items.map((it) => (it.roomId === roomId ? { ...it, ...patch, roomId } : it)),
    }
    persist()
  }

  /** 置顶：把该贴纸 zIndex 提到当前最大 +1 */
  function bringToFront(roomId: string): void {
    const maxZ = Math.max(0, ...state.value.items.map((it) => it.zIndex ?? 1))
    update(roomId, { zIndex: maxZ + 1 })
  }

  /** 新增房间卡：把任意真实房间作为贴纸加入画布，确定性散点定位避免全堆原点 */
  function addRoom(roomId: string): string {
    if (!roomId || state.value.items.some((it) => it.roomId === roomId)) return roomId
    const i = state.value.items.filter((it) => it.kind === 'room').length
    const maxZ = Math.max(0, ...state.value.items.map((it) => it.zIndex ?? 1))
    // 黄金角散布 + 画布取模，保证新增卡片分散且不越界
    const angle = i * 2.399963
    const radius = 90 + (i % 5) * 34
    const room: StickerPlacement = {
      roomId,
      x: Math.round(Math.max(0, Math.min(555, 340 + Math.cos(angle) * radius))), // 画布 720 - 卡宽 150 - 边距 15
      y: Math.round(Math.max(0, Math.min(375, 220 + Math.sin(angle) * radius))), // 画布 480 - 卡高 92 - 边距 13
      width: 150,
      height: 92,
      zIndex: maxZ + 1,
      kind: 'room',
      rotation: ((i % 5) - 2) * 4,
      paper: (i % 9) + 1,
      tape: ((i + 3) % 9) + 1,
    }
    state.value = { items: [...state.value.items, room] }
    persist()
    return roomId
  }

  /** 新增便签，返回新 id（note:<timestamp>） */
  function addNote(partial?: Partial<StickerPlacement>): string {
    const id = `note:${Date.now()}`
    const maxZ = Math.max(0, ...state.value.items.map((it) => it.zIndex ?? 1))
    const note: StickerPlacement = {
      roomId: id,
      x: 260,
      y: 180,
      width: 150,
      height: 88,
      zIndex: maxZ + 1,
      kind: 'note',
      text: partial?.text ?? '双击编辑这段话',
      rotation: partial?.rotation ?? 0,
      paper: partial?.paper ?? 2,
      tape: partial?.tape ?? 5,
    }
    state.value = { items: [...state.value.items, note] }
    persist()
    return id
  }

  /** 删除贴纸（房间卡和便签都可删——只从本画布移除，不影响真实房间） */
  function remove(roomId: string): void {
    state.value = { items: state.value.items.filter((it) => it.roomId !== roomId) }
    persist()
  }

  /** 重置：清空覆盖层，回到 A 的 preset 出厂摆法 */
  function reset(): void {
    state.value = { items: fromPreset() }
    persist()
  }

  return { items, isCustomized, update, bringToFront, addRoom, addNote, remove, reset }
}
