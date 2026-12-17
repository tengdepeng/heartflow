<script setup lang="ts">
// ============================================================
// 今日决策台 · 首页一屏（竞品对标方案）
// ------------------------------------------------------------
// 聚合展示层：复用 health-timeline → today-decision → 各引擎结果，
// 收束成三个转盘 + 一条结论 + 两个动作 + 两个复用入口。
// 不写新算法、不臆造数值；缺数据的维度显示「—」。
// 动作与 /body 的今日决策面板共用同一份本地打卡。
// ============================================================

import { onBeforeUnmount, onMounted, ref } from 'vue'
import { readHealthTimeline } from '../modules/body/health-timeline'
import { assembleTodayDecision } from '../modules/body/today-decision'
import { buildTodayDashboard } from '../modules/body/today-dashboard'
import type { TodayDashboardData, DialValue } from '../modules/body/today-dashboard'
import type { DecisionAction, TodayVerdict } from '../modules/body/today-decision'
import { buildActionReview, listActions, logAction } from '../modules/body/action-log'
import { getLocalDateKey } from '../utils/time'

const emit = defineEmits<{ act: [action: DecisionAction, verdict: TodayVerdict | null] }>()

const data = ref<TodayDashboardData | null>(null)
const reviewText = ref('')
const checkedIds = ref<string[]>([])

const VERDICT_TONE: Record<TodayVerdict, string> = {
  unknown: 'muted',
  rest: 'warning',
  steady: 'info',
  push: 'success',
}

function refresh() {
  const date = getLocalDateKey()
  const events = readHealthTimeline()
  const assembled = assembleTodayDecision(events, { refDate: date })
  data.value = buildTodayDashboard(assembled.decision, {
    score: assembled.recovery.score,
    level: assembled.recovery.level,
    loadStatus: assembled.loadStatus,
    sleepDebt: assembled.sleepDebt,
  })
  const review = buildActionReview(events, date)
  reviewText.value = review.actions.length ? review.text : ''
  checkedIds.value = listActions(date).map((e) => e.actionId)
}

function pick(action: DecisionAction) {
  if (!checkedIds.value.includes(action.id)) {
    checkedIds.value = [...checkedIds.value, action.id]
  }
  logAction(action, data.value?.verdict ?? null)
  emit('act', action, data.value?.verdict ?? null)
}

function dashLength(dial: DialValue): string {
  const pct = dial.percent ?? 0
  return `${Math.round(pct / 100 * 226)} 226`
}

onMounted(() => {
  refresh()
  window.addEventListener('focus', refresh)
})
onBeforeUnmount(() => {
  window.removeEventListener('focus', refresh)
})

defineExpose({ refresh })
</script>

<template>
  <section
    v-if="data"
    class="tdb"
    :data-verdict="data.verdict"
    data-test="today-dashboard"
    aria-label="今日决策台"
  >
    <header class="tdb-head">
      <div>
        <p class="tdb-kicker">今日决策台</p>
        <h2 class="tdb-headline" data-test="tdb-headline">{{ data.headline }}</h2>
      </div>
      <span class="tdb-tone" :data-tone="VERDICT_TONE[data.verdict]" data-test="tdb-tone">
        {{ data.verdict === 'unknown' ? '待补记录' : data.verdict === 'rest' ? '收一收' : data.verdict === 'push' ? '可推进' : '照常' }}
      </span>
    </header>

    <p class="tdb-summary">{{ data.summary }}</p>
    <p v-if="reviewText" class="tdb-review" data-test="tdb-review">{{ reviewText }}</p>

    <div class="tdb-dials" data-test="tdb-dials">
      <div
        v-for="dial in ([['恢复', data.recovery], ['负荷', data.load], ['睡眠', data.sleep]] as const)"
        :key="dial[0]"
        class="tdb-dial"
        :data-tone="dial[1].tone"
        role="group"
        :aria-label="`${dial[0]}：${dial[1].display}，${dial[1].label}`"
        :title="`${dial[0]}：${dial[1].label}`"
      >
        <svg viewBox="0 0 88 88" aria-hidden="true">
          <circle class="tdb-track" cx="44" cy="44" r="36" />
          <circle
            class="tdb-value"
            cx="44"
            cy="44"
            r="36"
            :stroke-dasharray="dashLength(dial[1])"
          />
          <text class="tdb-num" x="44" y="42" text-anchor="middle" dominant-baseline="central">
            {{ dial[1].display }}
          </text>
          <text class="tdb-dial-label" x="44" y="61" text-anchor="middle">{{ dial[0] }}</text>
        </svg>
        <span class="tdb-dial-state">{{ dial[1].label }}</span>
      </div>
    </div>

    <div class="tdb-actions">
      <button
        v-for="action in data.actions"
        :key="action.id"
        type="button"
        class="tdb-action"
        :class="{ 'is-picked': checkedIds.includes(action.id) }"
        :data-test="`tdb-action-${action.id}`"
        :aria-pressed="checkedIds.includes(action.id)"
        @click="pick(action)"
      >
        {{ action.label }}
      </button>
    </div>

    <details v-if="data.missingData.length" class="tdb-missing" data-test="tdb-missing">
      <summary>还缺什么（{{ data.missingData.length }}）</summary>
      <ul>
        <li v-for="m in data.missingData" :key="m">{{ m }}</li>
      </ul>
    </details>

    <nav class="tdb-links" aria-label="延伸查看">
      <a href="#/reading" class="tdb-link" data-test="tdb-review-link">
        <span>今日复习</span>
        <small>划线与卡片，翻开接着看</small>
      </a>
      <a href="#/timeline" class="tdb-link" data-test="tdb-retro-link">
        <span>那年今日</span>
        <small>看看过去写下的自己</small>
      </a>
    </nav>

    <p class="tdb-disclaimer">{{ data.disclaimer }}</p>
  </section>
</template>

<style scoped>
.tdb {
  --tdb-accent: var(--hf-accent, #6b9fc4);
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  margin: var(--hf-s-sm, 12px) 0;
  padding: clamp(14px, 2.5vw, 22px);
  border: 1px solid color-mix(in srgb, var(--tdb-accent) 24%, transparent);
  border-radius: var(--hf-radius-lg, 16px);
  background: linear-gradient(
    150deg,
    color-mix(in srgb, var(--tdb-accent) 7%, transparent),
    color-mix(in srgb, var(--hf-panel, #1b2230) 92%, transparent)
  );
}
.tdb[data-verdict='rest'] { --tdb-accent: #c8a24a; }
.tdb[data-verdict='push'] { --tdb-accent: #5ab8a0; }
.tdb[data-verdict='unknown'] { --tdb-accent: #8792a4; }

.tdb-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.tdb-kicker {
  margin: 0;
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--hf-text-dim, #9aa7ba);
}
.tdb-headline {
  margin: 4px 0 0;
  font-size: clamp(18px, 3vw, 24px);
  line-height: 1.35;
  color: var(--hf-text, #e8edf5);
}
.tdb-tone {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  white-space: nowrap;
  border: 1px solid color-mix(in srgb, var(--tdb-accent) 40%, transparent);
  color: var(--tdb-accent);
}
.tdb-tone[data-tone='muted'] { color: var(--hf-text-dim, #9aa7ba); }
.tdb-summary {
  margin: 8px 0 12px;
  font-size: 14px;
  line-height: 1.6;
  color: var(--hf-text-dim, #b8c2d2);
  overflow-wrap: anywhere;
}
.tdb-review {
  margin: 0 0 12px;
  padding: 8px 10px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--tdb-accent) 8%, transparent);
  font-size: 12px;
  line-height: 1.6;
  color: var(--hf-text-dim, #b8c2d2);
}

.tdb-dials {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 14px;
}
.tdb-dial {
  --dial-color: var(--hf-accent, #6b9fc4);
  min-width: 0;
  text-align: center;
  padding: 10px 6px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--hf-panel-2, #232c3d) 70%, transparent);
}
.tdb-dial[data-tone='info'] { --dial-color: #6b9fc4; }
.tdb-dial[data-tone='success'] { --dial-color: #5ab8a0; }
.tdb-dial[data-tone='warning'] { --dial-color: #c8a24a; }
.tdb-dial[data-tone='muted'] { --dial-color: #8792a4; }
.tdb-dial svg { display: block; width: min(88px, 100%); height: auto; margin: 0 auto; }
.tdb-track { fill: none; stroke: color-mix(in srgb, var(--hf-text-dim, #8792a4) 18%, transparent); stroke-width: 8; }
.tdb-value {
  fill: none;
  stroke: var(--dial-color);
  stroke-width: 8;
  stroke-linecap: round;
  transform: rotate(-90deg);
  transform-origin: 44px 44px;
}
.tdb-num { font-size: 22px; font-weight: 600; fill: var(--hf-text, #e8edf5); font-variant-numeric: tabular-nums; }
.tdb-dial-label { font-size: 11px; fill: var(--hf-text-dim, #9aa7ba); }
.tdb-dial-state {
  display: block;
  font-size: 12px;
  line-height: 1.4;
  color: var(--dial-color);
}

.tdb-actions {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 10px;
}
.tdb-action {
  min-height: 44px;
  box-sizing: border-box;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--tdb-accent) 36%, transparent);
  background: color-mix(in srgb, var(--tdb-accent) 10%, transparent);
  color: var(--hf-text, #e8edf5);
  font-size: 14px;
  cursor: pointer;
  transition: background 0.18s ease, border-color 0.18s ease;
}
.tdb-action:hover,
.tdb-action.is-picked {
  background: color-mix(in srgb, var(--tdb-accent) 22%, transparent);
  border-color: var(--tdb-accent);
}
.tdb-action:focus-visible { outline: 2px solid var(--tdb-accent); outline-offset: 2px; }

.tdb-missing { margin-top: 12px; font-size: 12px; color: var(--hf-text-dim, #9aa7ba); }
.tdb-missing summary { cursor: pointer; }
.tdb-missing summary:focus-visible { outline: 2px solid var(--tdb-accent); outline-offset: 3px; border-radius: 4px; }
.tdb-missing ul { margin: 6px 0 0; padding-left: 20px; }

.tdb-links {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 10px;
  margin-top: 14px;
}
.tdb-link {
  display: grid;
  gap: 2px;
  min-height: 44px;
  padding: 8px 10px;
  border-radius: 10px;
  text-decoration: none;
  background: color-mix(in srgb, var(--hf-panel-2, #232c3d) 60%, transparent);
  color: var(--hf-text, #e8edf5);
  font-size: 13px;
}
.tdb-link small { font-size: 12px; color: var(--hf-text-dim, #9aa7ba); }
.tdb-link:hover { border-color: var(--tdb-accent); }
.tdb-link:focus-visible { outline: 2px solid var(--tdb-accent); outline-offset: 2px; }
.tdb-disclaimer {
  margin: 12px 0 0;
  font-size: 11px;
  line-height: 1.5;
  color: var(--hf-text-dim, #8792a4);
}

@media (max-width: 767px) {
  .tdb-dials {
    grid-template-columns: repeat(3, 84px);
    justify-content: start;
    overflow-x: auto;
    padding-bottom: 4px;
  }
}
</style>
