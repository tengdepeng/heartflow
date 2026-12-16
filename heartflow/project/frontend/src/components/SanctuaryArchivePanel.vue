<script setup lang="ts">
import { computed } from 'vue'
import {
  sanctuaryOverview,
  retreatRhythm,
  sanctuaryGrowth,
  sanctuaryInsights,
} from '../modules/sanctuary'
import type { SanctuaryLog, SanctuaryNote } from '../modules/sanctuary'

const props = defineProps<{ logs: SanctuaryLog[]; notes: SanctuaryNote[] }>()

const now = new Date()
const ov = computed(() => sanctuaryOverview(props.logs, now))
const rhythm = computed(() => retreatRhythm(props.logs, now))
const growth = computed(() => sanctuaryGrowth(props.logs, now))
const insights = computed(() => sanctuaryInsights(props.logs, props.notes, now))

const empty = computed(() => props.logs.length === 0)

function hourLabel(h: number): string {
  if (h < 5) return '深夜'
  if (h < 9) return '清晨'
  if (h < 12) return '上午'
  if (h < 14) return '正午'
  if (h < 18) return '午后'
  if (h < 21) return '傍晚'
  return '夜晚'
}

function fmtDate(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${d.getMonth() + 1}月${d.getDate()}日`
}
</script>

<template>
  <section class="sanp-panel" data-enter aria-label="安全岛档案">
    <header class="hf-panel-head sanp-head">
      <span class="hf-panel-title sanp-title">🕊 安全岛档案</span>
      <span class="hf-panel-sub sanp-sub">档案概览 · 驻足节奏 · 深研修习 · 温和洞察</span>
    </header>

    <div v-if="empty" class="sanp-empty">
      <span class="sanp-empty-icon">🍃</span>
      <p v-if="insights.length">{{ insights[0] }}</p>
      <p v-else>安全岛还空着。想停一停的时候，屏息片刻，它就在。</p>
    </div>

    <template v-else>
      <div class="sanp-card">
        <span class="sanp-card-t">档案概览</span>
        <div class="sanp-ov-grid">
          <div class="sanp-ov-cell"><span>总访问</span><b>{{ ov.totalVisits }}</b></div>
          <div class="sanp-ov-cell"><span>总停留(分)</span><b>{{ ov.totalMinutes }}</b></div>
          <div class="sanp-ov-cell"><span>平均每次(秒)</span><b>{{ ov.avgDurationSec }}</b></div>
          <div class="sanp-ov-cell"><span>最长单次(秒)</span><b>{{ ov.longestSec }}</b></div>
          <div class="sanp-ov-cell"><span>累计呼吸</span><b>{{ ov.totalBreaths }}</b></div>
          <div class="sanp-ov-cell"><span>释放便签</span><b>{{ ov.totalNotesReleased }}</b></div>
          <div class="sanp-ov-cell"><span>安定率</span><b>{{ ov.settledRate }}%</b></div>
          <div class="sanp-ov-cell"><span>近14天活跃</span><b>{{ ov.activeDays14 }}</b></div>
        </div>
      </div>

      <div class="sanp-card">
        <span class="sanp-card-t">驻足节奏</span>
        <div class="sanp-rit-grid">
          <div class="sanp-rit-cell"><span>本周访问</span><b>{{ rhythm.weeklyVisits }}</b></div>
          <div class="sanp-rit-cell"><span>连续天数</span><b>{{ rhythm.consecutiveDays }}</b></div>
          <div class="sanp-rit-cell"><span>平均间隔</span><b>{{ rhythm.avgGapHours !== null ? rhythm.avgGapHours + '小时' : '—' }}</b></div>
          <div class="sanp-rit-cell"><span>偏好时段</span><b>{{ rhythm.preferredHour !== null ? hourLabel(rhythm.preferredHour) : '—' }}</b></div>
          <div class="sanp-rit-cell"><span>最近造访</span><b>{{ rhythm.lastVisit ? fmtDate(rhythm.lastVisit) : '—' }}</b></div>
        </div>
        <span v-if="rhythm.isDailyThisWeek" class="hf-panel-status sanp-badge">本周日日造访</span>
      </div>

      <div class="sanp-card">
        <span class="sanp-card-t">深研修习</span>
        <div class="sanp-growth-head">
          <b class="sanp-score">{{ growth.score }}</b>
          <span class="sanp-growth-label">{{ growth.label }}</span>
        </div>
        <div class="sanp-meters">
          <div class="sanp-meter">
            <div class="sanp-meter-top"><span>广度</span><span>{{ growth.breadth }}</span></div>
            <div class="sanp-meter-track"><div class="sanp-meter-fill" :style="{ width: growth.breadth + '%' }"></div></div>
          </div>
          <div class="sanp-meter">
            <div class="sanp-meter-top"><span>深度</span><span>{{ growth.depth }}</span></div>
            <div class="sanp-meter-track"><div class="sanp-meter-fill" :style="{ width: growth.depth + '%' }"></div></div>
          </div>
          <div class="sanp-meter">
            <div class="sanp-meter-top"><span>仪式感</span><span>{{ growth.ritual }}</span></div>
            <div class="sanp-meter-track"><div class="sanp-meter-fill" :style="{ width: growth.ritual + '%' }"></div></div>
          </div>
        </div>
      </div>

      <div v-if="insights.length" class="sanp-card">
        <span class="sanp-card-t">温和洞察</span>
        <ul class="sanp-insights">
          <li v-for="(ins, i) in insights" :key="i">✦ {{ ins }}</li>
        </ul>
      </div>
    </template>
  </section>
</template>

<style scoped>
.sanp-panel {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  margin: var(--hf-s-lg) 0 var(--hf-s-xs);
  max-width: 880px;
  width: 100%;
  padding: var(--hf-s-lg) var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: rgba(196, 138, 90, 0.06);
  border: 1px solid rgba(196, 138, 90, 0.16);
  box-shadow: 0 1px 10px rgba(0, 0, 0, 0.12);
}
.sanp-head {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.sanp-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
  letter-spacing: 2px;
  color: #ecd5c2;
}
.sanp-sub {
  font-size: var(--hf-f-xs);
  color: rgba(196, 138, 90, 0.9);
  letter-spacing: 1px;
}
.sanp-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-lg) 0;
  color: rgba(var(--hf-ink-warm-236-213-194-rgb), 0.35);
}
.sanp-empty-icon {
  font-size: var(--hf-icon-lg);
  opacity: 0.5;
}
.sanp-empty p {
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  text-align: center;
  margin: 0;
  max-width: 440px;
}
.sanp-card {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid rgba(196, 138, 90, 0.14);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  flex: 1;
}
.sanp-card-t {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: rgba(196, 138, 90, 0.95);
  letter-spacing: 1px;
}
.sanp-ov-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}
@media (max-width: 620px) {
  .sanp-ov-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
.sanp-ov-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: rgba(196, 138, 90, 0.08);
}
.sanp-ov-cell span {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-236-213-194-rgb), 0.72);
}
.sanp-ov-cell b {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: #ecd5c2;
  line-height: 1.1;
}
.sanp-rit-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: var(--hf-s-sm);
}
@media (max-width: 620px) {
  .sanp-rit-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
.sanp-rit-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: rgba(196, 138, 90, 0.08);
}
.sanp-rit-cell span {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-236-213-194-rgb), 0.72);
}
.sanp-rit-cell b {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: #ecd5c2;
  line-height: 1.1;
  text-align: center;
}
.sanp-badge {
  align-self: flex-start;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(196, 138, 90, 0.2);
  color: rgba(var(--hf-ink-warm-236-213-194-rgb), 0.8);
}
.sanp-growth-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}
.sanp-score {
  font-size: var(--hf-f-4xl);
  font-weight: var(--hf-fw-semibold);
  color: #ecd5c2;
  line-height: 1;
}
.sanp-growth-label {
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-warm-236-213-194-rgb), 0.7);
}
.sanp-meters {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.sanp-meter {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.sanp-meter-top {
  display: flex;
  justify-content: space-between;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-236-213-194-rgb), 0.55);
}
.sanp-meter-track {
  height: 8px;
  border-radius: var(--hf-r-pill);
  background: var(--bg-card);
  overflow: hidden;
}
.sanp-meter-fill {
  height: 100%;
  border-radius: var(--hf-r-pill);
  min-width: 4px;
  background: linear-gradient(90deg, #c8896a, #e0b08a);
}
.sanp-insights {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.sanp-insights li {
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: rgba(var(--hf-ink-warm-236-213-194-rgb), 0.55);
}

/* W2 sanctuary 浅底对比度：深底 base 不动，仅浅底压深
   暖金 #ecd5c2 / rgba(196,138,90,α) → 暖墨 0.9 / 深金 #7a5916 */
[data-bg="light"] .sanp-title { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
[data-bg="light"] .sanp-sub { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); }
[data-bg="light"] .sanp-card-t { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); }
[data-bg="light"] .sanp-ov-cell span,
[data-bg="light"] .sanp-rit-cell span,
[data-bg="light"] .sanp-meter-top span { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
[data-bg="light"] .sanp-insights li { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
</style>