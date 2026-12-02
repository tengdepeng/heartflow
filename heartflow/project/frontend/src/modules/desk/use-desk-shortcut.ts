import { computed, ref, type ComputedRef } from 'vue'
import type { DeskSpace } from './types'
import {
  isShortcutSupported, hasShortcutFor, removeDesktopShortcut,
  createShortcutForRoom, refreshShortcutList,
} from '../desktop-shortcut'

export interface TDeskShortcutDeps {
  current: ComputedRef<DeskSpace | undefined>
}

/** 桌面快捷方式：平台判定 / pin 状态 / 深链寻址 / 创建移除 */
export function useDeskShortcut(deps: TDeskShortcutDeps) {
  const { current } = deps
  const canPin = isShortcutSupported()
  const pinned = computed(() => {
    const s = current.value
    if (!s || !canPin) return false
    return hasShortcutFor(spaceRoute(s.id))
  })
  const pinHint = ref('')

  function spaceRoute(id: string): string {
    return `/home-space?desk=${encodeURIComponent(id)}`
  }
  async function togglePin() {
    const s = current.value
    if (!s || !canPin) return
    pinHint.value = ''
    if (pinned.value) {
      const r = await removeDesktopShortcut(s.name, spaceRoute(s.id))
      if (!r.ok) pinHint.value = r.message || '移除失败'
    } else {
      const r = await createShortcutForRoom(s.name, spaceRoute(s.id), s.icon)
      if (!r.ok) pinHint.value = r.message || '创建失败'
    }
    await refreshShortcutList()
  }

  return { canPin, pinned, pinHint, spaceRoute, togglePin }
}
