import { computed, ref, type ComputedRef, type Ref } from 'vue'
import type { DeskItem, DeskItemConfig } from './types'
import { deskItemKey } from './types'

export interface TDeskItemConfigDeps {
  openId: Ref<string | null>
  configItem: Ref<DeskItem | null>
  items: ComputedRef<DeskItem[]>
  setItemConfig: (spaceId: string, key: string, patch: Partial<DeskItemConfig>) => void
  clearItemConfig: (spaceId: string, key: string) => void
  toggleItem: (spaceId: string, item: DeskItem) => void
  hasItem: (spaceId: string, item: DeskItem) => boolean
  removeItem: (spaceId: string, item: DeskItem) => void
}

/** 单项配置：置顶 / 备注 / 专属色 + 收纳项增删 */
export function useDeskItemConfig(deps: TDeskItemConfigDeps) {
  const { openId, configItem, items, setItemConfig, clearItemConfig, toggleItem, hasItem, removeItem } = deps
  const noteDraft = ref('')
  const itemCfg = computed<DeskItemConfig>(() => configItem.value?.config ?? {})

  function refreshConfigItem() {
    const cur = configItem.value
    if (!cur) return
    configItem.value = items.value.find(i => i.id === cur.id && i.kind === cur.kind) ?? null
  }
  function openItemConfig(it: DeskItem) {
    configItem.value = it
    noteDraft.value = it.config?.note ?? ''
  }
  function setItemCfg(patch: Partial<DeskItemConfig>) {
    const cur = configItem.value
    if (!openId.value || !cur) return
    setItemConfig(openId.value, deskItemKey(cur.kind, cur.id), patch)
    refreshConfigItem()
  }
  function commitNote() {
    setItemCfg({ note: noteDraft.value.trim() })
  }
  function clearCfg() {
    const cur = configItem.value
    if (!openId.value || !cur) return
    clearItemConfig(openId.value, deskItemKey(cur.kind, cur.id))
    noteDraft.value = ''
    refreshConfigItem()
  }
  function toggle(it: DeskItem) {
    if (openId.value) toggleItem(openId.value, it)
  }
  function has(it: DeskItem): boolean {
    return openId.value ? hasItem(openId.value, it) : false
  }
  function takeOut(it: DeskItem) {
    if (openId.value) removeItem(openId.value, it)
  }

  return { noteDraft, itemCfg, refreshConfigItem, openItemConfig, setItemCfg, commitNote, clearCfg, toggle, has, takeOut }
}
