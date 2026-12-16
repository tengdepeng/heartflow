<template>
  <section class="tmp-panel" data-enter aria-label="蜕变势能档案">
    <header class="hf-panel-head tmp-head">
      <span class="hf-panel-title tmp-title">🦋 蜕变势能</span>
      <span class="hf-panel-sub tmp-sub">势能 · 节奏 · 类型热度 · 温和洞察</span>
    </header>

    <div v-if="!records.length" class="tmp-empty">
      <span class="tmp-empty-icon">🌱</span>
      <p>{{ insights.length ? insights[0] : '记录第一段蜕变，让成长有迹可循。' }}</p>
    </div>

    <template v-else>
      <!-- 蜕变势能 -->
      <div class="tmp-card">
        <span class="tmp-card-t">蜕变势能</span>
        <div class="tmp-momentum-head">
          <b class="tmp-score">{{ momentum.score }}</b>
          <span class="tmp-level">{{ levelLabel(momentum.level) }}</span>
          <div class="tmp-momentum-facts">
            <span v-if="momentum.daysSinceLast != null">距上次 {{ momentum.daysSinceLast }} 天</span>
            <span>近7天 · {{ momentum.last7Count }} 次</span>
            <span>近30天 · {{ momentum.last30Count }} 次</span>
            <span v-if="momentum.activeTypes.length">覆盖 {{ momentum.activeTypes.length }} 类变化</span>
          </div>
        </div>
      </div>

      <!-- 蜕变节奏 -->
      <div class="tmp-card">
        <span class="tmp-card-t">蜕变节奏</span>
        <div class="tmp-cad-grid">
          <div class="tmp-cad-cell">
            <span>平均间隔</span>
            <b>{{ cadence.avgIntervalDays != null ? cadence.avgIntervalDays + ' 天' : '—' }}</b>
          </div>
          <div class="tmp-cad-cell">
            <span>最长空窗</span>
            <b>{{ cadence.longestGapDays != null ? cadence.longestGapDays + ' 天' : '—' }}</b>
          </div>
          <div class="tmp-cad-cell">
            <span>连续蜕变</span>
            <b>{{ cadence.currentWeekStreak }} 周</b>
          </div>
          <div class="tmp-cad-cell">
            <span>活跃周数</span>
            <b>{{ cadence.totalActiveWeeks }} 周</b>
          </div>
        </div>
      </div>

      <!-- 类型热度 -->
      <div class="tmp-card" v-if="heat.length">
        <span class="tmp-card-t">类型热度</span>
        <div class="tmp-heat-rows">
          <div v-for="h in heat" :key="h.type" class="tmp-heat-row">
            <span class="tmp-heat-icon">{{ typeMeta(h.type).icon }}</span>
            <span class="tmp-heat-label">{{ typeMeta(h.type).label }}</span>
            <div class="tmp-heat-track">
              <div
                class="tmp-heat-fill"
                :style="{ width: h.ratio + '%', background: typeMeta(h.type).color }"
              ></div>
            </div>
            <span class="tmp-heat-count">{{ h.count }} · {{ h.ratio }}%</span>
          </div>
        </div>
      </div>

      <!-- 温和洞察 -->
      <div v-if="insights.length" class="tmp-card">
        <span class="tmp-card-t">温和洞察</span>
        <ul class="tmp-insights">
          <li v-for="(ins, i) in insights" :key="i">✦ {{ ins }}</li>
        </ul>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Transformation, TransformType } from '../modules/transform'
import {
  transformMomentum,
  transformCadence,
  typeHeat,
  transformInsights,
} from '../modules/transform'

const props = defineProps<{ records: Transformation[] }>()

const TYPE_META: Record<TransformType, { label: string; icon: string; color: string }> = {
  body: { label: '身体', icon: '💪', color: '#5ab8a0' },
  mind: { label: '心智', icon: '🧠', color: '#a07c8c' },
  emotion: { label: '情感', icon: '💖', color: '#d98c7a' },
  social: { label: '社交', icon: '🤝', color: '#f0c040' },
  career: { label: '事业', icon: '🚀', color: '#6b9fc4' },
}

const LEVEL_LABEL: Record<string, string> = {
  sparking: '微光',
  rising: '苏醒',
  steady: '生长',
  thriving: '勃发',
}

const momentum = computed(() => transformMomentum(props.records))
const cadence = computed(() => transformCadence(props.records))
const heat = computed(() => typeHeat(props.records))
const insights = computed(() => transformInsights(props.records))

function typeMeta(t: TransformType) {
  return TYPE_META[t] ?? { label: t, icon: '✦', color: '#d4a574' }
}

function levelLabel(level: string): string {
  return LEVEL_LABEL[level] ?? level
}
</script>

<style scoped>
.tmp-panel {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.35);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.tmp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-xs);
  flex-wrap: wrap;
}
.tmp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-warm-232-213-192-rgb), 0.85);
}
.tmp-sub {
  font-size: var(--hf-f-xs);
  letter-spacing: 0.5px;
  color: var(--w2-tmp-sub-fg, rgba(var(--accent-text-rgb), 0.85));
}

.tmp-empty {
  text-align: center;
  padding: var(--hf-s-2xl) 0 var(--hf-s-lg);
}
.tmp-empty-icon {
  font-size: var(--hf-icon-2xl);
  display: block;
  margin-bottom: var(--hf-s-sm);
}
.tmp-empty p {
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-warm-232-213-192-rgb), 0.6);
}

.tmp-card {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.tmp-card-t {
  display: block;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  letter-spacing: 1px;
  color: rgba(var(--accent-text-rgb), 0.85);
  margin-bottom: var(--hf-s-sm);
}

/* 势能 */
.tmp-momentum-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
}
.tmp-score {
  font-size: var(--hf-f-6xl);
  font-weight: var(--hf-fw-semibold);
  line-height: 1;
  color: var(--accent-text);
}
.tmp-level {
  font-size: var(--hf-f-base);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-text);
}
.tmp-momentum-facts {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-213-192-rgb), 0.55);
}

/* 节奏 */
.tmp-cad-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--hf-s-sm);
}
.tmp-cad-cell {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.tmp-cad-cell span {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}
.tmp-cad-cell b {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}

/* 热度 */
.tmp-heat-rows {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.tmp-heat-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-sm);
}
.tmp-heat-icon {
  font-size: var(--hf-icon-sm);
  width: 22px;
  text-align: center;
}
.tmp-heat-label {
  width: 40px;
  color: rgba(var(--hf-ink-warm-232-213-192-rgb), 0.7);
}
.tmp-heat-track {
  flex: 1;
  height: 8px;
  border-radius: var(--hf-r-xs);
  background: var(--bg-card);
  overflow: hidden;
}
.tmp-heat-fill {
  height: 100%;
  border-radius: var(--hf-r-xs);
  transition: width var(--hf-motion-xl);
}
.tmp-heat-count {
  width: 60px;
  text-align: right;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-warm-232-213-192-rgb), 0.6);
}

/* 洞察 */
.tmp-insights {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.tmp-insights li {
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  color: rgba(var(--hf-ink-warm-232-213-192-rgb), 0.75);
}

@media (max-width: 480px) {
  .tmp-cad-grid { grid-template-columns: 1fr; }
}

/* W2 A4 第75批：tmp-panel 用 rgba(var(--bg-card-rgb),0.35) 浅底叠 rgb176 中灰卡；
   .tmp-sub 深靛 α0.35 / .tmp-empty p 暖墨 α0.35 压中灰 1.88/1.69。
   浅底提 α 到 1.0 走深墨；深底 base 不动（值守恒）。 */
[data-bg="light"] .tmp-sub { color: rgb(var(--accent-text-rgb)); }
[data-bg="light"] .tmp-empty p { color: rgb(var(--hf-ink-warm-232-213-192-rgb)); }
</style>