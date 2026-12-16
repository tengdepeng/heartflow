<template>
  <section class="bap">
    <div class="hf-panel-head bap-head">
      <span class="hf-panel-title bap-title">🧭 技能分析</span>
      <span v-if="health.healthScore > 0" class="bap-tag" :style="{ '--bap-tag-src': healthColor(health.healthScore) }">
        健康 {{ health.healthScore }} 分
      </span>
      <span v-else class="bap-tag">行囊尚空</span>
    </div>

    <!-- 技能健康度 -->
    <div class="bap-block">
      <div class="bap-block-title">技能健康度</div>
      <div class="bap-health-grid">
        <div class="bap-health-ring" :style="{ '--score': health.healthScore }">
          <div class="bap-ring-inner">
            <b>{{ health.healthScore }}</b>
            <span>综合</span>
          </div>
        </div>
        <div class="bap-health-metrics">
          <div class="bap-metric"><b>{{ health.totalItems }}</b><span>总物品</span></div>
          <div class="bap-metric"><b>{{ health.avgProficiency }}%</b><span>平均熟练</span></div>
          <div class="bap-metric"><b>{{ health.masteredItems }}</b><span>已精通</span></div>
          <div class="bap-metric"><b>{{ health.weakItems }}</b><span>薄弱</span></div>
          <div class="bap-metric"><b>{{ pct(health.diversity) }}</b><span>多样性</span></div>
        </div>
      </div>
    </div>

    <!-- 技能雷达 -->
    <div class="bap-block">
      <div class="bap-block-title">技能雷达</div>
      <div v-if="radar.length" class="bap-radar">
        <div v-for="r in radar" :key="r.category" class="bap-radar-row">
          <span class="bap-radar-icon">{{ catIcon(r.category) }}</span>
          <span class="bap-radar-label">{{ r.label }}</span>
          <div class="bap-radar-bar">
            <i :style="{ width: r.proficiency + '%', background: catColor(r.category) }"></i>
          </div>
          <span class="bap-radar-val">{{ r.proficiency }}%</span>
        </div>
      </div>
      <p v-else class="bap-empty">还没有技能分类，先添加物品吧。</p>
    </div>

    <!-- 成长趋势 -->
    <div class="bap-block">
      <div class="bap-block-title">
        成长趋势
        <button class="bap-snap-btn" @click="snapGrowth" title="记录今日成长快照">记录今日</button>
      </div>
      <div v-if="trend.length > 1" class="bap-chart">
        <svg :viewBox="`0 0 ${W} ${H}`" class="bap-svg" preserveAspectRatio="none">
          <defs>
            <linearGradient id="bap-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="rgba(138,154,122,0.28)" />
              <stop offset="100%" stop-color="rgba(138,154,122,0)" />
            </linearGradient>
          </defs>
          <polygon :points="areaPoints" fill="url(#bap-fill)" />
          <polyline :points="linePoints" fill="none" stroke="rgba(138,154,122,0.7)" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" />
        </svg>
        <div class="bap-chart-meta">
          <span>当前均熟 {{ currentAvg }}%</span>
          <span>较首日 {{ trendDelta >= 0 ? '+' : '' }}{{ trendDelta }}%</span>
        </div>
      </div>
      <p v-else class="bap-empty">记录几次成长快照后，趋势会在这里展开。</p>
    </div>

    <!-- 熟练度预测 -->
    <div v-if="predictions.length" class="bap-block">
      <div class="bap-block-title">熟练度预测</div>
      <div class="bap-predictions">
        <div v-for="p in predictions.slice(0, 5)" :key="p.category" class="bap-pred-row">
          <span class="bap-pred-label">{{ p.label }}</span>
          <div class="bap-pred-bars">
            <span class="bap-pred-bar" :style="{ width: p.currentProficiency + '%', background: catColor(p.category) }"></span>
            <span class="bap-pred-bar bap-pred-bar--future" :style="{ width: p.predicted90Days + '%' }"></span>
          </div>
          <span class="bap-pred-val">{{ p.currentProficiency }}% → {{ p.predicted90Days }}%</span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useBagStore, useBagAnalytics, CATEGORY_TYPES } from '../modules/bag'

const store = useBagStore()
const { calculateSkillRadar, calculateSkillHealth, getGrowthTrend, recordGrowthPoint, predictProficiency } = useBagAnalytics()

const categories = computed(() => store.categories)
const radar = computed(() => calculateSkillRadar(categories.value))
const health = computed(() => calculateSkillHealth(categories.value))
const trend = computed(() => getGrowthTrend(90))
const predictions = computed(() => predictProficiency(categories.value))

const W = 320
const H = 72

const linePoints = computed(() => {
  const pts = trend.value
  if (pts.length < 2) return ''
  const max = Math.max(...pts.map(p => p.avgProficiency), 1)
  return pts.map((p, i) => {
    const x = (i / (pts.length - 1)) * W
    const y = H - (p.avgProficiency / max) * (H - 8) - 4
    return `${x.toFixed(1)},${y.toFixed(1)}`
  }).join(' ')
})

const areaPoints = computed(() => {
  const line = linePoints.value
  if (!line) return ''
  const pts = line.split(' ')
  return `${pts[0].split(',')[0]},${H} ${line} ${pts[pts.length - 1].split(',')[0]},${H}`
})

const currentAvg = computed(() => trend.value.length ? trend.value[trend.value.length - 1].avgProficiency : 0)
const trendDelta = computed(() => {
  const t = trend.value
  if (t.length < 2) return 0
  return t[t.length - 1].avgProficiency - t[0].avgProficiency
})

function catIcon(cat: string): string {
  return CATEGORY_TYPES.find(t => t.value === cat)?.icon ?? '🔧'
}

function catColor(cat: string): string {
  return CATEGORY_TYPES.find(t => t.value === cat)?.color ?? '#c8a060'
}

function healthColor(score: number): string {
  if (score >= 70) return '#8a9a7a'
  if (score >= 50) return '#c9a86a'
  if (score >= 30) return '#d0a05a'
  return '#c46a5a'
}

function pct(r: number): string {
  return Math.round(r * 100) + '%'
}

function snapGrowth() {
  recordGrowthPoint(categories.value)
}
</script>

<style scoped>
.bap {
  position: relative;
  z-index: var(--hf-z-raised);
  margin: var(--hf-s-xl) var(--hf-s-3xl) 0;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
}

.bap-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-md);
}

.bap-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 2px;
  color: rgba(var(--accent-text-rgb), 0.85);
}

.bap-tag {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  color: var(--w2-bap-tag-fg, var(--bap-tag-src, inherit));
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
}

.bap-block {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.03);
  border: 1px solid rgba(var(--accent-rgb), 0.07);
  margin-bottom: var(--hf-s-md);
}

.bap-block:last-child { margin-bottom: 0; }

.bap-block-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--hf-f-xs);
  letter-spacing: 2px;
  color: var(--w2-bap-block-title-fg, var(--accent-text));
  margin-bottom: var(--hf-s-sm);
}

.bap-snap-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: rgba(var(--accent-rgb), 0.06);
  color: var(--w2-bap-snap-btn-fg, var(--accent-text));
  cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}

.bap-snap-btn:hover { background: rgba(var(--accent-rgb), 0.12); }

/* 健康度 */
.bap-health-grid {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xl);
}

.bap-health-ring {
  flex: 0 0 88px;
  width: 88px;
  height: 88px;
  border-radius: 50%;
  background: conic-gradient(var(--accent) calc(var(--score) * 1%), rgba(var(--accent-rgb), 0.08) 0);
  display: flex;
  align-items: center;
  justify-content: center;
}

.bap-ring-inner {
  width: 66px;
  height: 66px;
  border-radius: 50%;
  background: var(--card-bg);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-xxs);
}

.bap-ring-inner b { font-size: var(--hf-f-xl); font-weight: var(--hf-fw-semibold); color: var(--accent); }
.bap-ring-inner span { font-size: var(--hf-f-micro); color: rgba(var(--accent-text-rgb), 0.85); }

.bap-health-metrics {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(64px, 1fr));
  gap: var(--hf-s-sm);
}

.bap-metric {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.05);
}

.bap-metric b { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); color: var(--accent); }
.bap-metric span { font-size: var(--hf-f-micro); color: rgba(var(--accent-text-rgb), 0.85); }

/* 雷达 */
.bap-radar {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.bap-radar-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
}

.bap-radar-icon { flex: 0 0 18px; text-align: center; }
.bap-radar-label { flex: 0 0 64px; }
.bap-radar-bar { flex: 1; height: 7px; border-radius: var(--hf-r-xs); background: rgba(var(--accent-rgb), 0.08); overflow: hidden; }
.bap-radar-bar i { display: block; height: 100%; border-radius: var(--hf-r-xs); transition: width var(--hf-motion-2xl); }
.bap-radar-val { flex: 0 0 36px; text-align: right; }

/* 趋势 */
.bap-chart { position: relative; }
.bap-svg { width: 100%; height: 72px; display: block; }

.bap-chart-meta {
  display: flex;
  justify-content: space-between;
  margin-top: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

/* 预测 */
.bap-predictions {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.bap-pred-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
}

.bap-pred-label { flex: 0 0 64px; }
.bap-pred-bars { flex: 1; display: flex; gap: var(--hf-s-xxs); height: 7px; border-radius: var(--hf-r-xs); background: rgba(var(--accent-rgb), 0.06); overflow: hidden; }
.bap-pred-bar { display: block; height: 100%; border-radius: var(--hf-r-xs); transition: width var(--hf-motion-2xl); }
.bap-pred-bar--future { background: rgba(var(--accent-rgb), 0.25); }
.bap-pred-val { flex: 0 0 84px; text-align: right; }

.bap-empty {
  font-size: var(--hf-f-xs);
  color: var(--w2-bap-empty-fg, var(--accent-text));
  margin: 0;
  line-height: 1.6;
}

@media (max-width: 639px) {
  .bap { margin: var(--hf-s-lg) var(--hf-s-lg) 0; padding: var(--hf-s-md); }
  .bap-health-grid { flex-direction: column; align-items: stretch; }
  .bap-health-ring { align-self: center; }
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .bap-block-title { --w2-bap-block-title-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .bap-radar-label { color: rgba(var(--hf-ink-azure-32-20-123-rgb), 0.9); }
[data-bg="light"] .bap-radar-val { color: rgba(var(--hf-ink-azure-32-20-123-rgb), 0.9); }
[data-bg="light"] .bap-snap-btn { --w2-bap-snap-btn-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .bap-empty { --w2-bap-empty-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .bap-pred-label { color: rgba(var(--hf-ink-azure-32-20-123-rgb), 0.9); }
[data-bg="light"] .bap-pred-val { color: rgba(var(--hf-ink-azure-32-20-123-rgb), 0.9); }
[data-bg="light"] .bap-tag { --w2-bap-tag-fg: #7a5916; } /* 内联金 rgb(208,160,90)=1.98 → 深金 5.35 保语义 */
[data-bg="light"] .bap-ring-inner span,
[data-bg="light"] .bap-metric span { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); } /* α0.85 淡紫 2.6 → 深墨 8.6 */
</style>
