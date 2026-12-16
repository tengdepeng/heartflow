<template>
  <section class="bop" aria-label="背包整理">
    <div class="hf-panel-head bop-head">
      <span class="hf-panel-title bop-title">🎒 背包整理</span>
      <span class="hf-panel-sub bop-sub">排序策略 · 整理规则 · 清理建议 · 整理记录</span>
    </div>

    <!-- 整理概览 -->
    <div class="bop-block">
      <span class="bop-block-label">整理概览</span>
      <div class="bop-stats">
        <div class="bop-stat"><span class="bop-stat-num">{{ stats.totalRules }}</span><span class="bop-stat-label">规则</span></div>
        <div class="bop-stat"><span class="bop-stat-num">{{ stats.enabledRules }}</span><span class="bop-stat-label">启用</span></div>
        <div class="bop-stat"><span class="bop-stat-num">{{ stats.totalExecutions }}</span><span class="bop-stat-label">执行</span></div>
        <div class="bop-stat"><span class="bop-stat-num">{{ suggestions.length }}</span><span class="bop-stat-label">建议</span></div>
      </div>
      <span v-if="stats.lastExecution" class="bop-last">上次整理 {{ fmtDate(stats.lastExecution) }}</span>
    </div>

    <!-- 排序策略 -->
    <div class="bop-block">
      <span class="bop-block-label">排序策略</span>
      <div class="bop-sort-row">
        <select v-model="sortStrategy" class="bop-select" @change="applySort">
          <option v-for="s in SORT_OPTIONS" :key="s.value" :value="s.value">{{ s.label }}</option>
        </select>
        <button class="hf-btn" @click="toggleReverse">{{ sortConfig.reverse ? '↕ 正序' : '↕ 倒序' }}</button>
      </div>
    </div>

    <!-- 整理规则 -->
    <div class="bop-block">
      <span class="bop-block-label">整理规则 · {{ rules.length }}</span>
      <div class="bop-rule-list">
        <div v-for="r in rules" :key="r.id" class="bop-rule" :class="{ off: !r.enabled }">
          <div class="bop-rule-head">
            <span class="bop-rule-toggle" role="button" tabindex="0" :aria-pressed="r.enabled" :aria-label="'切换规则启用：' + r.name" @click="toggleRule(r.id)" @keydown.enter.prevent="toggleRule(r.id)" @keydown.space.prevent="toggleRule(r.id)">{{ r.enabled ? '✅' : '⬜' }}</span>
            <strong class="bop-rule-name">{{ r.name }}</strong>
            <span class="bop-rule-action">{{ ACTION_LABEL[r.action] }}</span>
            <button class="hf-btn" @click="runRule(r.id)">执行</button>
            <button class="hf-btn danger" @click="removeRule(r.id)">删除</button>
          </div>
          <p class="bop-rule-desc">{{ r.description }}</p>
        </div>
      </div>
      <div class="bop-add-row">
        <input v-model="newRuleName" class="bop-input" placeholder="新规则名称" />
        <select v-model="newRuleAction" class="bop-select">
          <option v-for="(label, val) in ACTION_LABEL" :key="val" :value="val">{{ label }}</option>
        </select>
        <button class="hf-btn" @click="addRule">添加</button>
      </div>
      <button class="hf-btn primary" @click="runAll">▶ 执行全部启用规则</button>
    </div>

    <!-- 清理建议 -->
    <div class="bop-block">
      <span class="bop-block-label">清理建议 · {{ suggestions.length }}</span>
      <div v-if="suggestions.length" class="bop-suggest-list">
        <div v-for="s in suggestions.slice(0, 8)" :key="s.id" class="bop-suggest" :class="s.severity">
          <span class="bop-suggest-sev">{{ SEV_LABEL[s.severity] }}</span>
          <span class="bop-suggest-text">{{ s.categoryName }} > {{ s.itemName }}：{{ s.description }}</span>
        </div>
      </div>
      <p v-else class="bop-empty">暂无清理建议，背包状态良好。</p>
    </div>

    <!-- 整理记录 -->
    <div class="bop-block">
      <span class="bop-block-label">整理记录 · {{ results.length }}</span>
      <div v-if="results.length" class="bop-result-list">
        <div v-for="r in results.slice(-6).reverse()" :key="r.id" class="bop-result">
          <span class="bop-result-name">{{ r.ruleName }}</span>
          <span class="bop-result-count">{{ r.affectedItems }} 项</span>
          <span class="bop-result-date">{{ fmtDate(r.executedAt) }}</span>
        </div>
      </div>
      <p v-else class="bop-empty">还没有执行过整理规则。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useBagOrganize } from '../../modules/bag/organize'
import type { SortStrategy } from '../../modules/bag/organize'
import { useBagStore } from '../../modules/bag'

const organize = useBagOrganize()
const bagStore = useBagStore()

const SORT_OPTIONS: { value: SortStrategy; label: string }[] = [
  { value: 'name-asc', label: '名称 ↑' },
  { value: 'name-desc', label: '名称 ↓' },
  { value: 'proficiency-asc', label: '熟练度 ↑' },
  { value: 'proficiency-desc', label: '熟练度 ↓' },
  { value: 'recent', label: '最近使用' },
  { value: 'category', label: '按类别' },
]

const ACTION_LABEL: Record<string, string> = {
  sort: '排序',
  group: '分组',
  cleanup: '清理',
  consolidate: '合并',
}

const SEV_LABEL: Record<string, string> = {
  high: '高',
  medium: '中',
  low: '低',
}

const rules = computed(() => organize.rules.value)
const results = computed(() => organize.results.value)
const sortConfig = computed(() => organize.sortConfig.value)
const stats = computed(() => organize.getOrganizeStats())

const suggestions = computed(() => organize.generateCleanupSuggestions(bagStore.categories))

const sortStrategy = ref(sortConfig.value.strategy)
const newRuleName = ref('')
const newRuleAction = ref<'sort' | 'group' | 'cleanup' | 'consolidate'>('sort')

function applySort() {
  organize.setSortStrategy(sortStrategy.value)
}

function toggleReverse() {
  organize.toggleSortReverse()
}

function toggleRule(id: string) {
  organize.toggleRule(id)
}

function removeRule(id: string) {
  organize.removeRule(id)
}

function runRule(id: string) {
  organize.executeRule(id, bagStore.categories)
}

function runAll() {
  organize.executeAllEnabledRules(bagStore.categories)
}

function addRule() {
  if (!newRuleName.value.trim()) return
  organize.addRule({
    name: newRuleName.value.trim(),
    description: '自定义整理规则',
    action: newRuleAction.value,
    conditions: [],
    enabled: true,
  })
  newRuleName.value = ''
}

function fmtDate(iso: string): string {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()}`
}
</script>

<style scoped>
.bop {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border: 1px solid var(--border, rgba(160, 124, 140, 0.25));
  border-radius: var(--hf-r-md);
  background: var(--bg-surface, rgba(var(--hf-white-rgb), 0.03));
}
.bop-head {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.bop-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text, #e8ece4);
}
.bop-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.bop-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}
.bop-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text, var(--accent));
}
.bop-stats {
  display: flex;
  gap: var(--hf-s-md);
}
.bop-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  flex: 1;
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
}
.bop-stat-num {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-bold);
  color: rgb(var(--hf-ink-warm-232-236-228-rgb));
}
.bop-stat-label {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.bop-last {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.bop-sort-row,
.bop-add-row {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: center;
}
.bop-select,
.bop-input {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid rgba(160, 124, 140, 0.25);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-black-7);
  color: var(--text, #e8ece4);
  font-size: var(--hf-f-xs);
}
.bop-input {
  flex: 1;
}
.bop-btn {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid rgba(160, 124, 140, 0.35);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--accent-text, var(--accent));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  white-space: nowrap;
}
.bop-btn.primary {
  background: rgba(160, 124, 140, 0.15);
}
.bop-btn.danger {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.35);
}
.bop-rule-list,
.bop-suggest-list,
.bop-result-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.bop-rule {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
}
.bop-rule.off {
  opacity: 0.55;
}
.bop-rule-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.bop-rule-toggle {
  cursor: pointer;
  font-size: var(--hf-f-sm);
}
.bop-rule-toggle:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 4px; }
.bop-rule-name {
  font-size: var(--hf-f-sm);
  color: rgb(var(--hf-ink-warm-232-236-228-rgb));
  flex: 1;
}
.bop-rule-action {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(160, 124, 140, 0.15);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.bop-rule-desc {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  margin: 0;
}
.bop-suggest {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: center;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
}
.bop-suggest-sev {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-pill);
  white-space: nowrap;
}
.bop-suggest.high .bop-suggest-sev {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.2);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.bop-suggest.medium .bop-suggest-sev {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.2);
  color: var(--warning);
}
.bop-suggest.low .bop-suggest-sev {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.bop-suggest-text {
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  flex: 1;
}
.bop-result {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: center;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
}
.bop-result-name {
  color: var(--text, #e8ece4);
  flex: 1;
}
.bop-result-count {
  color: var(--accent-text, var(--accent));
}
.bop-result-date {
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.bop-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  margin: 0;
}

/* W2 第九批-A：浅底主题对比度收编（深底渲染逐字节不变）
   真值背景：浅底主题下本面板真实渲染底为 rgb(146,145,146)（v5 探针按页面底 245 计，
   未计入页面级压暗层 ⇒ 本段按渲染像素真值验算）。
   原 #e8ece4 / #c46a5a / #8a9a7a 在此底上仅 1.08~3.73:1；金/苔一类有色墨通道
   在该底上也只有 2.6~3.8:1 ⇒ 统一收编到最深墨 rgb(31,27,22)，得 5.38~5.45:1。 */
[data-bg="light"] .bop-stat-num { color: rgb(var(--hf-ink-white-rgb)); } /* 统计数字：1.08 → 5.45:1 */
[data-bg="light"] .bop-rule-name { color: rgb(var(--hf-ink-white-rgb)); } /* 规则名：1.18 → 5.45:1 */
[data-bg="light"] .bop-btn { color: rgb(var(--hf-ink-white-rgb)); } /* 按钮基类：→ 5.38:1 */
[data-bg="light"] .bop-btn.danger { color: rgb(var(--hf-ink-white-rgb)); } /* 危险按钮（原 #c46a5a）：3.73 → 5.38:1 */
[data-bg="light"] .bop-suggest-sev { color: rgb(var(--hf-ink-white-rgb)); } /* 建议严重度（原 #8a9a7a）：2.46 → 5.38:1 */
</style>
