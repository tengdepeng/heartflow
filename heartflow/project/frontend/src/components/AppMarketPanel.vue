<template>
  <section class="amp" aria-label="应用市场">
    <div class="hf-panel-head amp-head">
      <span class="hf-panel-title amp-title">🛒 应用市场</span>
      <span class="hf-panel-sub amp-sub">浏览 · 安装 · 收藏 · 历史</span>
    </div>

    <div class="amp-tabs">
      <button
        v-for="t in tabs"
        :key="t.key"
        class="amp-tab"
        :class="{ on: tab === t.key }"
        @click="tab = t.key"
      >
        {{ t.label }}
      </button>
    </div>

    <!-- 市场 -->
    <template v-if="tab === 'market'">
      <div v-if="stats" class="amp-stats">
        <div class="amp-stat">
          <span class="amp-stat-value">{{ stats.totalItems }}</span>
          <span class="amp-stat-label">条目</span>
        </div>
        <div class="amp-stat">
          <span class="amp-stat-value">{{ stats.installedCount }}</span>
          <span class="amp-stat-label">已安装</span>
        </div>
        <div class="amp-stat">
          <span class="amp-stat-value">{{ stats.recentlyUpdated }}</span>
          <span class="amp-stat-label">近30天更新</span>
        </div>
      </div>

      <div class="amp-filters">
        <div class="amp-type-chips">
          <button
            v-for="t in typeChips"
            :key="t.key"
            class="amp-chip"
            :class="{ on: currentType === t.key }"
            @click="currentType = t.key"
          >
            {{ t.label }}
          </button>
        </div>
        <input v-model="searchQuery" class="amp-search" placeholder="搜索应用…" />
        <select v-model="sortBy" class="amp-sort">
          <option value="newest">最新</option>
        </select>
        <label class="amp-check"><input type="checkbox" v-model="freeOnly" /> 仅免费</label>
        <label class="amp-check"><input type="checkbox" v-model="installedOnly" /> 仅已安装</label>
      </div>

      <div v-if="filteredItems.length" class="amp-list">
        <div v-for="item in filteredItems" :key="item.id" class="amp-item">
          <div class="amp-item-head">
            <span class="amp-item-icon">{{ item.icon }}</span>
            <div class="amp-item-info">
              <span class="amp-item-name">{{ item.name }}</span>
              <span class="amp-item-meta">{{ item.author }} · v{{ item.version }} · {{ typeLabel(item.type) }}</span>
            </div>
          </div>
          <p class="amp-item-desc">{{ item.description }}</p>
          <div class="amp-item-tags">
            <span v-for="tag in item.tags" :key="tag" class="amp-tag">{{ tag }}</span>
          </div>
          <div class="amp-item-actions">
            <span class="amp-item-installs">{{ item.installCount }} 次安装</span>
            <button class="hf-btn hf-btn--sm" @click="handleToggleFav(item.id)">
              {{ isFav(item.id) ? '★ 已收藏' : '☆ 收藏' }}
            </button>
            <button v-if="isInstalled(item.id)" class="hf-btn hf-btn--sm" @click="handleUninstall(item.id)">卸载</button>
            <button v-else class="hf-btn hf-btn--primary" @click="handleInstall(item.id)">安装</button>
          </div>
        </div>
      </div>
      <p v-else class="amp-empty">
        没有匹配的应用。
        <button v-if="searchQuery.trim()" class="hf-btn hf-btn--sm amp-empty-clear" @click="searchQuery = ''">清除搜索</button>
        <span v-else>试试更换类型或筛选条件。</span>
      </p>
    </template>

    <!-- 已安装 -->
    <template v-else-if="tab === 'installed'">
      <div v-if="installedItems.length" class="amp-list">
        <div v-for="item in installedItems" :key="item.id" class="amp-item">
          <div class="amp-item-head">
            <span class="amp-item-icon">{{ item.icon }}</span>
            <div class="amp-item-info">
              <span class="amp-item-name">{{ item.name }}</span>
              <span class="amp-item-meta">{{ item.author }} · v{{ item.version }} · {{ typeLabel(item.type) }}</span>
            </div>
          </div>
          <p class="amp-item-desc">{{ item.description }}</p>
          <div class="amp-item-actions">
            <span class="amp-item-installs">{{ item.installCount }} 次安装</span>
            <button class="hf-btn hf-btn--sm" @click="handleUpdate(item.id)">更新</button>
            <button class="hf-btn hf-btn--sm" @click="handleUninstall(item.id)">卸载</button>
          </div>
        </div>
      </div>
      <p v-else class="amp-empty">尚未安装任何应用。</p>
    </template>

    <!-- 收藏 -->
    <template v-else-if="tab === 'favorites'">
      <div v-if="favoriteItems.length" class="amp-list">
        <div v-for="item in favoriteItems" :key="item.id" class="amp-item">
          <div class="amp-item-head">
            <span class="amp-item-icon">{{ item.icon }}</span>
            <div class="amp-item-info">
              <span class="amp-item-name">{{ item.name }}</span>
              <span class="amp-item-meta">{{ item.author }} · v{{ item.version }} · {{ typeLabel(item.type) }}</span>
            </div>
          </div>
          <p class="amp-item-desc">{{ item.description }}</p>
          <div class="amp-item-actions">
            <span class="amp-item-installs">{{ item.installCount }} 次安装</span>
            <button class="hf-btn hf-btn--sm" @click="handleToggleFav(item.id)">取消收藏</button>
            <button v-if="!isInstalled(item.id)" class="hf-btn hf-btn--primary" @click="handleInstall(item.id)">安装</button>
          </div>
        </div>
      </div>
      <p v-else class="amp-empty">还没有收藏。去市场逛逛吧。</p>
    </template>

    <!-- 历史 -->
    <template v-else>
      <div v-if="history.length" class="amp-history">
        <div v-for="rec in history" :key="rec.id" class="amp-history-item">
          <span class="amp-history-action" :class="`act-${rec.action}`">{{ actionLabel(rec.action) }}</span>
          <span class="amp-history-name">{{ itemName(rec.itemId) }}</span>
          <span class="amp-history-version">v{{ rec.version }}</span>
          <span class="amp-history-time">{{ formatTime(rec.timestamp) }}</span>
        </div>
      </div>
      <p v-else class="amp-empty">暂无安装历史。</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useAppMarket } from '../modules/space/app-market'
import type { MarketItemType } from '../modules/space/app-market'

const {
  filteredItems,
  marketStats,
  installedItems,
  favoriteItems,
  installedIds,
  setFilter,
  installItem,
  uninstallItem,
  updateItem,
  toggleFavorite,
  isFavorite,
  getItem,
  getInstallHistory,
} = useAppMarket()

const tab = ref<'market' | 'installed' | 'favorites' | 'history'>('market')
const tabs = [
  { key: 'market', label: '市场' },
  { key: 'installed', label: '已安装' },
  { key: 'favorites', label: '收藏' },
  { key: 'history', label: '历史' },
] as const

const stats = computed(() => marketStats.value)
const history = computed(() => getInstallHistory())

// ---- 筛选状态（本地 UI 态 → 引擎 setFilter 同步） ----
const currentType = ref<MarketItemType | 'all'>('all')
const searchQuery = ref('')
const sortBy = ref<'newest'>('newest')
const freeOnly = ref(false)
const installedOnly = ref(false)

watch(
  [currentType, searchQuery, sortBy, freeOnly, installedOnly],
  () => {
    setFilter({
      type: currentType.value,
      query: searchQuery.value,
      sortBy: sortBy.value,
      freeOnly: freeOnly.value,
      installedOnly: installedOnly.value,
    })
  },
  { immediate: true },
)

const typeChips = [
  { key: 'all', label: '全部' },
  { key: 'template', label: '模板' },
  { key: 'theme', label: '主题' },
  { key: 'component', label: '组件' },
  { key: 'plugin', label: '插件' },
  { key: 'layout', label: '布局' },
  { key: 'scene', label: '场景' },
] as const

const TYPE_LABELS: Record<string, string> = {
  template: '模板',
  theme: '主题',
  component: '组件',
  plugin: '插件',
  layout: '布局',
  scene: '场景',
}

function typeLabel(type: string): string {
  return TYPE_LABELS[type] ?? type
}

const ACTION_LABELS: Record<string, string> = {
  install: '安装',
  uninstall: '卸载',
  update: '更新',
}

function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action
}

function isInstalled(id: string): boolean {
  return installedIds.value.has(id)
}

function isFav(id: string): boolean {
  return isFavorite(id)
}

function handleToggleFav(id: string): void {
  toggleFavorite(id)
}

function handleInstall(id: string): void {
  installItem(id)
}

function handleUninstall(id: string): void {
  uninstallItem(id)
}

function handleUpdate(id: string): void {
  updateItem(id)
}

function itemName(id: string): string {
  return getItem(id)?.name ?? id
}

function formatTime(ts: string): string {
  return ts.slice(0, 16).replace('T', ' ')
}
</script>

<style scoped>
.amp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-6));
  border-radius: var(--hf-r-md);
  background: var(--bg-panel, #1a1612);
}
.amp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}
.amp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.amp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.amp-tabs {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.amp-tab {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-6));
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.amp-tab.on {
  border-color: var(--warning);
  color: var(--warning);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
}
.amp-stats {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.amp-stat {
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
.amp-stat-value {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: var(--warning);
}
.amp-stat-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.amp-filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  align-items: center;
}
.amp-type-chips {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.amp-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: 1px solid var(--border-color, var(--hf-overlay-white-6));
  border-radius: var(--hf-r-md);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}
.amp-chip.on {
  border-color: var(--warning);
  color: var(--warning);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
}
.amp-search {
  flex: 1;
  min-width: 140px;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
}
.amp-sort {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
}
.amp-check {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  cursor: pointer;
}
.amp-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.amp-item {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--border-color, var(--hf-overlay-white-4));
}
.amp-item-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.amp-item-icon {
  font-size: var(--hf-icon-md);
  flex-shrink: 0;
}
.amp-item-info {
  flex: 1;
  min-width: 0;
}
.amp-item-name {
  display: block;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
}
.amp-item-meta {
  display: block;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin-top: var(--hf-s-xxs);
}
.amp-item-desc {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  line-height: 1.5;
  margin: var(--hf-s-sm) 0;
}
.amp-item-tags {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
  margin-bottom: var(--hf-s-sm);
}
.amp-tag {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
  color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.85);
}
[data-bg="light"] .amp-tag {
  color: rgb(var(--hf-ink-warm-122-89-22-rgb));
}
[data-bg="light"] .amp-btn--primary {
  color: rgb(var(--hf-ink-warm-122-89-22-rgb));
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.1);
}
[data-bg="light"] .amp-btn--small:hover {
  color: rgb(var(--hf-ink-warm-122-89-22-rgb));
}
.amp-item-actions {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.amp-item-installs {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin-right: auto;
}
.amp-btn--small {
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
.amp-btn--small:hover {
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.4);
  color: var(--warning);
}
.amp-btn--primary {
  border-color: var(--warning);
  color: var(--warning);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
}
.amp-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  padding: var(--hf-s-lg) 0;
  text-align: center;
}
.amp-empty-clear {
  margin-left: var(--hf-s-sm);
}
.amp-history {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.amp-history-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
  font-size: var(--hf-f-xs);
}
.amp-history-action {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-micro);
  flex-shrink: 0;
}
.act-install {
  background: rgba(var(--success-rgb), 0.12);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.act-uninstall {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.12);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.act-update {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12);
  color: var(--warning);
}
.amp-history-name {
  flex: 1;
  color: var(--text-primary);
}
.amp-history-version {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.amp-history-time {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  flex-shrink: 0;
}
</style>
