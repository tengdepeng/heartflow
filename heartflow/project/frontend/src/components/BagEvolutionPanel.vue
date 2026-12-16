<template>
  <section class="bep" aria-label="物品进化">
    <div class="hf-panel-head bep-head">
      <span class="hf-panel-title bep-title">🌱 物品进化</span>
      <span class="hf-panel-sub bep-sub">种子 · 萌芽 · 绽放 · 硕果 · 丰收</span>
    </div>

    <!-- 进化统计 -->
    <div class="bep-block">
      <div class="bep-block-title">📊 进化统计</div>
      <div class="bep-stats">
        <div class="bep-stat">
          <span class="bep-stat-value">{{ stats.totalPaths }}</span>
          <span class="bep-stat-label">总路径</span>
        </div>
        <div class="bep-stat">
          <span class="bep-stat-value">{{ stats.activePaths }}</span>
          <span class="bep-stat-label">进行中</span>
        </div>
        <div class="bep-stat">
          <span class="bep-stat-value">{{ stats.completedPaths }}</span>
          <span class="bep-stat-label">已丰收</span>
        </div>
      </div>
      <div class="bep-dist">
        <div
          v-for="s in STAGE_ORDER"
          :key="s"
          class="bep-dist-item"
          :title="stageMeta(s).label + '：' + stats.stageDistribution[s]"
        >
          <span class="bep-dist-icon">{{ stageMeta(s).icon }}</span>
          <div class="bep-dist-bar">
            <div
              class="bep-dist-fill"
              :style="{ width: distPct(s) + '%', background: stageMeta(s).color }"
            />
          </div>
          <span class="bep-dist-count">{{ stats.stageDistribution[s] }}</span>
        </div>
      </div>
    </div>

    <!-- 添加进化路径 -->
    <div class="bep-block">
      <div class="bep-block-title">➕ 添加进化路径</div>
      <div class="bep-row">
        <input
          v-model="newItemName"
          type="text"
          class="bep-input"
          placeholder="物品名称，如：吉他"
          @keyup.enter="addPath"
        />
        <button class="hf-btn hf-btn--primary" :disabled="!newItemName.trim()" @click="addPath">
          添加
        </button>
      </div>
    </div>

    <!-- 可进化物品 -->
    <div v-if="availableEvolutions.length" class="bep-block">
      <div class="bep-block-title">✨ 可进化物品</div>
      <div class="bep-avail-list">
        <div v-for="p in availableEvolutions" :key="p.id" class="bep-avail">
          <span class="bep-avail-icon">{{ stageMeta(p.currentStage).icon }}</span>
          <span class="bep-avail-name">{{ p.itemName }}</span>
          <span class="bep-avail-stage">{{ stageMeta(p.currentStage).label }} → {{ stageMeta(nextOf(p.currentStage)).label }}</span>
          <button class="hf-btn hf-btn--primary" @click="evolve(p)">进化</button>
        </div>
      </div>
    </div>

    <!-- 进化路径列表 -->
    <div class="bep-block">
      <div class="bep-block-title">🌿 进化路径</div>
      <div v-if="paths.length" class="bep-path-list">
        <div v-for="p in paths" :key="p.id" class="bep-path">
          <div class="bep-path-head">
            <span class="bep-path-icon">{{ stageMeta(p.currentStage).icon }}</span>
            <div class="bep-path-info">
              <span class="bep-path-name">{{ p.itemName }}</span>
              <span class="bep-path-meta">{{ stageMeta(p.currentStage).label }} · 始于 {{ dateLabel(p.startedAt) }}</span>
            </div>
            <button class="hf-btn hf-btn--danger" @click="remove(p)">删除</button>
          </div>
          <div class="bep-stage-track">
            <div
              v-for="s in STAGE_ORDER"
              :key="s"
              class="bep-stage-node"
              :class="{ done: stageIndex(s) <= stageIndex(p.currentStage) }"
              :style="{ '--stage-color': stageMeta(s).color }"
            >
              <span class="bep-stage-node-icon">{{ stageMeta(s).icon }}</span>
              <span class="bep-stage-node-label">{{ stageMeta(s).label }}</span>
            </div>
          </div>
          <div v-if="progressOf(p)" class="bep-req-list">
            <div
              v-for="r in progressOf(p)!.requirements"
              :key="r.type"
              class="bep-req"
              :class="{ unmet: r.current < r.target }"
            >
              <span class="bep-req-label">{{ reqLabel(r.type) }}</span>
              <div class="bep-req-bar">
                <div
                  class="bep-req-fill"
                  :style="{ width: reqPct(r) + '%' }"
                />
              </div>
              <span class="bep-req-val">{{ r.current }} / {{ r.target }}</span>
            </div>
            <div v-if="progressOf(p)!.canEvolve" class="bep-can-evolve">
              <span class="bep-can-evolve-badge">✓ 可进化</span>
              <button class="hf-btn hf-btn--primary" @click="evolve(p)">进化至{{ stageMeta(progressOf(p)!.nextStage!).label }}</button>
            </div>
            <div v-else-if="progressOf(p)!.nextStage" class="bep-cannot-evolve">
              尚未满足{{ stageMeta(progressOf(p)!.nextStage!).label }}条件
            </div>
            <div v-else class="bep-cannot-evolve">已达最终阶段 · 丰收</div>
          </div>
        </div>
      </div>
      <div v-else class="bep-empty">暂无进化路径，输入物品名称开始培育。</div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useBagEvolution, EVOLUTION_STAGE_META } from '../modules/bag/evolution'
import { getLocalDateKey } from '../utils/time'
import type { EvolutionPath, EvolutionStage } from '../modules/bag/evolution'

const props = withDefaults(
  defineProps<{
    itemData?: Record<string, { proficiency: number; count: number; milestone?: number }>
  }>(),
  { itemData: () => ({}) },
)

const {
  paths,
  addPath: engineAddPath,
  removePath,
  checkProgress,
  evolveItem,
  getEvolutionStats,
  getAvailableEvolutions,
  load,
  persist,
} = useBagEvolution()

const STAGE_ORDER: EvolutionStage[] = ['seed', 'sprout', 'bloom', 'fruit', 'harvest']

const newItemName = ref('')

const stats = computed(() => getEvolutionStats.value)

const availableEvolutions = computed(() => getAvailableEvolutions(props.itemData))

onMounted(() => {
  load()
})

function stageMeta(s: EvolutionStage) {
  return EVOLUTION_STAGE_META[s]
}
function stageIndex(s: EvolutionStage): number {
  return STAGE_ORDER.indexOf(s)
}
function nextOf(s: EvolutionStage): EvolutionStage {
  const idx = stageIndex(s)
  return idx >= STAGE_ORDER.length - 1 ? s : STAGE_ORDER[idx + 1]
}
function distPct(s: EvolutionStage): number {
  const total = stats.value.totalPaths
  if (total === 0) return 0
  return Math.round((stats.value.stageDistribution[s] / total) * 100)
}
function dateLabel(iso: string): string {
  return getLocalDateKey(new Date(iso))
}
function reqLabel(type: string): string {
  const map: Record<string, string> = {
    proficiency: '熟练度',
    count: '数量',
    time: '天数',
    milestone: '里程碑',
  }
  return map[type] ?? type
}
function reqPct(r: { current: number; target: number }): number {
  if (r.target === 0) return 0
  return Math.min(100, Math.round((r.current / r.target) * 100))
}
function valuesOf(path: EvolutionPath) {
  return props.itemData[path.itemName] ?? { proficiency: 0, count: 0, milestone: 0 }
}
function progressOf(path: EvolutionPath) {
  return checkProgress(path.id, valuesOf(path))
}
function addPath() {
  const name = newItemName.value.trim()
  if (!name) return
  engineAddPath(name)
  persist()
  newItemName.value = ''
}
function remove(p: EvolutionPath) {
  removePath(p.id)
  persist()
}
function evolve(p: EvolutionPath) {
  const result = evolveItem(p.id, valuesOf(p))
  if (result.success) persist()
}
</script>

<style scoped>
.bep {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-6));
  border-radius: var(--hf-r-md);
  background: var(--bg-panel, #1a1612);
}
.bep-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}
.bep-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.bep-sub {
  font-size: var(--hf-f-xs);
  color: var(--w2-bep-sub-fg, var(--text-secondary, rgba(var(--text-primary-rgb), 0.55)));
}
.bep-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.06);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.16);
}
.bep-block-title {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.bep-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.bep-input {
  flex: 1;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
  outline: none;
}
.bep-input::placeholder {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.bep-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-md);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.bep-btn:hover {
  border-color: var(--warning);
  color: var(--warning);
}
.bep-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.bep-btn--primary {
  border-color: var(--warning);
  color: var(--warning);
}
.bep-btn--danger {
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.bep-btn--danger:hover {
  border-color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.bep-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
}
.bep-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--border-color, var(--hf-overlay-white-4));
}
.bep-stat-value {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-bold);
  /* W2 第八批：--warning 浅底不翻转（浅态恒 #f0c040，本组实测 1.02~1.62）
     ⇒ 改暖金 ink 通道（深态 = #f0c040 逐字节值守恒；浅态翻保色相深版 #5a4209） */
  color: rgb(var(--hf-ink-warm-240-192-64-rgb));
}
.bep-stat-label {
  font-size: var(--hf-f-xs);
  color: var(--w2-bep-stat-label-fg, var(--text-secondary, rgba(var(--text-primary-rgb), 0.55)));
}
.bep-dist {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.bep-dist-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.bep-dist-icon {
  width: 18px;
  text-align: center;
  font-size: var(--hf-icon-micro);
}
.bep-dist-bar {
  flex: 1;
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-4);
  overflow: hidden;
}
.bep-dist-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  transition: width var(--hf-motion-xl);
}
.bep-dist-count {
  width: 18px;
  text-align: right;
  font-size: var(--hf-f-xs);
  color: var(--w2-bep-dist-count-fg, var(--text-secondary, rgba(var(--text-primary-rgb), 0.55)));
}
.bep-avail-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.bep-avail {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--border-color, var(--hf-overlay-white-5));
}
.bep-avail-icon {
  font-size: var(--hf-icon-sm);
}
.bep-avail-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.bep-avail-stage {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin-left: auto;
}
.bep-path-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.bep-path {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--border-color, var(--hf-overlay-white-5));
}
.bep-path-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.bep-path-icon {
  font-size: var(--hf-icon-sm);
}
.bep-path-info {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}
.bep-path-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.bep-path-meta {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.bep-path-head .bep-btn {
  margin-left: auto;
}
.bep-stage-track {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xxs);
}
.bep-stage-node {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-xs) var(--hf-s-xxs);
  border-radius: var(--hf-r-sm);
  opacity: 0.4;
  transition: opacity var(--hf-motion-lg);
}
.bep-stage-node.done {
  opacity: 1;
  background: color-mix(in srgb, var(--stage-color) 12%, transparent);
}
.bep-stage-node-icon {
  font-size: var(--hf-icon-micro);
}
.bep-stage-node-label {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.bep-req-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.bep-req {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.bep-req-label {
  width: 52px;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.bep-req-bar {
  flex: 1;
  height: 5px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-4);
  overflow: hidden;
}
.bep-req-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: rgb(var(--hf-ink-moss-138-154-122-rgb));
  transition: width var(--hf-motion-xl);
}
.bep-req.unmet .bep-req-fill {
  background: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.bep-req-val {
  width: 64px;
  text-align: right;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.bep-req.unmet .bep-req-val {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.bep-can-evolve {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-xxs);
}
.bep-can-evolve-badge {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.bep-cannot-evolve {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.bep-empty {
  font-size: var(--hf-f-xs);
  color: var(--w2-bep-empty-fg, var(--text-secondary, rgba(var(--text-primary-rgb), 0.55)));
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .bep-sub { --w2-bep-sub-fg: rgba(31, 27, 22, 0.9); }
[data-bg="light"] .bep-stat-label { --w2-bep-stat-label-fg: rgba(31, 27, 22, 0.9); }
[data-bg="light"] .bep-dist-count { --w2-bep-dist-count-fg: rgba(31, 27, 22, 0.9); }
[data-bg="light"] .bep-empty { --w2-bep-empty-fg: rgba(31, 27, 22, 0.9); }
</style>
