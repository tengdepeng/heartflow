<template>
  <section class="ncp" aria-label="通知中心">
    <div class="hf-panel-head ncp-head">
      <span class="hf-panel-title ncp-title">🔔 通知中心</span>
      <span class="hf-panel-sub ncp-sub">收件箱 · 规则 · 偏好 · 统计</span>
    </div>

    <div class="ncp-tabs">
      <button
        v-for="t in tabs"
        :key="t.key"
        class="ncp-tab"
        :class="{ on: tab === t.key }"
        @click="tab = t.key"
      >
        {{ t.label }}
      </button>
    </div>

    <!-- 收件箱 -->
    <template v-if="tab === 'inbox'">
      <div v-if="unreadNotifications.length" class="ncp-list">
        <div v-for="n in unreadNotifications" :key="n.id" class="ncp-item">
          <div class="ncp-item-head">
            <span class="ncp-item-icon">{{ n.icon }}</span>
            <div class="ncp-item-info">
              <span class="ncp-item-title">{{ n.title }}</span>
              <span class="ncp-item-meta">{{ typeLabel(n.type) }} · {{ formatTime(n.createdAt) }}</span>
            </div>
            <span class="ncp-item-priority" :class="`prio-${n.priority}`">{{ priorityLabel(n.priority) }}</span>
          </div>
          <p class="ncp-item-msg">{{ n.message }}</p>
          <div class="ncp-item-actions">
            <button class="hf-btn hf-btn--sm" @click="handleRead(n.id)">标为已读</button>
            <button class="hf-btn hf-btn--sm" @click="handleDismiss(n.id)">关闭</button>
          </div>
        </div>
      </div>
      <p v-else class="ncp-empty">收件箱空空如也。</p>
      <div v-if="unreadCount > 0" class="ncp-actions">
        <button class="hf-btn" @click="handleMarkAllRead">全部标为已读</button>
      </div>
    </template>

    <!-- 规则 -->
    <template v-else-if="tab === 'rules'">
      <div v-if="rules.length" class="ncp-list">
        <div v-for="r in rules" :key="r.id" class="ncp-rule">
          <div class="ncp-rule-head">
            <span class="ncp-rule-icon">{{ r.template.icon }}</span>
            <div class="ncp-rule-info">
              <span class="ncp-rule-name">{{ r.name }}</span>
              <span class="ncp-rule-meta">{{ typeLabel(r.type) }} · {{ r.condition }}</span>
            </div>
            <button class="ncp-toggle" :class="{ on: r.enabled }" @click="handleToggleRule(r.id)">
              {{ r.enabled ? '启用' : '停用' }}
            </button>
          </div>
        </div>
      </div>
      <p v-else class="ncp-empty">暂无通知规则。</p>
    </template>

    <!-- 偏好 -->
    <template v-else-if="tab === 'prefs'">
      <div class="ncp-prefs">
        <label class="ncp-pref-row">
          <span>启用通知</span>
          <input type="checkbox" :checked="preferences.enabled" @change="handleToggleEnabled" />
        </label>
        <label class="ncp-pref-row">
          <span>免打扰开始</span>
          <input type="time" :value="preferences.quietStart" @change="handleQuietStart" />
        </label>
        <label class="ncp-pref-row">
          <span>免打扰结束</span>
          <input type="time" :value="preferences.quietEnd" @change="handleQuietEnd" />
        </label>
        <label class="ncp-pref-row">
          <span>最大通知数</span>
          <input type="number" :value="preferences.maxNotifications" min="10" max="500" @change="handleMaxNotifications" />
        </label>
        <p v-if="inQuiet" class="ncp-quiet-note">当前处于免打扰时段</p>
      </div>
    </template>

    <!-- 统计 -->
    <template v-else>
      <div v-if="stats" class="ncp-stats">
        <div class="ncp-stat">
          <span class="ncp-stat-value">{{ stats.totalSent }}</span>
          <span class="ncp-stat-label">已发送</span>
        </div>
        <div class="ncp-stat">
          <span class="ncp-stat-value">{{ stats.totalRead }}</span>
          <span class="ncp-stat-label">已读</span>
        </div>
        <div class="ncp-stat">
          <span class="ncp-stat-value">{{ stats.readRate }}%</span>
          <span class="ncp-stat-label">已读率</span>
        </div>
      </div>
      <div v-if="typeRows.length" class="ncp-block">
        <span class="ncp-block-label">按类型分布</span>
        <div v-for="row in typeRows" :key="row.key" class="ncp-row">
          <span class="ncp-row-label">{{ row.label }}</span>
          <div class="ncp-row-bar">
            <div class="ncp-row-fill" :style="{ width: rowPct(row.count), background: row.color }"></div>
          </div>
          <span class="ncp-row-count">{{ row.count }}</span>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  useNotificationEngine,
  NOTIFICATION_TYPE_META,
  NOTIFICATION_PRIORITY_META,
} from '../modules/touchpoints/notification-engine'
import type { NotificationType } from '../modules/touchpoints/notification-engine'

const {
  rules,
  preferences,
  unreadNotifications,
  unreadCount,
  stats,
  markAsRead,
  markAllAsRead,
  dismiss,
  toggleRule,
  updatePreferences,
  isInQuietHours,
} = useNotificationEngine()

const tab = ref<'inbox' | 'rules' | 'prefs' | 'stats'>('inbox')
const tabs = [
  { key: 'inbox', label: '收件箱' },
  { key: 'rules', label: '规则' },
  { key: 'prefs', label: '偏好' },
  { key: 'stats', label: '统计' },
] as const

const inQuiet = computed(() => isInQuietHours())

function typeLabel(type: string): string {
  return NOTIFICATION_TYPE_META[type as NotificationType]?.label ?? type
}

function priorityLabel(priority: string): string {
  return NOTIFICATION_PRIORITY_META[priority as keyof typeof NOTIFICATION_PRIORITY_META]?.label ?? priority
}

const typeRows = computed(() => {
  const s = stats.value
  if (!s) return []
  return (Object.keys(NOTIFICATION_TYPE_META) as NotificationType[])
    .map(key => ({
      key,
      label: NOTIFICATION_TYPE_META[key].label,
      color: NOTIFICATION_TYPE_META[key].color,
      count: s.byType[key] ?? 0,
    }))
    .filter(r => r.count > 0)
})

function rowPct(count: number): string {
  const total = stats.value?.totalSent ?? 0
  if (total === 0) return '0%'
  return `${Math.round((count / total) * 100)}%`
}

function formatTime(ts: string): string {
  return ts.slice(0, 16).replace('T', ' ')
}

function handleRead(id: string): void {
  markAsRead(id)
}

function handleDismiss(id: string): void {
  dismiss(id)
}

function handleMarkAllRead(): void {
  markAllAsRead()
}

function handleToggleRule(id: string): void {
  toggleRule(id)
}

function handleToggleEnabled(e: Event): void {
  updatePreferences({ enabled: (e.target as HTMLInputElement).checked })
}

function handleQuietStart(e: Event): void {
  updatePreferences({ quietStart: (e.target as HTMLInputElement).value })
}

function handleQuietEnd(e: Event): void {
  updatePreferences({ quietEnd: (e.target as HTMLInputElement).value })
}

function handleMaxNotifications(e: Event): void {
  const v = Number((e.target as HTMLInputElement).value)
  if (!Number.isNaN(v) && v > 0) updatePreferences({ maxNotifications: v })
}
</script>

<style scoped>
.ncp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-6));
  border-radius: var(--hf-r-md);
  background: var(--bg-panel, #1a1612);
}
.ncp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}
.ncp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.ncp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.ncp-tabs {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.ncp-tab {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-6));
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.ncp-tab.on {
  border-color: var(--warning);
  color: var(--warning);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
}
.ncp-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.ncp-item,
.ncp-rule {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--border-color, var(--hf-overlay-white-4));
}
.ncp-item-head,
.ncp-rule-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.ncp-item-icon,
.ncp-rule-icon {
  font-size: var(--hf-icon-md);
  flex-shrink: 0;
}
.ncp-item-info,
.ncp-rule-info {
  flex: 1;
  min-width: 0;
}
.ncp-item-title,
.ncp-rule-name {
  display: block;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
}
.ncp-item-meta,
.ncp-rule-meta {
  display: block;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin-top: var(--hf-s-xxs);
}
.ncp-item-priority {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  flex-shrink: 0;
}
.prio-urgent {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.14);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.prio-normal {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12);
  color: var(--warning);
}
.prio-low {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.14);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.ncp-item-msg {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  line-height: 1.5;
  margin: var(--hf-s-sm) 0;
}
.ncp-item-actions {
  display: flex;
  gap: var(--hf-s-sm);
}
.ncp-btn--small {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-8));
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}
.ncp-btn--small:hover {
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.4);
  color: var(--warning);
}
.ncp-actions {
  display: flex;
  justify-content: flex-end;
}
.ncp-btn {
  padding: var(--hf-s-xs) var(--hf-s-lg);
  border: 1px solid var(--warning);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
  color: var(--warning);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.ncp-toggle {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: 1px solid var(--border-color, var(--hf-overlay-white-8));
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  flex-shrink: 0;
}
.ncp-toggle.on {
  border-color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
}
.ncp-prefs {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.ncp-pref-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--border-color, var(--hf-overlay-white-4));
  font-size: var(--hf-f-sm);
  color: var(--text-primary);
  cursor: pointer;
}
.ncp-pref-row input[type='checkbox'] {
  accent-color: var(--warning);
  width: 16px;
  height: 16px;
}
.ncp-pref-row input[type='time'],
.ncp-pref-row input[type='number'] {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
}
.ncp-quiet-note {
  font-size: var(--hf-f-xs);
  color: var(--warning);
  text-align: center;
}
.ncp-stats {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.ncp-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.05);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12);
  min-width: 72px;
}
.ncp-stat-value {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: var(--warning);
}
.ncp-stat-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.ncp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.ncp-block-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.ncp-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.ncp-row-label {
  width: 40px;
  color: var(--text-primary);
  flex-shrink: 0;
}
.ncp-row-bar {
  flex: 1;
  height: 8px;
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-white-3);
  overflow: hidden;
}
.ncp-row-fill {
  height: 100%;
  border-radius: var(--hf-r-xs);
}
.ncp-row-count {
  width: 28px;
  text-align: right;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  flex-shrink: 0;
}
.ncp-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  padding: var(--hf-s-lg) 0;
  text-align: center;
}
</style>
