<template>
  <div class="calendar-view">
    <!-- 月份导航 -->
    <div class="calendar-header">
      <button class="nav-btn" @click="prevMonth" title="上个月"><UiIcon name="previous" /></button>
      <div class="month-title" role="button" tabindex="0" title="回到今天" aria-label="回到今天" @click="goToday" @keydown.enter.prevent="goToday" @keydown.space.prevent="goToday">
        {{ year }}年{{ month + 1 }}月
        <span v-if="isCurrentMonth && prefs.showTodayBadge" class="today-badge">今天</span>
      </div>
      <button class="nav-btn" @click="nextMonth" title="下个月"><UiIcon name="next" /></button>
      <button
        class="prefs-toggle-btn"
        :class="{ 'is-active': showPrefs }"
        type="button"
        :aria-expanded="showPrefs"
        aria-label="日历显示偏好"
        title="显示偏好"
        @click="showPrefs = !showPrefs"
      >⚙</button>
      <button
        class="sync-toggle-btn"
        :class="{ 'is-active': showSync }"
        type="button"
        :aria-expanded="showSync"
        aria-label="多日历同步"
        title="多日历同步"
        @click="showSync = !showSync"
      >同步</button>
    </div>

    <!-- 多日历同步面板（默认关闭，零 DOM） -->
    <Transition name="slide-up">
      <div v-if="showSync" class="sync-wrap">
        <CalendarSyncPanel />
      </div>
    </Transition>

    <!-- 显示偏好面板 -->
    <Transition name="slide-up">
      <div v-if="showPrefs" class="prefs-wrap">
        <CalendarDisplayPrefsPanel />
      </div>
    </Transition>

    <!-- 星期表头 -->
    <div class="weekday-header">
      <span
        v-for="(w, i) in weekdays"
        :key="w.luminary + i"
        class="weekday-cell"
        :aria-label="`${w.luminary} ${w.weekday}`"
        :title="`${w.luminary} ${w.weekday}`"
      >
        <b class="weekday-luminary">{{ w.luminary }}</b>
        <i class="weekday-weekday">{{ w.weekday }}</i>
      </span>
    </div>

    <!-- 日期网格 -->
    <div class="day-grid" :class="{ 'is-compact': prefs.compact }">
      <div
        v-for="(day, idx) in monthDays"
        :key="idx"
        :class="[
          'day-cell',
          { 'other-month': !day.isCurrentMonth },
          { today: day.isToday },
          { selected: selectedDate && sameDay(day.date, selectedDate) }
        ]"
        @click="selectDay(day)"
       role="button" tabindex="0" @keydown.enter.self.prevent="selectDay(day)" @keydown.space.self.prevent="selectDay(day)">
        <span
          class="day-number"
          :class="{ 'is-bold': prefs.boldNumber, 'is-bg': prefs.numberBackground }"
        >{{ day.date.getDate() }}</span>
        <div
          v-if="prefs.showFocusBar && day.totalMinutes > 0"
          class="day-bar"
          :style="{ width: barWidth(day.totalMinutes) }"
        />
      </div>
    </div>

    <!-- 当天记录弹窗 -->
    <Transition name="slide-up">
      <div v-if="selectedDayRecords.length > 0" class="day-detail">
        <div class="day-detail-header">
          <span class="day-detail-title">
            📋 {{ formatDateFull(selectedDate) }}
            <span class="day-total">共 {{ formatDuration(selectedDayTotal) }}</span>
          </span>
          <button aria-label="关闭日期详情" class="close-btn" @click="selectedDate = null"><UiIcon name="close" /></button>
        </div>
        <div class="day-record-list">
          <div
            v-for="r in selectedDayRecords"
            :key="r.id"
            class="day-record-item"
          >
            <span class="record-time">{{ formatTime(r.startTime) }} - {{ formatTime(r.endTime) }}</span>
            <span class="record-duration">{{ formatDuration(r.duration) }}</span>
            <span v-if="r.tag" class="record-tag" :style="tagStyle(r.tag)">{{ r.tag }}</span>
            <span v-if="r.note" class="record-note">{{ r.note }}</span>
          </div>
        </div>
      </div>
    </Transition>

    <!-- 无记录提示 -->
    <div v-if="selectedDate && selectedDayRecords.length === 0" class="no-records">
      这天还没有专注记录哦 💤
    </div>
  </div>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { ref, computed } from 'vue'
import type { FocusSession } from '../types'
import { storage } from '../engine/storage'
import { formatDuration, formatClockTime as formatTime } from '../utils/time'
import { CRYSTAL_COLORS, hexToRgba } from '../utils/colors'
import { useCalendarPrefs, weekHeadersFor, buildMonthGrid } from '../modules/calendar-prefs/calendar-prefs'
import CalendarDisplayPrefsPanel from './CalendarDisplayPrefsPanel.vue'
import CalendarSyncPanel from './CalendarSyncPanel.vue'

// ---- 数据适配：将 FocusSession 转为组件需要的记录格式 ----
interface RecordItem {
  id: string
  startTime: number
  endTime: number
  duration: number
  type: string
  tag: string
  note: string
}

function sessionsToRecords(sessions: FocusSession[]): RecordItem[] {
  return sessions
    .filter(s => s.status === 'completed' || s.status === 'interrupted')
    .map(s => ({
      id: s.id,
      startTime: s.startedAt ? new Date(s.startedAt).getTime() : 0,
      endTime: s.completedAt ? new Date(s.completedAt).getTime() : 0,
      duration: Math.floor(s.elapsed / 1000), // ms → seconds
      type: s.mode,
      tag: s.tags.length > 0 ? s.tags[0] : '',
      note: s.note || '',
    }))
}

const { prefs } = useCalendarPrefs()
const showPrefs = ref(false)
const showSync = ref(false)

const weekdays = computed(() => weekHeadersFor(prefs.value.weekStart))

const now = new Date()
const year = ref(now.getFullYear())
const month = ref(now.getMonth())
const selectedDate = ref<Date | null>(null)

const isCurrentMonth = computed(() => {
  const n = new Date()
  return year.value === n.getFullYear() && month.value === n.getMonth()
})

// 所有记录（适配）
const records = computed<RecordItem[]>(() => {
  return sessionsToRecords(storage.getSessions())
})

// 计算月度每天的总专注分钟数
const dailyTotals = computed(() => {
  const map: Record<string, number> = {}
  records.value
    .filter(r => r.type === 'focus')
    .forEach(r => {
      const d = new Date(r.startTime)
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
      map[key] = (map[key] || 0) + r.duration
    })
  return map
})

const monthDays = computed(() => {
  const days = buildMonthGrid(year.value, month.value, prefs.value.weekStart, prefs.value.sixRow)
  const today = new Date()
  return days.map(d => {
    const key = `${d.date.getFullYear()}-${d.date.getMonth()}-${d.date.getDate()}`
    const totalSeconds = dailyTotals.value[key] || 0
    return {
      ...d,
      totalMinutes: totalSeconds / 60,
      isToday:
        d.date.getFullYear() === today.getFullYear() &&
        d.date.getMonth() === today.getMonth() &&
        d.date.getDate() === today.getDate(),
    }
  })
})

// 本月最大日专注时长（用于计算 bar 宽度）
const maxDailyMinutes = computed(() => {
  let max = 0
  monthDays.value.forEach(d => {
    if (d.totalMinutes > max) max = d.totalMinutes
  })
  return max || 1
})

function barWidth(minutes: number): string {
  const pct = Math.min((minutes / maxDailyMinutes.value) * 100, 100)
  return `${Math.max(pct, 4)}%`
}

function prevMonth() {
  if (month.value === 0) {
    month.value = 11
    year.value--
  } else {
    month.value--
  }
}

function nextMonth() {
  if (month.value === 11) {
    month.value = 0
    year.value++
  } else {
    month.value++
  }
}

function goToday() {
  const n = new Date()
  year.value = n.getFullYear()
  month.value = n.getMonth()
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

function selectDay(day: { date: Date }) {
  selectedDate.value = day.date
}

const selectedDayRecords = computed(() => {
  if (!selectedDate.value) return []
  const sd = selectedDate.value
  return records.value
    .filter(r => {
      const rd = new Date(r.startTime)
      return (
        rd.getFullYear() === sd.getFullYear() &&
        rd.getMonth() === sd.getMonth() &&
        rd.getDate() === sd.getDate()
      )
    })
    .sort((a, b) => b.startTime - a.startTime)
})

const selectedDayTotal = computed(() => {
  return selectedDayRecords.value.reduce((s, r) => s + r.duration, 0)
})

function formatDateFull(d: Date | null): string {
  if (!d) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}


function tagStyle(tag: string) {
  const idx = tag.length % CRYSTAL_COLORS.length
  const color = CRYSTAL_COLORS[idx]
  return {
    background: hexToRgba(color, 0.15),
    color: color,
    borderColor: hexToRgba(color, 0.3),
  }
}
</script>

<style scoped>
.calendar-view {
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}

/* ── Header ── */
.calendar-header {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-lg);
  margin-bottom: var(--hf-s-lg);
  flex-shrink: 0;
}

.nav-btn {
  width: 36px;
  height: 36px;
  border-radius: var(--radius-sm);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-base);
  color: var(--text-secondary);
  background: var(--bg-secondary);
  border: 1px solid var(--border-color);
  transition: all var(--hf-motion-md) var(--hf-ease-base);
  cursor: pointer;
}

.nav-btn:hover {
  color: var(--text-primary);
  background: var(--bg-card-hover);
  border-color: var(--accent-cyan);
}

.month-title {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  cursor: pointer;
  user-select: none;
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  color: var(--text-primary);
  transition: color var(--hf-motion-md) var(--hf-ease-base);
}

.month-title:hover {
  color: var(--accent-cyan);
}

.today-badge {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(54, 214, 231, 0.15);
  color: var(--accent-cyan);
  font-weight: var(--hf-fw-medium);
}

.prefs-toggle-btn {
  width: 32px;
  height: 32px;
  border-radius: var(--radius-sm);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-base);
  color: var(--text-secondary);
  background: var(--bg-secondary);
  border: 1px solid var(--border-color);
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.prefs-toggle-btn:hover {
  color: var(--text-primary);
  border-color: var(--accent-cyan);
}

.prefs-toggle-btn.is-active {
  color: var(--accent-cyan);
  border-color: var(--accent-cyan);
  background: rgba(var(--accent-rgb), .1);
}

.prefs-wrap {
  margin-bottom: var(--hf-s-md);
  flex-shrink: 0;
}

.sync-toggle-btn {
  min-width: 44px;
  height: 32px;
  padding: 0 var(--hf-s-sm);
  border-radius: var(--radius-sm);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  background: var(--bg-secondary);
  border: 1px solid var(--border-color);
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}
.sync-toggle-btn:hover { color: var(--text-primary); border-color: var(--accent-cyan); }
.sync-toggle-btn.is-active { color: var(--accent-cyan); border-color: var(--accent-cyan); background: rgba(var(--accent-rgb), .1); }
.sync-wrap { margin-bottom: var(--hf-s-md); flex-shrink: 0; }

/* ── Weekday Header ── */
.weekday-header {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: var(--hf-s-xxs);
  margin-bottom: var(--hf-s-xs);
}

.weekday-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  padding: var(--hf-s-xs) 0;
}
/* 七曜名（第一行，醒目） */
.weekday-luminary {
  font-weight: var(--hf-fw-medium);
  font-size: var(--hf-f-xs);
  line-height: 1.25;
}
/* 括号内星期几（第二行，小字次要）
   ⚠️ 9px：容器最窄时 7 等分列宽约 45px，「（星期三）」在 10px 下正好 50px 会溢出。 */
.weekday-weekday {
  font-style: normal;
  font-size: var(--hf-f-micro);
  line-height: 1.2;
  opacity: 0.72;
  white-space: nowrap;
}

/* ── Day Grid ── */
.day-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: var(--hf-s-xxs);
}

.day-grid.is-compact .day-cell {
  aspect-ratio: 1.6;
  min-height: 34px;
}

.day-cell {
  aspect-ratio: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-xxs);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
  position: relative;
  padding: var(--hf-s-xxs);
  min-height: 44px;
}

.day-cell:hover {
  background: var(--bg-card-hover);
}

.day-cell.other-month {
  opacity: 0.25;
}

.day-cell.today .day-number {
  color: var(--accent-cyan);
  font-weight: var(--hf-fw-bold);
}

.day-cell.today {
  background: rgba(54, 214, 231, 0.08);
}

.day-cell.selected {
  background: rgba(79, 140, 255, 0.12);
  outline: 2px solid var(--accent-blue);
  outline-offset: -2px;
}

.day-number {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: var(--text-secondary);
  line-height: 1;
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
}

.day-number.is-bold {
  font-weight: var(--hf-fw-bold);
}

.day-number.is-bg {
  background: rgba(54, 214, 231, 0.12);
  color: var(--text-primary);
}

.day-bar {
  height: 3px;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, var(--accent-cyan), var(--accent-blue));
  min-width: 4px;
  max-width: 100%;
  transition: width var(--hf-motion-xl) var(--hf-ease-base);
}

/* ── Day Detail ── */
.day-detail {
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-md);
  background: var(--bg-secondary);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-color);
  flex-shrink: 0;
}

.day-detail-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-sm);
}

.day-detail-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.day-total {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-regular);
  color: var(--text-secondary);
}

.close-btn {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  background: transparent;
  border: none;
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.close-btn:hover {
  background: var(--bg-card-hover);
  color: var(--text-primary);
}

.day-record-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.day-record-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  background: var(--bg-card);
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-color);
  flex-wrap: wrap;
  font-size: var(--hf-f-sm);
}

.record-time {
  color: var(--text-secondary);
  min-width: 100px;
  font-variant-numeric: tabular-nums;
}

.record-duration {
  color: var(--accent-cyan);
  font-weight: var(--hf-fw-semibold);
  min-width: 50px;
}

.record-tag {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid;
  font-weight: var(--hf-fw-medium);
}

.record-note {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  width: 100%;
  padding-top: var(--hf-s-xs);
  border-top: 1px solid var(--border-color);
  margin-top: var(--hf-s-xxs);
}

.no-records {
  text-align: center;
  color: var(--text-secondary);
  font-size: var(--hf-f-base);
  padding: var(--hf-s-2xl) 0;
}

/* ── Transitions ── */
.slide-up-enter-active,
.slide-up-leave-active {
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.slide-up-enter-from {
  opacity: 0;
  transform: translateY(12px);
}

.slide-up-leave-to {
  opacity: 0;
  transform: translateY(-12px);
}
</style>
