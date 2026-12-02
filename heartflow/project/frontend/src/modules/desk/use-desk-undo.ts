import { ref, type ComputedRef, type Ref } from 'vue'
import type { DeskSpace } from './types'
import { removeDesktopShortcut, refreshShortcutList, createShortcutForRoom } from '../desktop-shortcut'

export interface TDeskUndoDeps {
  current: ComputedRef<DeskSpace | undefined>
  spaces: Ref<DeskSpace[]>
  canPin: boolean
  pinned: ComputedRef<boolean>
  spaceRoute: (id: string) => string
  close: () => void
  removeSpace: (id: string) => void
  restoreSpace: (space: DeskSpace, index: number) => void
}

/** 删除保护：二次确认 + 8 秒撤销窗口（含原索引与桌面快捷方式状态） */
export function useDeskUndo(deps: TDeskUndoDeps) {
  const { current, spaces, canPin, pinned, spaceRoute, close, removeSpace, restoreSpace } = deps
  interface UndoState { space: DeskSpace; index: number; wasPinned: boolean }
  const confirmDel = ref(false)
  const undoState = ref<UndoState | null>(null)
  let undoTimer: ReturnType<typeof setTimeout> | null = null

  function clearUndo() {
    if (undoTimer) clearTimeout(undoTimer)
    undoTimer = null
    undoState.value = null
  }
  function scheduleUndoHide() {
    if (undoTimer) clearTimeout(undoTimer)
    undoTimer = setTimeout(() => { undoTimer = null; undoState.value = null }, 8_000)
  }
  function askDelete() { confirmDel.value = true }
  function cancelDelete() { confirmDel.value = false }

  async function confirmDelete() {
    const s = current.value
    if (!s) return
    const index = spaces.value.findIndex(x => x.id === s.id)
    const wasPinned = canPin && pinned.value
    if (wasPinned) {
      await removeDesktopShortcut(s.name, spaceRoute(s.id))
      await refreshShortcutList()
    }
    removeSpace(s.id)
    undoState.value = { space: s, index, wasPinned }
    scheduleUndoHide()
    close()
  }
  async function undoDelete() {
    const u = undoState.value
    if (!u) return
    restoreSpace(u.space, u.index)
    if (u.wasPinned && canPin) {
      await createShortcutForRoom(u.space.name, spaceRoute(u.space.id), u.space.icon)
      await refreshShortcutList()
    }
    clearUndo()
  }

  return { confirmDel, undoState, clearUndo, scheduleUndoHide, askDelete, cancelDelete, confirmDelete, undoDelete }
}
