// ============================================================
// 桌面收纳空间 · 状态引擎（模块级单例，跨视图共享）
// 持久化走 engine/storage KV，键 `hf:desk:spaces`。
// 只存「房间 ID 引用」，不复制房间数据——房间改名/换图标后空间内自动跟随。
// ============================================================

import { computed, ref } from 'vue'
import { storage } from '../../engine/storage'
import { getAllRooms, getRoom } from '../../engine/room-graph'
import type { RoomNode } from '../../engine/room-graph'
import { useRoomManager } from '../room-manager'
import { useSystemApps } from './system-apps'
import { shareToSpaceFields, type DeskSpaceShareFormat } from './share'
import type { DeskSpace, DeskItem, DeskItemConfig, DeskSpaceLook } from './types'
import {
  DESK_SPACES_STORAGE_KEY,
  DESK_ICON_PRESETS,
  DESK_ACCENT_PRESETS,
  deskItemKey,
} from './types'

function genId(): string {
  return `space_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
}

/** 归一化历史数据：旧空间可能没有 appIds / look / itemConfigs 字段 */
function normalize(s: DeskSpace): DeskSpace {
  return {
    ...s,
    appIds: Array.isArray(s.appIds) ? s.appIds : [],
    look: s.look && typeof s.look === 'object' ? s.look : undefined,
    itemConfigs: s.itemConfigs && typeof s.itemConfigs === 'object' && !Array.isArray(s.itemConfigs)
      ? s.itemConfigs
      : undefined,
  }
}

function load(): DeskSpace[] {
  try {
    const raw = storage.getKV<DeskSpace[]>(DESK_SPACES_STORAGE_KEY, [])
    if (Array.isArray(raw)) return raw.map(normalize)
  } catch {
    /* 数据损坏时回落空 */
  }
  return []
}

// 系统已装应用枚举（模块级单例共享）；首次进入收纳面板时触发枚举。
const systemApps = useSystemApps()

const spaces = ref<DeskSpace[]>(load())

function persist(): void {
  storage.setKV(DESK_SPACES_STORAGE_KEY, spaces.value)
}

/** 测试用：从存储重新载入，避免模块级单例在用例之间串味。真实应用无需调用。 */
export function resetDeskSpaces(): void {
  spaces.value = load()
}

export function useDeskSpaces() {
  const rm = useRoomManager()

  /** RoomNode → 收纳项（应用用户在房间管理器里的自定义名/图标/色） */
  function toItem(r: RoomNode): DeskItem {
    const cfg = rm.getRoomConfig(r.id)
    return {
      id: r.id,
      name: cfg?.customName || r.name,
      icon: cfg?.customIcon || r.icon,
      customIcon: cfg?.customIcon ?? null,
      color: cfg?.customColor || r.color,
      path: r.path,
      kind: 'room',
    }
  }

  /** 可收纳候选：房间图全量 ∪ 系统已装应用 */
  const candidates = computed<DeskItem[]>(() => [
    ...getAllRooms().map(toItem),
    ...systemApps.appItems.value,
  ])

  /** 解析空间内的收纳项：注入单项配置 + 置顶优先；房间/应用被移除时自动跳过 */
  function itemsOf(space: DeskSpace): DeskItem[] {
    const roomMap = new Map(
      candidates.value.filter(i => i.kind === 'room').map(i => [i.id, i]),
    )
    const appMap = systemApps.registry.value
    const configs = space.itemConfigs ?? {}
    const out: DeskItem[] = []
    for (const id of space.roomIds) {
      const it = roomMap.get(id)
      if (it) out.push({ ...it, config: configs[deskItemKey('room', id)] })
    }
    for (const id of (space.appIds ?? [])) {
      const it = appMap.get(id)
      if (it) out.push({ ...it, config: configs[deskItemKey('app', id)] })
    }
    // 置顶项排最前（游戏空间「常用置顶」）；其余保持收纳顺序，稳定排序
    return out.map((it, index) => ({ it, index }))
      .sort((a, b) => {
        const pa = a.it.config?.pinned ? 1 : 0
        const pb = b.it.config?.pinned ? 1 : 0
        return pb - pa || a.index - b.index
      })
      .map(x => x.it)
  }

  function createSpace(name = '新空间', icon: string = DESK_ICON_PRESETS[0], accent: string = DESK_ACCENT_PRESETS[0]): DeskSpace {
    const space: DeskSpace = {
      id: genId(),
      name,
      icon,
      accent,
      roomIds: [],
      appIds: [],
      createdAt: Date.now(),
    }
    spaces.value = [...spaces.value, space]
    persist()
    return space
  }

  function renameSpace(id: string, name: string): void {
    const next = name.trim()
    if (!next) return
    spaces.value = spaces.value.map(s => (s.id === id ? { ...s, name: next } : s))
    persist()
  }

  function setSpaceIcon(id: string, icon: string): void {
    spaces.value = spaces.value.map(s => (s.id === id ? { ...s, icon } : s))
    persist()
  }

  function setSpaceAccent(id: string, accent: string): void {
    spaces.value = spaces.value.map(s => (s.id === id ? { ...s, accent } : s))
    persist()
  }

  /** 外观装扮：壁纸 / 布局（缺省字段保持原值，只做浅合并） */
  function setSpaceLook(id: string, patch: Partial<DeskSpaceLook>): void {
    spaces.value = spaces.value.map(s => (
      s.id === id ? { ...s, look: { ...(s.look ?? {}), ...patch } } : s
    ))
    persist()
  }

  /** 单项配置：按 `room:<id>` / `app:<id>` 浅合并，只存覆盖不复制实体 */
  function setItemConfig(spaceId: string, key: string, patch: Partial<DeskItemConfig>): void {
    spaces.value = spaces.value.map(s => {
      if (s.id !== spaceId) return s
      const prev = s.itemConfigs ?? {}
      return { ...s, itemConfigs: { ...prev, [key]: { ...(prev[key] ?? {}), ...patch } } }
    })
    persist()
  }

  /** 清空单项配置（恢复房间/应用原样） */
  function clearItemConfig(spaceId: string, key: string): void {
    spaces.value = spaces.value.map(s => {
      if (s.id !== spaceId || !s.itemConfigs?.[key]) return s
      const next = { ...s.itemConfigs }
      delete next[key]
      return { ...s, itemConfigs: next }
    })
    persist()
  }

  function removeSpace(id: string): void {
    spaces.value = spaces.value.filter(s => s.id !== id)
    persist()
  }

  /** 撤销删除：按原索引放回（保序），重复恢复/已存在 ID 一律忽略 */
  function restoreSpace(space: DeskSpace, index = spaces.value.length): DeskSpace {
    if (spaces.value.some(s => s.id === space.id)) return space
    const at = Math.max(0, Math.min(index, spaces.value.length))
    const next = [...spaces.value]
    next.splice(at, 0, space)
    spaces.value = next
    persist()
    return space
  }

  function addRoom(spaceId: string, roomId: string): void {
    spaces.value = spaces.value.map(s => {
      if (s.id !== spaceId) return s
      if (s.roomIds.includes(roomId)) return s
      return { ...s, roomIds: [...s.roomIds, roomId] }
    })
    persist()
  }

  function removeRoom(spaceId: string, roomId: string): void {
    spaces.value = spaces.value.map(s =>
      s.id === spaceId ? { ...s, roomIds: s.roomIds.filter(r => r !== roomId) } : s,
    )
    persist()
  }

  /** 收纳 / 取出切换（候选列表点选用） */
  function toggleRoom(spaceId: string, roomId: string): void {
    const space = spaces.value.find(s => s.id === spaceId)
    if (!space) return
    if (space.roomIds.includes(roomId)) removeRoom(spaceId, roomId)
    else addRoom(spaceId, roomId)
  }

  function hasRoom(spaceId: string, roomId: string): boolean {
    return spaces.value.find(s => s.id === spaceId)?.roomIds.includes(roomId) ?? false
  }

  // ---- 系统应用收纳 ----
  function addApp(spaceId: string, appId: string): void {
    spaces.value = spaces.value.map(s => {
      if (s.id !== spaceId) return s
      const appIds = s.appIds ?? []
      if (appIds.includes(appId)) return s
      return { ...s, appIds: [...appIds, appId] }
    })
    persist()
  }

  function removeApp(spaceId: string, appId: string): void {
    spaces.value = spaces.value.map(s =>
      s.id === spaceId ? { ...s, appIds: (s.appIds ?? []).filter(a => a !== appId) } : s,
    )
    persist()
  }

  function toggleApp(spaceId: string, appId: string): void {
    const space = spaces.value.find(s => s.id === spaceId)
    if (!space) return
    if ((space.appIds ?? []).includes(appId)) removeApp(spaceId, appId)
    else addApp(spaceId, appId)
  }

  function hasApp(spaceId: string, appId: string): boolean {
    return spaces.value.find(s => s.id === spaceId)?.appIds?.includes(appId) ?? false
  }

  /** 按项类型路由的收纳切换（候选列表点选用） */
  function toggleItem(spaceId: string, item: DeskItem): void {
    if (item.kind === 'app') toggleApp(spaceId, item.id)
    else toggleRoom(spaceId, item.id)
  }

  /**
   * 一键收纳常用房间（游戏空间套路）· 复用星盘「最近访问」KV 作频次口径。
   * 该键由 useAstrolabe 维护（最近在前），只存房间 ID；不新造频次存储、不联网。
   * 过滤：非字符串 / home / home-space / 已在空间 / 已失效房间；返回实际新增数。
   */
  const RECENT_ROOMS_KEY = 'heartflow:astrolabe:recent'
  function collectFrequentRooms(spaceId: string, limit = 8): number {
    const space = spaces.value.find(s => s.id === spaceId)
    if (!space) return 0
    let recent: unknown
    try {
      recent = storage.getKV<unknown>(RECENT_ROOMS_KEY, [])
    } catch {
      return 0
    }
    if (!Array.isArray(recent)) return 0
    const existing = new Set(space.roomIds)
    const add: string[] = []
    for (const id of recent) {
      if (add.length >= limit) break
      if (typeof id !== 'string') continue
      if (id === 'home' || id === 'home-space') continue
      if (existing.has(id) || add.includes(id)) continue
      if (!getRoom(id)) continue
      add.push(id)
    }
    if (!add.length) return 0
    spaces.value = spaces.value.map(s => (
      s.id === spaceId ? { ...s, roomIds: [...s.roomIds, ...add] } : s
    ))
    persist()
    return add.length
  }

  /** 按项类型路由的归属判断 */
  function hasItem(spaceId: string, item: DeskItem): boolean {
    return item.kind === 'app' ? hasApp(spaceId, item.id) : hasRoom(spaceId, item.id)
  }

  /** 从空间取出某个收纳项（房间或应用） */
  function removeItem(spaceId: string, item: DeskItem): void {
    if (item.kind === 'app') removeApp(spaceId, item.id)
    else removeRoom(spaceId, item.id)
  }

  /**
   * 导入分享空间：新建空间（新 id，不覆盖本地），交叉过滤当前设备失效的房间/应用 ID，
   * 并清理指向不存在项的单项配置。返回新空间；分享数据已由 parseSpaceShare 严格校验。
   */
  function importSpaceShare(share: DeskSpaceShareFormat): DeskSpace {
    const fields = shareToSpaceFields(share)
    const validRooms = new Set(getAllRooms().map(r => r.id))
    const validApps = new Set(systemApps.registry.value.keys())
    const roomIds = fields.roomIds.filter(id => validRooms.has(id))
    const appIds = (fields.appIds ?? []).filter(id => validApps.has(id))
    const itemConfigs: Record<string, DeskItemConfig> = {}
    for (const [key, cfg] of Object.entries(fields.itemConfigs ?? {})) {
      const colon = key.indexOf(':')
      if (colon < 0) continue
      const kind = key.slice(0, colon)
      const id = key.slice(colon + 1)
      if ((kind === 'room' && validRooms.has(id)) || (kind === 'app' && validApps.has(id))) {
        itemConfigs[key] = cfg
      }
    }
    const space: DeskSpace = {
      id: genId(),
      name: fields.name,
      icon: fields.icon,
      accent: fields.accent,
      roomIds,
      appIds,
      look: fields.look,
      itemConfigs: Object.keys(itemConfigs).length ? itemConfigs : undefined,
      createdAt: Date.now(),
    }
    spaces.value = [...spaces.value, space]
    persist()
    return space
  }

  function getSpace(id: string): DeskSpace | undefined {
    return spaces.value.find(s => s.id === id)
  }

  // 首次使用时触发系统应用枚举（幂等并发保护在 refresh 内）
  void systemApps.refresh()

  return {
    spaces,
    candidates,
    itemsOf,
    createSpace,
    renameSpace,
    setSpaceIcon,
    setSpaceAccent,
    setSpaceLook,
    setItemConfig,
    clearItemConfig,
    removeSpace,
    restoreSpace,
    addRoom,
    removeRoom,
    toggleRoom,
    hasRoom,
    addApp,
    removeApp,
    toggleApp,
    hasApp,
    toggleItem,
    hasItem,
    removeItem,
    collectFrequentRooms,
    importSpaceShare,
    getSpace,
    systemApps,
  }
}
