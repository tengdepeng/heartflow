<template>
  <div
    class="timer-controls"
    :class="{ reveal: effectiveRevealed }"
    @mouseenter="revealed = true"
    @mouseleave="revealed = false"
    @focusin="revealed = true"
    @focusout="revealed = false"
  >
    <div class="timer-status" :class="`timer-status--${statusTone}`">
      <span class="timer-status__dot" />
      <span class="timer-status__label">{{ statusLabel }}</span>
      <span class="timer-status__meta">{{ modeMeta }}</span>
    </div>

    <div class="timer-panel">
    <!-- Mode Tabs：常显主打三模式，其余收进「更多」 -->
    <div class="mode-tabs">
      <button
        v-for="m in mainModes"
        :key="m.key"
        :class="['mode-tab', { active: currentMode === m.key }]"
        type="button"
        :aria-pressed="currentMode === m.key ? 'true' : 'false'"
        @click="onSwitch(m)"
      >
        {{ m.label }}
      </button>
      <button
        class="mode-tab mode-tab--more"
        type="button"
        :class="{ open: moreOpen }"
        :aria-expanded="moreOpen ? 'true' : 'false'"
        @click="showMore = !showMore"
        :title="moreOpen ? '收起更多模式' : '展开更多模式'"
      >{{ moreOpen ? '收起' : '更多' }}</button>
    </div>
    <div v-if="moreOpen" class="mode-tabs mode-tabs--more">
      <button
        v-for="m in moreModes"
        :key="m.key"
        :class="['mode-tab', { active: currentMode === m.key }]"
        type="button"
        :aria-pressed="currentMode === m.key ? 'true' : 'false'"
        @click="onSwitch(m)"
      >
        {{ m.label }}
      </button>
    </div>

    <!-- 自定义倒计时：分钟输入（仅倒计时模式可见） -->
    <div v-if="currentMode === 'countdown'" class="countdown-input">
      <input
        v-model.number="customMinutes"
        class="countdown-input__field"
        type="number"
        min="1"
        max="180"
        inputmode="numeric"
        aria-label="倒计时分钟"
        :title="isRunning || isPaused ? '本轮进行中，停止或归零后再修改时长' : '修改后按新时长重新准备倒计时'"
        @change="commitCustomMinutes"
      />
      <span class="countdown-input__unit">分钟</span>
    </div>

    <!-- 溢出模式开关：预设时长仅作里程碑，到点不判失败、持续累积（正计时本身即无限，无需开关） -->
    <button
      v-if="currentMode !== 'countup'"
      class="overflow-toggle"
      :class="{ active: overflow }"
      type="button"
      :aria-pressed="overflow ? 'true' : 'false'"
      :title="overflow ? '溢出模式已开启：超过预设时长不判失败，可持续累积' : '开启溢出模式：超过预设时长不判失败'"
      @click="$emit('toggleOverflow')"
    >
      <span class="overflow-toggle__icon">♾</span>
      <span class="overflow-toggle__label">{{ overflow ? '溢出 · 开' : '溢出模式' }}</span>
    </button>

      <!-- Controls -->
      <div class="action-row">
        <button class="btn btn-primary" type="button" @click="$emit('toggle')">
          {{ isRunning ? '停一停' : isPaused ? '接续' : '开始流动' }}
        </button>
        <button
          v-if="showFinish"
          class="btn btn-finish"
          type="button"
          @click="$emit('finish')"
        >结束记录</button>
        <button
          v-if="showFinish"
          class="btn btn-secondary"
          type="button"
          data-test="timer-capture-moment"
          @click="$emit('captureMoment')"
        >📷 完成并留影</button>
        <button class="btn btn-secondary" type="button" :disabled="!canReset" @click="$emit('reset')">
          归零
        </button>
      </div>
    </div><!-- /.timer-panel -->

    <!-- Timer Display -->
    <div class="timer-display">
      <span class="time-caption">{{ modeLabel }}</span>
      <span class="time">{{ shownTime }}</span>
      <span v-if="progressText" class="time-progress">{{ progressText }}</span>
    </div>

    <!-- Progress Ring -->
    <svg class="progress-ring" :viewBox="`0 0 120 120`" width="280" height="280">
      <circle
        cx="60" cy="60" r="52"
        fill="none"
        stroke="var(--border)"
        stroke-width="3"
      />
      <circle
        cx="60" cy="60" r="52"
        fill="none"
        :stroke="ringColor"
        stroke-width="3"
        stroke-linecap="round"
        :stroke-dasharray="circumference"
        :stroke-dashoffset="dashOffset"
        transform="rotate(-90, 60, 60)"
        class="progress-fill"
      />
    </svg>

  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'

const props = defineProps<{
  displayTime: string
  isRunning: boolean
  isPaused: boolean
  currentMode: string
  remainingSeconds: number
  totalSeconds: number
  pomodoroPhase?: 'work' | 'break'
  /** 溢出模式是否开启（预设时长仅作里程碑，到点不判失败） */
  overflow?: boolean
  /** 当前会话是否已越过预设时长（溢出正计时越界态） */
  isOverflowing?: boolean
  /** 强制展开控制面板（移动端无 hover 时直接显示） */
  forceReveal?: boolean
}>()

const emit = defineEmits<{
  toggle: []
  reset: []
  switchMode: [mode: string, minutes?: number]
  toggleOverflow: []
  finish: []
  /** 完成并留影：通知宿主发一个本地「留影意图」，由相册 Dock / 面板响应 */
  captureMoment: []
}>()

const mainModes = [
  { key: 'focus', label: '🍅 专注' },
  { key: 'pomodoro', label: '🔁 番茄' },
  { key: 'free', label: '✨ 自由' },
]
const moreModes = [
  { key: 'nap', label: '☕ 小憩' },
  { key: 'countdown', label: '⏱ 倒计时' },
  { key: 'countup', label: '⏳ 正计时' },
]

const customMinutes = ref(25)
const showMore = ref(false)

/** 倒计时时长输入框与真实会话同步：切入倒计时或切换时长时回填，避免显示 40 实际仍按 25 跑 */
watch(
  () => [props.currentMode, props.totalSeconds] as const,
  ([mode, total]) => {
    if (mode !== 'countdown' || total <= 0) return
    if (props.isRunning || props.isPaused) return
    customMinutes.value = Math.min(180, Math.max(1, Math.round(total / 60)))
  },
  { immediate: true },
)

function commitCustomMinutes() {
  const raw = Number(customMinutes.value)
  const mins = Number.isFinite(raw) ? Math.min(180, Math.max(1, Math.round(raw))) : 25
  customMinutes.value = mins
  // 进行中不因改输入框直接重置当前一轮，回填为当前会话时长
  if (props.isRunning || props.isPaused) {
    if (props.currentMode === 'countdown' && props.totalSeconds > 0) {
      customMinutes.value = Math.min(180, Math.max(1, Math.round(props.totalSeconds / 60)))
    }
    return
  }
  if (props.currentMode === 'countdown') emit('switchMode', 'countdown', mins)
}

/** 鼠标移到计时器上 → 控制面板浮现；移开 → 收起（按键默认隐藏、放大态常显） */
const revealed = ref(false)
const effectiveRevealed = computed(() => props.forceReveal || revealed.value)

/** 当前选中的若是次要模式，自动展开「更多」行，避免选中态看不见 */
const moreOpen = computed(() => showMore.value || moreModes.some(m => m.key === props.currentMode))

function onSwitch(m: { key: string; label: string }) {
  if (m.key === 'countdown') {
    const raw = Number(customMinutes.value)
    const mins = Number.isFinite(raw) ? Math.min(180, Math.max(1, Math.round(raw))) : 25
    customMinutes.value = mins
    emit('switchMode', 'countdown', mins)
  } else emit('switchMode', m.key)
}

function formatMMSS(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

const circumference = 2 * Math.PI * 52

const dashOffset = computed(() => {
  const total = props.totalSeconds || 1500
  const ratio = Math.max(0, Math.min(1, props.remainingSeconds / total))
  return circumference * (1 - ratio)
})

const ringColor = computed(() => {
  switch (props.currentMode) {
    case 'focus': return 'var(--accent)'
    case 'nap':   return 'var(--accent-cyan)'
    case 'free':  return 'var(--accent-purple)'
    case 'pomodoro': return 'var(--accent)'
    case 'countdown': return 'var(--accent-cyan)'
    case 'countup': return 'var(--accent-purple)'
    default:      return 'var(--accent)'
  }
})

const shownTime = computed(() => {
  if (props.currentMode === 'countup' || props.isOverflowing) return props.displayTime
  return formatMMSS(props.remainingSeconds)
})

const modeLabel = computed(() => {
  if (props.isOverflowing) return '溢出 · 持续流动'
  switch (props.currentMode) {
    case 'focus': return '专注模式'
    case 'nap': return '小憩模式'
    case 'free': return '自由模式'
    case 'pomodoro': return props.pomodoroPhase === 'work' ? '番茄 · 专注' : '番茄 · 休息'
    case 'countdown': return '自定义倒计时'
    case 'countup': return '正计时'
    default: return '计时模式'
  }
})

const statusLabel = computed(() => {
  if (props.isRunning) return '正在流动'
  if (props.isPaused) return '暂时停驻'
  return '等待开始'
})

const statusTone = computed(() => {
  if (props.isRunning) return 'running'
  if (props.isPaused) return 'paused'
  return 'idle'
})

const modeMeta = computed(() => {
  if (props.currentMode === 'countup') return `已计时 ${props.displayTime}`
  if (props.isOverflowing) return `已流动 ${props.displayTime}`
  return `剩余 ${formatMMSS(props.remainingSeconds)}`
})

const progressPercent = computed(() => {
  const total = props.totalSeconds || 1500
  const ratio = Math.max(0, Math.min(1, 1 - props.remainingSeconds / total))
  return Math.round(ratio * 100)
})

const progressText = computed(() => {
  if (props.currentMode === 'countup') return ''
  if (props.isOverflowing) return '已超出预设 · 不断链'
  return `已流动 ${progressPercent.value}%`
})

const canReset = computed(() => props.isRunning || props.isPaused || props.remainingSeconds !== props.totalSeconds)

/** 无限/溢出会话进行中：提供「结束记录」入口（正计时无到点自动完成，需手动收束为完成会话） */
const showFinish = computed(() =>
  (props.currentMode === 'countup' || !!props.overflow) && (props.isRunning || props.isPaused),
)
</script>

<style scoped>
.timer-controls {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0;
  position: relative;
  z-index: var(--hf-z-local);
  opacity: 0.92;
}

/* ── 控制面板：默认隐藏，鼠标移到计时器上浮现 ── */
.timer-panel {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xl);
  width: 100%;
  margin: 0;
  opacity: 0;
  max-height: 0;
  overflow: hidden;
  transform: translateY(10px);
  pointer-events: none;
  transition: opacity calc(var(--hf-motion-2xl) + 50ms) var(--hf-ease-base), transform calc(var(--hf-motion-2xl) + 50ms) var(--hf-ease-base), max-height calc(var(--hf-motion-2xl) + 50ms) var(--hf-ease-base);
}
.timer-controls.reveal .timer-panel {
  opacity: 1;
  max-height: 360px;
  transform: translateY(0);
  pointer-events: auto;
  margin: var(--hf-s-md) 0;
}

.timer-status {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: 0 var(--hf-s-md);
  margin-bottom: 0;
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-white-3);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.78);
  backdrop-filter: blur(12px);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.2);
  opacity: 0;
  max-height: 0;
  overflow: hidden;
  transform: translateY(-6px);
  pointer-events: none;
  transition: opacity calc(var(--hf-motion-xl) + 50ms) var(--hf-ease-base), transform calc(var(--hf-motion-xl) + 50ms) var(--hf-ease-base), max-height calc(var(--hf-motion-xl) + 50ms) var(--hf-ease-base),
    margin-bottom calc(var(--hf-motion-xl) + 50ms) var(--hf-ease-base), padding calc(var(--hf-motion-xl) + 50ms) var(--hf-ease-base), border-color calc(var(--hf-motion-xl) + 50ms) var(--hf-ease-base);
}
/* 与 .timer-panel 同源：仅悬停/聚焦（或 forceReveal）时浮现，其余自动隐藏 */
.timer-controls.reveal .timer-status {
  opacity: 1;
  max-height: 48px;
  margin-bottom: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-color: var(--hf-overlay-white-6);
  transform: translateY(0);
  pointer-events: auto;
}

.timer-status__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.42);
  box-shadow: 0 0 0 5px rgba(255, 255, 255, 0.06);
}

.timer-status__label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92);
}

.timer-status__meta {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.52);
}

.timer-status--running .timer-status__dot {
  background: rgba(95, 237, 187, 0.95);
  box-shadow: 0 0 0 5px rgba(95, 237, 187, 0.14), 0 0 12px rgba(95, 237, 187, 0.4);
}

.timer-status--paused .timer-status__dot {
  background: rgba(255, 205, 107, 0.92);
  box-shadow: 0 0 0 5px rgba(255, 205, 107, 0.14), 0 0 12px rgba(255, 205, 107, 0.36);
}

/* ── Mode Tabs ── */
.mode-tabs {
  display: flex;
  width: 100%;
  gap: var(--hf-s-xs);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.045);
  border-radius: var(--hf-r-pill);
  padding: var(--hf-s-xs);
  border: 1px solid var(--hf-overlay-white-6);
  backdrop-filter: blur(12px);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
}

/* 等宽分段控件：每个模式按键 flex:1 → 宽度一致、文字居中、间距统一 */
.mode-tab {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: none;
  background: transparent;
  color: var(--hf-overlay-white-11);
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  white-space: nowrap;
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.mode-tab:hover {
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.84);
  background: var(--hf-overlay-white-4);
  transform: translateY(-1px);
}

.mode-tab.active {
  background: linear-gradient(180deg, rgba(var(--accent-rgb), 0.26), rgba(var(--accent-rgb), 0.16));
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92);
  box-shadow: 0 8px 18px rgba(var(--accent-rgb), 0.22);
}

/* 次要模式展开行（收起的「更多」内容） */
.mode-tabs--more {
  margin-top: -12px;
  padding-top: 0;
}

.mode-tab--more {
  flex: 0 0 auto;
  min-width: 60px;
  background: var(--hf-overlay-white-2);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.5);
}

.mode-tab--more:hover {
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.82);
  background: var(--hf-overlay-white-4);
}

.mode-tab--more.open {
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.09);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.82);
  box-shadow: none;
}

/* ── Timer Display ── */
.timer-display {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: calc(var(--hf-z-local) - 8);
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
}

.time-caption {
  font-size: var(--hf-f-xs);
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.5);
}

.time {
  font-size: 88px;
  font-weight: var(--hf-fw-light);
  letter-spacing: 3px;
  font-variant-numeric: tabular-nums;
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92);
}

.time-progress {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.56);
}

/* ── Progress Ring ── */
.progress-ring {
  position: relative;
  filter: drop-shadow(0 12px 32px rgba(0, 0, 0, 0.18));
}

.progress-fill {
  transition: stroke-dashoffset var(--hf-motion-xl) var(--hf-ease-base);
  filter: drop-shadow(0 0 6px currentColor);
  opacity: 0.75;
}

/* ── 倒计时输入 ── */
.countdown-input {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-white-3);
  border: 1px solid var(--hf-overlay-white-7);
  backdrop-filter: blur(12px);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
}

.countdown-input__field {
  width: 56px;
  border: none;
  background: transparent;
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92);
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  text-align: center;
  font-variant-numeric: tabular-nums;
  outline: none;
}
.countdown-input:focus-within {
  border-color: rgba(var(--accent-rgb), 0.55);
  box-shadow: 0 0 0 2px rgba(var(--accent-rgb), 0.18);
}

.countdown-input__unit {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.6);
}

/* ── 溢出模式开关 ── */
.overflow-toggle {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--hf-overlay-white-7);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.045);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.62);
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  cursor: pointer;
  backdrop-filter: blur(12px);
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.overflow-toggle:hover {
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.86);
  background: var(--hf-overlay-white-5);
  transform: translateY(-1px);
}

.overflow-toggle.active {
  background: linear-gradient(180deg, rgba(var(--accent-rgb), 0.26), rgba(var(--accent-rgb), 0.16));
  border-color: rgba(var(--accent-rgb), 0.32);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.94);
  box-shadow: 0 8px 18px rgba(var(--accent-rgb), 0.22);
}

.overflow-toggle__icon {
  font-size: var(--hf-f-sm);
  line-height: 1;
}

/* ── Action Row ── */
.action-row {
  display: flex;
  justify-content: center;
  gap: var(--hf-s-md);
  width: 100%;
}

.btn {
  min-width: 120px;
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border: 1px solid transparent;
  border-radius: var(--hf-r-device);
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
  backdrop-filter: blur(10px);
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.14);
}

.btn-primary {
  background: linear-gradient(180deg, rgba(var(--accent-rgb), 0.22), rgba(var(--accent-rgb), 0.14));
  border-color: rgba(var(--accent-rgb), 0.26);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92);
}

.btn-primary:hover {
  background: linear-gradient(180deg, rgba(var(--accent-rgb), 0.28), rgba(var(--accent-rgb), 0.18));
  transform: translateY(-1px);
}

.btn-secondary {
  background: var(--hf-overlay-white-2);
  color: var(--hf-overlay-white-12);
  border: 1px solid var(--hf-overlay-white-6);
}

.btn-secondary:hover {
  background: var(--hf-overlay-white-5);
  transform: translateY(-1px);
}

/* 结束记录：把无限/溢出会话收束为一次完成（不断链） */
.btn-finish {
  min-width: 96px;
  background: linear-gradient(180deg, rgba(var(--success-rgb), .22), rgba(var(--success-rgb), .12));
  border-color: rgba(var(--success-rgb), .28);
  color: rgba(232, 255, 247, 0.94);
}

.btn-finish:hover {
  background: linear-gradient(180deg, rgba(var(--success-rgb), .28), rgba(var(--success-rgb), .16));
  transform: translateY(-1px);
}

.btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
  transform: none;
  box-shadow: none;
}

.mode-tab:focus-visible,
.overflow-toggle:focus-visible,
.btn:focus-visible {
  outline: 2px solid rgba(var(--accent-rgb), 0.75);
  outline-offset: 2px;
}
</style>
