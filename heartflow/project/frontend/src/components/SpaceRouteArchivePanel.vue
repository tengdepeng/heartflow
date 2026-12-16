<template>
  <section class="spr-panel" aria-label="空间 · 路线谱">
    <header class="hf-panel-head spr-head">
      <div>
        <span class="hf-panel-title spr-title">◈ 空间 · 路线谱</span>
        <span class="hf-panel-sub spr-sub">基于空间模板与编排规则的路由构成与访问分析</span>
      </div>
      <div class="spr-actions">
        <button class="hf-btn" @click="syncFromGraph">⟳ 同步房间布线</button>
        <button class="hf-btn hf-btn--ghost" @click="resetAll">重置</button>
      </div>
    </header>

    <!-- 概览统计 -->
    <div class="spr-stats">
      <div class="spr-stat">
        <b class="spr-stat-num">{{ routeStats.totalRoutes }}</b>
        <span class="spr-stat-label">路线总数</span>
      </div>
      <div class="spr-stat">
        <b class="spr-stat-num">{{ routeStats.activeRoutes }}</b>
        <span class="spr-stat-label">启用中</span>
      </div>
      <div class="spr-stat">
        <b class="spr-stat-num">{{ routeStats.totalAccesses }}</b>
        <span class="spr-stat-label">累计访问</span>
      </div>
      <div class="spr-stat">
        <b class="spr-stat-num">{{ routeStats.avgLoadTimeMs }}<i>ms</i></b>
        <span class="spr-stat-label">平均加载</span>
      </div>
    </div>

    <!-- 加载策略分布 -->
    <div class="spr-block">
      <h4 class="spr-block-title">加载策略分布</h4>
      <div class="spr-strategy">
        <div v-for="s in strategyRows" :key="s.strategy" class="spr-strategy-row">
          <span class="spr-strategy-label">{{ s.label }}</span>
          <span class="spr-strategy-track"><i :style="{ width: s.percent + '%' }"></i></span>
          <span class="spr-strategy-val">{{ s.count }}</span>
        </div>
      </div>
    </div>

    <!-- 来源构成 -->
    <div class="spr-block">
      <h4 class="spr-block-title">来源构成</h4>
      <div class="spr-source">
        <span v-for="s in sourceRows" :key="s.source" class="spr-source-chip">
          {{ s.label }}<i>{{ s.count }}</i>
        </span>
      </div>
    </div>

    <!-- 热门 / 最近 / 最慢 -->
    <div class="spr-grid">
      <div class="spr-block">
        <h4 class="spr-block-title">热门路线</h4>
        <ul v-if="hotRoutes.length" class="spr-list">
          <li v-for="(r, idx) in hotRoutes" :key="'hot_' + r.name" class="spr-row">
            <span class="spr-rank">{{ idx + 1 }}</span>
            <span class="spr-row-name">{{ r.name }}</span>
            <span class="spr-row-meta">{{ r.path }}</span>
            <b class="spr-row-val">{{ r.accessCount }}</b>
          </li>
        </ul>
        <p v-else class="spr-empty">尚无访问热度数据</p>
      </div>

      <div class="spr-block">
        <h4 class="spr-block-title">最近访问</h4>
        <ul v-if="recentRoutes.length" class="spr-list">
          <li v-for="r in recentRoutes" :key="'recent_' + r.name" class="spr-row">
            <span class="spr-dot" />
            <span class="spr-row-name">{{ r.name }}</span>
            <span class="spr-row-meta spr-row-time">{{ fmtTime(r.lastAccessedAt) }}</span>
          </li>
        </ul>
        <p v-else class="spr-empty">暂无最近访问</p>
      </div>

      <div class="spr-block">
        <h4 class="spr-block-title">加载最慢</h4>
        <ul v-if="slowestRoutes.length" class="spr-list">
          <li v-for="r in slowestRoutes" :key="'slow_' + r.name" class="spr-row">
            <span class="spr-slow">{{ r.avgLoadTimeMs }}ms</span>
            <span class="spr-row-name">{{ r.name }}</span>
          </li>
        </ul>
        <p v-else class="spr-empty">暂无加载耗时数据</p>
      </div>
    </div>

    <!-- 接入动态 -->
    <div class="spr-block">
      <h4 class="spr-block-title">接入动态</h4>
      <ul v-if="recentEvents.length" class="spr-events">
        <li v-for="e in recentEvents" :key="e.timestamp + e.routeName" class="spr-event">
          <span class="spr-event-type" :class="'spr-et--' + e.type">{{ eventTypeLabel(e.type) }}</span>
          <span class="spr-event-name">{{ e.routeName }}</span>
          <span :class="['spr-event-flag', e.success ? 'is-ok' : 'is-fail']">{{ e.success ? '✓' : '✗' }}</span>
          <span class="spr-event-time">{{ fmtTime(e.timestamp) }}</span>
        </li>
      </ul>
      <p v-else class="spr-empty">暂无接入动态</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  useDynamicRoutes,
  LOAD_STRATEGY_LABELS,
} from '../modules/space/dynamic-routes'
import type {
  RouteLoadStrategy,
  RouteSource,
  RouteRegistrationEvent,
} from '../modules/space/dynamic-routes'

const routeStore = useDynamicRoutes()

const routeStats = computed(() => routeStore.routeStats.value)
const routesByStrategy = computed(() => routeStore.routesByStrategy.value)
const routesBySource = computed(() => routeStore.routesBySource.value)
const recentEvents = computed(() => routeStore.recentEvents.value)
const hotRoutes = computed(() => routeStore.getHotRoutes(5))
const recentRoutes = computed(() => routeStore.getRecentRoutes(5))
const slowestRoutes = computed(() => routeStore.getSlowestRoutes(5))

const STRATEGY_ORDER: RouteLoadStrategy[] = ['eager', 'lazy', 'preload', 'idle']
const strategyRows = computed(() => {
  const total = Math.max(routeStats.value.totalRoutes, 1)
  return STRATEGY_ORDER.map(strategy => ({
    strategy,
    label: LOAD_STRATEGY_LABELS[strategy],
    count: routesByStrategy.value[strategy].length,
    percent: Math.round((routesByStrategy.value[strategy].length / total) * 100),
  }))
})

const SOURCE_LABEL: Record<RouteSource, string> = {
  static: '静态',
  dynamic: '动态',
  template: '模板',
  plugin: '插件',
  user: '用户',
}
const SOURCE_ORDER: RouteSource[] = ['static', 'dynamic', 'template', 'plugin', 'user']
const sourceRows = computed(() =>
  SOURCE_ORDER.map(source => ({
    source,
    label: SOURCE_LABEL[source],
    count: routesBySource.value[source].length,
  })).filter(s => s.count > 0),
)

const EVENT_LABEL: Record<RouteRegistrationEvent['type'], string> = {
  register: '注册',
  unregister: '注销',
  update: '更新',
  preload: '预加载',
}
function eventTypeLabel(t: RouteRegistrationEvent['type']): string {
  return EVENT_LABEL[t] ?? t
}

function fmtTime(iso?: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function syncFromGraph(): void {
  routeStore.initializeStaticRoutes()
}

function resetAll(): void {
  routeStore.reset()
}
</script>

<style scoped>
.spr-panel {
  margin: var(--hf-s-lg) 0;
  padding: var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: rgba(32, 38, 30, 0.4);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}
.spr-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-md);
}
.spr-title {
  display: block;
  font-size: var(--hf-f-base);
  letter-spacing: 2px;
  color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.85);
}
.spr-sub { display: block; font-size: var(--hf-f-xs); opacity: 0.6; margin-top: var(--hf-s-xs); }
.spr-actions { display: flex; gap: var(--hf-s-xs); flex-shrink: 0; }
.spr-btn {
  padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm); cursor: pointer; font-size: var(--hf-f-xs);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25); background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.14);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb)); font-family: inherit;
}
.spr-btn:hover { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.24); }
.spr-btn--ghost { background: transparent; color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.6); }

.spr-stats {
  display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--hf-s-sm);
}
.spr-stat {
  display: flex; flex-direction: column; gap: var(--hf-s-xxs);
  padding: var(--hf-s-md) var(--hf-s-md); border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1); border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08);
}
.spr-stat-num { font-size: var(--hf-f-xl); font-weight: var(--hf-fw-semibold); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); line-height: 1.1; }
.spr-stat-num i { font-style: normal; font-size: var(--hf-f-xs); opacity: 0.6; margin-left: var(--hf-s-xxs); }
.spr-stat-label { font-size: var(--hf-f-xs); opacity: 0.55; }

.spr-block {
  padding: var(--hf-s-md); border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1); border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.06);
}
.spr-block-title { margin: 0 0 var(--hf-s-sm); font-size: var(--hf-f-xs); letter-spacing: 1px; color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.75); }
.spr-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--hf-s-sm); }

.spr-strategy { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.spr-strategy-row { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); }
.spr-strategy-label { width: 58px; text-align: right; opacity: 0.65; flex-shrink: 0; }
.spr-strategy-track {
  flex: 1; height: 5px; border-radius: var(--hf-r-hair); overflow: hidden;
  background: var(--hf-overlay-white-4);
}
.spr-strategy-track i {
  display: block; height: 100%; border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, rgba(var(--hf-ink-moss-138-154-122-rgb), 0.45), rgb(var(--hf-ink-moss-138-154-122-rgb)));
}
.spr-strategy-val { width: 20px; text-align: right; opacity: 0.7; font-variant-numeric: tabular-nums; }

.spr-source { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.spr-source-chip {
  padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); font-size: var(--hf-f-xs);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08); border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.14);
  color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.8);
}
.spr-source-chip i { font-style: normal; opacity: 0.55; margin-left: var(--hf-s-xs); }

.spr-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.spr-row { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); }
.spr-rank {
  width: 20px; height: 20px; border-radius: var(--hf-r-xs); flex-shrink: 0;
  display: inline-flex; align-items: center; justify-content: center;
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.14); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); font-size: var(--hf-f-xs);
}
.spr-dot { width: 7px; height: 7px; border-radius: 50%; background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.5); flex-shrink: 0; }
.spr-row-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.9); }
.spr-row-meta { font-size: var(--hf-f-xs); opacity: 0.6; flex-shrink: 0; }
.spr-row-time { font-variant-numeric: tabular-nums; }
.spr-row-val { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); flex-shrink: 0; }
.spr-slow { font-size: var(--hf-f-xs); color: #e0b060; flex-shrink: 0; }
.spr-empty { font-size: var(--hf-f-xs); opacity: 0.6; margin: 0; }

.spr-events { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.spr-event { display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); }
.spr-event-type {
  padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-xs); font-size: var(--hf-f-xs); flex-shrink: 0;
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1); color: rgba(var(--hf-ink-warm-232-228-216-rgb), 0.8);
}
.spr-et--unregister { background: rgba(224, 96, 96, 0.12); color: #e08080; }
.spr-et--update { background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.12); color: rgb(var(--hf-ink-warm-232-192-96-rgb)); }
.spr-et--preload { background: rgba(159, 198, 255, 0.1); color: #9fc6ff; }
.spr-event-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.spr-event-flag { flex-shrink: 0; }
.spr-event-flag.is-ok { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.spr-event-flag.is-fail { color: #e08080; }
.spr-event-time { font-size: var(--hf-f-xs); opacity: 0.45; flex-shrink: 0; font-variant-numeric: tabular-nums; }

@media (max-width: 720px) {
  .spr-stats { grid-template-columns: repeat(2, 1fr); }
  .spr-grid { grid-template-columns: 1fr; }
  .spr-head { flex-direction: column; }
}

/* 第56批 A4：.spr-panel rgba(--,0.4) 浅底叠出 rgb(157,158,152) 中灰卡；苔绿原色与 opacity 弱化全崩。
   浅底翻卡底为浅面 + 去 opacity 改深墨 + 苔绿翻深绿；深底值守恒。 */
[data-bg="light"] .spr-panel { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.85); border-color: rgba(43, 38, 32, 0.16); }
[data-bg="light"] .spr-btn,
[data-bg="light"] .spr-stat-num,
[data-bg="light"] .spr-rank,
[data-bg="light"] .spr-row-val,
[data-bg="light"] .spr-event-flag.is-ok { color: #2f6b32; }
[data-bg="light"] .spr-sub,
[data-bg="light"] .spr-stat-label,
[data-bg="light"] .spr-strategy-label,
[data-bg="light"] .spr-strategy-val,
[data-bg="light"] .spr-row-meta,
[data-bg="light"] .spr-empty,
[data-bg="light"] .spr-event-time,
[data-bg="light"] .spr-source-chip i { opacity: 1; color: rgba(43, 38, 32, 0.88); }
[data-bg="light"] .spr-title,
[data-bg="light"] .spr-block-title,
[data-bg="light"] .spr-row-name,
[data-bg="light"] .spr-source-chip,
[data-bg="light"] .spr-event-type { color: rgba(43, 38, 32, 0.9); }
[data-bg="light"] .spr-btn--ghost { color: rgba(43, 38, 32, 0.85); }
</style>