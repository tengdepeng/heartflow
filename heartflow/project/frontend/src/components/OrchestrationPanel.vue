<template>
  <section class="ocp" aria-label="触角编排">
    <div class="hf-panel-head ocp-head">
      <span class="hf-panel-title ocp-title">🎛 触角编排</span>
      <span class="hf-panel-sub ocp-sub">场景 · 联动 · 布局 · 统计</span>
    </div>

    <div class="ocp-tabs">
      <button
        v-for="t in tabs"
        :key="t.key"
        class="ocp-tab"
        :class="{ on: tab === t.key }"
        @click="tab = t.key"
      >
        {{ t.label }}
      </button>
    </div>

    <!-- 场景 -->
    <template v-if="tab === 'scene'">
      <div class="ocp-scene-card">
        <div class="ocp-scene-head">
          <span class="ocp-scene-type">{{ sceneLabel(currentScene.type) }}</span>
          <span class="ocp-scene-name">{{ currentScene.name }}</span>
          <button class="hf-btn hf-btn--sm" @click="handleDetect">检测场景</button>
        </div>
        <div class="ocp-scene-meta">
          <span>时段 {{ timeLabel(currentScene.timeOfDay) }}</span>
          <span>{{ currentScene.isFocusing ? '专注中' : '非专注' }}</span>
          <span>{{ currentScene.isResting ? '休息中' : '非休息' }}</span>
          <span v-if="currentScene.isDark !== undefined">{{ currentScene.isDark ? '暗色' : '亮色' }}</span>
          <span v-if="currentScene.isOnline !== undefined">{{ currentScene.isOnline ? '在线' : '离线' }}</span>
          <span v-if="currentScene.batteryLevel !== undefined && currentScene.batteryLevel !== null">
            电量 {{ Math.round(currentScene.batteryLevel * 100) }}%
          </span>
          <span v-if="currentScene.isLowPower">低电量</span>
        </div>
      </div>

      <p class="hf-panel-sub ocp-subtitle">场景预设</p>
      <div class="ocp-list">
        <div v-for="p in scenePresets" :key="p.id" class="ocp-preset">
          <div class="ocp-preset-head">
            <span class="ocp-preset-name">{{ p.name }}</span>
            <span class="ocp-preset-type">{{ sceneLabel(p.type) }}</span>
            <span v-if="p.type === currentScene.type" class="ocp-current">当前</span>
          </div>
          <p class="ocp-preset-desc">{{ p.description }}</p>
          <div class="ocp-preset-meta">
            <span>显示 {{ p.widgetConfig.visibleTypes.length }} 种</span>
            <span>隐藏 {{ p.widgetConfig.hiddenTypes.length }} 种</span>
          </div>
          <div class="ocp-preset-actions">
            <button class="hf-btn hf-btn--sm" @click="handleApplyPreset(p.type)">应用预设</button>
          </div>
        </div>
      </div>
    </template>

    <!-- 联动 -->
    <template v-else-if="tab === 'linkage'">
      <div class="ocp-actions">
        <button class="hf-btn" @click="handleResetRules">重置预设规则</button>
      </div>
      <div v-if="linkageRules.length" class="ocp-list">
        <div v-for="r in linkageRules" :key="r.id" class="ocp-rule">
          <div class="ocp-rule-head">
            <span class="ocp-rule-name">{{ r.name }}</span>
            <span class="ocp-rule-source">{{ sourceLabel(r.sourceType) }}</span>
            <span class="ocp-rule-trigger">{{ triggerLabel(r.trigger.type) }}</span>
            <label class="ocp-toggle">
              <input type="checkbox" :checked="r.enabled" @change="handleToggleRule(r.id)" />
              <span class="ocp-toggle-track"><span class="ocp-toggle-thumb" /></span>
            </label>
          </div>
          <div class="ocp-rule-meta">
            <span>{{ r.targets.length }} 个目标动作</span>
            <span>优先级 {{ r.priority }}</span>
            <span v-if="r.lastTriggeredAt">上次 {{ formatTime(r.lastTriggeredAt) }}</span>
            <span v-else>未触发</span>
          </div>
          <div class="ocp-rule-actions">
            <button class="hf-btn hf-btn--sm" @click="handleTriggerRule(r.id)">手动触发</button>
          </div>
        </div>
      </div>
      <p v-else class="ocp-empty">暂无联动规则。</p>
    </template>

    <!-- 布局 -->
    <template v-else-if="tab === 'layout'">
      <div class="ocp-size-row">
        <input v-model.number="screenWidth" type="number" class="ocp-input" placeholder="宽度 px" />
        <input v-model.number="screenHeight" type="number" class="ocp-input" placeholder="高度 px" />
        <button class="hf-btn" @click="handleUpdateSize">更新屏幕尺寸</button>
      </div>
      <div v-if="adaptiveLayouts.length" class="ocp-list">
        <div
          v-for="l in adaptiveLayouts"
          :key="l.id"
          class="ocp-layout"
          :class="{ on: isActiveLayout(l) }"
        >
          <div class="ocp-layout-head">
            <span class="ocp-layout-name">{{ l.name }}</span>
            <span v-if="isActiveLayout(l)" class="ocp-current">当前</span>
          </div>
          <div class="ocp-layout-meta">
            <span>{{ l.screenRange.minWidth }}–{{ l.screenRange.maxWidth === Infinity ? '∞' : l.screenRange.maxWidth }}px</span>
            <span>{{ l.columns }}×{{ l.rows }} 网格</span>
            <span>最多 {{ l.maxWidgets }} 个</span>
          </div>
        </div>
      </div>
      <p v-else class="ocp-empty">暂无自适应布局。</p>
    </template>

    <!-- 统计 -->
    <template v-else>
      <div class="ocp-stats">
        <div class="ocp-stat">
          <span class="ocp-stat-value">{{ statsSummary.totalImpressions }}</span>
          <span class="ocp-stat-label">总展示</span>
        </div>
        <div class="ocp-stat">
          <span class="ocp-stat-value">{{ statsSummary.totalInteractions }}</span>
          <span class="ocp-stat-label">总交互</span>
        </div>
        <div class="ocp-stat">
          <span class="ocp-stat-value">{{ (statsSummary.avgRate * 100).toFixed(0) }}%</span>
          <span class="ocp-stat-label">平均交互率</span>
        </div>
      </div>

      <div class="ocp-actions">
        <button class="hf-btn" @click="handleRecord('widget')">记录小组件展示</button>
        <button class="hf-btn" @click="handleRecord('glow')">记录光痕展示</button>
        <button class="hf-btn" @click="handleClearStats">清除统计</button>
      </div>

      <p class="hf-panel-sub ocp-subtitle">按类型分布</p>
      <div v-if="byTypeList.length" class="ocp-list">
        <div v-for="t in byTypeList" :key="t.type" class="ocp-type-row">
          <span class="ocp-type-name">{{ touchpointLabel(t.type) }}</span>
          <div class="ocp-type-bar">
            <div
              class="ocp-type-fill"
              :style="{ width: pctOf(t) + '%' }"
            />
          </div>
          <span class="ocp-type-num">{{ t.impressions }} 次 · {{ (t.rate * 100).toFixed(0) }}%</span>
        </div>
      </div>
      <p v-else class="ocp-empty">暂无统计。记录一次展示试试。</p>

      <p class="hf-panel-sub ocp-subtitle">性能监控</p>
      <div class="ocp-perf">
        <div class="ocp-perf-meta">
          <span>等级 {{ perfLabel(performanceMetrics.grade) }}</span>
          <span>活跃触角 {{ performanceMetrics.activeTouchpoints }}</span>
          <span>帧率 {{ performanceMetrics.fps }}</span>
          <span>{{ performanceMetrics.isSmooth ? '流畅' : '卡顿' }}</span>
        </div>
        <div v-if="performanceMetrics.suggestions.length" class="ocp-perf-suggestions">
          <p v-for="(s, i) in performanceMetrics.suggestions" :key="i" class="ocp-perf-suggestion">{{ s }}</p>
        </div>
        <div class="ocp-actions">
          <button class="hf-btn hf-btn--sm" @click="handleMonitor">监控性能</button>
          <button class="hf-btn hf-btn--sm" @click="handleDegrade">性能降级</button>
          <button class="hf-btn hf-btn--sm" @click="handleRestore">性能恢复</button>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useOrchestrationEngine } from '../modules/touchpoints/orchestration-engine'
import type { SceneContext, TouchpointStats } from '../modules/touchpoints/orchestration-engine'

const {
  currentScene,
  scenePresets,
  linkageRules,
  adaptiveLayouts,
  statsSummary,
  performanceMetrics,
  updateScene,
  detectScene,
  triggerLinkage,
  toggleLinkageRule,
  resetLinkageRules,
  updateScreenSize,
  recordImpression,
  getStatsSummary,
  clearStats,
  monitorPerformance,
  degradePerformance,
  restorePerformance,
} = useOrchestrationEngine()

const tab = ref<'scene' | 'linkage' | 'layout' | 'stats'>('scene')
const tabs = [
  { key: 'scene', label: '场景' },
  { key: 'linkage', label: '联动' },
  { key: 'layout', label: '布局' },
  { key: 'stats', label: '统计' },
] as const

const screenWidth = ref(1440)
const screenHeight = ref(900)

const SCENE_LABELS: Record<string, string> = {
  focus: '专注',
  rest: '休息',
  'morning-ritual': '晨间仪式',
  'evening-review': '晚间回顾',
  creative: '创意',
  social: '社交',
  idle: '空闲',
  custom: '自定义',
}

const TIME_LABELS: Record<string, string> = {
  morning: '清晨',
  afternoon: '午后',
  evening: '傍晚',
  night: '夜晚',
}

const SOURCE_LABELS: Record<string, string> = {
  widget: '小组件',
  glow: '光痕',
  greeting: '问候',
  notification: '通知',
}

const TRIGGER_LABELS: Record<string, string> = {
  'state-change': '状态变更',
  'time-based': '定时',
  'user-action': '用户操作',
  'scene-switch': '场景切换',
}

const PERF_LABELS: Record<string, string> = {
  excellent: '优秀',
  good: '良好',
  fair: '一般',
  poor: '较差',
}

function sceneLabel(type: string): string {
  return SCENE_LABELS[type] ?? type
}

function timeLabel(t: string): string {
  return TIME_LABELS[t] ?? t
}

function sourceLabel(s: string): string {
  return SOURCE_LABELS[s] ?? s
}

function triggerLabel(t: string): string {
  return TRIGGER_LABELS[t] ?? t
}

function touchpointLabel(t: string): string {
  return SOURCE_LABELS[t] ?? t
}

function perfLabel(g: string): string {
  return PERF_LABELS[g] ?? g
}

const byTypeList = computed(() => {
  const summary = getStatsSummary()
  return Object.entries(summary.byType).map(([type, v]) => ({
    type,
    impressions: v.impressions,
    interactions: v.interactions,
    rate: v.rate,
  }))
})

function pctOf(t: { impressions: number }): number {
  const total = statsSummary.value.totalImpressions
  if (!total) return 0
  return Math.round((t.impressions / total) * 100)
}

function isActiveLayout(l: { id: string }): boolean {
  return activeLayoutId.value === l.id
}

const activeLayoutId = computed(() => {
  const { width, height } = currentScene.value.screenSize
  const found = adaptiveLayouts.value.find(
    l =>
      width >= l.screenRange.minWidth &&
      width <= l.screenRange.maxWidth &&
      height >= l.screenRange.minHeight &&
      height <= l.screenRange.maxHeight,
  )
  return found?.id ?? null
})

function handleDetect(): void {
  const type = detectScene()
  updateScene({ type, name: SCENE_LABELS[type] ?? type })
}

function handleApplyPreset(type: SceneContext['type']): void {
  updateScene({ type, name: SCENE_LABELS[type] ?? type })
}

function handleToggleRule(id: string): void {
  toggleLinkageRule(id)
}

function handleTriggerRule(id: string): void {
  triggerLinkage(id)
}

function handleResetRules(): void {
  resetLinkageRules()
}

function handleUpdateSize(): void {
  updateScreenSize(screenWidth.value, screenHeight.value)
}

function handleRecord(type: TouchpointStats['touchpointType']): void {
  recordImpression(type)
}

function handleClearStats(): void {
  clearStats()
}

function handleMonitor(): void {
  monitorPerformance()
}

function handleDegrade(): void {
  degradePerformance()
}

function handleRestore(): void {
  restorePerformance()
}

function formatTime(ts: string): string {
  return ts.slice(5, 16).replace('T', ' ')
}
</script>

<style scoped>
.ocp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md);
  border: 1px solid var(--border-color, rgba(255, 255, 255, 0.08));
  border-radius: var(--hf-r-md);
  background: var(--bg-panel, #1a1612);
}
.ocp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}
.ocp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.ocp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
}
.ocp-tabs {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.ocp-tab {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid var(--border-color, rgba(255, 255, 255, 0.08));
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.ocp-tab.on {
  border-color: var(--warning);
  color: var(--warning);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
}
.ocp-subtitle {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  margin-top: var(--hf-s-xs);
}
.ocp-scene-card {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.05);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12);
}
.ocp-scene-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.ocp-scene-type {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--warning);
}
.ocp-scene-name {
  flex: 1;
  font-size: var(--hf-f-sm);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
}
.ocp-scene-meta {
  display: flex;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  margin-top: var(--hf-s-sm);
}
.ocp-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.ocp-preset,
.ocp-rule,
.ocp-layout {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--border-color, rgba(255, 255, 255, 0.06));
}
.ocp-layout.on {
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.4);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.05);
}
.ocp-preset-head,
.ocp-rule-head,
.ocp-layout-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.ocp-preset-name,
.ocp-rule-name,
.ocp-layout-name {
  flex: 1;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
}
.ocp-preset-type,
.ocp-rule-source,
.ocp-rule-trigger {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(107, 159, 196, 0.14);
  /* W2 第46批：原 var(--accent-blue)（deriveVars 由强调色派生的 rgba(r,g,b+80,0.8) 原色）
     作文字色双主题皆不可读（深底 3.03 / 浅底 2.58）⇒ 改走「强调色文字专用通道」
     --accent-text（向白提亮保 AA；深底 5.64、浅底 deriveVars 加深后 12.61）。 */
  color: var(--accent-text);
  flex-shrink: 0;
}
.ocp-rule-trigger {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.14);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.ocp-current {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.14);
  color: var(--warning);
  flex-shrink: 0;
}
.ocp-preset-desc {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  line-height: 1.5;
  margin: var(--hf-s-sm) 0;
}
.ocp-preset-meta,
.ocp-rule-meta,
.ocp-layout-meta {
  display: flex;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
}
.ocp-preset-actions,
.ocp-rule-actions {
  display: flex;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
  flex-wrap: wrap;
}
.ocp-actions {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  align-items: center;
}
.ocp-size-row {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  align-items: center;
}
.ocp-input {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--border-color, rgba(255, 255, 255, 0.1));
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
  width: 110px;
}
.ocp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid var(--warning);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
  color: var(--warning);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.ocp-btn--small {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid var(--border-color, rgba(255, 255, 255, 0.12));
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  font-size: var(--hf-f-xs);
  cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}
.ocp-btn--small:hover {
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.4);
  color: var(--warning);
}
.ocp-toggle {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
}
.ocp-toggle input {
  opacity: 0;
  width: 0;
  height: 0;
  position: absolute;
}
.ocp-toggle-track {
  width: 34px;
  height: 18px;
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.12);
  position: relative;
  transition: background var(--hf-motion-md);
}
.ocp-toggle input:checked + .ocp-toggle-track {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.6);
}
.ocp-toggle-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #e8e6e1;
  transition: transform var(--hf-motion-md);
}
.ocp-toggle input:checked + .ocp-toggle-track .ocp-toggle-thumb {
  transform: translateX(16px);
}
.ocp-stats {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.ocp-stat {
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
.ocp-stat-value {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: var(--warning);
}
.ocp-stat-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
}
.ocp-type-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
}
.ocp-type-name {
  width: 64px;
  font-size: var(--hf-f-xs);
  color: var(--text-primary);
}
.ocp-type-bar {
  flex: 1;
  height: 8px;
  border-radius: var(--hf-r-xs);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
  overflow: hidden;
}
.ocp-type-fill {
  height: 100%;
  border-radius: var(--hf-r-xs);
  background: linear-gradient(90deg, var(--warning), rgb(var(--hf-ink-moss-138-154-122-rgb)));
}
.ocp-type-num {
  width: 110px;
  text-align: right;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
}
.ocp-perf {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--border-color, rgba(255, 255, 255, 0.06));
}
.ocp-perf-meta {
  display: flex;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
}
.ocp-perf-suggestions {
  margin-top: var(--hf-s-sm);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.ocp-perf-suggestion {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.ocp-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.55));
  padding: var(--hf-s-lg) 0;
  text-align: center;
}
</style>
