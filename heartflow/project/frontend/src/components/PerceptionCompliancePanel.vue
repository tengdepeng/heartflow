<template>
  <section class="pcm-panel" aria-label="感知采集合规">
    <header class="hf-panel-head pcm-head">
      <span class="hf-panel-title pcm-title">👁 感知采集合规</span>
      <span class="hf-panel-status pcm-badge" :class="badgeCls">{{ badge.text }}</span>
    </header>

    <!-- 宪法约束 -->
    <div class="pcm-block">
      <h3 class="pcm-block-title">宪法约束</h3>
      <ul class="pcm-rules">
        <li v-for="(rule, i) in RULES" :key="i" class="pcm-rule">
          <span class="pcm-rule-mark">✦</span>
          <span class="pcm-rule-text">{{ rule }}</span>
        </li>
      </ul>
    </div>

    <!-- 可配置采集项 -->
    <div class="pcm-block">
      <div class="pcm-block-head">
        <h3 class="pcm-block-title">可配置采集项</h3>
        <span class="pcm-stat">已授权 {{ grantedCount }}/{{ PERCEPTION_ITEMS.length }}</span>
      </div>
      <div class="pcm-items">
        <div
          v-for="item in PERCEPTION_ITEMS"
          :key="item.key"
          class="pcm-item"
          :class="{ 'is-on': state[item.key] }"
        >
          <span class="pcm-item-icon">{{ item.icon }}</span>
          <div class="pcm-item-info">
            <span class="pcm-item-name">{{ item.label }}</span>
            <span class="pcm-item-desc">{{ item.desc }}</span>
          </div>
          <button
            class="pcm-switch"
            :class="{ 'is-on': state[item.key] }"
            type="button"
            :aria-label="`${item.label}开关`"
            @click="toggle(item.key)"
          >
            <span class="pcm-switch-knob"></span>
          </button>
        </div>
      </div>
    </div>

    <!-- 恒开项（系统基础依赖） -->
    <div class="pcm-block">
      <h3 class="pcm-block-title">恒开采集项</h3>
      <p class="pcm-hint">以下为系统基础功能依赖，不可关闭。</p>
      <div class="pcm-alwayson">
        <span v-for="item in ALWAYS_ON_ITEMS" :key="item" class="pcm-alwayson-chip">
          {{ alwaysOnLabel(item) }}
        </span>
      </div>
    </div>

    <!-- 操作区 -->
    <div class="pcm-actions">
      <button class="hf-btn" type="button" @click="doReset">恢复默认（全部关闭）</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue'
import {
  USER_CONFIGURABLE_ITEMS,
  ALWAYS_ON_ITEMS,
  isPerceptionAllowed,
  setPerceptionAllowed,
  getAllPerceptionPermissions,
  resetPerceptionPermissions,
} from '../modules/perception/compliance'
import type { ConfigurablePerceptionItem } from '../modules/perception/compliance'

const RULES = [
  '第1条·本地私有：所有采集数据仅存本地，不经过任何外部服务。',
  '第2条·超级自定义：你可关闭任意采集项。',
  '第52条·沉默的默认：新增采集项默认关闭，需主动开启。',
]

interface PerceptionItemMeta {
  key: ConfigurablePerceptionItem
  label: string
  icon: string
  desc: string
}

const PERCEPTION_ITEMS: PerceptionItemMeta[] = [
  { key: 'battery', label: '电池电量', icon: '🔋', desc: '识别低电量场景，调整后台行为' },
  { key: 'ambientLight', label: '环境光线', icon: '💡', desc: '感知明暗，适配暗色氛围' },
  { key: 'screenAwake', label: '屏幕唤醒', icon: '🖥️', desc: '记录设备活跃与专注状态' },
  { key: 'activeWindow', label: '当前窗口', icon: '🪟', desc: '识别当前聚焦的应用，估算专注' },
  { key: 'healthData', label: '健康数据', icon: '❤️', desc: '仅存脱敏趋势摘要，不存原始数值' },
  { key: 'attention', label: '本地注意力', icon: '🧭', desc: '本地估算应用内注意力与数字健康' },
]

const ALWAYS_ON_LABELS: Record<string, string> = {
  timeOfDay: '时段',
  isDark: '暗色',
  isOnline: '在线状态',
  deviceIdle: '设备空闲',
}

const state = reactive<Record<ConfigurablePerceptionItem, boolean>>(
  getAllPerceptionPermissions(),
)

function refresh(): void {
  for (const item of USER_CONFIGURABLE_ITEMS) {
    state[item] = isPerceptionAllowed(item)
  }
}

function toggle(item: ConfigurablePerceptionItem): void {
  const next = !state[item]
  setPerceptionAllowed(item, next)
  state[item] = next
}

function doReset(): void {
  resetPerceptionPermissions()
  refresh()
}

const grantedCount = computed(() =>
  PERCEPTION_ITEMS.filter((i) => state[i.key]).length,
)

const badge = computed(() => {
  const count = grantedCount.value
  if (count === 0) return { text: '未授权·最私密', cls: 'pcm-badge--off' }
  if (count <= 2) return { text: '精简授权', cls: 'pcm-badge--mild' }
  return { text: '宽泛授权', cls: 'pcm-badge--wide' }
})

const badgeCls = computed(() => badge.value.cls)

function alwaysOnLabel(item: string): string {
  return ALWAYS_ON_LABELS[item] || item
}
</script>

<style scoped>
.pcm-panel {
  background: var(--bg-card, rgba(22, 19, 16, 0.72));
  border: 1px solid var(--border-light, rgba(var(--accent-rgb), 0.08));
  border-radius: var(--radius-lg, 16px);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  margin-bottom: var(--hf-s-lg);
  box-shadow: var(--shadow, 0 4px 24px rgba(0, 0, 0, 0.4));
}

.pcm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-md);
}

.pcm-title {
  font-family: var(--font-serif, Georgia, 'Songti SC', serif);
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}

.pcm-badge {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid transparent;
  white-space: nowrap;
}

.pcm-badge--off {
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.12);
}

.pcm-badge--mild {
  color: var(--warning);
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.35);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12);
}

.pcm-badge--wide {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.35);
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.12);
}

.pcm-block {
  margin-top: var(--hf-s-md);
  padding-top: var(--hf-s-md);
  border-top: 1px solid var(--border-light, rgba(var(--accent-rgb), 0.08));
}

.pcm-block-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin-bottom: var(--hf-s-sm);
}

.pcm-block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-sm);
}

.pcm-block-head .pcm-block-title {
  margin-bottom: 0;
}

.pcm-stat {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

.pcm-hint {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  margin-bottom: var(--hf-s-sm);
}

/* 宪法约束 */
.pcm-rules {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.pcm-rule {
  display: flex;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

.pcm-rule-mark {
  color: var(--warning);
  flex-shrink: 0;
}
[data-bg="light"] .pcm-badge { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); } /* 浅底 2.6→7.92 */
[data-bg="light"] .pcm-rule-mark { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); } /* 金字形 1.64→5.76 保色相 */
[data-bg="light"] .pcm-btn { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); } /* 浅底 1.53→5.76 保金语义 */

/* 可配置采集项 */
.pcm-items {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.pcm-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(154, 143, 128, 0.06);
}

.pcm-item.is-on {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
}

.pcm-item-icon {
  font-size: var(--hf-icon-sm);
  flex-shrink: 0;
}

.pcm-item-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}

.pcm-item-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}

.pcm-item-desc {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

/* 开关 */
.pcm-switch {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  flex-shrink: 0;
  width: 36px;
  height: 20px;
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(154, 143, 128, 0.3);
  background: rgba(154, 143, 128, 0.12);
  cursor: pointer;
  position: relative;
  transition: background var(--hf-motion-md);
  padding: 0;

  min-height: 24px;
  min-width: 24px;
}

.pcm-switch.is-on {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.45);
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.5);
}

.pcm-switch-knob {
  position: absolute;
  top: var(--hf-s-xxs);
  left: var(--hf-s-xxs);
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #9a8f80;
  transition: transform var(--hf-motion-md), background var(--hf-motion-md);
}

.pcm-switch.is-on .pcm-switch-knob {
  transform: translateX(16px);
  background: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

/* 恒开项 */
.pcm-alwayson {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
}

.pcm-alwayson-chip {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(154, 143, 128, 0.25);
  background: rgba(154, 143, 128, 0.08);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

/* 操作区 */
.pcm-actions {
  margin-top: var(--hf-s-md);
  display: flex;
  justify-content: flex-end;
}

.pcm-btn {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.4);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.14);
  color: var(--warning);
  cursor: pointer;
  transition: opacity var(--hf-motion-md);
}

.pcm-btn:hover {
  opacity: 0.85;
}
</style>