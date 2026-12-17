<template>
  <section class="mpr-panel">
    <header class="mpr-head">
      <div class="mpr-head-main">
        <h4 class="mpr-title">⏰ 多时段提醒</h4>
        <p class="mpr-sub">一天多个时段 · 时间进度一眼看清</p>
      </div>
      <div class="mpr-clock">
        <span class="mpr-clock-time">{{ clockText }}</span>
        <span v-if="next" class="mpr-clock-next">距「{{ next.label }}」{{ countdownText }}</span>
        <span v-else class="mpr-clock-next mpr-clock-none">暂无启用时段</span>
      </div>
    </header>

    <!-- 当日时间进度条（time_progress） -->
    <div class="mpr-track" aria-label="当日时间进度">
      <div class="mpr-track-fill" :style="{ width: progressPct + '%' }"></div>
      <span class="mpr-track-now" :style="{ left: progressPct + '%' }"></span>
      <span
        v-for="c in classified"
        :key="'mk-' + c.slot.id"
        class="mpr-mark"
        :class="'mpr-mark--' + c.status"
        :style="{ left: slotPercent(c.slot) + '%' }"
        :title="`${c.slot.time} ${c.slot.label}`"
      ></span>
    </div>
    <div class="mpr-scale">
      <span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span>
    </div>

    <!-- 时段列表 -->
    <ul class="mpr-list">
      <li
        v-for="c in classified"
        :key="c.slot.id"
        class="mpr-item"
        :class="'mpr-item--' + c.status"
      >
        <span class="mpr-icon">{{ c.slot.icon }}</span>
        <div class="mpr-item-main">
          <div class="mpr-item-line">
            <span class="mpr-item-label">{{ c.slot.label }}</span>
            <span class="mpr-badge" :class="'mpr-badge--' + c.status">{{ statusLabel(c.status) }}</span>
          </div>
          <input
            class="mpr-time-input"
            type="time"
            :value="c.slot.time"
            @change="onTime(c.slot.id, $event)"
          />
        </div>
        <button
          class="mpr-toggle"
          :class="{ 'is-on': c.slot.enabled }"
          :aria-pressed="c.slot.enabled"
          @click="toggle(c.slot.id)"
        >{{ c.slot.enabled ? '已开' : '已关' }}</button>
        <button class="mpr-del" title="删除时段" @click="remove(c.slot.id)"><UiIcon name="close" /></button>
      </li>
      <li v-if="classified.length === 0" class="mpr-empty">还没有时段，先在下面加一个吧。</li>
    </ul>

    <!-- 新增时段 -->
    <div class="mpr-add">
      <input
        v-model="newLabel"
        class="mpr-add-label"
        placeholder="时段名，如「午休」"
        maxlength="8"
      />
      <input v-model="newTime" class="mpr-add-time" type="time" />
      <div class="mpr-add-icons">
        <button
          v-for="ic in ICON_CHOICES"
          :key="ic"
          class="mpr-icon-btn"
          :class="{ 'is-on': newIcon === ic }"
          @click="newIcon = ic"
        >{{ ic }}</button>
      </div>
      <button class="mpr-add-btn" @click="add">＋ 添加时段</button>
      <button class="mpr-reset" title="恢复默认时段" @click="reset">↺ 默认</button>
    </div>
    <p v-if="addError" class="mpr-err">{{ addError }}</p>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { ref, computed, onMounted, onUnmounted } from 'vue'
import {
  useMultiReminder,
  classifySlots,
  nextSlot,
  msUntilNextSlot,
  dayProgress,
  slotPercent,
} from '../modules/multi-reminder'
import type { SlotStatus } from '../modules/multi-reminder'

const mr = useMultiReminder()
const slots = mr.slots

const nowTs = ref(Date.now())
const now = computed(() => new Date(nowTs.value))

const pad = (n: number) => String(n).padStart(2, '0')

const clockText = computed(() => {
  const d = now.value
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
})

const classified = computed(() => classifySlots(slots.value, now.value))
const next = computed(() => nextSlot(slots.value, now.value))
const countdown = computed(() => msUntilNextSlot(slots.value, now.value))
const progressPct = computed(() => dayProgress(now.value) * 100)

const countdownText = computed(() => {
  const ms = countdown.value
  if (ms <= 0) return '00:00:00'
  const totalSec = Math.floor(ms / 1000)
  return `${pad(Math.floor(totalSec / 3600))}:${pad(Math.floor((totalSec % 3600) / 60))}:${pad(totalSec % 60)}`
})

const STATUS_LABEL: Record<SlotStatus, string> = {
  off: '已关闭',
  passed: '已过',
  next: '下一个',
  upcoming: '待触发',
}
function statusLabel(s: SlotStatus): string {
  return STATUS_LABEL[s] ?? s
}

const ICON_CHOICES = ['⏰', '🌅', '🍚', '💧', '🌇', '🌙', '📚', '🏃', '🧘', '💊']

const newLabel = ref('')
const newTime = ref('09:00')
const newIcon = ref('⏰')
const addError = ref('')

function add() {
  const created = mr.addSlot({ label: newLabel.value, time: newTime.value, icon: newIcon.value })
  if (!created) {
    addError.value = '请填写时段名并选择合法时刻。'
    return
  }
  addError.value = ''
  newLabel.value = ''
}
function onTime(id: string, e: Event) {
  mr.updateSlot(id, { time: (e.target as HTMLInputElement).value })
}
function toggle(id: string) {
  mr.toggleSlot(id)
}
function remove(id: string) {
  mr.removeSlot(id)
}
function reset() {
  mr.resetSlots()
  addError.value = ''
}

let timer: ReturnType<typeof setInterval> | null = null
onMounted(() => {
  nowTs.value = Date.now()
  timer = setInterval(() => {
    nowTs.value = Date.now()
  }, 1000)
})
onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<style scoped>
.mpr-panel {
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--bg-card-rgb, 255, 255, 255), 0.5);
  border: 1px solid rgba(var(--accent-rgb, 212, 165, 116), 0.14);
}
.mpr-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-md);
}
.mpr-title {
  margin: 0;
  font-size: var(--hf-f-base);
  color: var(--accent-text, var(--accent));
}
.mpr-sub {
  margin: var(--hf-s-xxs) 0 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb, 232, 224, 216), 0.45);
}
.mpr-clock {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--hf-s-xxs);
  flex-shrink: 0;
}
.mpr-clock-time {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-bold);
  font-variant-numeric: tabular-nums;
  color: var(--text-primary);
}
.mpr-clock-next {
  font-size: var(--hf-f-xs);
  color: var(--accent-text, var(--accent));
}
.mpr-clock-none {
  color: rgba(var(--text-primary-rgb, 232, 224, 216), 0.4);
}

/* 时间进度条 */
.mpr-track {
  position: relative;
  height: 10px;
  border-radius: var(--hf-r-pill);
  background: rgba(100, 116, 139, 0.22);
  overflow: visible;
  margin: var(--hf-s-xs) 0 var(--hf-s-xs);
}
.mpr-track-fill {
  position: absolute;
  inset: 0 auto 0 0;
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: linear-gradient(90deg, rgba(var(--accent-rgb), 0.35), rgba(var(--accent-rgb), 0.7));
  transition: width var(--hf-motion-3xl) var(--hf-ease-base);
}
.mpr-track-now {
  position: absolute;
  top: -3px;
  width: 3px;
  height: 16px;
  border-radius: var(--hf-r-hair);
  background: var(--accent, #d4a574);
  transform: translateX(-50%);
  box-shadow: 0 0 6px rgba(212, 165, 116, 0.8);
}
.mpr-mark {
  position: absolute;
  top: 50%;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  background: rgba(150, 150, 160, 0.6);
  border: 1px solid rgba(20, 20, 24, 0.6);
}
.mpr-mark--passed {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.85);
}
.mpr-mark--next {
  background: var(--accent);
  box-shadow: 0 0 0 3px rgba(212, 165, 116, 0.25);
}
.mpr-mark--upcoming {
  background: rgba(107, 159, 196, 0.8);
}
.mpr-mark--off {
  opacity: 0.35;
}
.mpr-scale {
  display: flex;
  justify-content: space-between;
  font-size: var(--hf-f-micro);
  color: rgba(var(--text-primary-rgb, 232, 224, 216), 0.35);
  margin-bottom: var(--hf-s-md);
}

/* 时段列表 */
.mpr-list {
  list-style: none;
  margin: 0 0 var(--hf-s-md);
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.mpr-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
}
.mpr-item--next {
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.08);
}
.mpr-item--off {
  opacity: 0.55;
}
.mpr-icon {
  font-size: var(--hf-icon-sm);
  flex: 0 0 auto;
}
.mpr-item-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.mpr-item-line {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
}
.mpr-item-label {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.mpr-badge {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-pill);
  background: rgba(100, 116, 139, 0.25);
  color: rgba(var(--text-primary-rgb, 232, 224, 216), 0.6);
}
.mpr-badge--next {
  background: rgba(var(--accent-rgb), 0.22);
  color: var(--accent-text, var(--accent));
}
.mpr-badge--passed {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2);
  color: #a7b597;
}
.mpr-badge--upcoming {
  background: rgba(107, 159, 196, 0.2);
  color: #8fb8d4;
}
.mpr-time-input {
  width: 92px;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  font-variant-numeric: tabular-nums;
  border-radius: var(--hf-r-xs);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-black-6);
  color: var(--text-primary);
}
.mpr-toggle {
  flex: 0 0 auto;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--hf-white-rgb), 0.16);
  background: transparent;
  color: rgba(var(--text-primary-rgb, 232, 224, 216), 0.6);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.mpr-toggle.is-on {
  border-color: rgba(var(--accent-rgb), 0.85);
  color: var(--accent-text, var(--accent));
  background: rgba(var(--accent-rgb), 0.12);
}
.mpr-del {
  flex: 0 0 auto;
  border: none;
  background: transparent;
  color: rgba(var(--text-primary-rgb, 232, 224, 216), 0.35);
  cursor: pointer;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  transition: all var(--hf-motion-md);
}
.mpr-del:hover {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.12);
}
.mpr-empty {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb, 232, 224, 216), 0.45);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  list-style: none;
}

/* 新增 */
.mpr-add {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  padding-top: var(--hf-s-sm);
  border-top: 1px solid var(--hf-overlay-white-5);
}
.mpr-add-label {
  flex: 1 1 130px;
  min-width: 110px;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-black-6);
  color: var(--text-primary);
}
.mpr-add-time {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-black-6);
  color: var(--text-primary);
}
.mpr-add-icons {
  display: flex;
  gap: var(--hf-s-xxs);
  flex-wrap: wrap;
}
.mpr-icon-btn {
  border: 1px solid transparent;
  background: transparent;
  border-radius: var(--hf-r-xs);
  font-size: var(--hf-icon-micro);
  line-height: 1;
  padding: var(--hf-s-xxs);
  cursor: pointer;
  opacity: 0.55;
  transition: all var(--hf-motion-sm);
}
.mpr-icon-btn.is-on {
  opacity: 1;
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.12);
}
.mpr-add-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.5);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-text, var(--accent));
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.mpr-add-btn:hover {
  background: rgba(var(--accent-rgb), 0.24);
}
.mpr-reset {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-9);
  background: transparent;
  color: rgba(var(--text-primary-rgb, 232, 224, 216), 0.6);
  cursor: pointer;
}
.mpr-reset:hover {
  color: var(--text-primary);
}
.mpr-err {
  margin: var(--hf-s-xs) 0 0;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
</style>
