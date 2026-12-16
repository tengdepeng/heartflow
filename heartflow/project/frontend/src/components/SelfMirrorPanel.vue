<template>
  <section class="sm-panel" aria-label="自体镜像概览">
    <div class="hf-panel-head sm-panel-head">
      <span class="hf-panel-title sm-panel-title">🪞 自体镜像</span>
      <span class="hf-panel-sub sm-panel-sub">十二维度 · 自评与洞察</span>
    </div>

    <!-- 平衡度 -->
    <div class="sm-block">
      <span class="sm-block-label">平衡度</span>
      <div class="sm-balance">
        <div class="sm-balance-ring">
          <svg viewBox="0 0 36 36" class="sm-balance-svg">
            <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="3" />
            <circle cx="18" cy="18" r="15.5" fill="none"
              :stroke="balance.color"
              stroke-width="3"
              stroke-linecap="round"
              :stroke-dasharray="`${balance.score * 1.02} 102`"
              transform="rotate(-90 18 18)"
            />
          </svg>
          <span class="sm-balance-val">{{ balance.score }}</span>
        </div>
        <div class="sm-balance-info">
          <span class="sm-balance-label" :style="{ color: balance.tone === 'neutral' ? 'var(--text-medium)' : balance.color }">{{ balance.label }}</span>
          <p v-for="(s, i) in balance.suggestions" :key="i" class="sm-balance-suggest">{{ s }}</p>
        </div>
      </div>
    </div>

    <!-- 星盘洞察 -->
    <div class="sm-block">
      <span class="sm-block-label">星盘洞察</span>
      <div class="sm-insight-row">
        <span class="sm-insight">最强：{{ insight.strongest }}</span>
        <span class="sm-insight">最弱：{{ insight.weakest }}</span>
      </div>
      <p class="sm-overall">{{ insight.advice }}</p>
    </div>

    <!-- 分布 -->
    <div class="sm-block">
      <span class="sm-block-label">星级分布</span>
      <div class="sm-dist">
        <div v-for="d in distribution" :key="d.label" class="sm-dist-row">
          <span class="sm-dist-label">{{ d.label }}</span>
          <div class="sm-dist-bar-wrap">
            <div class="sm-dist-bar" :style="{ width: distPct(d.count) + '%' }"></div>
          </div>
          <span class="sm-dist-count">{{ d.count }}</span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { getSelfMirrorHousesStore } from '../modules/self-mirror'
import { computeHouseStats, assessBalance } from '../modules/self-mirror'
import { deriveAstrolabeInsight } from '../modules/self-mirror'

const store = getSelfMirrorHousesStore()
const houses = computed(() => store.houses.value)

const stats = computed(() => computeHouseStats(houses.value))
const balance = computed(() => assessBalance(houses.value))
const insight = computed(() => deriveAstrolabeInsight(houses.value))
const distribution = computed(() => stats.value.distribution)

function distPct(count: number): number {
  const max = Math.max(...distribution.value.map(d => d.count), 1)
  return Math.round((count / max) * 100)
}
</script>

<style scoped>
.sm-panel {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.42);
  border: 1px solid var(--hf-overlay-white-4);
  backdrop-filter: blur(10px);
}

.sm-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.sm-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}

.sm-panel-sub {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: var(--text-low);
}

.sm-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}

.sm-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-medium);
}

.sm-balance {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
}

.sm-balance-ring {
  position: relative;
  width: 72px;
  height: 72px;
  flex-shrink: 0;
}

.sm-balance-svg {
  width: 100%;
  height: 100%;
}

.sm-balance-val {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}

.sm-balance-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.sm-balance-label {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
}

.sm-balance-suggest {
  margin: 0;
  font-size: var(--hf-f-micro);
  line-height: 1.5;
  color: var(--text-low);
}

.sm-insight-row {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.sm-insight {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82);
}

.sm-overall {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.8);
}

.sm-dist {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.sm-dist-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.sm-dist-label {
  width: 40px;
  font-size: var(--hf-f-micro);
  color: var(--text-low);
  flex-shrink: 0;
}

.sm-dist-bar-wrap {
  flex: 1;
  height: 8px;
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-white-3);
  overflow: hidden;
}

.sm-dist-bar {
  height: 100%;
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.5);
}

.sm-dist-count {
  width: 20px;
  font-size: var(--hf-f-micro);
  color: var(--text-medium);
  text-align: right;
}

/* 第57批 A4：.sm-panel rgba(--,0.42) 浅底叠中灰 rgb(148,148,148)；sub/legend α 文字 4.26~4.41。
   浅底翻卡底浅面 + 文字提 α 0.92；深底值守恒。 */
[data-bg="light"] .sm-panel { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.85); border-color: rgba(43, 38, 32, 0.14); }
[data-bg="light"] .sm-panel-sub { color: rgba(43, 38, 32, 0.92); }
</style>
