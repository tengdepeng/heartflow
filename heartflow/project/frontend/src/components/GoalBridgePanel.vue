<template>
  <section class="gbp" data-test="goal-bridge-panel" aria-label="留光阁 · 桥接总览">
    <div class="hf-panel-head gbp-head">
      <span class="hf-panel-title gbp-title">🧭 留光阁 · 桥接总览</span>
      <span class="hf-panel-status gbp-badge" data-test="gbp-badge">
        共 {{ summary.total }} 个目标 · 完成 {{ summary.completionRate }}%
      </span>
    </div>

    <!-- 总览 -->
    <div class="gbp-block" data-test="gbp-summary">
      <span class="gbp-block-label">此处 · 一瞥</span>
      <div class="gbp-sumstats">
        <div class="gbp-sum"><b data-test="gbp-total">{{ summary.total }}</b><span>全部目标</span></div>
        <div class="gbp-sum"><b>{{ summary.activeTargets }}</b><span>活跃目标</span></div>
        <div class="gbp-sum"><b>{{ summary.unhealthyCount }}</b><span>需关注</span></div>
        <div class="gbp-sum"><b>{{ summary.oldDreamCount }}</b><span>旧梦</span></div>
      </div>
      <div v-if="tierRows.length && summary.total" class="gbp-tiers" data-test="gbp-tiers">
        <div v-for="t in tierRows" :key="t.key" class="gbp-tier">
          <span class="gbp-tier-label">{{ t.label }}</span>
          <div class="gbp-tier-track">
            <div class="gbp-tier-fill" :style="{ width: tierPct(t) }"></div>
          </div>
          <span class="gbp-tier-num">{{ t.count }}</span>
        </div>
      </div>
    </div>

    <!-- 状态分布 -->
    <div v-if="statusRows.length" class="gbp-block" data-test="gbp-status">
      <span class="gbp-block-label">生长状态分布</span>
      <div class="gbp-status-chips">
        <span v-for="s in statusRows" :key="s.key" class="gbp-chip">{{ s.label }} {{ s.count }}</span>
      </div>
    </div>

    <!-- 活跃目标 -->
    <div v-if="activeTargets.length" class="gbp-block" data-test="gbp-active">
      <span class="gbp-block-label">正在生长 · 活跃目标</span>
      <ul class="gbp-list">
        <li v-for="g in activeTargets" :key="g.id" class="gbp-li">
          <span class="gbp-li-title">{{ g.title }}</span>
          <span class="gbp-li-meta">{{ domainLabel(g.domain) }}</span>
        </li>
      </ul>
    </div>

    <!-- 健康关注 -->
    <div v-if="unhealthy.length" class="gbp-block" data-test="gbp-unhealthy">
      <span class="gbp-block-label">低健康度 · 需要目光</span>
      <ul class="gbp-list">
        <li v-for="h in unhealthy" :key="h.goal.id" class="gbp-li">
          <span class="gbp-li-title">{{ h.goal.title }}</span>
          <span class="gbp-li-tag" :class="`gbp-li-tag--${h.health.level}`">{{ healthLabel(h.health.level) }}</span>
        </li>
      </ul>
    </div>

    <!-- 旧梦潭 -->
    <div class="gbp-block" data-test="gbp-olddreams">
      <span class="gbp-block-label">旧梦潭 · 沉梦 {{ oldDreams.length }} · {{ oldDreamMonths }} 个月</span>
      <ul v-if="oldDreams.length" class="gbp-list gbp-list--old">
        <li v-for="d in oldDreams" :key="d.goal.id" class="gbp-li">
          <span class="gbp-li-title">{{ d.goal.title }}</span>
          <span class="gbp-li-meta">潭底 {{ d.daysInPool }} 天</span>
        </li>
      </ul>
      <p v-else class="gbp-hint">旧梦潭空着，尚未有完成的目标沉入。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useGoalBridge, DOMAIN_LABELS, STATUS_LABELS } from '../modules/goal'
import type { GoalStatus, GoalTier } from '../modules/goal'

const bridge = useGoalBridge()

const summary = computed(() => bridge.summary.value)
const activeTargets = computed(() => bridge.activeTargets.value.slice(0, 8))
const unhealthy = computed(() => bridge.unhealthyGoals.value.slice(0, 8))
const oldDreams = computed(() => bridge.oldDreams.value)
const oldDreamMonths = computed(() => bridge.oldDreamsByMonth.value.length)

const TIER_LABELS: Record<GoalTier, string> = { vision: '愿景', target: '目标', plan: '计划' }

const tierRows = computed(() => {
  const s = summary.value
  return (['vision', 'target', 'plan'] as GoalTier[])
    .map(key => ({ key, label: TIER_LABELS[key], count: s.byTier[key], max: s.total }))
})

const statusRows = computed(() => {
  return Object.entries(summary.value.byStatus)
    .map(([key, count]) => ({ key, count, label: STATUS_LABELS[key as GoalStatus] ?? key }))
    .filter(r => r.count > 0)
    .sort((a, b) => b.count - a.count)
})

function tierPct(t: { count: number; max: number }): string {
  if (!t.max) return '0%'
  return `${Math.max(4, Math.round((t.count / t.max) * 100))}%`
}

function domainLabel(domain: string): string {
  return DOMAIN_LABELS[domain as keyof typeof DOMAIN_LABELS] ?? domain
}

function healthLabel(level: string): string {
  if (level === 'critical') return '危急'
  if (level === 'warning') return '关注'
  return '健康'
}
</script>

<style scoped>
.gbp {
  border: 1px solid rgba(139, 155, 122, 0.25);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  background: rgba(20, 24, 20, 0.35);
  margin-top: var(--hf-s-lg);
}
.gbp-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
  flex-wrap: wrap;
}
.gbp-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.gbp-badge {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
}
.gbp-block {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(139, 155, 122, 0.14);
  margin-top: var(--hf-s-md);
}
.gbp-block--first { margin-top: 0; }
.gbp-block:first-child { margin-top: 0; }
.gbp-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6);
  margin-bottom: var(--hf-s-md);
  letter-spacing: 0.05em;
}
.gbp-sumstats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}
.gbp-sum {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--hf-s-sm) var(--hf-s-xs);
  background: rgba(10, 12, 10, 0.5);
  border-radius: var(--hf-r-md);
}
.gbp-sum b {
  font-size: var(--hf-f-xl);
  color: rgb(var(--hf-ink-warm-232-228-216-rgb));
}
.gbp-sum span {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55);
  margin-top: var(--hf-s-xxs);
}
.gbp-tiers { margin-top: var(--hf-s-md); }
.gbp-tier {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.gbp-tier-label { width: 40px; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.7); }
.gbp-tier-track { flex: 1; height: 8px; background: var(--hf-overlay-white-3); border-radius: var(--hf-r-xs); overflow: hidden; }
.gbp-tier-fill { height: 100%; background: linear-gradient(90deg, #6a7a5a, #a8b892); border-radius: var(--hf-r-xs); }
.gbp-tier-num { width: 20px; text-align: right; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.7); }
.gbp-status-chips { display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); }
.gbp-chip {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-badge);
  border: 1px solid rgba(139, 155, 122, 0.3);
  background: rgba(10, 12, 10, 0.4);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.75);
  font-size: var(--hf-f-xs);
}
.gbp-list { list-style: none; margin: 0; padding: 0; }
.gbp-li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-xxs);
  border-bottom: 1px dashed rgba(139, 155, 122, 0.12);
  font-size: var(--hf-f-sm);
}
.gbp-li:last-child { border-bottom: none; }
.gbp-list--old { max-height: 200px; overflow-y: auto; }
.gbp-li-title { color: rgb(var(--hf-ink-warm-232-228-216-rgb)); }
.gbp-li-meta { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.5); }
.gbp-li-tag {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
}
.gbp-li-tag--warning { color: #c4a05a; background: rgba(196, 160, 90, 0.15); }
.gbp-li-tag--critical { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.15); }
.gbp-li-tag--healthy { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15); }
.gbp-hint { margin: 0; color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.55); font-size: var(--hf-f-xs); }

/* W2 A4 第67批：同 gv-panel 变体——.gbp rgba(20,24,20,0.35) 浅底叠中灰 rgb(166,166,162)，
   .gbp-block var(--bg-surface) 叠浅灰 rgb(211,211,208)，低 α 暖墨物理无解。
   浅底翻浅面 + 文字翻深墨；深底 base 一字不改（值守恒）。 */
[data-bg="light"] .gbp { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92); }
[data-bg="light"] .gbp-block { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92); }

[data-bg="light"] .gbp-badge,
[data-bg="light"] .gbp-block-label,
[data-bg="light"] .gbp-hint { color: rgba(43, 38, 32, 0.82); }

/* 第67批补漏：.gbp-sum background rgba(10,12,10,0.5) 浅底叠 rgb(110,111,109) 深卡，
   其无 class 的标签 span（探针前缀抓不到）仍 1.6:1；b 为硬编码暖白 #e8e4d8，翻浅面后须一并翻深墨防新回归。 */
[data-bg="light"] .gbp-sum { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92); }
[data-bg="light"] .gbp-sum b { color: #2b2620; }
[data-bg="light"] .gbp-sum span { color: rgba(43, 38, 32, 0.82); }
</style>