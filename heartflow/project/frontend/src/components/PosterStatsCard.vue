<template>
  <!-- 手机端：默认只显示一行摘要，点击才展开统计详情（2026-12-16 渐进式披露） -->
  <button
    v-if="isPhone && !expanded"
    class="poster-stats-peek"
    type="button"
    :aria-expanded="expanded"
    data-test="poster-stats-peek"
    @click="expanded = !expanded"
  >
    <span>◷ 今日专注 <b>{{ focusMinutes }}</b> 分钟</span>
    <span class="poster-peek-caret" :class="{ open: expanded }">▾</span>
  </button>
  <!-- P2-1：展开态复用同一容器的头部行做「收起」，摘要条不再与面板双卡叠占 44px -->
  <div class="poster-stats" :class="{ 'is-peek-hidden': isPhone && !expanded, 'is-expanded': isPhone && expanded }" aria-label="今日专注概览">
    <button
      v-if="isPhone && expanded"
      class="poster-stats-peek poster-peek-head"
      type="button"
      :aria-expanded="expanded"
      data-test="poster-stats-head"
      @click="expanded = !expanded"
    >
      <span>◷ 今日专注 <b>{{ focusMinutes }}</b> 分钟</span>
      <span class="poster-peek-caret open">▾</span>
    </button>
    <div class="poster-stats-rows">
      <div class="poster-stat-row">
        <span class="poster-stat-icon" aria-hidden="true">◷</span>
        <span class="poster-stat-text">今日专注：<b>{{ focusMinutes }}</b> 分钟</span>
      </div>
      <div class="poster-stat-row">
        <span class="poster-stat-icon" aria-hidden="true">❀</span>
        <span class="poster-stat-text">开花：<b>{{ bloomCount }}</b></span>
      </div>
      <div class="poster-stat-row">
        <span class="poster-stat-icon" aria-hidden="true">♨</span>
        <span class="poster-stat-text">连续：<b>{{ streakDays }}</b> 天</span>
      </div>
    </div>
    <div class="poster-stats-chart" aria-hidden="true">
      <div
        v-for="(bar, i) in weekBars"
        :key="i"
        class="poster-stat-bar"
        :class="{ 'is-today': i === todayIndex }"
        :style="{ height: bar + '%' }"
      ></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { getTodayCard, getWeekCard } from '../engine/dashboard'
import { useBreakpoint } from '../composables/useBreakpoint'
import { useTimer } from '../resonance/bridges/timer'

const { isPhone } = useBreakpoint()
const timer = useTimer()
const expanded = ref(false)

/* 样图复刻专用的右上统计卡：全部读本地真实数据。
   无数据时不编造占位数值——时长/开花/连续显示 0，柱子退到 8% 基线（仅视觉占位）。
   本组件只在 garden-poster 下挂载，关 showcase 即零 DOM。 */
const todayCard = computed(() => {
  try { return getTodayCard() } catch { return null }
})
const weekCard = computed(() => {
  try { return getWeekCard() } catch { return null }
})

const focusMinutes = computed(() => todayCard.value?.focus.totalMinutes ?? 0)
const bloomCount = computed(() => {
  // 开花数 = 今日完成专注轮次，与花园/计时珠口径一致（读 timer store 真实数据）
  return timer.todayCompletedCount ?? 0
})
const streakDays = computed(() => todayCard.value?.focus.streakDays ?? 0)

// 本周 7 天真实专注分钟 → 归一化柱高；无数据给 8% 极短基线
const weekBars = computed(() => {
  const days = weekCard.value?.focus.days ?? []
  const minutes = Array.from({ length: 7 }, (_, i) => days[i]?.totalMinutes ?? 0)
  const max = Math.max(1, ...minutes)
  return minutes.map(m => m > 0 ? Math.max(12, Math.round(m / max * 100)) : 8)
})
const todayIndex = computed(() => {
  const dow = new Date().getDay()
  return dow === 0 ? 6 : dow - 1 // 周一=0 … 周日=6
})
</script>

<style scoped>
.poster-stats {
  display: flex;
  align-items: stretch;
  gap: 18px;
  padding: 14px 18px;
  border-radius: 14px;
  border: 1px solid rgba(150, 114, 66, 0.22);
  background: linear-gradient(135deg, rgba(255, 250, 236, 0.72), rgba(244, 228, 198, 0.55));
  backdrop-filter: blur(8px);
  box-shadow: 0 8px 28px rgba(120, 88, 44, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.5);
  color: #5a4227;
  min-width: 340px;
}
.poster-stats.is-peek-hidden { display: none; }
/* P2-1：展开态让面板自己成为一张卡——头部「收起」行占满首行，下方仍是 rows + chart。
   摘要条此时已隐藏，不再双卡叠占 44px。 */
.poster-stats.is-expanded { flex-wrap: wrap; gap: 10px 18px; padding-top: 8px; }
.poster-peek-head {
  flex: 1 0 100%;
  width: auto;
  min-height: 32px;
  padding: 2px 0 8px;
  border: none;
  border-radius: 0;
  background: transparent;
  border-bottom: 1px solid rgba(150, 114, 66, 0.18);
}
.poster-stats-peek {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-height: 44px;
  padding: 10px 16px;
  border-radius: 14px;
  border: 1px solid rgba(150, 114, 66, 0.22);
  background: linear-gradient(135deg, rgba(255, 250, 236, 0.72), rgba(244, 228, 198, 0.55));
  color: #5a4227;
  font-family: inherit;
  font-size: 0.82rem;
  text-align: left;
  cursor: pointer;
}
.poster-stats-peek b { font-weight: 600; color: #3d2b18; }
.poster-peek-caret { transition: transform 180ms ease; transform: rotate(-90deg); }
.poster-peek-caret.open { transform: rotate(0deg); }
.poster-stats-rows {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 7px;
  flex: 1;
}
.poster-stat-row {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 0.82rem;
  letter-spacing: 0.02em;
  white-space: nowrap;
}
.poster-stat-icon {
  display: inline-flex;
  width: 18px;
  justify-content: center;
  font-size: 0.9rem;
  color: #9a7440;
}
.poster-stat-text b {
  font-weight: 600;
  color: #3d2b18;
}
.poster-stats-chart {
  display: flex;
  align-items: flex-end;
  gap: 5px;
  height: 62px;
  padding-left: 12px;
  border-left: 1px solid rgba(150, 114, 66, 0.16);
}
.poster-stat-bar {
  width: 9px;
  min-height: 4px;
  border-radius: 3px 3px 0 0;
  background: linear-gradient(to top, rgba(158, 116, 62, 0.55), rgba(206, 168, 106, 0.85));
}
.poster-stat-bar.is-today {
  background: linear-gradient(to top, #b8863f, #e6bd77);
  box-shadow: 0 0 8px rgba(184, 134, 63, 0.4);
}
@media (max-width: 639px) {
  .poster-stats { min-width: 0; width: 100%; box-sizing: border-box; }
}
</style>
