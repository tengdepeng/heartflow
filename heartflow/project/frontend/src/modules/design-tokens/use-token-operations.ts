import { computed, ref, type Ref } from 'vue'
import { showToast } from '../toast'
import { useDesignTokensStore } from '../../stores/designTokens'
import { useAppearance } from '../customization/useAppearance'
import { TOKEN_DEFS, type TokenGroup } from './schema'
import type { PresetOption, SpeedPresetOption } from './presets'

type TStore = ReturnType<typeof useDesignTokensStore>
type TScope = 'global' | 'group' | 'room'

export interface SlotState { value: number; overridden: boolean; origin: string }

export interface TTokenOpsDeps {
  store: TStore
  scope: Ref<TScope>
  activeGroupId: Ref<string>
  activeRoomId: Ref<string>
}

/** 设计令牌操作：作用域生效值 / 输入清除 / 分组管理 / 一键预设 */
export function useTokenOperations(deps: TTokenOpsDeps) {
  const { store, scope, activeGroupId, activeRoomId } = deps
  const { animateSpeedPreset: _animateSpeedPreset, setAnimateSpeedPreset } = useAppearance()
  const newGroupName = ref('')

  const groupedDefs = computed(() => {
    const map = new Map<TokenGroup, typeof TOKEN_DEFS>()
    for (const d of TOKEN_DEFS) {
      if (!map.has(d.group)) map.set(d.group, [])
      map.get(d.group)!.push(d)
    }
    return [...map.entries()]
  })

  function slotsFor(s: TScope): Record<string, SlotState> {
    const out: Record<string, SlotState> = {}
    if (s === 'global') {
      for (const d of TOKEN_DEFS) {
        const v = store.global[d.varName] ?? d.default
        out[d.varName] = { value: v, overridden: v !== d.default, origin: v !== d.default ? '已自定义' : '推荐刻度' }
      }
      return out
    }
    if (s === 'group') {
      const g = store.groups.find(x => x.id === activeGroupId.value)
      for (const d of TOKEN_DEFS) {
        const ov = g?.overrides?.[d.varName]
        const has = typeof ov === 'number'
        out[d.varName] = {
          value: has ? ov : (store.global[d.varName] ?? d.default),
          overridden: has, origin: has ? '本组自定义' : '继承全局',
        }
      }
      return out
    }
    const roomOv = store.rooms[activeRoomId.value]
    const gid = store.groupIdsOfRoom(activeRoomId.value)[0]
    const g = gid ? store.groups.find(x => x.id === gid) : undefined
    for (const d of TOKEN_DEFS) {
      const ov = roomOv?.[d.varName]
      const has = typeof ov === 'number'
      let origin = '继承全局'
      if (!has && g?.overrides?.[d.varName] !== undefined) origin = '继承分组'
      out[d.varName] = {
        value: has ? ov : (g?.overrides?.[d.varName] ?? store.global[d.varName] ?? d.default),
        overridden: has, origin: has ? '本房间自定义' : origin,
      }
    }
    return out
  }
  const slots = computed(() => slotsFor(scope.value))

  function onTokenInput(varName: string, raw: string): void {
    const n = Math.round(Number(raw))
    if (!Number.isFinite(n) || n < 0) return
    if (scope.value === 'global') store.setGlobalToken(varName, n)
    else if (scope.value === 'group') { if (activeGroupId.value) store.setGroupToken(activeGroupId.value, varName, n) }
    else if (activeRoomId.value) store.setRoomToken(activeRoomId.value, varName, n)
  }
  function onClearToken(varName: string): void {
    if (scope.value === 'group') { if (activeGroupId.value) store.clearGroupToken(activeGroupId.value, varName) }
    else if (scope.value === 'room') { if (activeRoomId.value) store.clearRoomToken(activeRoomId.value, varName) }
  }
  function onClearAll(): void {
    if (scope.value === 'group' && activeGroupId.value) {
      for (const d of TOKEN_DEFS) store.clearGroupToken(activeGroupId.value, d.varName)
      showToast('已清除本组全部覆盖')
    } else if (scope.value === 'room' && activeRoomId.value) {
      store.clearRoom(activeRoomId.value)
      showToast('已清除本房间全部覆盖')
    }
  }

  function onCreateGroup(): void {
    const name = newGroupName.value.trim()
    const id = store.createGroup(name)
    activeGroupId.value = id
    scope.value = 'group'
    newGroupName.value = ''
    showToast(`已创建分组「${name || '未命名'}」`)
  }
  function onDeleteGroup(id: string): void {
    store.deleteGroup(id)
    if (activeGroupId.value === id) activeGroupId.value = ''
    showToast('分组已删除')
  }
  function toggleGroupRoom(groupId: string, roomId: string): void {
    const g = store.groups.find(x => x.id === groupId)
    if (!g) return
    const next = g.rooms.includes(roomId) ? g.rooms.filter(r => r !== roomId) : [...g.rooms, roomId]
    store.setGroupRooms(groupId, next)
  }
  function isInGroup(groupId: string, roomId: string): boolean {
    return !!store.groups.find(x => x.id === groupId)?.rooms.includes(roomId)
  }
  function roomGroups(roomId: string): string[] {
    return store.groupIdsOfRoom(roomId)
      .map(id => store.groups.find(g => g.id === id)?.name)
      .filter(Boolean) as string[]
  }

  function globalValueOf(varName: string): number {
    const v = store.global[varName]
    if (typeof v === 'number') return v
    return TOKEN_DEFS.find(d => d.varName === varName)?.default ?? 0
  }
  function presetMatches(p: PresetOption): boolean {
    return Object.entries(p.values).every(([k, v]) => globalValueOf(k) === v)
  }
  function applyPreset(p: PresetOption): void {
    for (const [varName, value] of Object.entries(p.values)) store.setGlobalToken(varName, value)
    showToast(p.recommended ? `已恢复「${p.label}」推荐刻度` : `已应用「${p.label}」预设`)
  }
  function applySpeedPreset(p: SpeedPresetOption): void {
    setAnimateSpeedPreset(p.id)
    showToast(p.recommended ? `已恢复「${p.label}」推荐速度` : `已应用「${p.label}」动效速度`)
  }

  return {
    groupedDefs, slots, slotsFor, newGroupName,
    onTokenInput, onClearToken, onClearAll, onCreateGroup, onDeleteGroup,
    toggleGroupRoom, isInGroup, roomGroups, globalValueOf, presetMatches, applyPreset, applySpeedPreset,
  }
}
