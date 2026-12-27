<template>
  <section class="rings-panel">
    <h3 class="section-title">🌀 三环 · 今天的状态</h3>
    <p class="rings-hint">记录当下的状态，而非追逐分数。环档位：空白 / 微动 / 舒展 / 充盈 / 盈满。</p>

    <div class="rings-grid">
      <!-- 活动环 -->
      <article class="ring-card">
        <div class="hf-panel-head ring-head">
          <span class="ring-name">🏃 活动</span>
          <span class="ring-label">{{ activityRing.label }}</span>
        </div>
        <div class="ring-dots">
          <span v-for="n in 4" :key="n" :class="['ring-dot', { on: activityRing.level >= n }]"></span>
        </div>
        <div class="ring-value">今日 {{ activityRing.todayValue }} 分钟</div>
        <div class="ring-trend" :title="'近7天趋势'">
          <span
            v-for="(t, i) in activityRing.trend"
            :key="i"
            class="trend-bar"
            :class="'lv' + t"
            :style="{ height: trendHeight(t) }"
          ></span>
        </div>
        <div class="ring-control">
          <input v-model.number="activityMinutes" type="number" min="0" class="ring-input act-input" placeholder="分钟" />
          <button class="hf-btn" @click="onLogActivity">记录活动</button>
          <button
            v-if="todayExerciseMin > 0"
            class="hf-btn ring-btn--auto"
            data-testid="ring-auto-activity"
            :title="`今日运动手记合计 ${todayExerciseMin} 分钟，一键带入避免重复手填`"
            @click="activityMinutes = todayExerciseMin"
          >带入今日运动 {{ todayExerciseMin }} 分</button>
        </div>
      </article>

      <!-- 休息环 -->
      <article class="ring-card">
        <div class="hf-panel-head ring-head">
          <span class="ring-name">🌙 休息</span>
          <span class="ring-label">{{ restRing.label }}</span>
        </div>
        <div class="ring-dots">
          <span v-for="n in 4" :key="n" :class="['ring-dot', { on: restRing.level >= n }]"></span>
        </div>
        <div class="ring-value">今日 {{ restRing.todayValue }} 分钟</div>
        <div class="ring-trend" :title="'近7天趋势'">
          <span
            v-for="(t, i) in restRing.trend"
            :key="i"
            class="trend-bar"
            :class="'lv' + t"
            :style="{ height: trendHeight(t) }"
          ></span>
        </div>
        <div class="ring-control">
          <input v-model.number="restMinutes" type="number" min="0" class="ring-input rest-input" placeholder="分钟" />
          <button class="hf-btn" @click="onLogRest">记录休息</button>
        </div>
      </article>

      <!-- 感受环 -->
      <article class="ring-card">
        <div class="hf-panel-head ring-head">
          <span class="ring-name">💗 感受</span>
          <span class="ring-label">{{ feelingRing.label }}</span>
        </div>
        <div class="ring-dots">
          <span v-for="n in 4" :key="n" :class="['ring-dot', { on: feelingRing.level >= n }]"></span>
        </div>
        <div class="ring-value">今日档位 {{ feelingRing.level }}</div>
        <div class="ring-trend" :title="'近7天趋势'">
          <span
            v-for="(t, i) in feelingRing.trend"
            :key="i"
            class="trend-bar"
            :class="'lv' + t"
            :style="{ height: trendHeight(t) }"
          ></span>
        </div>
        <div class="ring-feeling">
          <button
            v-for="t in 5"
            :key="t - 1"
            :class="['feeling-btn', { active: feelingRing.level === (t - 1) }]"
            @click="setFeeling((t - 1) as RingTier)"
          >{{ TIER_LABELS[t - 1] }}</button>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useBodyRings, TIER_LABELS, type RingTier } from '../modules/body/rings'
import { useExerciseTracker } from '../modules/body/exercise-tracker'
import { todayExerciseMinutes } from '../modules/wellness/wellness-trends'
import { getLocalDateKey } from '../utils/time'

const { activityRing, restRing, feelingRing, logActivity, logRest, setFeeling } = useBodyRings()

// 被动带入：今日运动手记分钟数直接取自已有记录，避免同一份数据手填两遍
const exercise = useExerciseTracker()
const todayExerciseMin = computed(() => todayExerciseMinutes(
  exercise.records.value,
  getLocalDateKey(),
  r => r.date,
  r => r.duration,
))

const activityMinutes = ref(30)
const restMinutes = ref(60)

function onLogActivity() {
  const v = Math.max(0, Math.round(activityMinutes.value || 0))
  if (v > 0) {
    logActivity(v)
    activityMinutes.value = 0
  }
}

function onLogRest() {
  const v = Math.max(0, Math.round(restMinutes.value || 0))
  if (v > 0) {
    logRest(v)
    restMinutes.value = 0
  }
}

/** 趋势条高度：档位 0-4 → 12%-100%，0 档保留细桩 */
function trendHeight(tier: number): string {
  return `${12 + (tier / 4) * 88}%`
}
</script>

<style scoped>
.rings-panel {
  margin-top: var(--hf-s-sm);
}
.rings-hint {
  margin: var(--hf-s-xs) 0 var(--hf-s-md);
  font-size: var(--hf-f-xs);
  opacity: 0.62;
  line-height: 1.5;
}
.rings-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: var(--hf-s-lg);
}
.ring-card {
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg) var(--hf-s-lg);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}
.ring-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}
.ring-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
}
.ring-label {
  font-size: var(--hf-f-sm);
  /* W2 第二十七批：同上 —— --accent-blue 为装饰令牌（deriveVars 派生、alpha 0.8 写死），
     深底 3.48:1 不达标 ⇒ 改用文字通道 --accent-text（深浅两底均由 deriveVars 保证 AA）。 */
  color: var(--accent-text);
}
.ring-dots {
  display: flex;
  gap: var(--hf-s-sm);
}
.ring-dot {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--hf-overlay-white-7);
  transition: background var(--hf-motion-md), transform var(--hf-motion-md);
}
.ring-dot.on {
  background: linear-gradient(135deg, var(--accent-blue), var(--accent-cyan));
  transform: scale(1.05);
}
.ring-value {
  font-size: var(--hf-f-sm);
  opacity: 0.78;
}
.ring-trend {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-xs);
  height: 42px;
  padding: var(--hf-s-xs) 0;
}
.trend-bar {
  flex: 1;
  border-radius: var(--hf-r-hair) var(--hf-r-hair) 0 0;
  background: rgba(107, 159, 196, 0.25);
  min-height: 4px;
}
.trend-bar.lv0 { background: var(--hf-overlay-white-6); }
.trend-bar.lv1 { background: rgba(107, 159, 196, 0.35); }
.trend-bar.lv2 { background: rgba(107, 159, 196, 0.55); }
.trend-bar.lv3 { background: rgba(107, 159, 196, 0.78); }
.trend-bar.lv4 { background: linear-gradient(180deg, var(--accent-cyan), var(--accent-blue)); }
.ring-control {
  display: flex;
  gap: var(--hf-s-sm);
}
.ring-input {
  width: 72px;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-white-3);
  color: inherit;
  font-size: var(--hf-f-sm);
}
.ring-btn {
  flex: 1;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: none;
  background: rgba(var(--accent-rgb), .18);
  color: var(--w2-ring-btn-fg, #cfe0ff);
  font-size: var(--hf-f-sm);
  cursor: pointer;
}
.ring-btn:hover {
  background: rgba(var(--accent-rgb), .3);
}
.ring-btn--auto {
  flex: 1 1 100%;
  border: 1px dashed var(--hf-overlay-white-14);
  background: transparent;
}
.ring-feeling {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.feeling-btn {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-white-2);
  color: inherit;
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-sm);
}
.feeling-btn.active {
  background: linear-gradient(135deg, var(--accent-blue), var(--accent-cyan));
  border-color: transparent;
  color: var(--hf-white);
  font-weight: var(--hf-fw-semibold);
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .ring-btn { --w2-ring-btn-fg: #2a55ad; } /* #2f5fc0=4.33 → #2a55ad=5.08 保蓝语义 */

/* W2 第十批-C（补）：白色继承文本在浅底不可读，浅底改深墨 */
[data-bg="light"] .feeling-btn { color: var(--text-primary); }
</style>
