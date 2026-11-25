<script setup lang="ts">
import RoomGlyph from './RoomGlyph.vue'
/**
 * 外观定制 · 设计令牌面板
 * ------------------------------------------------------------
 * 宪法第二条「超级自定义」：规则 / 界面 / 交互均可由用户自定义。
 * 本面板把「房间 UI 尺寸」从各房间的硬编码里抽出来，收敛为一套令牌刻度，
 * 并提供三层作用域：
 *   ① 全局   —— 所有房间共用
 *   ② 分组   —— 「这几个房间用这套、那几个房间用那套」
 *   ③ 房间   —— 每间房间各自不同
 * 覆盖优先级：全局 → 分组 → 房间。
 *
 * 全部数据仅存本机（storage.setKV），不联网、不上传（宪法第一条）。
 */
import { ref, computed } from 'vue'
import { showToast } from '../modules/toast'
import { useDesignTokensStore } from '../stores/designTokens'
import { getAllRooms } from '../engine/room-graph'
import { useAppearance } from '../modules/customization/useAppearance'
import {
  TOKEN_DEFS,
  TOKEN_GROUP_LABELS,
  type TokenGroup,
} from '../modules/design-tokens/schema'

const store = useDesignTokensStore()
const { animateSpeedPreset, setAnimateSpeedPreset } = useAppearance()

/** 分组维度：全局 / 分组 / 房间 */
type Scope = 'global' | 'group' | 'room'
const scope = ref<Scope>('global')

/** 当前选中的分组 id / 房间 id */
const activeGroupId = ref<string>('')
const activeRoomId = ref<string>('')

/** 全部房间（用于分组成员与房间覆盖的选择） */
const allRooms = computed(() => getAllRooms())
const roomOptions = computed(() =>
  allRooms.value.map((r) => ({ id: r.id, name: r.name, icon: r.icon, group: r.group })),
)

/** 按令牌家族分组，便于分区展示 */
const groupedDefs = computed(() => {
  const map = new Map<TokenGroup, typeof TOKEN_DEFS>()
  for (const d of TOKEN_DEFS) {
    if (!map.has(d.group)) map.set(d.group, [])
    map.get(d.group)!.push(d)
  }
  return [...map.entries()]
})

/** 当前作用域下各令牌的「生效值」与「是否被覆盖」 */
interface SlotState {
  /** 生效值（px） */
  value: number
  /** 是否存在覆盖（该作用域显式设置过） */
  overridden: boolean
  /** 继承来源描述 */
  origin: string
}

function slotsFor(s: Scope): Record<string, SlotState> {
  const out: Record<string, SlotState> = {}

  if (s === 'global') {
    for (const d of TOKEN_DEFS) {
      const v = store.global[d.varName] ?? d.default
      out[d.varName] = {
        value: v,
        overridden: v !== d.default,
        origin: v !== d.default ? '已自定义' : '推荐刻度',
      }
    }
    return out
  }

  if (s === 'group') {
    const g = store.groups.find((x) => x.id === activeGroupId.value)
    for (const d of TOKEN_DEFS) {
      const ov = g?.overrides?.[d.varName]
      const has = typeof ov === 'number'
      out[d.varName] = {
        value: has ? ov : (store.global[d.varName] ?? d.default),
        overridden: has,
        origin: has ? '本组自定义' : '继承全局',
      }
    }
    return out
  }

  // room
  const roomOv = store.rooms[activeRoomId.value]
  const gid = store.groupIdsOfRoom(activeRoomId.value)[0]
  const g = gid ? store.groups.find((x) => x.id === gid) : undefined
  for (const d of TOKEN_DEFS) {
    const ov = roomOv?.[d.varName]
    const has = typeof ov === 'number'
    let origin = '继承全局'
    if (!has && g?.overrides?.[d.varName] !== undefined) origin = '继承分组'
    out[d.varName] = {
      value: has ? ov : (g?.overrides?.[d.varName] ?? store.global[d.varName] ?? d.default),
      overridden: has,
      origin: has ? '本房间自定义' : origin,
    }
  }
  return out
}

const slots = computed(() => slotsFor(scope.value))

/** 令牌输入（数字） */
function onTokenInput(varName: string, raw: string): void {
  const n = Math.round(Number(raw))
  if (!Number.isFinite(n) || n < 0) return
  if (scope.value === 'global') {
    store.setGlobalToken(varName, n)
  } else if (scope.value === 'group') {
    if (!activeGroupId.value) return
    store.setGroupToken(activeGroupId.value, varName, n)
  } else {
    if (!activeRoomId.value) return
    store.setRoomToken(activeRoomId.value, varName, n)
  }
}

/** 清除当前作用域的某个覆盖（回落继承） */
function onClearToken(varName: string): void {
  if (scope.value === 'group') {
    if (!activeGroupId.value) return
    store.clearGroupToken(activeGroupId.value, varName)
  } else if (scope.value === 'room') {
    if (!activeRoomId.value) return
    store.clearRoomToken(activeRoomId.value, varName)
  }
}

/** 清除当前作用域全部覆盖 */
function onClearAll(): void {
  if (scope.value === 'group' && activeGroupId.value) {
    for (const d of TOKEN_DEFS) store.clearGroupToken(activeGroupId.value, d.varName)
    showToast('已清除本组全部覆盖')
  } else if (scope.value === 'room' && activeRoomId.value) {
    store.clearRoom(activeRoomId.value)
    showToast('已清除本房间全部覆盖')
  }
}

// ---- 分组管理 ----

const newGroupName = ref('')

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

/** 分组成员多选（房间可属于多个分组） */
function toggleGroupRoom(groupId: string, roomId: string): void {
  const g = store.groups.find((x) => x.id === groupId)
  if (!g) return
  const next = g.rooms.includes(roomId)
    ? g.rooms.filter((r) => r !== roomId)
    : [...g.rooms, roomId]
  store.setGroupRooms(groupId, next)
}

function isInGroup(groupId: string, roomId: string): boolean {
  return !!store.groups.find((x) => x.id === groupId)?.rooms.includes(roomId)
}

/** 房间所属分组（用于房间覆盖时提示继承来源） */
function roomGroups(roomId: string): string[] {
  return store.groupIdsOfRoom(roomId)
    .map((id) => store.groups.find((g) => g.id === id)?.name)
    .filter(Boolean) as string[]
}

// ---- 零风险一键预设 ----
// 只写 store.global（现有 setGlobalToken API：持久化 + 实时应用 :root），
// 不改 schema.ts 的 default、不动 group / room 覆盖层。
// 「推荐」档直接用 TOKEN_DEFS 的 default 构造，保证「默认值 = 现状」同源。

interface PresetOption {
  id: string
  label: string
  hint: string
  /** 是否为「恢复推荐刻度」档（选中 = 现状） */
  recommended?: boolean
  /** 该档要写入的全局令牌值（CSS 变量名 → 数值） */
  values: Record<string, number>
}

/** 从 schema 默认值取一组令牌的推荐值（单一事实源，避免预设值与 schema 漂移） */
function defaultsOf(varNames: string[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const name of varNames) {
    const def = TOKEN_DEFS.find((d) => d.varName === name)
    if (def) out[name] = def.default
  }
  return out
}

const RADIUS_VARS = [
  '--hf-r-hair', '--hf-r-xs', '--hf-r-sm', '--hf-r-md',
  '--hf-r-lg', '--hf-r-badge', '--hf-r-device', '--hf-r-pill',
]
const ENTER_VARS = [
  '--hf-enter-distance', '--hf-enter-stagger', '--hf-enter-duration',
]

/** 圆角风格：pill 恒 999（药丸语义档），其余按档位递进 */
const radiusPresets: PresetOption[] = [
  {
    id: 'square', label: '方角', hint: '利落硬朗',
    values: {
      '--hf-r-hair': 0, '--hf-r-xs': 0, '--hf-r-sm': 2, '--hf-r-md': 4,
      '--hf-r-lg': 6, '--hf-r-badge': 8, '--hf-r-device': 12, '--hf-r-pill': 999,
    },
  },
  {
    id: 'micro', label: '微圆', hint: '推荐刻度', recommended: true,
    values: defaultsOf(RADIUS_VARS),
  },
  {
    id: 'round', label: '大圆', hint: '柔和圆润',
    values: {
      '--hf-r-hair': 4, '--hf-r-xs': 6, '--hf-r-sm': 10, '--hf-r-md': 14,
      '--hf-r-lg': 20, '--hf-r-badge': 24, '--hf-r-device': 36, '--hf-r-pill': 999,
    },
  },
]

/** 入场节奏：位移 / 分段间隔 / 时长三令牌；标准档 = schema default */
const enterPresets: PresetOption[] = [
  {
    id: 'restrained', label: '克制', hint: '轻微位移 · 快速落位',
    values: {
      '--hf-enter-distance': 8, '--hf-enter-stagger': 35, '--hf-enter-duration': 320,
    },
  },
  {
    id: 'standard', label: '标准', hint: '推荐刻度', recommended: true,
    values: defaultsOf(ENTER_VARS),
  },
  {
    id: 'relaxed', label: '舒展', hint: '大幅位移 · 舒缓落位',
    values: {
      '--hf-enter-distance': 24, '--hf-enter-stagger': 90, '--hf-enter-duration': 700,
    },
  },
]

/** 动效速度：不走 store.setGlobalToken（该变量非长度令牌，会被拼 px），
 *  改由 useAppearance 用户侧 owner 写 --hf-animate-speed-user。 */
interface SpeedPresetOption {
  id: 'calm' | 'standard' | 'brisk'
  label: string
  hint: string
  recommended?: boolean
}

const speedPresets: SpeedPresetOption[] = [
  { id: 'calm', label: '从容', hint: '放慢 20%' },
  { id: 'standard', label: '标准', hint: '推荐速度', recommended: true },
  { id: 'brisk', label: '轻快', hint: '加快 25%' },
]

function applySpeedPreset(p: SpeedPresetOption): void {
  setAnimateSpeedPreset(p.id)
  showToast(p.recommended ? `已恢复「${p.label}」推荐速度` : `已应用「${p.label}」动效速度`)
}

/** 全局层某令牌的生效值（缺失时回落 schema default） */
function globalValueOf(varName: string): number {
  const v = store.global[varName]
  if (typeof v === 'number') return v
  return TOKEN_DEFS.find((d) => d.varName === varName)?.default ?? 0
}

/** 该档是否与当前全局刻度逐项一致 */
function presetMatches(p: PresetOption): boolean {
  return Object.entries(p.values).every(([k, v]) => globalValueOf(k) === v)
}

/** 套用预设：逐项写入全局层（复用 store API 与持久化），不动分组 / 房间层 */
function applyPreset(p: PresetOption): void {
  for (const [varName, value] of Object.entries(p.values)) {
    store.setGlobalToken(varName, value)
  }
  showToast(p.recommended ? `已恢复「${p.label}」推荐刻度` : `已应用「${p.label}」预设`)
}
</script>

<template>
  <div class="dt-panel">
    <!-- 作用域切换 -->
    <div class="dt-scope-tabs" role="tablist">
      <button
        class="dt-scope-tab"
        :class="{ 'is-active': scope === 'global' }"
        @click="scope = 'global'"
      >
        <span class="dt-scope-icon">◎</span>
        <span class="dt-scope-label">全局</span>
        <span class="dt-scope-hint">所有房间</span>
      </button>
      <button
        class="dt-scope-tab"
        :class="{ 'is-active': scope === 'group' }"
        @click="scope = 'group'"
      >
        <span class="dt-scope-icon">▤</span>
        <span class="dt-scope-label">分组</span>
        <span class="dt-scope-hint">几个房间一套</span>
      </button>
      <button
        class="dt-scope-tab"
        :class="{ 'is-active': scope === 'room' }"
        @click="scope = 'room'"
      >
        <span class="dt-scope-icon">◈</span>
        <span class="dt-scope-label">房间</span>
        <span class="dt-scope-hint">每间各不相同</span>
      </button>
    </div>

    <!-- 零风险一键预设：只写全局层，不动分组 / 房间覆盖 -->
    <section class="dt-block dt-presets">
      <div class="dt-block-head">
        <h3 class="dt-block-title">一键预设</h3>
        <span class="dt-block-sub">仅写入全局刻度 · 不影响分组 / 房间覆盖 · 选「推荐」即回到现状</span>
      </div>

      <div class="dt-preset-group">
        <div class="dt-preset-group-head">
          <span class="dt-preset-group-title">圆角风格</span>
          <span class="dt-preset-group-note">8 项圆角令牌</span>
        </div>
        <div class="dt-preset-options">
          <button
            v-for="p in radiusPresets"
            :key="p.id"
            type="button"
            class="dt-preset-btn"
            :class="{ 'is-active': presetMatches(p) }"
            :aria-pressed="presetMatches(p)"
            @click="applyPreset(p)"
          >
            <span class="dt-preset-label">{{ p.label }}</span>
            <span class="dt-preset-hint">{{ p.hint }}</span>
            <span v-if="presetMatches(p)" class="dt-preset-current">当前</span>
          </button>
        </div>
      </div>

      <div class="dt-preset-group">
        <div class="dt-preset-group-head">
          <span class="dt-preset-group-title">入场节奏</span>
          <span class="dt-preset-group-note">位移 · 间隔 · 时长</span>
        </div>
        <div class="dt-preset-options">
          <button
            v-for="p in enterPresets"
            :key="p.id"
            type="button"
            class="dt-preset-btn"
            :class="{ 'is-active': presetMatches(p) }"
            :aria-pressed="presetMatches(p)"
            @click="applyPreset(p)"
          >
            <span class="dt-preset-label">{{ p.label }}</span>
            <span class="dt-preset-hint">{{ p.hint }}</span>
            <span v-if="presetMatches(p)" class="dt-preset-current">当前</span>
          </button>
        </div>
      </div>
      <div class="dt-preset-group">
        <div class="dt-preset-group-head">
          <span class="dt-preset-group-title">动效速度</span>
          <span class="dt-preset-group-note">从容 · 标准 · 轻快</span>
        </div>
        <div class="dt-preset-options">
          <button
            v-for="p in speedPresets"
            :key="p.id"
            type="button"
            class="dt-preset-btn"
            :class="{ 'is-active': animateSpeedPreset === p.id }"
            :aria-pressed="animateSpeedPreset === p.id"
            @click="applySpeedPreset(p)"
          >
            <span class="dt-preset-label">{{ p.label }}</span>
            <span class="dt-preset-hint">{{ p.hint }}</span>
            <span v-if="animateSpeedPreset === p.id" class="dt-preset-current">当前</span>
          </button>
        </div>
      </div>
    </section>

    <!-- 分组管理（仅分组作用域显示） -->
    <section v-if="scope === 'group'" class="dt-block">
      <div class="dt-block-head">
        <h3 class="dt-block-title">分组</h3>
        <span class="dt-block-sub">「这几个房间用这套、那几个房间用那套」</span>
      </div>

      <div class="dt-group-create">
        <input
          v-model="newGroupName"
          class="dt-input"
          type="text"
          placeholder="新分组名称，如「夜间房间」"
          @keyup.enter="onCreateGroup"
        />
        <button class="dt-btn dt-btn-primary" @click="onCreateGroup">新建分组</button>
      </div>

      <ul v-if="store.groups.length" class="dt-group-list">
        <li
          v-for="g in store.groups"
          :key="g.id"
          class="dt-group-item"
          :class="{ 'is-active': g.id === activeGroupId }"
          @click="activeGroupId = g.id"
        >
          <span class="dt-group-name">{{ g.name }}</span>
          <span class="dt-group-count">{{ g.rooms.length }} 间</span>
          <button
            class="dt-icon-btn dt-icon-btn-danger"
            title="删除分组"
            @click.stop="onDeleteGroup(g.id)"
          >✕</button>
        </li>
      </ul>
      <p v-else class="dt-empty">还没有分组。分组让「几个房间共用一套刻度」成为可能。</p>

      <!-- 分组成员选择 -->
      <div v-if="activeGroupId" class="dt-members">
        <div class="dt-members-head">
          <span class="dt-members-title">成员房间</span>
          <span class="dt-members-count">
            已选 {{ store.groups.find((g) => g.id === activeGroupId)?.rooms.length ?? 0 }} 间
          </span>
        </div>
        <div class="dt-rooms-grid">
          <label
            v-for="r in roomOptions"
            :key="r.id"
            class="dt-room-chip"
            :class="{ 'is-checked': isInGroup(activeGroupId, r.id) }"
          >
            <input
              type="checkbox"
              :checked="isInGroup(activeGroupId, r.id)"
              @change="toggleGroupRoom(activeGroupId, r.id)"
            />
            <RoomGlyph class="dt-room-icon" :room-id="r.id" :fallback="r.icon" />
            <span class="dt-room-name">{{ r.name }}</span>
          </label>
        </div>
      </div>
    </section>

    <!-- 房间选择（房间作用域显示） -->
    <section v-if="scope === 'room'" class="dt-block">
      <div class="dt-block-head">
        <h3 class="dt-block-title">选择房间</h3>
        <span class="dt-block-sub">每间房间可以有自己的刻度</span>
      </div>
      <select v-model="activeRoomId" class="dt-select">
        <option value="">— 请选择房间 —</option>
        <option v-for="r in roomOptions" :key="r.id" :value="r.id">
          {{ r.icon }} {{ r.name }}
        </option>
      </select>
      <p v-if="activeRoomId && roomGroups(activeRoomId).length" class="dt-hint">
        继承自分组：{{ roomGroups(activeRoomId).join('、') }}
      </p>
    </section>

    <!-- 令牌编辑 -->
    <section class="dt-block">
      <div class="dt-block-head">
        <h3 class="dt-block-title">刻度</h3>
        <span class="dt-block-sub">
          {{ scope === 'global' ? '全局默认' : scope === 'group' ? '本组覆盖' : '本房间覆盖' }}
          · 改完立即生效
        </span>
        <button
          v-if="scope !== 'global'"
          class="dt-btn dt-btn-ghost"
          :disabled="!activeGroupId && !activeRoomId"
          @click="onClearAll"
        >清除全部</button>
        <button v-else class="dt-btn dt-btn-ghost" @click="store.resetGlobal()">恢复推荐刻度</button>
      </div>

      <div v-if="scope !== 'global' && !(scope === 'group' ? activeGroupId : activeRoomId)" class="dt-empty">
        请先在上方选择{{ scope === 'group' ? '一个分组' : '一间房间' }}。
      </div>

      <div v-for="[group, defs] in groupedDefs" :key="group" class="dt-family">
        <h4 class="dt-family-title">{{ TOKEN_GROUP_LABELS[group] }}</h4>
        <div class="dt-tokens">
          <div
            v-for="d in defs"
            :key="d.varName"
            class="dt-token"
            :class="{ 'is-overridden': slots[d.varName]?.overridden }"
          >
            <div class="dt-token-info">
              <span class="dt-token-label">{{ d.label }}</span>
              <span class="dt-token-origin">{{ slots[d.varName]?.origin }}</span>
            </div>
            <div class="dt-token-control">
              <input
                v-if="!d.fixed"
                class="dt-number"
                type="number"
                :value="slots[d.varName]?.value ?? d.default"
                :min="0"
                :max="d.max ?? 200"
                @change="onTokenInput(d.varName, ($event.target as HTMLInputElement).value)"
              />
              <span v-else class="dt-number is-fixed" :title="'结构固定档位（层级顺序是正确性约束，不可调整）'">
                {{ slots[d.varName]?.value ?? d.default }}
              </span>
              <span class="dt-unit">{{ d.unit ?? 'px' }}</span>
              <button
                v-if="slots[d.varName]?.overridden && scope !== 'global'"
                class="dt-icon-btn"
                title="清除覆盖"
                @click="onClearToken(d.varName)"
              >↺</button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <p class="dt-footnote">
      刻度取自《房间页 UI 尺寸一致性审查报告》推荐规范。分组与房间覆盖仅写入本机，
      不联网、不上传（宪法第一条「本地私有」）。
    </p>
  </div>
</template>

<style scoped>
.dt-panel {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg, 16px);
}

/* ---- 作用域切换 ---- */
.dt-scope-tabs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm, 8px);
}
.dt-scope-tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-md, 12px) var(--hf-s-sm, 8px);
  min-height: var(--hf-ctrl-btn, 40px);
  background: var(--bg-surface);
  border: 1px solid var(--border-light);
  border-radius: var(--hf-r-md, 10px);
  color: var(--text-medium);
  cursor: pointer;
  transition: border-color calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base), color calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base), background-color calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base);
}
.dt-scope-tab.is-active {
  border-color: var(--accent-dim);
  background: var(--bg-elevated);
  color: var(--text-primary);
}
.dt-scope-icon { font-size: var(--hf-icon-sm); }
.dt-scope-label { font-size: var(--hf-f-sm, 13px); font-weight: var(--hf-fw-semibold); }
.dt-scope-hint { font-size: var(--hf-f-xs, 12px); color: var(--text-faint); }

/* ---- 区块 ---- */
.dt-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md, 12px);
  padding: var(--hf-s-lg, 16px);
  background: var(--bg-surface);
  border: 1px solid var(--border-light);
  border-radius: var(--hf-r-lg, 16px);
}
.dt-block-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm, 8px);
  flex-wrap: wrap;
}
.dt-block-title {
  font-size: var(--hf-f-md, 16px);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
  margin: 0;
}
.dt-block-sub {
  font-size: var(--hf-f-xs, 12px);
  color: var(--text-faint);
  flex: 1;
}

/* ---- 控件 ---- */
.dt-btn {
  min-height: 32px;
  padding: 0 var(--hf-s-lg, 16px);
  border-radius: var(--hf-r-sm, 8px);
  border: 1px solid var(--border-color);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: var(--hf-f-sm, 13px);
  cursor: pointer;
  transition: border-color calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base), background-color calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base);
}
.dt-btn:hover:not(:disabled) { border-color: var(--accent-dim); }
.dt-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.dt-btn-primary {
  background: var(--accent);
  color: #1a1208;
  border-color: transparent;
  font-weight: var(--hf-fw-semibold);
}
.dt-btn-ghost { background: transparent; color: var(--text-medium); }

.dt-input,
.dt-select {
  flex: 1;
  min-height: var(--hf-ctrl-input, 40px);
  padding: 0 var(--hf-s-md, 12px);
  background: var(--bg-surface);
  border: 1px solid var(--border-color);
  border-radius: var(--hf-r-md, 10px);
  color: var(--text-primary);
  font-family: inherit;
  font-size: var(--hf-f-base, 14px);
}
.dt-input:focus,
.dt-select:focus {
  outline: none;
  border-color: var(--accent);
}

.dt-icon-btn {
  width: 24px;
  height: 24px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: var(--hf-r-sm, 8px);
  background: transparent;
  color: var(--text-faint);
  font-size: var(--hf-f-sm, 13px);
  cursor: pointer;
}
.dt-icon-btn:hover { color: var(--text-primary); background: var(--bg-surface); }
.dt-icon-btn-danger:hover { color: var(--danger); }

/* ---- 分组 ---- */
.dt-group-create { display: flex; gap: var(--hf-s-sm, 8px); }
.dt-group-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.dt-group-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm, 8px);
  padding: var(--hf-s-sm, 8px) var(--hf-s-md, 12px);
  min-height: 36px;
  border: 1px solid var(--border-light);
  border-radius: var(--hf-r-sm, 8px);
  cursor: pointer;
  font-size: var(--hf-f-sm, 13px);
  color: var(--text-medium);
}
.dt-group-item.is-active { border-color: var(--accent-dim); color: var(--text-primary); }
.dt-group-name { flex: 1; }
.dt-group-count { font-size: var(--hf-f-xs, 12px); color: var(--text-faint); }

.dt-members { display: flex; flex-direction: column; gap: var(--hf-s-sm, 8px); }
.dt-members-head { display: flex; align-items: baseline; gap: var(--hf-s-sm, 8px); }
.dt-members-title { font-size: var(--hf-f-sm, 13px); color: var(--text-medium); }
.dt-members-count { font-size: var(--hf-f-xs, 12px); color: var(--text-faint); }
.dt-rooms-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: var(--hf-s-xs);
  max-height: 220px;
  overflow-y: auto;
  padding: var(--hf-s-xs, 4px);
  border: 1px solid var(--border-light);
  border-radius: var(--hf-r-sm, 8px);
}
.dt-room-chip {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: 4px var(--hf-s-sm, 8px);
  border-radius: var(--hf-r-sm, 8px);
  font-size: var(--hf-f-xs, 12px);
  color: var(--text-dim);
  cursor: pointer;
}
.dt-room-chip input { accent-color: var(--accent); }
.dt-room-chip.is-checked { background: var(--bg-elevated); color: var(--text-primary); }
.dt-room-icon { flex-shrink: 0; }
.dt-room-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* ---- 令牌 ---- */
.dt-family { display: flex; flex-direction: column; gap: var(--hf-s-sm, 8px); }
.dt-family-title {
  margin: 0;
  font-size: var(--hf-f-xs, 12px);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.06em;
  color: var(--text-faint);
  text-transform: uppercase;
}
.dt-tokens { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.dt-token {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm, 8px);
  padding: 4px var(--hf-s-sm, 8px);
  border-radius: var(--hf-r-sm, 8px);
}
.dt-token.is-overridden { background: var(--bg-elevated); }
.dt-token-info { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.dt-token-label { font-size: var(--hf-f-sm, 13px); color: var(--text-primary); }
.dt-token-origin { font-size: var(--hf-f-xs, 12px); color: var(--text-faint); }
.dt-token-control { display: flex; align-items: center; gap: var(--hf-s-xs); }
.dt-number {
  width: 64px;
  min-height: 28px;
  padding: 0 var(--hf-s-sm, 8px);
  background: var(--bg-surface);
  border: 1px solid var(--border-color);
  border-radius: var(--hf-r-sm, 8px);
  color: var(--text-primary);
  font-family: inherit;
  font-size: var(--hf-f-sm, 13px);
  text-align: right;
}
.dt-number:focus { outline: none; border-color: var(--accent); }
/* 结构固定档位（层级）：只读展示，不提供编辑 —— 层级顺序是正确性约束 */
.dt-number.is-fixed {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  background: transparent;
  border-style: dashed;
  color: var(--text-faint);
  cursor: default;
}
.dt-unit { font-size: var(--hf-f-xs, 12px); color: var(--text-faint); width: 18px; }

.dt-empty {
  margin: 0;
  padding: var(--hf-s-md, 12px);
  font-size: var(--hf-f-sm, 13px);
  color: var(--text-faint);
  text-align: center;
}
.dt-hint { margin: 0; font-size: var(--hf-f-xs, 12px); color: var(--text-faint); }

/* ---- 一键预设（浅底深底均用现有 --text-* / --bg-* 令牌，不引入新低对比度文字） ---- */
.dt-presets { gap: var(--hf-s-md, 12px); }
.dt-preset-group { display: flex; flex-direction: column; gap: var(--hf-s-xs, 4px); }
.dt-preset-group-head { display: flex; align-items: baseline; gap: var(--hf-s-sm, 8px); }
.dt-preset-group-title {
  font-size: var(--hf-f-sm, 13px);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.dt-preset-group-note { font-size: var(--hf-f-xs, 12px); color: var(--text-dim); }
.dt-preset-options {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--hf-s-sm, 8px);
}
.dt-preset-btn {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 2px;
  min-height: var(--hf-ctrl-btn, 40px);
  padding: var(--hf-s-sm, 8px) var(--hf-s-md, 12px);
  background: var(--bg-surface);
  border: 1px solid var(--border-light);
  border-radius: var(--hf-r-sm, 8px);
  color: var(--text-medium);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base),
              background-color calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base),
              color calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base);
}
.dt-preset-btn:hover { border-color: var(--accent-dim); }
.dt-preset-btn.is-active {
  border-color: var(--accent-dim);
  background: var(--bg-elevated);
  color: var(--text-primary);
}
.dt-preset-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.dt-preset-label { font-size: var(--hf-f-sm, 13px); font-weight: var(--hf-fw-semibold); }
.dt-preset-hint { font-size: var(--hf-f-xs, 12px); color: var(--text-dim); }
.dt-preset-current {
  position: absolute;
  top: var(--hf-s-xxs, 2px);
  right: var(--hf-s-xxs, 2px);
  padding: 0 var(--hf-s-xs, 4px);
  border-radius: var(--hf-r-xs, 4px);
  background: var(--accent);
  color: #1a1208;
  font-size: var(--hf-f-xs, 12px);
  line-height: 1.5;
}

.dt-footnote {
  margin: 0;
  font-size: var(--hf-f-xs, 12px);
  line-height: 1.6;
  color: var(--text-faint);
}
</style>
