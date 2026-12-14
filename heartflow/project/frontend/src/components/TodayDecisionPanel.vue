<script setup lang="ts">
// ============================================================
// 今日决策面板（#115）
// 只读时间轴 → 决策引擎 → 一个结论 + 可追溯驱动 + 两个动作。
// #116 起：点动作即落本地打卡，刷新页面后仍能从当日打卡恢复选中态。
// ============================================================

import { onBeforeUnmount, onMounted, ref } from 'vue'
import { readHealthTimeline } from '../modules/body/health-timeline'
import { decideFromTimeline } from '../modules/body/today-decision'
import type { DecisionAction, TodayDecision, TodayVerdict } from '../modules/body/today-decision'
import { buildActionReview, listActions } from '../modules/body/action-log'
import type { ActionReview } from '../modules/body/action-log'
import { getLocalDateKey } from '../utils/time'

const emit = defineEmits<{ act: [action: DecisionAction, verdict: TodayVerdict | null] }>()

const decision = ref<TodayDecision | null>(null)
const review = ref<ActionReview | null>(null)
const checkedIds = ref<string[]>([])

const CONFIDENCE_LABEL = {
  high: '依据充分',
  medium: '依据一般',
  low: '记录还少',
} as const

function refresh() {
  const date = getLocalDateKey()
  const events = readHealthTimeline()
  decision.value = decideFromTimeline(events, { refDate: date })
  review.value = buildActionReview(events, date)
  // 打卡态从本地 KV 恢复，刷新页面也不丢。
  checkedIds.value = listActions(date).map((e) => e.actionId)
}

function pick(action: DecisionAction) {
  if (!checkedIds.value.includes(action.id)) {
    checkedIds.value = [...checkedIds.value, action.id]
  }
  emit('act', action, decision.value?.verdict ?? null)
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
    v-if="decision"
    class="td-panel"
    :data-verdict="decision.verdict"
    data-test="today-decision"
  >
    <header class="td-head">
      <span class="td-kicker">今日决策</span>
      <span
        class="td-confidence"
        :data-level="decision.confidence"
        data-test="td-confidence"
      >{{ CONFIDENCE_LABEL[decision.confidence] }}</span>
    </header>

    <h3 class="td-headline" data-test="td-headline">{{ decision.headline }}</h3>
    <p class="td-summary">{{ decision.summary }}</p>

    <p v-if="review && review.actions.length" class="td-review" data-test="td-review">
      {{ review.text }}
    </p>

    <div v-if="decision.drivers.length" class="td-drivers" data-test="td-drivers">
      <div
        v-for="d in decision.drivers"
        :key="d.key"
        class="td-driver"
        :data-direction="d.direction"
      >
        <span class="td-driver-label">{{ d.label }}</span>
        <span class="td-driver-detail">{{ d.detail }}</span>
      </div>
    </div>

    <div class="td-actions">
      <button
        v-for="a in decision.actions"
        :key="a.id"
        type="button"
        class="td-action"
        :class="{ 'is-picked': checkedIds.includes(a.id) }"
        :data-test="`td-action-${a.id}`"
        :aria-pressed="checkedIds.includes(a.id)"
        @click="pick(a)"
      >
        <span class="td-action-label">{{ a.label }}</span>
        <small class="td-action-detail">{{ a.detail }}</small>
      </button>
    </div>

    <details v-if="decision.missingData.length" class="td-missing" data-test="td-missing">
      <summary>还缺什么（{{ decision.missingData.length }}）</summary>
      <ul>
        <li v-for="m in decision.missingData" :key="m">{{ m }}</li>
      </ul>
    </details>

    <p class="td-disclaimer">{{ decision.disclaimer }}</p>
  </section>
</template>

<style scoped>
.td-panel {
  --td-accent: var(--hf-accent, #6b9fc4);
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  margin: var(--hf-s-sm, 12px) 0;
  padding: clamp(12px, 2.5vw, 20px);
  border: 1px solid color-mix(in srgb, var(--td-accent) 26%, transparent);
  border-radius: var(--hf-radius-lg, 16px);
  background: linear-gradient(
    150deg,
    color-mix(in srgb, var(--td-accent) 9%, transparent),
    color-mix(in srgb, var(--hf-panel, #1b2230) 92%, transparent)
  );
}

.td-panel[data-verdict='rest'] { --td-accent: #c8a24a; }
.td-panel[data-verdict='push'] { --td-accent: #5ab8a0; }
.td-panel[data-verdict='unknown'] { --td-accent: #8b95a7; }

.td-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.td-kicker {
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--hf-text-dim, #9aa7ba);
}

.td-confidence {
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  border: 1px solid color-mix(in srgb, var(--td-accent) 40%, transparent);
  color: var(--td-accent);
}
.td-confidence[data-level='low'] { color: var(--hf-text-dim, #9aa7ba); }

.td-headline {
  margin: 8px 0 4px;
  font-size: clamp(18px, 3vw, 24px);
  line-height: 1.35;
  color: var(--hf-text, #e8edf5);
}

.td-summary {
  margin: 0 0 12px;
  font-size: 14px;
  line-height: 1.6;
  color: var(--hf-text-dim, #b8c2d2);
}

.td-review {
  margin: 0 0 12px;
  padding: 8px 10px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--td-accent) 8%, transparent);
  font-size: 12px;
  line-height: 1.6;
  color: var(--hf-text-dim, #b8c2d2);
  overflow-wrap: anywhere;
}

.td-drivers {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 8px;
  margin-bottom: 12px;
}

.td-driver {
  min-width: 0;
  padding: 8px 10px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--hf-panel-2, #232c3d) 70%, transparent);
  border-left: 3px solid var(--hf-text-dim, #8b95a7);
}
.td-driver[data-direction='support'] { border-left-color: #5ab8a0; }
.td-driver[data-direction='caution'] { border-left-color: #c8a24a; }

.td-driver-label {
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: var(--hf-text, #e8edf5);
}

.td-driver-detail {
  display: block;
  font-size: 12px;
  line-height: 1.5;
  color: var(--hf-text-dim, #9aa7ba);
  overflow-wrap: anywhere;
}

.td-actions {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 10px;
}

.td-action {
  min-height: 48px;
  box-sizing: border-box;
  padding: 10px 12px;
  text-align: left;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--td-accent) 36%, transparent);
  background: color-mix(in srgb, var(--td-accent) 10%, transparent);
  color: var(--hf-text, #e8edf5);
  cursor: pointer;
  transition: background 0.18s ease, border-color 0.18s ease;
}
.td-action:hover,
.td-action.is-picked {
  background: color-mix(in srgb, var(--td-accent) 22%, transparent);
  border-color: var(--td-accent);
}

.td-action-label {
  display: block;
  font-size: 14px;
  font-weight: 600;
}

.td-action-detail {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.45;
  color: var(--hf-text-dim, #9aa7ba);
}

.td-missing {
  margin-top: 12px;
  font-size: 12px;
  color: var(--hf-text-dim, #9aa7ba);
}
.td-missing summary { cursor: pointer; }
.td-missing ul { margin: 6px 0 0; padding-left: 20px; }

.td-disclaimer {
  margin: 12px 0 0;
  font-size: 11px;
  line-height: 1.5;
  color: var(--hf-text-dim, #8792a4);
}
</style>
