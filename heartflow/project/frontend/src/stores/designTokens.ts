// ============================================================
// 设计令牌 Store · 三层作用域（宪法第二条「超级自定义」）
// ------------------------------------------------------------
// 目的：把「每个房间各自硬编码控件尺寸」收敛为一套可编辑的令牌刻度，
// 并允许用户在三个作用域上自由覆盖：
//   全局 global —— 所有房间共用（写入 :root）
//   分组 groups —— 「这几个房间用这套、那几个房间用那套」
//   房间 rooms  —— 每间房间各自不同（写入 .main-content，仅当前房间生效）
// 合并优先级：global → group → room。
//
// 全部数据仅存本机（storage.setKV 走本地后端），不联网、不上传
// （宪法第一条「本地私有」）。
// ============================================================

import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { storage } from '../engine/storage'
import {
  TOKEN_DEFS,
  customVars,
  defaultGlobalTokens,
  defaultDesignTokenState,
  effectiveVars,
  normalizeCustomTokenState,
  toCssVars,
  validateCustomToken,
  type CustomTokenState,
  type DesignTokenGroup,
  type DesignTokenState,
  type TokenOverrides,
} from '../modules/design-tokens/schema'

const STORAGE_KEY = 'customization:design-tokens'

/** 从本地存储读回；结构缺失时补齐缺省层（向后兼容旧数据/空库） */
function loadState(): DesignTokenState {
  const raw = storage.getKV<Partial<DesignTokenState>>(STORAGE_KEY, {})
  const base = defaultDesignTokenState()
  return {
    global: { ...base.global, ...(raw?.global ?? {}) },
    groups: Array.isArray(raw?.groups) ? raw.groups : [],
    rooms: raw?.rooms && typeof raw.rooms === 'object' ? raw.rooms : {},
    custom: normalizeCustomTokenState(raw?.custom),
  }
}

export const useDesignTokensStore = defineStore('designTokens', () => {
  const initial = loadState()

  /** 全局层：所有房间共用的令牌值 */
  const global = ref<TokenOverrides>(initial.global)
  /** 分组层：用户自建分组（可来自房间图的 group/domain，也可自由新建） */
  const groups = ref<DesignTokenGroup[]>(initial.groups)
  /** 房间层：每间房间的独立覆盖 */
  const rooms = ref<Record<string, TokenOverrides>>(initial.rooms)
  /** 自定义令牌档：默认关闭，且不得占用内置令牌前缀 */
  const custom = ref<CustomTokenState>(initial.custom)
  /** 上一次真正写到 :root 的自定义变量名，关闭时逐个撤销 */
  const appliedCustomNames = new Set<string>()

  function persist(): void {
    storage.setKV(STORAGE_KEY, {
      global: global.value,
      groups: groups.value,
      rooms: rooms.value,
      custom: custom.value,
    })
  }

  /**
   * 把全局层令牌写入 :root。
   * ⚠️ 必须在每次全局层变更后调用 —— store action 只改内存+落盘，
   * 不会自动刷新 :root（内联样式需显式重写），否则用户改刻度界面无反应。
   */
  function applyGlobal(): void {
    if (typeof document === 'undefined') return
    const root = document.documentElement
    for (const [k, v] of Object.entries(toCssVars(global.value))) {
      root.style.setProperty(k, v)
    }
  }

  /**
   * 自定义令牌档写入 :root；关闭时把上次写过的变量逐个撤销，
   * 保证「默认关闭 = 零行为变化」，也避免关闭后残留旧值。
   */
  function applyCustom(): void {
    if (typeof document === 'undefined') return
    const root = document.documentElement
    const next = customVars(custom.value)
    for (const name of [...appliedCustomNames]) {
      if (!(name in next)) {
        root.style.removeProperty(name)
        appliedCustomNames.delete(name)
      }
    }
    for (const [k, v] of Object.entries(next)) {
      root.style.setProperty(k, v)
      appliedCustomNames.add(k)
    }
  }

  // ---- 自定义令牌档（默认关闭） ----

  function setCustomEnabled(enabled: boolean): void {
    custom.value = { ...custom.value, enabled }
    persist()
    applyCustom()
  }

  /** 返回错误文案或 null（调用方直接展示） */
  function addCustomToken(varName: string, value: string): string | null {
    const name = varName.trim()
    const error = validateCustomToken(name, value)
    if (error) return error
    if (custom.value.tokens.some(t => t.varName === name)) return '变量名已存在'
    custom.value = {
      ...custom.value,
      tokens: [...custom.value.tokens, { varName: name, value: value.trim() }],
    }
    persist()
    applyCustom()
    return null
  }

  function updateCustomToken(varName: string, value: string): string | null {
    const error = validateCustomToken(varName, value)
    if (error) return error
    custom.value = {
      ...custom.value,
      tokens: custom.value.tokens.map(t => t.varName === varName ? { ...t, value: value.trim() } : t),
    }
    persist()
    applyCustom()
    return null
  }

  function removeCustomToken(varName: string): void {
    custom.value = {
      ...custom.value,
      tokens: custom.value.tokens.filter(t => t.varName !== varName),
    }
    persist()
    applyCustom()
  }

  // ---- 全局层 ----

  /** 设置单个全局令牌（值单位 px） */
  function setGlobalToken(varName: string, value: number): void {
    global.value = { ...global.value, [varName]: value }
    persist()
    applyGlobal()
  }

  /** 恢复全局层为推荐刻度（分组/房间层不受影响） */
  function resetGlobal(): void {
    global.value = defaultGlobalTokens()
    persist()
    applyGlobal()
  }

  // ---- 分组层 ----

  /** 新建分组；name 为空时用自动编号 */
  function createGroup(name: string, roomIds: string[] = []): string {
    const id = `grp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
    groups.value = [
      ...groups.value,
      { id, name: name.trim() || `分组 ${groups.value.length + 1}`, rooms: [...roomIds], overrides: {} },
    ]
    persist()
    return id
  }

  function renameGroup(id: string, name: string): void {
    groups.value = groups.value.map((g) =>
      g.id === id ? { ...g, name: name.trim() || g.name } : g,
    )
    persist()
  }

  function deleteGroup(id: string): void {
    groups.value = groups.value.filter((g) => g.id !== id)
    persist()
  }

  /** 调整分组的房间成员（房间可属于多个分组，按 groups 数组顺序后者覆盖前者） */
  function setGroupRooms(id: string, roomIds: string[]): void {
    groups.value = groups.value.map((g) => (g.id === id ? { ...g, rooms: [...roomIds] } : g))
    persist()
  }

  /** 设置分组层单个令牌 */
  function setGroupToken(id: string, varName: string, value: number): void {
    groups.value = groups.value.map((g) =>
      g.id === id ? { ...g, overrides: { ...g.overrides, [varName]: value } } : g,
    )
    persist()
  }

  /** 清除分组层的某个令牌（回落到全局） */
  function clearGroupToken(id: string, varName: string): void {
    groups.value = groups.value.map((g) => {
      if (g.id !== id) return g
      const next = { ...g.overrides }
      delete next[varName]
      return { ...g, overrides: next }
    })
    persist()
  }

  // ---- 房间层 ----

  /** 设置房间层单个令牌 */
  function setRoomToken(roomId: string, varName: string, value: number): void {
    rooms.value = {
      ...rooms.value,
      [roomId]: { ...(rooms.value[roomId] ?? {}), [varName]: value },
    }
    persist()
  }

  /** 清除房间层的某个令牌（回落到分组/全局） */
  function clearRoomToken(roomId: string, varName: string): void {
    const cur = { ...(rooms.value[roomId] ?? {}) }
    delete cur[varName]
    const next = { ...rooms.value }
    if (Object.keys(cur).length === 0) delete next[roomId]
    else next[roomId] = cur
    rooms.value = next
    persist()
  }

  /** 清除该房间的全部覆盖（回落到分组/全局） */
  function clearRoom(roomId: string): void {
    const next = { ...rooms.value }
    delete next[roomId]
    rooms.value = next
    persist()
  }

  // ---- 合并与查询 ----

  /** 该房间所属的全部分组 id（按 groups 数组顺序） */
  function groupIdsOfRoom(roomId: string): string[] {
    return groups.value.filter((g) => g.rooms.includes(roomId)).map((g) => g.id)
  }

  /** 某房间的最终有效令牌（global → group → room） */
  function effectiveOf(roomId: string): TokenOverrides {
    const merged: TokenOverrides = { ...global.value }
    for (const gid of groupIdsOfRoom(roomId)) {
      const g = groups.value.find((x) => x.id === gid)
      if (g) Object.assign(merged, g.overrides)
    }
    Object.assign(merged, rooms.value[roomId] ?? {})
    return merged
  }

  /** 某房间的最终有效 CSS 变量集（注入 .main-content） */
  function roomVars(roomId: string): Record<string, string> {
    return effectiveVars(
      { global: global.value, groups: groups.value, rooms: rooms.value, custom: custom.value },
      { groupIds: groupIdsOfRoom(roomId), roomId },
    )
  }

  /** 令牌元信息（UI 渲染用） */
  const defs = computed(() => TOKEN_DEFS)

  return {
    global,
    groups,
    rooms,
    custom,
    defs,
    applyGlobal,
    applyCustom,
    setCustomEnabled,
    addCustomToken,
    updateCustomToken,
    removeCustomToken,
    setGlobalToken,
    resetGlobal,
    createGroup,
    renameGroup,
    deleteGroup,
    setGroupRooms,
    setGroupToken,
    clearGroupToken,
    setRoomToken,
    clearRoomToken,
    clearRoom,
    groupIdsOfRoom,
    effectiveOf,
    roomVars,
  }
})
