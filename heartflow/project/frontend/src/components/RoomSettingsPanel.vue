<template>
  <div class="room-settings-panel">
    <!-- Overview Cards -->
    <div class="rm-overview hf-room-grid--3">
      <div class="rm-overview-card">
        <span class="rm-overview-icon">🏠</span>
        <span class="rm-overview-label">总房间</span>
        <span class="rm-overview-value">{{ stats.total }}</span>
      </div>
      <div class="rm-overview-card rm-overview-card--visible">
        <span class="rm-overview-icon">👁</span>
        <span class="rm-overview-label">可见</span>
        <span class="rm-overview-value">{{ stats.visible }}</span>
      </div>
      <div class="rm-overview-card rm-overview-card--hidden">
        <span class="rm-overview-icon">🚫</span>
        <span class="rm-overview-label">隐藏</span>
        <span class="rm-overview-value">{{ stats.hidden }}</span>
      </div>
    </div>

    <!-- Search / Filter -->
    <div class="rm-search">
      <span class="rm-search-icon">🔍</span>
      <input
        v-model="searchQuery"
        class="rm-search-input"
        type="text"
        placeholder="搜索房间名称..."
        @input="onSearchInput"
      />
      <button aria-label="清空搜索" v-if="searchQuery" class="rm-search-clear" @click="searchQuery = ''" type="button">
        <UiIcon name="close" />
      </button>
    </div>

    <!-- Room Groups -->
    <div v-if="hasRooms" class="rm-groups">
      <div
        v-for="group in groupKeys"
        :key="group"
        class="rm-group"
      >
        <h2 class="rm-group-title">
          <span class="rm-group-badge" :class="`rm-group-badge--${group}`">{{ groupLabels[group] }}</span>
          <span class="rm-group-count">{{ filteredByGroup(group).length }} 个房间</span>
        </h2>

        <div v-if="filteredByGroup(group).length === 0" class="rm-group-empty">
          该分类下没有匹配的房间
        </div>

        <!-- 自适应网格：容器够宽自动多列（减少滚屏），窄容器自动降为单列避免拥挤 -->
        <div v-if="filteredByGroup(group).length > 0" class="hf-room-grid--wide">
        <div
          v-for="entry in filteredByGroup(group)"
          :key="entry.room.id"
          class="rm-room-card"
          :class="{ 'rm-room-card--expanded': expandedId === entry.room.id }"
        >
          <!-- Card header (always visible) -->
          <div class="rm-room-header" role="button" tabindex="0" :aria-expanded="expandedId === entry.room.id" :aria-label="'展开/收起房间：' + entry.room.name" @click="toggleExpand(entry.room.id)" @keydown.enter.prevent="toggleExpand(entry.room.id)" @keydown.space.prevent="toggleExpand(entry.room.id)">
            <span class="rm-room-icon" :style="{ '--rm-icon-color': displayColor(entry) }">
              {{ displayIcon(entry) }}
            </span>
            <div class="rm-room-info">
              <span class="rm-room-name">{{ displayName(entry) }}</span>
              <span class="rm-room-path">{{ entry.room.path }}</span>
            </div>
            <span class="rm-room-group-tag" :class="`rm-room-group-tag--${entry.room.group}`">
              {{ groupLabels[entry.room.group] || entry.room.group }}
            </span>
            <span class="rm-room-color-dot" :style="{ background: displayColor(entry) }"></span>
            <span
              v-if="lock.isConfigured(entry.room.id)"
              class="rm-room-lock"
              :class="{ 'rm-room-lock--locked': lock.isLocked(entry.room.id) }"
              :title="lock.isLocked(entry.room.id) ? '已上锁' : '本会话已解锁'"
            >{{ lock.isLocked(entry.room.id) ? '🔒' : '🔓' }}</span>
            <div class="rm-room-order" @click.stop>
              <button
                class="rm-order-btn"
                type="button"
                :title="`上移 ${displayName(entry)}`"
                @click="rm.moveOrder(entry.room.id, -1)"
              >↑</button>
              <button
                class="rm-order-btn"
                type="button"
                :title="`下移 ${displayName(entry)}`"
                @click="rm.moveOrder(entry.room.id, 1)"
              >↓</button>
            </div>
            <label class="rm-toggle" @click.stop>
              <input
                type="checkbox"
                :checked="entry.config.visible"
                title="在导航中显示 / 隐藏"
                @change="rm.toggleVisibility(entry.room.id)"
              />
              <span class="rm-toggle-slider"></span>
            </label>
          </div>

          <!-- Expanded detail panel -->
          <div v-if="expandedId === entry.room.id" class="rm-room-detail">
            <div class="rm-detail-field">
              <label class="rm-detail-label">自定义名称</label>
              <input
                class="rm-detail-input"
                type="text"
                :value="entry.config.customName ?? ''"
                :placeholder="entry.room.name"
                @input="onCustomNameChange(entry.room.id, ($event.target as HTMLInputElement).value)"
              />
            </div>
            <div class="rm-detail-field">
              <label class="rm-detail-label">自定义图标</label>
              <IconPicker
                :model-value="entry.config.customIcon"
                :label="entry.room.name"
                @change="(v: string | null) => onCustomIconChange(entry.room.id, v)"
              />
            </div>
            <div class="rm-detail-field">
              <label class="rm-detail-label">自定义颜色</label>
              <div class="rm-detail-color-row">
                <input
                  class="rm-detail-color-picker"
                  type="color"
                  :value="displayColor(entry)"
                  @input="onCustomColorChange(entry.room.id, ($event.target as HTMLInputElement).value)"
                />
                <span class="rm-detail-color-value">{{ displayColor(entry) }}</span>
              </div>
            </div>

            <!-- 桌面快捷方式：把该房间做成 Windows 桌面入口，点击直达（图标取自定义图标 → 房间默认图标） -->
            <div v-if="canPinShortcut" class="rm-detail-field">
              <label class="rm-detail-label">桌面快捷方式</label>
              <div class="rm-detail-pin-row">
                <button
                  class="rm-detail-pin-btn"
                  type="button"
                  :class="{ 'is-on': roomPinned(entry.room.id) }"
                  @click="toggleRoomShortcut(entry)"
                >
                  {{ roomPinned(entry.room.id) ? '移除桌面快捷方式' : '创建桌面快捷方式' }}
                </button>
                <span v-if="pinMessage" class="rm-detail-pin-msg">{{ pinMessage }}</span>
              </div>
            </div>

            <!-- 钉入归属：覆盖房间图默认的领域 / 宅院（与侧栏长按拖动同源，集中在此一处管理） -->
            <div class="rm-detail-field">
              <label class="rm-detail-label">归入领域</label>
              <select
                class="rm-detail-select"
                :value="entry.config.pinnedDomain ?? ''"
                @change="onPinDomainChange(entry.room.id, ($event.target as HTMLSelectElement).value)"
              >
                <option value="">默认（沿用房间图）</option>
                <option v-for="d in DOMAIN_ORDER" :key="d" :value="d">{{ DOMAIN_LABELS[d] }}</option>
              </select>
            </div>
            <div class="rm-detail-field">
              <label class="rm-detail-label">钉入院中</label>
              <select
                class="rm-detail-select"
                :value="entry.config.pinnedSlot ?? ''"
                @change="onPinSlotChange(entry.room.id, ($event.target as HTMLSelectElement).value)"
              >
                <option value="">默认（沿用房间图）</option>
                <option v-for="s in SLOT_ORDER" :key="s" :value="s">{{ SLOT_LABELS[s] }}</option>
              </select>
            </div>

            <!-- 房间锁（INCR-469）：与全局隐私锁独立，按房间粒度守护内容 -->
            <div class="rm-detail-field rm-lock">
              <label class="rm-detail-label">房间锁</label>

              <!-- 未启用：设置密码 -->
              <template v-if="!lock.isConfigured(entry.room.id)">
                <p class="rm-lock-desc">设置密码后，进入本房间需先解锁（与全局隐私锁相互独立）。</p>
                <div class="rm-lock-row">
                  <input
                    v-model="lockPwd"
                    type="password"
                    class="rm-detail-input"
                    placeholder="设置房间密码"
                    autocomplete="new-password"
                  />
                  <button
                    class="rm-lock-btn"
                    type="button"
                    :disabled="!lockPwd"
                    @click="onSetupLock(entry.room.id)"
                  >启用房间锁</button>
                </div>
                <input
                  v-model="lockHint"
                  class="rm-detail-input rm-lock-hintinput"
                  placeholder="提示（可选，忘记密码时展示）"
                />
              </template>

              <!-- 已启用：状态 + 改密 + 关闭 -->
              <template v-else>
                <div class="rm-lock-status">
                  <span class="rm-lock-state">
                    {{ lock.isLocked(entry.room.id) ? '🔒 已上锁' : '🔓 本会话已解锁' }}
                  </span>
                  <button
                    v-if="!lock.isLocked(entry.room.id)"
                    class="rm-lock-btn rm-lock-btn--mini"
                    type="button"
                    @click="lock.lock(entry.room.id)"
                  >立即锁定</button>
                </div>

                <div class="rm-lock-row">
                  <input
                    v-model="lockChangeOld"
                    type="password"
                    class="rm-detail-input"
                    placeholder="当前密码"
                    autocomplete="off"
                  />
                  <input
                    v-model="lockChangeNew"
                    type="password"
                    class="rm-detail-input"
                    placeholder="新密码"
                    autocomplete="new-password"
                  />
                  <button
                    class="rm-lock-btn"
                    type="button"
                    :disabled="!lockChangeOld || !lockChangeNew"
                    @click="onChangeLock(entry.room.id)"
                  >改密码</button>
                </div>

                <div class="rm-lock-row">
                  <input
                    v-model="lockDisablePwd"
                    type="password"
                    class="rm-detail-input"
                    placeholder="输入密码以关闭"
                    autocomplete="off"
                  />
                  <button
                    class="rm-lock-btn rm-lock-btn--danger"
                    type="button"
                    :disabled="!lockDisablePwd"
                    @click="onDisableLock(entry.room.id)"
                  >关闭</button>
                </div>
              </template>

              <p v-if="lockMsg" class="rm-lock-msg" :class="{ 'rm-lock-msg--err': lockErr }">
                {{ lockMsg }}
              </p>
            </div>

            <button
              class="rm-reset-btn"
              type="button"
              @click="rm.resetRoomConfig(entry.room.id)"
            >
              重置为默认
            </button>
          </div>
        </div>
        </div>
      </div>
    </div>

    <!-- Empty state -->
    <div v-else class="rm-empty">
      <span class="rm-empty-icon">🗺</span>
      <p class="rm-empty-text">暂无可管理的房间</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { ref, computed, onMounted } from 'vue'
import { useRoomManager } from '../modules/room-manager'
import type { RoomNode, RoomConfig } from '../modules/room-manager'
import { useRoomLock } from '../modules/room-lock'
import IconPicker from './IconPicker.vue'
import { DOMAIN_LABELS, SLOT_LABELS } from '../modules/room-taxonomy'
import type { RoomDomain, RoomSlot } from '../engine/room-graph'
import {
  createShortcutForRoom,
  removeDesktopShortcut,
  isShortcutSupported,
  refreshShortcutList,
  hasShortcutFor,
} from '../modules/desktop-shortcut'

const rm = useRoomManager()
const { stats } = rm
const lock = useRoomLock()

// 已创建的桌面快捷方式列表（决定按钮文案），仅 Windows 桌面端需要
onMounted(() => {
  if (isShortcutSupported()) void refreshShortcutList()
})

const searchQuery = ref('')
const expandedId = ref<string | null>(null)

// 房间锁表单（同一时刻仅一个房间展开，故用单组字段，切换展开时清空）
const lockPwd = ref('')
const lockHint = ref('')
const lockChangeOld = ref('')
const lockChangeNew = ref('')
const lockDisablePwd = ref('')
const lockMsg = ref('')
const lockErr = ref(false)

function clearLockForm() {
  lockPwd.value = ''
  lockHint.value = ''
  lockChangeOld.value = ''
  lockChangeNew.value = ''
  lockDisablePwd.value = ''
  lockMsg.value = ''
  lockErr.value = false
}

function onSetupLock(roomId: string) {
  if (!lockPwd.value) return
  const ok = lock.setup(roomId, lockPwd.value, lockHint.value.trim() || undefined)
  lockErr.value = !ok
  lockMsg.value = ok ? '房间锁已启用' : '启用失败'
  lockPwd.value = ''
  lockHint.value = ''
}

function onChangeLock(roomId: string) {
  if (!lockChangeOld.value || !lockChangeNew.value) return
  const ok = lock.changePassword(roomId, lockChangeOld.value, lockChangeNew.value)
  lockErr.value = !ok
  lockMsg.value = ok ? '密码已修改' : '当前密码不正确'
  if (ok) {
    lockChangeOld.value = ''
    lockChangeNew.value = ''
  }
}

function onDisableLock(roomId: string) {
  if (!lockDisablePwd.value) return
  const ok = lock.disable(roomId, lockDisablePwd.value)
  lockErr.value = !ok
  lockMsg.value = ok ? '房间锁已关闭' : '密码不正确，无法关闭'
  if (ok) lockDisablePwd.value = ''
}

const groupKeys = ['gravity', 'main-path', 'world', 'work', 'system'] as const

const groupLabels: Record<string, string> = {
  gravity: '引力中心',
  'main-path': '主链路',
  world: '世界房间',
  work: '工作类',
  system: '系统',
}

const hasRooms = computed(() => rm.roomEntries.value.length > 0)

const DOMAIN_ORDER: RoomDomain[] = ['inward', 'outward', 'body', 'knowledge', 'work', 'time', 'system']
const SLOT_ORDER: RoomSlot[] = ['screen', 'front-yard', 'hall', 'back-yard', 'side-wing', 'corner']

function filteredByGroup(group: string) {
  const entries = (rm.roomsByGroup.value as Record<string, Array<{ room: RoomNode; config: RoomConfig }>>)[group]
  if (!entries) return []
  if (!searchQuery.value) return entries
  const q = searchQuery.value.toLowerCase()
  return entries.filter(e =>
    displayName(e).toLowerCase().includes(q) ||
    e.room.path.toLowerCase().includes(q)
  )
}

function displayName(entry: { room: RoomNode; config: RoomConfig }): string {
  return entry.config.customName ?? entry.room.name
}

function displayIcon(entry: { room: RoomNode; config: RoomConfig }): string {
  return entry.config.customIcon ?? entry.room.icon
}

function displayColor(entry: { room: RoomNode; config: RoomConfig }): string {
  return entry.config.customColor ?? entry.room.color
}

function toggleExpand(id: string) {
  if (expandedId.value === id) {
    expandedId.value = null
    return
  }
  expandedId.value = id
  clearLockForm()
}

function onSearchInput() {
  // Reactive filtering is handled by computed
}

function onCustomNameChange(roomId: string, value: string) {
  rm.updateRoomConfig(roomId, { customName: value || null })
}

function onCustomIconChange(roomId: string, value: string | null) {
  rm.updateRoomConfig(roomId, { customIcon: value || null })
}

function onCustomColorChange(roomId: string, value: string) {
  rm.updateRoomConfig(roomId, { customColor: value || null })
}

/** 领域钉入：null=沿用默认；与侧栏拖动 tax-domain-* 落点同源 */
function onPinDomainChange(roomId: string, value: string) {
  const domain = (value || null) as RoomDomain | null
  const slot = rm.getRoomConfig(roomId)?.pinnedSlot ?? null
  rm.setRoomPin(roomId, slot, domain)
}

/** 宅院钉入：null=沿用默认；与侧栏拖动 tax-slot-* 落点同源 */
function onPinSlotChange(roomId: string, value: string) {
  const slot = (value || null) as RoomSlot | null
  const domain = rm.getRoomConfig(roomId)?.pinnedDomain ?? null
  rm.setRoomPin(roomId, slot, domain)
}

// ---- 桌面快捷方式（仅 Windows 桌面端可见） ----

const canPinShortcut = isShortcutSupported()
const pinMessage = ref('')

/** 该房间是否已有桌面快捷方式（列表在 onMounted 时刷新） */
function roomPinned(roomId: string): boolean {
  // roomsByGroup 是 { groupId: [{room, config}] }，展平后按房间 id 找 path
  const groups = rm.roomsByGroup.value as Record<
    string,
    Array<{ room: RoomNode; config: RoomConfig }>
  >
  for (const list of Object.values(groups)) {
    const hit = list.find(e => e.room.id === roomId)
    if (hit) return hasShortcutFor(hit.room.path)
  }
  return false
}

async function toggleRoomShortcut(entry: { room: RoomNode; config: RoomConfig }) {
  pinMessage.value = ''
  const name = entry.config.customName ?? entry.room.name
  const icon = entry.config.customIcon ?? entry.room.icon
  if (roomPinned(entry.room.id)) {
    const r = await removeDesktopShortcut(name, entry.room.path)
    if (!r.ok) pinMessage.value = r.message || '移除失败'
  } else {
    const r = await createShortcutForRoom(name, entry.room.path, icon)
    if (!r.ok) pinMessage.value = r.message || '创建失败'
  }
  await refreshShortcutList()
}
</script>

<style scoped>
.room-settings-panel {
  width: 100%;
}

/* =============================================
   Overview Cards
   ============================================= */
/* 列数与断点回落交给全局 .hf-room-grid--3（1023→2列 / 640→1列），
   组件仅保留自身间距；双类选择器保证基类压过 scoped 单类。 */
.rm-overview {
  margin-bottom: var(--hf-s-2xl);
}

.rm-overview-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-lg) var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(138, 138, 138, 0.1);
  background: var(--hf-overlay-white-1);
  backdrop-filter: blur(2px);
  transition: border-color var(--hf-motion-xl), box-shadow var(--hf-motion-xl);
}

.rm-overview-card:hover {
  border-color: rgba(138, 138, 138, 0.18);
  box-shadow: 0 0 24px rgba(138, 138, 138, 0.03);
}

.rm-overview-card--visible {
  border-color: rgba(138, 184, 122, 0.2);
}

.rm-overview-card--hidden {
  border-color: rgba(196, 122, 106, 0.2);
}

.rm-overview-icon {
  font-size: var(--hf-icon-sm);
  opacity: 0.7;
}

.rm-overview-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  letter-spacing: 0.05em;
}

.rm-overview-value {
  font-size: var(--hf-f-3xl);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

/* =============================================
   Search
   ============================================= */
.rm-search {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(138, 138, 138, 0.1);
  background: var(--hf-overlay-white-1);
  backdrop-filter: blur(2px);
  transition: border-color var(--hf-motion-xl);
}

.rm-search:focus-within {
  border-color: rgba(138, 138, 138, 0.3);
}

.rm-search-icon {
  font-size: var(--hf-icon-micro);
  opacity: 0.5;
}

.rm-search-input {
  flex: 1;
  background: none;
  border: none;
  outline: none;
  font-size: var(--hf-f-base);
  font-family: inherit;
  color: var(--text-primary);
}

.rm-search-input::placeholder {
  color: var(--text-secondary);
}

.rm-search-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  background: none;
  border: none;
  color: var(--text-dim);
  cursor: pointer;
  font-size: var(--hf-f-base);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  transition: color var(--hf-motion-md), background var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}

.rm-search-clear:hover {
  color: var(--text-primary);
  background: var(--hf-overlay-white-4);
}

/* =============================================
   Room Groups
   ============================================= */
.rm-groups {
  position: relative;
}

.rm-group {
  margin-bottom: var(--hf-s-3xl);
}

.rm-group-title {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  margin: 0 0 var(--hf-s-md);
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-regular);
}

.rm-group-badge {
  display: inline-flex;
  align-items: center;
  padding: var(--hf-s-xxs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  letter-spacing: 0.05em;
  font-weight: var(--hf-fw-medium);
}

.rm-group-badge--gravity {
  background: rgba(var(--accent-rgb), 0.15);
  color: var(--accent-text);
}

.rm-group-badge--main-path {
  background: rgba(196, 160, 96, 0.15);
  color: #c4a060;
}

.rm-group-badge--world {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

.rm-group-badge--work {
  background: rgba(184, 160, 128, 0.15);
  color: rgb(var(--hf-ink-warm-184-160-128-rgb));
}

.rm-group-badge--system {
  background: rgba(138, 138, 138, 0.15);
  color: var(--text-muted-alt);
}

.rm-group-count {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

.rm-group-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  padding: var(--hf-s-lg) 0;
  text-align: center;
}

/* =============================================
   Room Card
   ============================================= */
.rm-room-card {
  border: 1px solid rgba(138, 138, 138, 0.08);
  border-radius: var(--hf-r-lg);
  background: var(--hf-overlay-white-1);
  backdrop-filter: blur(2px);
  margin-bottom: var(--hf-s-sm);
  overflow: hidden;
  transition: border-color var(--hf-motion-xl), box-shadow var(--hf-motion-xl);
}

.rm-room-card:hover {
  border-color: rgba(138, 138, 138, 0.16);
  box-shadow: 0 0 20px rgba(138, 138, 138, 0.02);
}

.rm-room-card--expanded {
  border-color: rgba(138, 138, 138, 0.2);
}

.rm-room-header {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-lg);
  cursor: pointer;
  user-select: none;
  transition: background var(--hf-motion-md);
}
.rm-room-header:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; border-radius: var(--hf-r-lg); }

.rm-room-header:hover {
  background: var(--hf-overlay-white-1);
}

.rm-room-icon {
  font-size: var(--hf-icon-md);
  width: 28px;
  text-align: center;
  flex-shrink: 0;
  /* W2 对比度：图标色来自用户自选房色（内联注入），深底天然达标；
     浅底须压暗以保证 ≥3:1。内联 color 无法被 CSS 覆盖 ⇒ 改走 --rm-icon-color 变量，
     浅底用 color-mix 向黑压 60%（保色相），深底沿用原值（值守恒）。 */
  color: var(--rm-icon-color);
}

.rm-room-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}

.rm-room-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rm-room-path {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  font-family: monospace;
}

.rm-room-group-tag {
  display: inline-flex;
  align-items: center;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-micro);
  letter-spacing: 0.03em;
  white-space: nowrap;
}

.rm-room-group-tag--gravity {
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
}

.rm-room-group-tag--main-path {
  background: rgba(196, 160, 96, 0.12);
  color: #c4a060;
}

.rm-room-group-tag--world {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.12);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

.rm-room-group-tag--system {
  background: rgba(138, 138, 138, 0.12);
  color: var(--text-muted-alt);
}

/* ── W2 对比度 · 浅底覆写（深底保持原值，值守恒）──
   分组标签文字在浅底卡片上压浅底仅 1.9~4.2:1，须压暗。
   用 color-mix 向黑压 40%~60%（保色相），深底不进入此分支 ⇒ 渲染不变。 */
[data-bg="light"] .rm-room-icon {
  color: color-mix(in srgb, var(--rm-icon-color) 40%, #000);
}
[data-bg="light"] .rm-room-group-tag--main-path {
  color: color-mix(in srgb, #c4a060 40%, #000);
}
[data-bg="light"] .rm-room-group-tag--world {
  color: color-mix(in srgb, rgb(var(--hf-ink-moss-138-154-122-rgb)) 40%, #000);
}
[data-bg="light"] .rm-room-group-tag--system {
  color: color-mix(in srgb, var(--text-muted-alt) 60%, #000);
}

.rm-room-color-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
  box-shadow: 0 0 6px rgba(0, 0, 0, 0.3);
}

/* ---- 排序按钮 ---- */
.rm-room-order {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  flex-shrink: 0;
}

.rm-order-btn {
  width: 22px;
  height: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(138, 138, 138, 0.12);
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-white-1);
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  line-height: 1;
  cursor: pointer;
  transition: all var(--hf-motion-md);

  min-height: 24px;
  min-width: 24px;
}

.rm-order-btn:hover {
  color: var(--accent-text);
  border-color: rgba(138, 138, 138, 0.3);
  background: rgba(138, 138, 138, 0.06);
}

.rm-order-btn:active {
  transform: scale(0.92);
}

/* ---- Toggle Switch ---- */
.rm-toggle {
  position: relative;
  display: inline-flex;
  align-items: center;
  width: 40px;
  height: 22px;
  flex-shrink: 0;
  cursor: pointer;

  min-height: 24px;
  min-width: 24px;
}

.rm-toggle input {
  position: absolute;
  opacity: 0;
  width: 0;
  height: 0;
}

.rm-toggle-slider {
  position: absolute;
  inset: 0;
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-white-7);
  transition: background var(--hf-motion-lg);
}

.rm-toggle-slider::before {
  content: '';
  position: absolute;
  top: var(--hf-s-xxs);
  left: var(--hf-s-xxs);
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--text-primary);
  transition: transform var(--hf-motion-lg), background var(--hf-motion-lg);
}

.rm-toggle input:checked + .rm-toggle-slider {
  background: var(--accent);
}

.rm-toggle input:checked + .rm-toggle-slider::before {
  transform: translateX(18px);
  background: var(--hf-white);
}

/* =============================================
   Room Detail (Expanded)
   ============================================= */
.rm-room-detail {
  padding: 0 var(--hf-s-lg) var(--hf-s-lg);
  border-top: 1px solid rgba(138, 138, 138, 0.08);
  animation: rm-detail-fade-in var(--hf-motion-md) var(--hf-ease-out);
}

@keyframes rm-detail-fade-in {
  from { opacity: 0; transform: translateY(-4px); }
  to { opacity: 1; transform: translateY(0); }
}

.rm-detail-field {
  margin-top: var(--hf-s-md);
}

.rm-detail-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
  margin-bottom: var(--hf-s-xs);
  letter-spacing: 0.03em;
}

.rm-detail-input,
.rm-detail-select {
  width: 100%;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(138, 138, 138, 0.1);
  background: var(--hf-overlay-black-9);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  color: var(--text-primary);
  outline: none;
  transition: border-color var(--hf-motion-md);
  box-sizing: border-box;
}

.rm-detail-input:focus,
.rm-detail-select:focus {
  border-color: rgba(138, 138, 138, 0.35);
}

.rm-detail-input::placeholder {
  color: var(--text-faint);
}

.rm-detail-select {
  appearance: none;
  -webkit-appearance: none;
  cursor: pointer;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath d='M2 4l4 4 4-4' stroke='%238a8a8a' stroke-width='1.5' fill='none'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 12px center;
  padding-right: var(--hf-s-3xl);
}

.rm-detail-color-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
}

.rm-detail-color-picker {
  -webkit-appearance: none;
  appearance: none;
  width: 40px;
  height: 40px;
  border: 1px solid rgba(138, 138, 138, 0.15);
  border-radius: var(--hf-r-md);
  cursor: pointer;
  background: none;
  padding: var(--hf-s-xxs);
}

.rm-detail-color-picker::-webkit-color-swatch-wrapper {
  padding: 0;
}

.rm-detail-color-picker::-webkit-color-swatch {
  border: none;
  border-radius: var(--hf-r-sm);
}

.rm-detail-color-picker::-moz-color-swatch {
  border: none;
  border-radius: var(--hf-r-sm);
}

.rm-detail-color-value {
  font-size: var(--hf-f-xs);
  font-family: monospace;
  color: var(--text-medium);
}

/* ---- 桌面快捷方式 ---- */
.rm-detail-pin-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.rm-detail-pin-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), .28);
  background: var(--hf-overlay-white-4);
  color: inherit;
  font-size: var(--hf-f-sm);
  cursor: pointer;
  transition: background calc(var(--hf-motion-sm) - 10ms) var(--hf-ease-base), border-color calc(var(--hf-motion-sm) - 10ms) var(--hf-ease-base);
}
.rm-detail-pin-btn:hover {
  background: var(--hf-overlay-white-8);
  border-color: var(--accent);
}
.rm-detail-pin-btn.is-on {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.16);
}
.rm-detail-pin-msg {
  font-size: var(--hf-f-xs);
  color: #d8a0a0;
  opacity: 0.85;
}

/* ---- 房间锁（INCR-469） ---- */
.rm-room-lock {
  font-size: var(--hf-f-xs);
  line-height: 1;
  flex-shrink: 0;
  opacity: 0.65;
}

.rm-room-lock--locked {
  opacity: 1;
  filter: drop-shadow(0 0 5px rgba(196, 122, 106, 0.5));
}

.rm-lock-desc {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  margin: 0 0 var(--hf-s-sm);
  line-height: 1.5;
}

.rm-lock-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
}

.rm-lock-row .rm-detail-input {
  flex: 1;
  min-width: 0;
  width: auto;
}

.rm-lock-hintinput {
  margin-top: var(--hf-s-sm);
}

.rm-lock-status {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-xs);
}

.rm-lock-state {
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}

.rm-lock-btn {
  flex-shrink: 0;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: background var(--hf-motion-md), border-color var(--hf-motion-md), opacity var(--hf-motion-md);
}

.rm-lock-btn:hover:not(:disabled) {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18);
}

.rm-lock-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.rm-lock-btn--mini {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}

.rm-lock-btn--danger {
  border-color: rgba(var(--danger-rgb), .3);
  background: rgba(var(--danger-rgb), .08);
  color: var(--danger);
}

.rm-lock-btn--danger:hover:not(:disabled) {
  background: rgba(var(--danger-rgb), .16);
}

.rm-lock-msg {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

.rm-lock-msg--err {
  color: #c47a6a;
}

.rm-reset-btn {
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), .2);
  background: rgba(var(--accent-rgb), .08);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: background var(--hf-motion-lg), border-color var(--hf-motion-lg), transform var(--hf-motion-md);
}

.rm-reset-btn:hover {
  background: rgba(var(--accent-rgb), .15);
  border-color: rgba(var(--accent-rgb), .35);
  transform: translateY(-1px);
}

/* =============================================
   Empty State
   ============================================= */
.rm-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-6xl) var(--hf-s-2xl);
  text-align: center;
}

.rm-empty-icon {
  font-size: var(--hf-f-6xl);
  opacity: 0.3;
}

.rm-empty-text {
  font-size: var(--hf-f-base);
  color: var(--text-secondary);
  margin: 0;
}

/* =============================================
   Animations
   ============================================= */
.rm-group {
  animation: rm-section-fade-in calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-out) both;
}

.rm-group:nth-child(2) { animation-delay: calc(var(--hf-motion-xs) - 50ms); }
.rm-group:nth-child(3) { animation-delay: var(--hf-motion-xs); }
.rm-group:nth-child(4) { animation-delay: var(--hf-motion-sm); }
.rm-group:nth-child(5) { animation-delay: var(--hf-motion-md); }

@keyframes rm-section-fade-in {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}

/* =============================================
   Responsive
   ============================================= */
@media (max-width: 480px) {
  .rm-overview {
    gap: var(--hf-s-sm);
  }

  .rm-overview-card {
    padding: var(--hf-s-md) var(--hf-s-sm);
  }

  .rm-overview-value {
    font-size: var(--hf-f-2xl);
  }

  .rm-room-header {
    padding: var(--hf-s-md) var(--hf-s-md);
    gap: var(--hf-s-sm);
  }

  .rm-room-detail {
    padding: 0 var(--hf-s-md) var(--hf-s-md);
  }
}
</style>
