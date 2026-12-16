<template>
  <section class="cap">
    <div class="hf-panel-head cap-head">
      <div class="cap-title-wrap">
        <span class="hf-panel-title cap-title">🕸 业脉档案</span>
        <span class="hf-panel-sub cap-sub">每一根关系的线，都是职业这棵树的根</span>
      </div>
      <span class="cap-tag">{{ health.label }}</span>
    </div>

    <!-- 业脉圆环 + 三轴 -->
    <div class="cap-main">
      <div class="cap-ring" :style="{ background: ringStyle }">
        <span class="cap-ring-num">{{ health.score }}<i>/100</i></span>
      </div>
      <div class="cap-axes">
        <div class="cap-axis">
          <span class="cap-axis-label">广度</span>
          <div class="cap-bar"><i :style="{ width: health.breadth + '%' }"></i></div>
          <b>{{ health.breadth }}</b>
        </div>
        <div class="cap-axis">
          <span class="cap-axis-label">深度</span>
          <div class="cap-bar"><i :style="{ width: health.depth + '%' }"></i></div>
          <b>{{ health.depth }}</b>
        </div>
        <div class="cap-axis">
          <span class="cap-axis-label">活力</span>
          <div class="cap-bar"><i :style="{ width: health.vitality + '%' }"></i></div>
          <b>{{ health.vitality }}</b>
        </div>
      </div>
    </div>

    <!-- 概览指标 -->
    <div class="cap-metrics">
      <div class="cap-metric"><b>{{ ov.totalContacts }}</b><span>联系人</span></div>
      <div class="cap-metric"><b>{{ ov.coreContacts }}</b><span>核心圈</span></div>
      <div class="cap-metric"><b>{{ ov.activeProjects }}</b><span>在途项目</span></div>
      <div class="cap-metric"><b>{{ ov.avgAffinity }}</b><span>均亲密度</span></div>
      <div class="cap-metric"><b>{{ ov.totalConnections }}</b><span>连接</span></div>
    </div>

    <!-- 圈层分布 -->
    <div v-if="ov.totalContacts" class="cap-block">
      <span class="cap-block-label">圈层分布</span>
      <div v-for="t in tiers" :key="t.key" class="cap-row">
        <span class="cap-row-label">{{ t.label }}</span>
        <div class="cap-row-bar">
          <i :style="{ width: t.pct + '%', background: t.color }"></i>
        </div>
        <span class="cap-row-count">{{ t.count }}</span>
      </div>
    </div>

    <!-- 亲密度分档 -->
    <div v-if="ov.totalContacts" class="cap-block">
      <span class="cap-block-label">亲密度分档</span>
      <div v-for="b in bucketList" :key="b.key" class="cap-row">
        <span class="cap-row-label">{{ b.label }}</span>
        <div class="cap-row-bar">
          <i :style="{ width: b.pct + '%', background: b.color }"></i>
        </div>
        <span class="cap-row-count">{{ b.count }}</span>
      </div>
    </div>

    <!-- 角色构成 -->
    <div v-if="nodes.length" class="cap-block">
      <span class="cap-block-label">角色构成</span>
      <div v-for="n in nodes" :key="n.key" class="cap-row">
        <span class="cap-row-label">{{ n.icon }} {{ n.label }}</span>
        <div class="cap-row-bar">
          <i :style="{ width: n.pct + '%', background: n.color }"></i>
        </div>
        <span class="cap-row-count">{{ n.count }}</span>
      </div>
    </div>

    <!-- 项目状态 -->
    <div v-if="ov.totalProjects" class="cap-block">
      <span class="cap-block-label">项目状态</span>
      <div v-for="s in statuses" :key="s.key" class="cap-row">
        <span class="cap-row-label">{{ s.label }}</span>
        <div class="cap-row-bar">
          <i :style="{ width: s.pct + '%', background: s.color }"></i>
        </div>
        <span class="cap-row-count">{{ s.count }}</span>
      </div>
    </div>

    <!-- 连接类型 -->
    <div v-if="connections.length" class="cap-block">
      <span class="cap-block-label">连接类型</span>
      <div v-for="c in connRows" :key="c.key" class="cap-row">
        <span class="cap-row-label">{{ c.icon }} {{ c.label }}</span>
        <div class="cap-row-bar">
          <i :style="{ width: c.pct + '%', background: c.color }"></i>
        </div>
        <span class="cap-row-count">{{ c.count }}</span>
      </div>
    </div>

    <!-- 温和洞察 -->
    <ul v-if="insights.length" class="cap-insights">
      <li v-for="(s, i) in insights" :key="i">{{ s }}</li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import type { CareerContact, CareerProject, CareerConnection } from '../modules/career/career'
import {
  careerOverview,
  careerTierRows,
  careerNodeRows,
  affinityBuckets,
  careerStatusRows,
  careerConnRows,
  careerHealth,
  careerInsights,
} from '../modules/career/career-analytics'

const props = defineProps<{ contacts: CareerContact[]; projects: CareerProject[]; connections: CareerConnection[] }>()

const ov = ref(careerOverview([], [], []))
const tiers = ref(careerTierRows([]))
const nodes = ref(careerNodeRows([]))
const buckets = ref(affinityBuckets([]))
const statuses = ref(careerStatusRows([]))
const connRows = ref(careerConnRows([]))
const health = ref(careerHealth([], [], []))
const insights = ref<string[]>([])

function refresh() {
  ov.value = careerOverview(props.contacts, props.projects, props.connections)
  tiers.value = careerTierRows(props.contacts)
  nodes.value = careerNodeRows(props.contacts, 8)
  buckets.value = affinityBuckets(props.contacts)
  statuses.value = careerStatusRows(props.projects)
  connRows.value = careerConnRows(props.connections)
  health.value = careerHealth(props.contacts, props.projects, props.connections)
  insights.value = careerInsights(props.contacts, props.projects, props.connections, 4)
}

watch(
  () => [props.contacts, props.projects, props.connections],
  () => refresh(),
  { deep: true }
)

const bucketList = computed(() => [buckets.value.high, buckets.value.mid, buckets.value.low])

// 业脉圆环：低→荒土褐，高→繁木青金
const ringStyle = computed(() => {
  const s = health.value.score
  const hue = s >= 80 ? 150 : s >= 60 ? 130 : s >= 40 ? 34 : 22
  return `conic-gradient(hsl(${hue} 55% 55%) ${s * 3.6}deg, rgba(var(--accent-rgb), 0.08) ${s * 3.6}deg)`
})

refresh()
</script>

<style scoped>
.cap {
  margin: var(--hf-s-sm) 0 0;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg, rgba(18, 14, 11, 0.6));
  border: 1px solid var(--border, var(--hf-overlay-white-6));
}
.cap-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.cap-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.cap-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high, rgba(var(--text-primary-rgb), 0.88)); }
/* W2 第七批：原 rgba(var(--accent-rgb),0.45) 探针报 4.4 但为高估——探针丢弃字色
   alpha，真实深态仅 1.88（0.45 稀释把强调色拖向卡底）。改 --accent-text（运行时按
   主题重算：深态提亮版 rgb(157,145,244) 实测 6.55 / 浅态加深版 rgb(32,20,123) 实测 14.0）。 */
.cap-sub { font-size: var(--hf-f-xs); color: var(--accent-text); }
.cap-tag { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.12); color: #e0b88a; white-space: nowrap; }
/* W2 第七批：tag 底 = accent 12% 叠卡（浅态实测 rgb(225,223,234)），#e0b88a 浅态 1.40。
   深态卡底暗（实测 8.3）不动；浅态覆写为 --text-primary（实测 13.0）。 */
[data-bg="light"] .cap-tag { color: var(--text-primary); }

.cap-main { display: flex; align-items: center; gap: var(--hf-s-xl); margin-bottom: var(--hf-s-lg); }
.cap-ring {
  width: 92px; height: 92px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  position: relative; flex-shrink: 0;
}
.cap-ring::before { content: ''; position: absolute; inset: var(--hf-s-sm); border-radius: 50%; background: rgba(18, 14, 11, 0.92); }
.cap-ring-num { position: relative; font-size: var(--hf-f-xl); font-weight: var(--hf-fw-regular); color: #ecd6b5; letter-spacing: 0.5px; }
.cap-ring-num i { font-style: normal; font-size: var(--hf-f-micro); opacity: 0.5; }

.cap-axes { flex: 1; display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.cap-axis { display: flex; align-items: center; gap: var(--hf-s-sm); }
.cap-axis-label { width: 34px; font-size: var(--hf-f-xs); color: var(--w2-cap-axis-label-fg, rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55)); flex-shrink: 0; }
.cap-bar { flex: 1; height: 6px; border-radius: var(--hf-r-pill); background: var(--bg-card, var(--hf-overlay-white-3)); overflow: hidden; }
.cap-bar i { display: block; height: 100%; border-radius: var(--hf-r-pill); background: linear-gradient(90deg, hsl(130 55% 55%), hsl(38 60% 62%)); }
.cap-axis b { width: 26px; text-align: right; font-size: var(--hf-f-xs); font-weight: var(--hf-fw-medium); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.7); }

.cap-metrics { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.cap-metric { flex: 1; display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); padding: var(--hf-s-sm) var(--hf-s-xs); border-radius: var(--hf-r-md); background: var(--bg-card, var(--bg-surface)); }
.cap-metric b { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: var(--text-high, rgba(var(--text-primary-rgb), 0.88)); }
.cap-metric span { font-size: var(--hf-f-micro); color: var(--w2-cap-metric-span-fg, rgba(var(--hf-ink-warm-232-221-208-rgb), 0.65)); }

/* W2 第七批：圈层/亲密度/角色构成的块标签原为 rgba(var(--accent-rgb),0.5)
   （b3 迁移漏网），收敛为 --accent-text（深底提亮 / 浅底加深）。 */
.cap-block { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
.cap-block-label { font-size: var(--hf-f-xs); letter-spacing: 1px; color: var(--accent-text); margin-bottom: var(--hf-s-xxs); }
.cap-row { display: flex; align-items: center; gap: var(--hf-s-sm); }
.cap-row-label { width: 72px; font-size: var(--hf-f-xs); color: var(--w2-cap-row-label-fg, rgba(var(--hf-ink-warm-232-221-208-rgb), 0.65)); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cap-row-bar { flex: 1; height: 7px; border-radius: var(--hf-r-pill); background: var(--bg-card, var(--hf-overlay-white-3)); overflow: hidden; }
.cap-row-bar i { display: block; height: 100%; border-radius: var(--hf-r-pill); transition: width var(--hf-motion-3xl) var(--hf-ease-spring); }
.cap-row-count { width: 26px; text-align: right; font-size: var(--hf-f-xs); color: var(--w2-cap-row-count-fg, rgba(var(--hf-ink-warm-232-221-208-rgb), 0.65)); }

.cap-insights { list-style: none; margin: 0; padding: var(--hf-s-md) 0 0; border-top: 1px dashed rgba(var(--accent-rgb), 0.14); display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.cap-insights li { font-size: var(--hf-f-xs); line-height: 1.65; color: var(--w2-cap-insights-li-fg, rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6)); }
.cap-insights li::before { content: '· '; color: rgba(var(--accent-rgb), 0.85); }


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .cap-axis-label { --w2-cap-axis-label-fg: rgba(62, 52, 40, 0.9); }
[data-bg="light"] .cap-row-count { --w2-cap-row-count-fg: rgba(62, 52, 40, 0.9); }
/* 浅底：原 0.4/0.65 alpha 压白卡仅 2.21/4.11 ⇒ 0.9 抬到 8.82/8.66；深底 fallback 不动 */
[data-bg="light"] .cap-metric span { --w2-cap-metric-span-fg: rgba(62, 52, 40, 0.9); }
[data-bg="light"] .cap-row-label { --w2-cap-row-label-fg: rgba(62, 52, 40, 0.9); }
[data-bg="light"] .cap-insights li { --w2-cap-insights-li-fg: rgba(62, 52, 40, 0.9); }
</style>