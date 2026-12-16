<template>
  <section class="hr-panel" aria-label="记账习惯">
    <header class="hf-panel-head hr-head">
      <span class="hf-panel-title hr-title">🔔 记账习惯</span>
      <span class="hf-panel-sub hr-sub">每日提醒 · 连续打卡 · 本月活跃</span>
    </header>

    <div class="hr-grid">
      <!-- 今日状态 -->
      <div class="hr-card hr-today" :class="{ miss: !todayRecorded }">
        <span class="hr-k">今日{{ todayRecorded ? '已记账' : '未记账' }}</span>
        <span class="hr-emoji">{{ todayRecorded ? '✅' : '✍️' }}</span>
        <span v-if="!todayRecorded" class="hr-tip">今天还没有收支记录，记得记一笔</span>
      </div>

      <!-- 连续打卡 -->
      <div class="hr-card">
        <span class="hr-k">连续记账</span>
        <span class="hr-big">{{ streak }} 天</span>
        <span class="hr-tip">坚持每天记账，习惯成自然</span>
      </div>

      <!-- 本月活跃 -->
      <div class="hr-card">
        <span class="hr-k">本月（{{ monthLabel }}）</span>
        <span class="hr-big">{{ monthStat.count }} 笔 · {{ monthStat.activeDays }} 天</span>
        <span class="hr-tip">本月还有 {{ monthDaysLeft }} 天</span>
      </div>
    </div>

    <!-- 每日提醒设置 -->
    <div class="hr-remind">
      <label class="hr-switch">
        <input type="checkbox" :checked="remindEnabled" @change="toggleRemind" />
        <span>每日记账提醒</span>
      </label>
      <input
        v-if="remindEnabled"
        type="time"
        :value="remindTime"
        class="hr-time"
        @change="setTime"
      />
      <button v-if="remindEnabled" v-show="todayRecorded === false" class="hr-now" @click="scrollToForm">▶ 现在记一笔</button>
    </div>

    <!-- 本周小日历 -->
    <div class="hr-week" v-if="weekDots.length">
      <div v-for="d in weekDots" :key="d.date" class="hr-day" :class="{ has: d.has, today: d.today }">
        <span class="hr-day-date">{{ d.label }}</span>
        <span class="hr-day-dot"></span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { getLocalDateKey } from '../utils/time'
import { useNow } from '../utils/clock'
import { computed } from 'vue'
import {
  useDailyReminder,
  hasRecordToday,
  recordStreak,
  monthActivity,
  DEFAULT_REMINDER_TIME,
} from '../modules/reward/daily-reminder'
import type { RewardRecord } from '../modules/reward/reward-list'

const props = defineProps<{ records: RewardRecord[] }>()
const emit = defineEmits<{ focusForm: [] }>()

const remind = useDailyReminder()
const DEFAULT_TIME = DEFAULT_REMINDER_TIME

const now = useNow()
const today = computed(() => getLocalDateKey(now.value))
const month = computed(() => today.value.slice(0, 7))
const monthLabel = computed(() => `${month.value.slice(5, 7)} 月`)

const todayRecorded = computed(() => hasRecordToday(props.records, today.value))
const streak = computed(() => recordStreak(props.records, today.value))
const monthStat = computed(() => monthActivity(props.records, month.value))
const monthDaysLeft = computed(() => {
  const d = new Date(now.value.getFullYear(), now.value.getMonth() + 1, 0).getDate()
  return Math.max(0, d - now.value.getDate())
})

const remindEnabled = computed(() => remind.config.value.enabled)
const remindTime = computed(() => remind.config.value.time || DEFAULT_TIME)

// 近 7 天习惯点
const weekDots = computed(() => {
  const days = new Set(props.records.map(r => getLocalDateKey(new Date(r.at))))
  const todayIdx = now.value.getDay() // 0=Sunday
  const start = new Date(now.value)
  start.setDate(start.getDate() - todayIdx) // 周一
  const out: { date: string; label: string; has: boolean; today: boolean }[] = []
  for (let i = 0; i < 7; i++) {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    if (d > now.value) continue
    out.push({
      date: key,
      label: ['一', '二', '三', '四', '五', '六', '日'][i],
      has: days.has(key),
      today: key === today.value,
    })
  }
  return out
})

function toggleRemind(e: Event): void {
  const enabled = (e.target as HTMLInputElement).checked
  remind.update({ enabled, time: remind.config.value.time || DEFAULT_TIME })
}
function setTime(e: Event): void {
  remind.update({ time: (e.target as HTMLInputElement).value || DEFAULT_TIME })
}
function scrollToForm(): void {
  emit('focusForm')
}
</script>

<style scoped>
.hr-panel {
  background: rgb(var(--hf-ink-moss-32-36-31-rgb));
  border: 1px solid #333a33;
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md);
  margin-top: var(--hf-s-md);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb));
}
.hr-head { display: flex; gap: var(--hf-s-sm); align-items: baseline; margin-bottom: var(--hf-s-sm); flex-wrap: wrap; }
.hr-title { font-weight: var(--hf-fw-semibold); }
.hr-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); flex: 1; min-width: 120px; }

.hr-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }
.hr-card { background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.hr-today.miss { border: 1px solid rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4); }
.hr-k { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.hr-emoji { font-size: var(--hf-icon-md); }
.hr-big { font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); color: rgb(var(--hf-ink-warm-232-192-96-rgb)); }
.hr-tip { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }

.hr-remind { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; margin-top: var(--hf-s-xs); }
.hr-switch { display: inline-flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); cursor: pointer; }
.hr-switch input { accent-color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.hr-time {
  background: #101310; border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb)); border-radius: var(--hf-r-sm); color: rgb(var(--hf-ink-moss-217-222-207-rgb));
  padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); color-scheme: dark;
}
.hr-now { background: rgb(var(--hf-ink-warm-232-192-96-rgb)); color: rgb(var(--hf-ink-moss-23-26-21-rgb)); border: none; border-radius: var(--hf-r-sm); padding: var(--hf-s-xs) var(--hf-s-md); font-weight: var(--hf-fw-semibold); cursor: pointer; font-size: var(--hf-f-xs); }

.hr-week { display: flex; gap: var(--hf-s-sm); margin-top: var(--hf-s-md); flex-wrap: wrap; }
.hr-day { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); }
.hr-day-date { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.hr-day-dot { width: 10px; height: 10px; border-radius: 50%; background: #2b3129; }
.hr-day.has .hr-day-dot { background: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.hr-day.today .hr-day-dot { outline: 2px solid rgb(var(--hf-ink-warm-232-192-96-rgb)); }

@media (max-width: 639px) {
  .hr-grid { grid-template-columns: 1fr; }
}
</style>