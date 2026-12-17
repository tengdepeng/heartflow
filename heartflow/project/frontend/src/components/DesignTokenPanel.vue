<script setup lang="ts">
import RoomGlyph from './RoomGlyph.vue'
/**
 * 外观定制 · 设计令牌面板
 * 宪法第二条「超级自定义」：规则 / 界面 / 交互均可由用户自定义。
 * 三层作用域：全局 → 分组 → 房间；全部数据仅存本机（宪法第一条）。
 */
import { ref, computed } from 'vue'
import { useDesignTokensStore } from '../stores/designTokens'
import { getAllRooms } from '../engine/room-graph'
import { useAppearance } from '../modules/customization/useAppearance'
import { TOKEN_GROUP_LABELS } from '../modules/design-tokens/schema'
import {
  radiusPresets, enterPresets, speedPresets,
} from '../modules/design-tokens/presets'
import { useTokenOperations } from '../modules/design-tokens/use-token-operations'
import { showToast } from '../modules/toast'

const store = useDesignTokensStore()
const { animateSpeedPreset } = useAppearance()

type Scope = 'global' | 'group' | 'room'
const scope = ref<Scope>('global')
const activeGroupId = ref<string>('')
const activeRoomId = ref<string>('')

/** 第四档「自定义令牌」：独立开关，不接入三层作用域的操作层 */
const customOpen = ref(false)
const customName = ref('')
const customValue = ref('')

function addCustomToken(): void {
  const error = store.addCustomToken(customName.value, customValue.value)
  if (error) { showToast(error, 'error'); return }
  customName.value = ''
  customValue.value = ''
  showToast('已保存自定义令牌（需开启开关才生效）', 'info')
}

function updateCustomToken(varName: string, raw: string): void {
  const error = store.updateCustomToken(varName, raw)
  if (error) showToast(error, 'error')
}

function removeCustomToken(varName: string): void {
  store.removeCustomToken(varName)
  showToast(`已删除 ${varName}`, 'info')
}

const allRooms = computed(() => getAllRooms())
const roomOptions = computed(() =>
  allRooms.value.map(r => ({ id: r.id, name: r.name, icon: r.icon, group: r.group })),
)

const ops = useTokenOperations({ store, scope, activeGroupId, activeRoomId })
const {
  groupedDefs, slots, newGroupName,
  onTokenInput, onClearToken, onClearAll, onCreateGroup, onDeleteGroup,
  toggleGroupRoom, isInGroup, roomGroups, presetMatches, applyPreset, applySpeedPreset,
} = ops
</script>



<template>
  <div class="dt-panel">
    <!-- 作用域切换 -->
    <div class="dt-scope-tabs" role="tablist">
      <button
        class="dt-scope-tab"
        :class="{ 'is-active': scope === 'global' }"
        @click="customOpen = false; scope = 'global'"
      >
        <span class="dt-scope-icon">◎</span>
        <span class="dt-scope-label">全局</span>
        <span class="dt-scope-hint">所有房间</span>
      </button>
      <button
        class="dt-scope-tab"
        :class="{ 'is-active': scope === 'group' }"
        @click="customOpen = false; scope = 'group'"
      >
        <span class="dt-scope-icon">▤</span>
        <span class="dt-scope-label">分组</span>
        <span class="dt-scope-hint">几个房间一套</span>
      </button>
      <button
        class="dt-scope-tab"
        :class="{ 'is-active': scope === 'room' }"
        @click="customOpen = false; scope = 'room'"
      >
        <span class="dt-scope-icon">◈</span>
        <span class="dt-scope-label">房间</span>
        <span class="dt-scope-hint">每间各不相同</span>
      </button>
      <button
        class="dt-scope-tab"
        :class="{ 'is-active': customOpen }"
        @click="customOpen = !customOpen"
      >
        <span class="dt-scope-icon">✎</span>
        <span class="dt-scope-label">自定义</span>
        <span class="dt-scope-hint">本地令牌</span>
      </button>
    </div>

    <!-- 第四档：用户自定义令牌（默认关闭，不覆盖内置刻度） -->
    <section v-if="customOpen" class="dt-block dt-custom" data-test="dt-custom">
      <div class="dt-block-head">
        <h3 class="dt-block-title">自定义令牌</h3>
        <span class="dt-block-sub">仅存本机 · 默认关闭 · 不覆盖内置刻度</span>
      </div>

      <div class="dt-custom-toggle">
        <span class="dt-custom-label">启用自定义令牌档</span>
        <button
          type="button"
          class="dt-custom-switch"
          :class="{ 'is-on': store.custom.enabled }"
          :aria-pressed="store.custom.enabled"
          data-test="dt-custom-toggle"
          @click="store.setCustomEnabled(!store.custom.enabled)"
        >{{ store.custom.enabled ? '已开启' : '已关闭' }}</button>
      </div>
      <p v-if="!store.custom.enabled" class="dt-custom-hint">关闭时配置只保存、不注入页面；开启后立即生效。</p>

      <div class="dt-custom-add">
        <input v-model="customName" class="dt-custom-input" data-test="dt-custom-name" placeholder="变量名，如 --my-accent" />
        <input v-model="customValue" class="dt-custom-input" data-test="dt-custom-value" placeholder="CSS 值，如 #d4a574" />
        <button type="button" class="dt-custom-btn" data-test="dt-custom-add" @click="addCustomToken">添加</button>
      </div>

      <p v-if="!store.custom.tokens.length" class="dt-custom-empty">还没有自定义令牌。添加后可为自己的组件提供本地变量。</p>
      <div v-for="t in store.custom.tokens" :key="t.varName" class="dt-custom-row" data-test="dt-custom-row">
        <code class="dt-custom-name">{{ t.varName }}</code>
        <input
          class="dt-custom-input"
          :value="t.value"
          :aria-label="`${t.varName} 的值`"
          @change="updateCustomToken(t.varName, ($event.target as HTMLInputElement).value)"
        />
        <button type="button" class="dt-custom-btn dt-custom-btn--danger" @click="removeCustomToken(t.varName)">删除</button>
      </div>
    </section>

    <!-- 零风险一键预设：只写全局层，不动分组 / 房间覆盖 -->
    <section v-if="!customOpen" class="dt-block dt-presets">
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
    <section v-if="!customOpen && scope === 'group'" class="dt-block">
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
        <button class="hf-btn hf-btn--primary" @click="onCreateGroup">新建分组</button>
      </div>

      <ul v-if="store.groups.length" class="dt-group-list">
        <li
          v-for="g in store.groups"
          :key="g.id"
          class="dt-group-item"
          :class="{ 'is-active': g.id === activeGroupId }"
          role="button"
          tabindex="0"
          :aria-label="`切换分组 ${g.name}`"
          @click="activeGroupId = g.id"
          @keydown.enter.self.prevent="activeGroupId = g.id"
          @keydown.space.self.prevent="activeGroupId = g.id"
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
    <section v-if="!customOpen && scope === 'room'" class="dt-block">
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
    <section v-if="!customOpen" class="dt-block">
      <div class="dt-block-head">
        <h3 class="dt-block-title">刻度</h3>
        <span class="dt-block-sub">
          {{ scope === 'global' ? '全局默认' : scope === 'group' ? '本组覆盖' : '本房间覆盖' }}
          · 改完立即生效
        </span>
        <button
          v-if="scope !== 'global'"
          class="hf-btn hf-btn--ghost"
          :disabled="!activeGroupId && !activeRoomId"
          @click="onClearAll"
        >清除全部</button>
        <button v-else class="hf-btn hf-btn--ghost" @click="store.resetGlobal()">恢复推荐刻度</button>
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

/* ---- 自定义令牌档（第四档） ---- */
.dt-custom-toggle { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-md); }
.dt-custom-label { font-size: var(--hf-f-sm); color: var(--text-primary); }
.dt-custom-switch {
  min-height: 32px; padding: 0 var(--hf-s-md);
  border: 1px solid var(--border-color); border-radius: var(--hf-r-pill);
  background: transparent; color: var(--text-secondary); cursor: pointer;
}
.dt-custom-switch.is-on {
  color: var(--accent-text); border-color: rgba(var(--accent-rgb), 0.55);
  background: rgba(var(--accent-rgb), 0.14);
}
.dt-custom-hint, .dt-custom-empty { margin: 0; font-size: var(--hf-f-xs); color: var(--text-faint); }
.dt-custom-add, .dt-custom-row { display: flex; gap: var(--hf-s-sm); align-items: center; flex-wrap: wrap; }
.dt-custom-input {
  flex: 1 1 180px; min-width: 0; min-height: 36px;
  padding: 0 var(--hf-s-sm);
  background: var(--bg-input); color: var(--text-primary);
  border: 1px solid var(--border-color); border-radius: var(--hf-r-sm);
  font-size: var(--hf-f-sm);
}
.dt-custom-name { font-size: var(--hf-f-xs); color: var(--accent-text); flex: 1 1 180px; word-break: break-all; }
.dt-custom-btn {
  min-height: 36px; padding: 0 var(--hf-s-md);
  background: rgba(var(--accent-rgb), 0.12); color: var(--accent-text);
  border: 1px solid rgba(var(--accent-rgb), 0.35); border-radius: var(--hf-r-sm); cursor: pointer;
}
.dt-custom-btn--danger { background: rgba(var(--danger-rgb), 0.1); color: var(--danger); border-color: rgba(var(--danger-rgb), 0.3); }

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
.dt-group-item:focus-visible { outline: 2px solid var(--accent-dim); outline-offset: 1px; }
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
