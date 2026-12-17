<template>
  <section class="gnb" :data-tone="nudge.tone" data-test="gentle-nudge-bar" aria-label="今日温和引导">
    <span class="gnb-icon" aria-hidden="true">{{ TONE_ICON[nudge.tone] }}</span>
    <div class="gnb-copy">
      <p class="gnb-headline" data-test="gnb-headline">{{ nudge.headline }}</p>
      <p v-if="nudge.detail" class="gnb-detail" data-test="gnb-detail">{{ nudge.detail }}</p>
    </div>
    <a class="gnb-action" :href="actionHref" data-test="gnb-action">{{ nudge.action.label }}</a>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { trackStorage } from '../engine/storage'
import { getLocalDateKey } from '../utils/time'
import { useStreakGrace } from '../modules/streak/grace'
import { getHabits } from '../modules/discipline/workshop'
import { useTimer } from '../resonance/bridges/timer'
import { buildGentleNudge, type GentleNudgeTone } from '../modules/companion/gentle-nudge'

const TONE_ICON: Record<GentleNudgeTone, string> = {
  unknown: '🌱',
  returning: '🍃',
  steady: '✦',
  grace: '🌙',
}

/** 动作按钮映射到已有房间：不做新交互，只把人送到能记一句的地方 */
const ACTION_HREF: Record<string, string> = {
  'first-step': '#/discipline-workshop',
  'come-back': '#/discipline-workshop',
  'keep-light': '#/anchor',
  'rest-today': '#/streak-grace',
}
const actionHref = computed(() => ACTION_HREF[nudge.value.action.id] ?? '#/')

const { config: graceConfig } = useStreakGrace()
const timer = useTimer()

/** 取所有启用习惯里的最长当前连续；无习惯则为 0，不臆造 */
function maxHabitStreak(): number {
  const habits = getHabits().filter(h => h.enabled)
  return habits.reduce((max, h) => Math.max(max, Number(h.streak) || 0), 0)
}

/** 上次有记录的日期：从习惯完成日里取最近一天；无则空 */
function lastActiveDate(): string {
  const habits = getHabits()
  const dates: string[] = []
  for (const h of habits) {
    const done = (h as unknown as { completedDates?: string[] }).completedDates
    if (Array.isArray(done)) dates.push(...done.filter(d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))
  }
  return dates.length ? dates.sort().pop() as string : ''
}

const nudge = computed(() => {
  trackStorage()
  const today = getLocalDateKey()
  const active = (timer.todayCompletedCount ?? 0) > 0
  return buildGentleNudge({
    today,
    todayActive: active,
    currentStreak: maxHabitStreak(),
    lastActiveDate: lastActiveDate(),
    grace: graceConfig.value,
  })
})
</script>

<style scoped>
.gnb {
  --gnb-accent: var(--hf-accent, #d8a866);
  display: flex;
  align-items: center;
  gap: 10px;
  margin: var(--hf-s-sm, 12px) 0;
  padding: 10px 14px;
  border: 1px solid color-mix(in srgb, var(--gnb-accent) 20%, transparent);
  border-radius: 12px;
  background: color-mix(in srgb, var(--hf-panel, #1b2230) 88%, transparent);
}
.gnb[data-tone='grace'] { --gnb-accent: #9aa7d8; }
.gnb[data-tone='returning'] { --gnb-accent: #8fbf9f; }

.gnb-icon { font-size: 20px; flex: 0 0 auto; }

.gnb-copy { flex: 1 1 auto; min-width: 0; }

.gnb-headline {
  margin: 0;
  font-size: 13px;
  font-weight: 650;
  color: var(--hf-text, #e8edf5);
}

.gnb-detail {
  margin: 3px 0 0;
  font-size: 11px;
  color: var(--hf-text-dim, #9aa7ba);
}

.gnb-action {
  flex: 0 0 auto;
  padding: 6px 12px;
  border: 1px solid color-mix(in srgb, var(--gnb-accent) 40%, transparent);
  border-radius: 999px;
  color: var(--gnb-accent);
  font-size: 11px;
  text-decoration: none;
  white-space: nowrap;
  transition: background .18s ease;
}
.gnb-action:hover { background: color-mix(in srgb, var(--gnb-accent) 12%, transparent); }
.gnb-action:focus-visible {
  outline: 2px solid var(--gnb-accent);
  outline-offset: 2px;
}

@media (max-width: 480px) {
  .gnb { flex-wrap: wrap; }
  .gnb-action { margin-left: 30px; }
}
</style>
