<template>
  <section class="mvap-panel" aria-label="动律档案">
    <!-- 空态：身体还空着 -->
    <template v-if="archive.overview.totalCount === 0">
      <div class="hf-panel-head mvap-head">
        <span class="hf-panel-title mvap-title">🏃 动律档案</span>
        <span class="hf-panel-status mvap-badge mvap-badge-neutral">静待启程</span>
      </div>
      <p class="mvap-empty">
        身体还空着，等一场散步或伸展来落笔。记下最近一次律动，档案便会在此显影：运动节律、运动健康与温和洞察都将汇聚。
      </p>
    </template>

    <!-- 填充态 -->
    <template v-else>
      <div class="hf-panel-head mvap-head">
        <span class="hf-panel-title mvap-title">🏃 动律档案</span>
        <span class="hf-panel-status mvap-badge">{{ archive.health.label }}</span>
      </div>

      <!-- 档案概览 -->
      <div class="mvap-block">
        <h3 class="mvap-block-title">档案概览</h3>
        <div class="mvap-grid">
          <div class="mvap-cell">
            <b>{{ archive.overview.totalCount }}</b><span>总次数</span>
          </div>
          <div class="mvap-cell">
            <b>{{ archive.overview.totalMinutes }}</b><span>总分钟</span>
          </div>
          <div class="mvap-cell">
            <b>{{ archive.overview.avgDuration }}</b><span>平均时长(分)</span>
          </div>
          <div class="mvap-cell">
            <b>{{ archive.overview.weeklyCount }}</b><span>本周</span>
          </div>
          <div class="mvap-cell">
            <b>{{ archive.overview.monthlyCount }}</b><span>本月</span>
          </div>
          <div class="mvap-cell">
            <b>{{ archive.overview.recent30 }}</b><span>近30天</span>
          </div>
          <div class="mvap-cell">
            <b>{{ archive.overview.typeCount }}</b><span>类型数</span>
          </div>
          <div class="mvap-cell">
            <b>{{ archive.overview.longestMove }}</b><span>最长单次(分)</span>
          </div>
        </div>
      </div>

      <!-- 运动节律 -->
      <div class="mvap-block">
        <h3 class="mvap-block-title">运动节律</h3>
        <div class="mvap-grid">
          <div class="mvap-cell">
            <b>{{ archive.rhythm.activeDays }}</b><span>活跃天数</span>
          </div>
          <div class="mvap-cell">
            <b>{{ archive.rhythm.spanDays }}</b><span>跨度(天)</span>
          </div>
          <div class="mvap-cell">
            <b>{{ archive.rhythm.currentStreak }}</b><span>当前连续</span>
          </div>
          <div class="mvap-cell">
            <b>{{ archive.rhythm.bestStreak }}</b><span>最长连续</span>
          </div>
          <div class="mvap-cell">
            <b>{{ archive.rhythm.avgGapDays }}</b><span>平均间隔(天)</span>
          </div>
          <div class="mvap-cell">
            <b>{{ archive.rhythm.weeklyPace }}</b><span>周均频次</span>
          </div>
        </div>
      </div>

      <!-- 运动健康 -->
      <div class="mvap-block">
        <h3 class="mvap-block-title">运动健康</h3>
        <div class="mvap-health">
          <div class="mvap-health-score">
            <b>{{ archive.health.score }}</b>
            <span>{{ archive.health.label }}</span>
          </div>
          <div class="mvap-health-bars">
            <div class="mvap-health-row">
              <span class="mvap-health-label">频率</span>
              <div class="mvap-health-bar"><i :style="{ width: archive.health.consistency + '%' }"></i></div>
              <span class="mvap-health-val">{{ archive.health.consistency }}</span>
            </div>
            <div class="mvap-health-row">
              <span class="mvap-health-label">多样性</span>
              <div class="mvap-health-bar"><i :style="{ width: archive.health.diversity + '%' }"></i></div>
              <span class="mvap-health-val">{{ archive.health.diversity }}</span>
            </div>
            <div class="mvap-health-row">
              <span class="mvap-health-label">仪式</span>
              <div class="mvap-health-bar"><i :style="{ width: archive.health.ritual + '%' }"></i></div>
              <span class="mvap-health-val">{{ archive.health.ritual }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 类型分布 -->
      <div class="mvap-block" v-if="archive.types.length">
        <h3 class="mvap-block-title">类型分布</h3>
        <div class="mvap-types">
          <div v-for="t in archive.types" :key="t.type" class="mvap-type-row">
            <span class="mvap-type-label">{{ t.icon }} {{ t.label }}</span>
            <div class="mvap-type-bar">
              <div class="mvap-type-fill" :style="{ width: t.percentage + '%' }"></div>
            </div>
            <span class="mvap-type-val">{{ t.count }}次 · {{ t.duration }}分</span>
          </div>
        </div>
      </div>

      <!-- 同游者 -->
      <div class="mvap-block" v-if="archive.companions.length">
        <h3 class="mvap-block-title">同游者</h3>
        <div class="mvap-companions">
          <span v-for="c in archive.companions" :key="c.name" class="mvap-companion">
            👤 {{ c.name }} <i>×{{ c.count }}</i>
          </span>
        </div>
      </div>

      <!-- 温和洞察 -->
      <ul class="mvap-insights">
        <li v-for="ins in archive.insights" :key="ins.text" class="mvap-insight">
          <span class="mvap-insight-mark">✦</span>
          <span class="mvap-insight-text">{{ ins.text }}</span>
        </li>
      </ul>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Move } from '../modules/movement'
import {
  movementArchiveOverview,
  moveTypeRows,
  movementRhythm,
  moveCompanions,
  movementHealth,
  movementInsights,
} from '../modules/movement/movement-archive-analytics'

const props = defineProps<{ moves: Move[] }>()

const archive = computed(() => {
  const now = new Date()
  return {
    overview: movementArchiveOverview(props.moves, now),
    rhythm: movementRhythm(props.moves, now),
    health: movementHealth(props.moves, now),
    types: moveTypeRows(props.moves),
    companions: moveCompanions(props.moves),
    insights: movementInsights(props.moves, now),
  }
})
</script>

<style scoped>
.mvap-panel {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
  padding: var(--hf-s-lg) var(--hf-s-lg);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(160deg, rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08), rgba(var(--hf-ink-warm-232-192-96-rgb), 0.04));
}

.mvap-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.mvap-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.04em;
  color: rgb(var(--hf-ink-warm-232-192-96-rgb));
}

.mvap-badge {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.16);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.28);
  white-space: nowrap;
}

.mvap-badge-neutral {
  background: rgba(138, 138, 122, 0.12);
  color: #8a8a7a;
  border-color: rgba(138, 138, 122, 0.2);
}

.mvap-empty {
  margin: 0;
  font-size: var(--hf-f-sm);
  line-height: 1.8;
  color: rgba(var(--hf-ink-warm-220-208-196-rgb), 0.72);
}

.mvap-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.mvap-block-title {
  margin: 0;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.05em;
  color: rgba(var(--hf-ink-warm-220-208-196-rgb), 0.9);
}

.mvap-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}

.mvap-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.07);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.12);
}

.mvap-cell b {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-bold);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  line-height: 1.2;
}

.mvap-cell span {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-220-208-196-rgb), 0.6);
}

.mvap-health {
  display: flex;
  gap: var(--hf-s-lg);
  align-items: center;
}

.mvap-health-score {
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

.mvap-health-score b {
  font-size: var(--hf-f-3xl);
  font-weight: var(--hf-fw-bold);
  color: rgb(var(--hf-ink-warm-232-192-96-rgb));
  line-height: 1.1;
}

.mvap-health-score span {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-220-208-196-rgb), 0.72);
  margin-top: var(--hf-s-xxs);
}

.mvap-health-bars {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.mvap-health-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.mvap-health-label {
  width: 56px;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-220-208-196-rgb), 0.7);
  flex-shrink: 0;
}

.mvap-health-bar {
  flex: 1;
  height: 6px;
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.16);
  overflow: hidden;
}

.mvap-health-bar i {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: linear-gradient(90deg, rgb(var(--hf-ink-moss-138-154-122-rgb)), rgb(var(--hf-ink-warm-232-192-96-rgb)));
  transition: width var(--hf-motion-2xl) var(--hf-ease-base);
}

.mvap-health-val {
  width: 28px;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  text-align: right;
  flex-shrink: 0;
}

.mvap-types {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.mvap-type-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}

.mvap-type-label {
  width: 96px;
  color: rgba(var(--hf-ink-warm-220-208-196-rgb), 0.72);
  flex-shrink: 0;
}

.mvap-type-bar {
  flex: 1;
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.12);
  overflow: hidden;
}

.mvap-type-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, rgb(var(--hf-ink-moss-138-154-122-rgb)), rgb(var(--hf-ink-warm-232-192-96-rgb)));
  transition: width var(--hf-motion-2xl) var(--hf-ease-base);
}

.mvap-type-val {
  width: 84px;
  text-align: right;
  color: rgba(var(--hf-ink-warm-220-208-196-rgb), 0.5);
  font-size: var(--hf-f-xs);
  flex-shrink: 0;
}

.mvap-companions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.mvap-companion {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18);
  color: rgba(var(--hf-ink-warm-220-208-196-rgb), 0.8);
}

.mvap-companion i {
  font-style: normal;
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  margin-left: var(--hf-s-xxs);
}

.mvap-insights {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.mvap-insight {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: flex-start;
  font-size: var(--hf-f-sm);
  line-height: 1.7;
  color: rgba(var(--hf-ink-warm-220-208-196-rgb), 0.82);
}

.mvap-insight-mark {
  color: rgb(var(--hf-ink-warm-232-192-96-rgb));
  flex-shrink: 0;
  margin-top: var(--hf-s-xxs);
}

/* W2 movement 浅底对比度：深底 base 不动，浅底中性灰徽章 → 暖墨 0.9（保中性语义） */
[data-bg="light"] .mvap-badge-neutral { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }

@media (max-width: 480px) {
  .mvap-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .mvap-health {
    flex-direction: column;
    align-items: stretch;
  }
  .mvap-health-score {
    min-width: 0;
  }
}
</style>
