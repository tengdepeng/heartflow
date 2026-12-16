<template>
  <section class="rrp-panel" aria-label="年度阅读报告">
    <div class="hf-panel-head rrp-head">
      <span class="hf-panel-title rrp-title">📈 年度阅读报告</span>
      <span class="hf-panel-sub rrp-sub">{{ viewYear }} 年 · 把读过的每一页收进回顾</span>
    </div>

    <!-- 概览 -->
    <div class="rrp-grid">
      <div class="rrp-cell"><b>{{ report.totalBooks }}</b><span>藏书</span></div>
      <div class="rrp-cell"><b>{{ report.finishedBooks }}</b><span>本年读完</span></div>
      <div class="rrp-cell"><b>{{ report.totalMinutes }}</b><span>阅读分钟</span></div>
      <div class="rrp-cell"><b>{{ report.activeDays }}</b><span>阅读天数</span></div>
      <div class="rrp-cell"><b>{{ report.avgWpm }}</b><span>均速(字/分)</span></div>
      <div class="rrp-cell"><b>{{ report.totalWords }}</b><span>累计字数</span></div>
    </div>

    <p v-if="report.bestDay" class="rrp-best">
      本年度最投入的一天：{{ report.bestDay.date }} · {{ report.bestDay.minutes }} 分钟
    </p>
    <p v-else class="rrp-best rrp-best--none">今年还没有阅读记录，从今天开始吧。</p>

    <!-- 偏好标签 -->
    <div class="rrp-block">
      <h3 class="rrp-block-title">偏好标签</h3>
      <div v-if="report.topTags.length" class="rrp-chips">
        <span v-for="t in report.topTags" :key="t.tag" class="rrp-chip">{{ t.tag }} ×{{ t.count }}</span>
      </div>
      <p v-else class="rrp-empty-hint">暂无标签记录</p>
    </div>

    <!-- 月度趋势 -->
    <div class="rrp-block">
      <h3 class="rrp-block-title">月度阅读趋势</h3>
      <div v-if="report.monthly.length" class="rrp-trend" aria-label="月度阅读趋势">
        <div v-for="m in report.monthly" :key="m.month" class="rrp-trend-col"
          :title="`${m.label} 月 · ${m.books} 本 / ${m.minutes} 分钟`">
          <div class="rrp-trend-track">
            <i class="rrp-trend-fill" :style="{ height: barPct(m.minutes) + '%' }"></i>
          </div>
          <span class="rrp-trend-label">{{ m.label }}</span>
        </div>
      </div>
      <p v-else class="rrp-empty-hint">本年还没有月度数据</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useReadingReport } from '../modules/reading'

const { viewYear, report } = useReadingReport()

const maxMinutes = computed(() =>
  Math.max(1, ...report.value.monthly.map(m => m.minutes)),
)

function barPct(minutes: number): number {
  return Math.max(4, Math.round((minutes / maxMinutes.value) * 100))
}
</script>

<style scoped>
.rrp-panel {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  margin-bottom: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: var(--card-bg);
}

.rrp-head {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.rrp-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--text-primary-rgb), 0.85);
  letter-spacing: 1px;
}

.rrp-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 1px;
}

.rrp-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
}

.rrp-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-md) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--bg-card-rgb), 0.5);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
  text-align: center;
}

.rrp-cell b {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  line-height: 1.2;
}

.rrp-cell span {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  letter-spacing: 0.5px;
}

.rrp-best {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  text-align: center;
  letter-spacing: 0.5px;
}

.rrp-best--none {
  color: var(--text-low);
}

.rrp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding-top: var(--hf-s-md);
  border-top: 1px solid rgba(var(--accent-rgb), 0.06);
}

.rrp-block-title {
  margin: 0;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  letter-spacing: 1px;
}

.rrp-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.rrp-chip {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.06);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
}

.rrp-empty-hint {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}

.rrp-trend {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-xs);
  height: 96px;
  padding: var(--hf-s-xs) var(--hf-s-xxs) 0;
}

.rrp-trend-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  height: 100%;
  justify-content: flex-end;
}

.rrp-trend-track {
  flex: 1;
  width: 100%;
  max-width: 22px;
  display: flex;
  align-items: flex-end;
  background: rgba(var(--accent-rgb), 0.05);
  border-radius: var(--hf-r-xs);
  overflow: hidden;
}

.rrp-trend-fill {
  display: block;
  width: 100%;
  border-radius: var(--hf-r-xs);
  background: linear-gradient(180deg, #c49a5a, rgb(var(--hf-ink-moss-138-154-122-rgb)));
  opacity: 0.85;
  transition: height var(--hf-motion-xl);
}

.rrp-trend-label {
  font-size: var(--hf-f-micro);
  color: var(--text-low);
}

@media (max-width: 480px) {
  .rrp-grid {
    gap: var(--hf-s-xs);
  }

  .rrp-cell b {
    font-size: var(--hf-f-md);
  }

  .rrp-panel {
    padding: var(--hf-s-md) var(--hf-s-md);
  }
}
</style>
