<template>
  <section class="odp" data-test="old-dream-panel" aria-label="旧梦潭">
    <header class="hf-panel-head odp-head">
      <div class="odp-head-titles">
        <span class="hf-panel-title odp-title">🌊 旧梦潭</span>
        <span class="hf-panel-sub odp-sub">已完成的目标 · 归档陈列与打捞</span>
      </div>
      <span class="odp-count" data-test="odp-count">{{ overview.total }}</span>
    </header>

    <!-- 检索与领域过滤 -->
    <div class="odp-toolbar">
      <input
        v-model="query"
        class="odp-search"
        data-test="odp-search"
        placeholder="检索已完成的目标…"
        aria-label="检索已完成的目标"
      />
      <div class="odp-domains">
        <button
          v-for="d in domainKeys"
          :key="d"
          type="button"
          class="odp-chip"
          :class="{ on: activeDomain === d }"
          :data-test="`odp-chip-${d}`"
          @click="toggleDomain(d)"
        >
          {{ DOMAIN_LABELS[d] }}
        </button>
      </div>
    </div>

    <!-- 陈列统计 -->
    <div v-if="overview.total" class="odp-stats" data-test="odp-stats">
      <span class="odp-stat">共 {{ overview.total }} 个</span>
      <span class="odp-stat">覆盖 {{ overview.monthCount }} 个月</span>
      <span class="odp-stat">近 30 天完成 {{ overview.recent30 }} 个</span>
    </div>
    <div v-if="overview.byDomain.length" class="odp-domain-bars" data-test="odp-domain-bars">
      <div v-for="b in overview.byDomain" :key="b.domain" class="odp-domain-bar">
        <span class="odp-domain-label">{{ b.label }}</span>
        <div class="odp-domain-track">
          <div class="odp-domain-fill" :style="{ width: barWidth(b.count) }" />
        </div>
        <span class="odp-domain-count">{{ b.count }}</span>
      </div>
    </div>

    <!-- 按月分组陈列 -->
    <template v-if="groups.length">
      <div
        v-for="g in groups"
        :key="g.month"
        class="odp-month-group"
        data-test="odp-month-group"
      >
        <div class="odp-month-label">{{ formatMonth(g.month) }}</div>
        <div
          v-for="d in g.items"
          :key="d.id"
          class="odp-card"
          :data-test="`odp-card-${d.id}`"
        >
          <span class="odp-card-icon">{{ statusIcon(d.status) }}</span>
          <div class="odp-card-info">
            <span class="odp-card-title">{{ d.title }}</span>
            <span class="odp-card-meta">已完成 · {{ formatDate(d.completedAt || d.updatedAt) }}</span>
          </div>
          <span v-if="sunken(d).canResurface" class="odp-sunken">可复苏</span>
          <button
            type="button"
            class="odp-revive"
            :data-test="`odp-revive-${d.id}`"
            @click="emit('revive', d.id)"
          >
            复苏
          </button>
        </div>
      </div>
    </template>
    <p v-else-if="overview.total === 0" class="odp-empty" data-test="odp-empty">暂无已完成的目标</p>
    <p v-else class="odp-empty" data-test="odp-no-match">没有匹配的旧梦</p>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  filterCompletedGoals,
  groupCompletedByMonth,
  oldDreamOverview,
  toSunkenRecord,
} from '../modules/goal/old-dream'
import { DOMAIN_LABELS } from '../modules/goal/types'
import type { Goal, GoalStatus } from '../modules/goal/types'

const props = defineProps<{ goals: Goal[] }>()
const emit = defineEmits<{ (e: 'revive', id: string): void }>()

const query = ref('')
const activeDomain = ref<Goal['domain'] | ''>('')

const domainKeys = computed(() => Object.keys(DOMAIN_LABELS) as Goal['domain'][])
const overview = computed(() => oldDreamOverview(props.goals, DOMAIN_LABELS))
const filtered = computed(() =>
  filterCompletedGoals(
    props.goals,
    query.value,
    activeDomain.value ? [activeDomain.value] : [],
  ),
)
const groups = computed(() => groupCompletedByMonth(filtered.value))

function toggleDomain(d: Goal['domain']) {
  activeDomain.value = activeDomain.value === d ? '' : d
}

function barWidth(count: number): string {
  return overview.value.total ? `${Math.round((count / overview.value.total) * 100)}%` : '0%'
}

function sunken(d: Goal) {
  return toSunkenRecord(d)
}

function formatMonth(ym: string): string {
  const [y, m] = ym.split('-')
  return `${y}年${parseInt(m)}月`
}

function formatDate(iso: string): string {
  const d = new Date(iso)
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

function statusIcon(s: GoalStatus): string {
  const m: Record<string, string> = { seed: '🌱', sprout: '🌿', growing: '🌳', bloom: '🌸', dormant: '💤' }
  return m[s] || '🌱'
}
</script>

<style scoped>
.odp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.odp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.odp-head-titles {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.odp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-strong, #d8d3c8);
}

.odp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}

.odp-count {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-bold);
  color: var(--accent-text, var(--accent));
}

.odp-toolbar {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.odp-search {
  width: 100%;
  box-sizing: border-box;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid color-mix(in srgb, var(--line, #4a463d) 60%, transparent);
  border-radius: var(--hf-r-sm);
  background: color-mix(in srgb, var(--bg-soft, #26241e) 80%, transparent);
  color: var(--text-strong, #d8d3c8);
  font-size: var(--hf-f-xs);
  outline: none;
}

.odp-search:focus {
  border-color: var(--accent);
}

.odp-domains {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.odp-chip {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: 1px solid var(--line, #4a463d);
  border-radius: var(--hf-r-pill);
  background: transparent;
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}

.odp-chip.on {
  border-color: var(--accent);
  color: var(--accent-text, var(--accent));
}

.odp-stats {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: color-mix(in srgb, var(--bg-soft, #26241e) 60%, transparent);
}

.odp-stat {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}

.odp-domain-bars {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.odp-domain-bar {
  display: grid;
  grid-template-columns: 44px 1fr 24px;
  align-items: center;
  gap: var(--hf-s-sm);
}

.odp-domain-label {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}

.odp-domain-track {
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: color-mix(in srgb, var(--line, #4a463d) 40%, transparent);
  overflow: hidden;
}

.odp-domain-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: var(--accent, #d4a574);
  opacity: 0.85;
}

.odp-domain-count {
  font-size: var(--hf-f-xs);
  text-align: right;
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}

.odp-month-group {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.odp-month-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  letter-spacing: 0.5px;
}

.odp-card {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid var(--line, #4a463d);
  border-radius: var(--hf-r-md);
  background: color-mix(in srgb, var(--bg-soft, #26241e) 70%, transparent);
}

.odp-card-icon {
  font-size: var(--hf-icon-sm);
}

.odp-card-info {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  flex: 1;
  min-width: 0;
}

.odp-card-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: var(--text-strong, #d8d3c8);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.odp-card-meta {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}

.odp-sunken {
  font-size: var(--hf-f-micro);
  color: var(--accent-text, var(--accent));
  border: 1px solid color-mix(in srgb, var(--accent, #d4a574) 50%, transparent);
  border-radius: var(--hf-r-pill);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
}

.odp-revive {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--accent, #d4a574);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--accent-text, var(--accent));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}

.odp-revive:hover {
  background: color-mix(in srgb, var(--accent, #d4a574) 15%, transparent);
}

.odp-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  text-align: center;
  padding: var(--hf-s-md) 0;
}
</style>
