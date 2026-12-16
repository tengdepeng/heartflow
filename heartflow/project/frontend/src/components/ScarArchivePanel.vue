<template>
  <section class="scap-panel">
    <!-- 空态：尚未开炉 -->
    <template v-if="archive.overview.total === 0">
      <div class="hf-panel-head scap-head">
        <span class="hf-panel-title scap-title">⚒️ 铸造档案</span>
        <span class="hf-panel-status scap-badge scap-badge-neutral">印记待启</span>
      </div>
      <EmptyState title="工痕尚未开炉。身体留下的印记值得被如实看见——点下砧板，记下最近一道，铸造档案便会在此显影：锻造节律、铸造健康与温和洞察都将汇聚。" :glow="false" cta-label="" />
    </template>

    <!-- 填充态 -->
    <template v-else>
      <div class="hf-panel-head scap-head">
        <span class="hf-panel-title scap-title">⚒️ 铸造档案</span>
        <span class="hf-panel-status scap-badge">{{ archive.health.label }}</span>
      </div>

      <!-- 档案概览 -->
      <div class="scap-block">
        <h3 class="scap-block-title">档案概览</h3>
        <div class="scap-grid">
          <div class="scap-cell">
            <b>{{ archive.overview.total }}</b><span>总印记</span>
          </div>
          <div class="scap-cell">
            <b>{{ archive.overview.mild }}</b><span>轻中度</span>
          </div>
          <div class="scap-cell">
            <b>{{ archive.overview.severe }}</b><span>重度(≥4)</span>
          </div>
          <div class="scap-cell">
            <b>{{ archive.overview.thisMonth }}</b><span>本月新增</span>
          </div>
          <div class="scap-cell">
            <b>{{ archive.overview.bodyPartsCovered }}</b><span>覆盖部位</span>
          </div>
          <div class="scap-cell">
            <b>{{ archive.overview.avgSeverity }}</b><span>平均严重度</span>
          </div>
          <div class="scap-cell">
            <b>{{ archive.overview.avgAgeDays }}</b><span>平均印记年龄(天)</span>
          </div>
          <div class="scap-cell">
            <b class="scap-cell--sm">{{ lastActiveLabel }}</b><span>最近记录</span>
          </div>
        </div>
      </div>

      <!-- 锻造节律 -->
      <div class="scap-block">
        <h3 class="scap-block-title">锻造节律</h3>
        <div class="scap-grid">
          <div class="scap-cell">
            <b>{{ archive.rhythm.weeklyCount }}</b><span>近7天</span>
          </div>
          <div class="scap-cell">
            <b>{{ archive.rhythm.monthlyCount }}</b><span>近30天</span>
          </div>
          <div class="scap-cell">
            <b>{{ archive.rhythm.activeDays }}</b><span>有记录天数</span>
          </div>
          <div class="scap-cell">
            <b>{{ archive.rhythm.streakDays }}</b><span>连续记录</span>
          </div>
          <div class="scap-cell">
            <b>{{ archive.rhythm.avgGapDays }}</b><span>平均间隔(天)</span>
          </div>
        </div>
      </div>

      <!-- 铸造健康 -->
      <div class="scap-block">
        <h3 class="scap-block-title">铸造健康</h3>
        <div class="scap-health">
          <div class="scap-health-score">
            <b>{{ archive.health.score }}</b>
            <span>{{ archive.health.label }}</span>
          </div>
          <div class="scap-health-bars">
            <div class="scap-health-row">
              <span class="scap-health-label">觉察广度</span>
              <div class="scap-health-bar"><i :style="{ width: archive.health.breadth + '%' }"></i></div>
              <span class="scap-health-val">{{ archive.health.breadth }}</span>
            </div>
            <div class="scap-health-row">
              <span class="scap-health-label">沉淀深度</span>
              <div class="scap-health-bar"><i :style="{ width: archive.health.depth + '%' }"></i></div>
              <span class="scap-health-val">{{ archive.health.depth }}</span>
            </div>
            <div class="scap-health-row">
              <span class="scap-health-label">锻造节律</span>
              <div class="scap-health-bar"><i :style="{ width: archive.health.cadence + '%' }"></i></div>
              <span class="scap-health-val">{{ archive.health.cadence }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 印记类型分布（INCR-450：scarTypeRows 此前零 UI 消费） -->
      <div class="scap-block">
        <h3 class="scap-block-title">印记类型分布</h3>
        <div class="scap-dist">
          <div v-for="t in archive.typeRows" :key="t.type" class="scap-dist-row" :data-test="`scap-type-${t.type}`">
            <span class="scap-dist-icon">{{ t.icon }}</span>
            <span class="scap-dist-label">{{ t.label }}</span>
            <span class="scap-dist-bar"><i :style="{ width: t.pct + '%', background: t.color }"></i></span>
            <span class="scap-dist-num">{{ t.count }}</span>
          </div>
        </div>
      </div>

      <!-- 身体部位分布（INCR-450：scarBodyRows 此前零 UI 消费） -->
      <div v-if="archive.bodyRows.length" class="scap-block">
        <h3 class="scap-block-title">身体部位分布</h3>
        <div class="scap-dist">
          <div v-for="b in archive.bodyRows" :key="b.bodyPart" class="scap-dist-row" :data-test="`scap-body-${b.bodyPart}`">
            <span class="scap-dist-label scap-dist-label--wide">{{ b.bodyPart }}</span>
            <span class="scap-dist-bar"><i :style="{ width: b.pct + '%' }"></i></span>
            <span class="scap-dist-num">{{ b.count }}</span>
          </div>
        </div>
      </div>

      <!-- 温和洞察 -->
      <ul class="scap-insights">
        <li v-for="ins in archive.insights" :key="ins" class="scap-insight">
          <span class="scap-insight-mark">✦</span>
          <span class="scap-insight-text">{{ ins }}</span>
        </li>
      </ul>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ScarMark } from '../modules/scar'
import EmptyState from '../components/EmptyState.vue'
import {
  scarOverview,
  scarRhythm,
  scarHealth,
  scarInsights,
  scarTypeRows,
  scarBodyRows,
} from '../modules/scar/scar-analytics'

const props = defineProps<{ marks: ScarMark[] }>()

const archive = computed(() => {
  const now = new Date()
  return {
    overview: scarOverview(props.marks, now),
    rhythm: scarRhythm(props.marks, now),
    health: scarHealth(props.marks, now),
    insights: scarInsights(props.marks, now),
    typeRows: scarTypeRows(props.marks),
    bodyRows: scarBodyRows(props.marks),
  }
})

const lastActiveLabel = computed(() => {
  const last = archive.value.overview.lastActive
  if (!last) return '—'
  const d = new Date(last)
  if (!isFinite(d.getTime())) return '—'
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000)
  if (days <= 0) return '今天'
  if (days === 1) return '昨天'
  if (days < 30) return `${days} 天前`
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
})
</script>

<style scoped>
.scap-panel {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
  padding: var(--hf-s-lg) var(--hf-s-lg);
  border: 1px solid rgba(196, 138, 106, 0.18);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(160deg, rgba(196, 138, 106, 0.08), rgba(var(--hf-ink-warm-232-192-96-rgb), 0.04));
}

.scap-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.scap-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.04em;
  color: rgb(var(--hf-ink-warm-232-192-96-rgb));
}

.scap-badge {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.14);
  color: rgb(var(--hf-ink-warm-232-192-96-rgb));
  border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.25);
  white-space: nowrap;
}

.scap-badge-neutral {
  background: rgba(138, 138, 122, 0.12);
  color: #8a8a7a;
  border-color: rgba(138, 138, 122, 0.2);
}


.scap-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.scap-block-title {
  margin: 0;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.05em;
  color: rgba(var(--hf-ink-warm-220-208-196-rgb), 0.9);
}

.scap-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}

.scap-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: rgba(196, 138, 106, 0.06);
  border: 1px solid rgba(196, 138, 106, 0.1);
}

.scap-cell b {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-bold);
  color: rgb(var(--hf-ink-warm-232-192-96-rgb));
  line-height: 1.2;
}

.scap-cell--sm {
  font-size: var(--hf-f-xs) !important;
  color: var(--accent-text) !important;
}

.scap-cell span {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-220-208-196-rgb), 0.6);
}

.scap-health {
  display: flex;
  gap: var(--hf-s-lg);
  align-items: center;
}

.scap-health-score {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 84px;
  padding: var(--hf-s-md) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.1);
  border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.22);
}

.scap-health-score b {
  font-size: var(--hf-f-3xl);
  font-weight: var(--hf-fw-bold);
  color: rgb(var(--hf-ink-warm-232-192-96-rgb));
  line-height: 1.1;
}

.scap-health-score span {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-220-208-196-rgb), 0.72);
  margin-top: var(--hf-s-xxs);
}

.scap-health-bars {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.scap-health-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.scap-health-label {
  width: 56px;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-220-208-196-rgb), 0.7);
  flex-shrink: 0;
}

.scap-health-bar {
  flex: 1;
  height: 6px;
  border-radius: var(--hf-r-pill);
  background: rgba(196, 138, 106, 0.14);
  overflow: hidden;
}

.scap-health-bar i {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: linear-gradient(90deg, #c48a6a, rgb(var(--hf-ink-warm-232-192-96-rgb)));
  transition: width var(--hf-motion-2xl) var(--hf-ease-base);
}

.scap-health-val {
  width: 28px;
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
  text-align: right;
  flex-shrink: 0;
}

.scap-insights {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

/* 分布条（类型 / 部位） */
.scap-dist {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.scap-dist-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-220-208-196-rgb), 0.72);
}

.scap-dist-icon {
  width: 18px;
  text-align: center;
  flex-shrink: 0;
}

.scap-dist-label {
  width: 56px;
  flex-shrink: 0;
}

.scap-dist-label--wide {
  width: 72px;
}

.scap-dist-bar {
  flex: 1;
  height: 5px;
  border-radius: var(--hf-r-pill);
  background: rgba(196, 138, 106, 0.14);
  overflow: hidden;
}

.scap-dist-bar i {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: linear-gradient(90deg, #c48a6a, rgb(var(--hf-ink-warm-232-192-96-rgb)));
  transition: width var(--hf-motion-2xl) var(--hf-ease-base);
}

.scap-dist-num {
  width: 24px;
  text-align: right;
  color: var(--accent-text);
  flex-shrink: 0;
}

.scap-insight {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: flex-start;
  font-size: var(--hf-f-sm);
  line-height: 1.7;
  color: rgba(var(--hf-ink-warm-220-208-196-rgb), 0.82);
}

.scap-insight-mark {
  color: rgb(var(--hf-ink-warm-232-192-96-rgb));
  flex-shrink: 0;
  margin-top: var(--hf-s-xxs);
}

@media (max-width: 480px) {
  .scap-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .scap-health {
    flex-direction: column;
    align-items: stretch;
  }
  .scap-health-score {
    min-width: 0;
  }
}
</style>
