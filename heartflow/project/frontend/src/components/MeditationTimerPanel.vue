<!--
  留光阁 · 冥想定时器面板（INCR-652 视图层）
  引擎层 light-timer.ts 已落地：Web Audio 合成铃音 + 轻量状态机
  被动呈现，不主动推送，不过 checkTouchGuard
-->
<template>
  <section data-enter class="mt-section">
    <div class="section-label-row">
      <span class="section-label">🧘 冥想定时器</span>
      <span class="section-note">选一种冥想，让自己安静一会儿</span>
    </div>

    <!-- 定时器主体卡片 -->
    <div class="mt-card">
      <!-- 顶部：冥想类型选择 -->
      <div class="mt-type-picker">
        <button
          v-for="type in typeKeys"
          :key="type"
          :class="[
            'mt-type-btn',
            { active: timer.config.meditationType === type },
          ]"
          :title="MEDITATION_TYPE_META[type]?.description"
          @click="onSelectType(type)"
        >
          <span class="mt-type-icon">{{ MEDITATION_TYPE_META[type]?.icon }}</span>
          <span class="mt-type-name">{{ MEDITATION_TYPE_META[type]?.label }}</span>
        </button>
      </div>

      <!-- 时长预设 -->
      <div class="mt-duration-row">
        <span class="mt-duration-label">时长</span>
        <button
          v-for="d in durationPresets"
          :key="d"
          :class="['mt-dur-btn', { active: timer.config.durationMinutes === d }]"
          @click="timer.setDurationMinutes(d)"
          :disabled="timer.state.value === 'running' || timer.state.value === 'paused'"
        >{{ d }}分钟</button>
        <!-- 类型建议时长徽章 -->
        <span v-if="suggestedBadge" class="mt-suggest-badge">建议 {{ suggestedBadge }}min</span>
      </div>

      <!-- 进度环 + 时间显示 -->
      <div class="mt-display-row">
        <div class="mt-progress-wrap">
          <svg class="mt-progress-ring" viewBox="0 0 120 120">
            <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="3" />
            <circle
              cx="60" cy="60" r="52" fill="none"
              stroke="var(--accent, #c8b48c)" stroke-width="3" stroke-linecap="round"
              :stroke-dasharray="circumference"
              :stroke-dashoffset="dashOffset"
              transform="rotate(-90, 60, 60)"
              class="mt-progress-fill"
            />
          </svg>
          <!-- INCR-660 · 呼吸节奏动画 overlay（z-index 低于进度环） -->
          <BreathOverlay
            :running="timer.state.value === 'running'"
            :paused="timer.state.value === 'paused'"
            pattern-key="4-7-8"
            :enabled="true"
          />
          <div class="mt-progress-center">
            <span class="mt-time">{{ timer.displayTime }}</span>
            <span class="mt-state-label">{{ stateLabel }}</span>
          </div>
        </div>

        <!-- 控制按钮 -->
        <div class="mt-controls">
          <template v-if="timer.state.value === 'idle' || timer.state.value === 'completed'">
            <button class="hf-btn hf-btn--primary" @click="timer.start()">
              开始冥想
            </button>
          </template>
          <template v-else-if="timer.state.value === 'running'">
            <button class="hf-btn hf-btn--primary" @click="timer.pause()">暂停</button>
            <button class="hf-btn hf-btn--ghost" @click="timer.stop()">停止</button>
          </template>
          <template v-else-if="timer.state.value === 'paused'">
            <button class="hf-btn hf-btn--primary" @click="timer.resume()">继续</button>
            <button class="hf-btn hf-btn--ghost" @click="timer.stop()">停止</button>
          </template>
          <button
            v-if="timer.state.value !== 'idle' && timer.state.value !== 'completed'"
            class="hf-btn mt-btn-skip"
            @click="timer.skipToEnd()"
          >结束</button>
        </div>
      </div>

      <!-- INCR-661 · 心率显示（冥想进行中才显示） -->
      <div
        v-if="(timer.state.value === 'running' || timer.state.value === 'paused') && hrDisplay.bpm !== null"
        class="mt-hr-strip"
      >
        <span class="mt-hr-icon">♥</span>
        <span class="mt-hr-value">{{ hrDisplay.bpm }}</span>
        <span class="mt-hr-unit">BPM</span>
        <span v-if="hrDisplay.source === 'baseline'" class="mt-hr-badge">基线</span>
        <span class="mt-hr-hint">{{ hrDisplay.hint }}</span>
      </div>

      <!-- 完成状态温和提示（不评价好坏） -->
      <div v-if="timer.state.value === 'completed'" class="mt-complete-note">
        你刚才安静了 {{ elapsedMinutesRounded }} 分钟。就够了。
      </div>

      <!-- 音效设置（折叠） -->
      <details class="mt-audio-settings">
        <summary class="mt-audio-toggle">音效设置</summary>
        <div class="mt-audio-options">
          <label class="mt-audio-row">
            <input type="checkbox" v-model="timer.config.playStartBell" />
            <span>开始铃（深沉 528Hz 渐强）</span>
          </label>
          <label class="mt-audio-row">
            <input type="checkbox" v-model="timer.config.playEndBell" />
            <span>结束铃（柔和 1046Hz 渐弱）</span>
          </label>
          <label class="mt-audio-row">
            <input type="checkbox" v-model="timer.config.intervalBellEnabled" />
            <span>节拍铃（冥想中每隔一段时间轻提示）</span>
          </label>
          <div v-if="timer.config.intervalBellEnabled" class="mt-interval-pick">
            <span class="mt-interval-label">每</span>
            <button
              v-for="m in intervalOptions"
              :key="m"
              :class="['mt-interval-btn', { active: timer.config.intervalMinutes === m }]"
              @click="timer.config.intervalMinutes = m"
            >{{ m }}min</button>
            <span class="mt-interval-label">响一声</span>
          </div>
        </div>
      </details>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useMeditationTimer } from '../modules/light/light-timer'
import { MEDITATION_TYPE_META } from '../modules/light/types'
import type { MeditationType } from '../modules/light/types'
import BreathOverlay from './BreathOverlay.vue'
import { useHealthStore } from '../stores/health'
import { probeBluetooth, getLatestBaselineBpm, resolveHeartRateDisplay } from '../modules/light/light-heart-realtime'

const timer = useMeditationTimer()

// ---- INCR-661 · 心率显示桥接 ----
// ⚠️ Pinia store 必须在组件 setup 激活后访问，放顶层会导致 mount 前报错（getActivePinia 无实例）
const hrProbe = probeBluetooth()
const baselineBpm = computed(() => {
  const healthStore = useHealthStore()
  return getLatestBaselineBpm(
    (healthStore.restingHrRecords ?? [] as { bpm: number }[]).map((r: { bpm: number }) => r.bpm),
  )
})
const hrDisplay = computed(() =>
  resolveHeartRateDisplay(null, baselineBpm.value, hrProbe),
)

// config / state 都是 reactive 对象（不是 ref），template 和 script 都直接访问属性
const typeKeys: MeditationType[] = [
  'breath', 'body_scan', 'loving_kindness',
  'open_monitoring', 'mindful_eating',
  'walking', 'guided', 'silent', 'visualization', 'mantra',
]

const durationPresets = [5, 10, 15, 20]
const intervalOptions = [3, 5, 10]

const circumference = 2 * Math.PI * 52

const dashOffset = computed(() => circumference * (1 - timer.progress.value))

const stateLabel = computed(() => {
  switch (timer.state.value) {
    case 'idle': return '等待开始'
    case 'running': return '正在冥想'
    case 'paused': return '已暂停'
    case 'completed': return '已完成'
  }
})

/** 类型建议时长徽章 */
const suggestedBadge = computed(() => {
  const t = timer.config.meditationType
  if (!t) return null
  const suggested = MEDITATION_TYPE_META[t]?.durationSuggestion
  if (!suggested) return null
  return suggested !== timer.config.durationMinutes ? suggested : null
})

const elapsedMinutesRounded = computed(() => Math.round(timer.totalSeconds.value / 60))

function onSelectType(t: MeditationType) {
  if (timer.state.value === 'running' || timer.state.value === 'paused') return
  timer.setMeditationType(t)
}
</script>

<style scoped>
/* ---- 外层 section（复用 LightPracticePanel 风格） ---- */
.mt-section {
  margin-bottom: var(--hf-s-xl);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb, 12, 10, 8), 0.5);
  border: 1px solid rgba(var(--accent-rgb, 200, 180, 140), 0.08);
  position: relative;
  z-index: var(--hf-z-raised);
}
.section-label-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.section-label {
  font-size: var(--hf-f-sm);
  color: var(--text-secondary, var(--hf-ink-strong-2));
  font-weight: var(--hf-fw-regular);
}
.section-note {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-white-rgb), 0.72);
}

/* ---- 主体卡片 ---- */
.mt-card {
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-lg);
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--hf-overlay-white-4);
}

/* ============================================================
   冥想类型选择器（10 种，横向滚动小按钮）
   ============================================================ */
.mt-type-picker {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-md);
}
.mt-type-btn {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-lg);
  border: 1px solid var(--hf-overlay-white-6);
  background: var(--bg-surface);
  color: rgba(var(--hf-ink-white-rgb), 0.65);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.mt-type-btn:hover {
  background: rgba(var(--accent-rgb, 200, 180, 140), 0.08);
  color: rgba(var(--hf-ink-white-rgb), 0.85);
  border-color: rgba(var(--accent-rgb, 200, 180, 140), 0.2);
}
.mt-type-btn.active {
  background: rgba(var(--accent-rgb, 200, 180, 140), 0.15);
  border-color: var(--accent, #c8b48c);
  color: var(--accent, #c8b48c);
}
.mt-type-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.mt-type-icon { font-size: var(--hf-icon-micro); }
.mt-type-name { font-weight: var(--hf-fw-regular);  color: var(--w2-mt-type-name-fg, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.65));
}

/* ============================================================
   时长预设
   ============================================================ */
.mt-duration-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
  flex-wrap: wrap;
}
.mt-duration-label {
  font-size: var(--hf-f-xs);
  color: var(--w2-mt-duration-label-fg, rgba(255, 255, 255, 0.85));
}
.mt-dur-btn {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--hf-overlay-white-7);
  background: var(--hf-overlay-white-2);
  color: var(--w2-mt-dur-btn-fg, var(--hf-ink-strong-3));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.mt-dur-btn:hover {
  border-color: rgba(var(--accent-rgb, 200, 180, 140), 0.3);
  color: var(--w2-mt-dur-btn-fg, rgba(var(--hf-ink-white-rgb), 0.9));
}
.mt-dur-btn.active {
  background: rgba(var(--accent-rgb, 200, 180, 140), 0.2);
  border-color: var(--accent, #c8b48c);
  color: rgba(var(--hf-white-rgb), 0.92);
}
.mt-dur-btn:disabled { opacity: 0.4; cursor: not-allowed; }

.mt-suggest-badge {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-rgb, 200, 180, 140), 0.7);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb, 200, 180, 140), 0.08);
  border: 1px dashed rgba(var(--accent-rgb, 200, 180, 140), 0.25);
}

/* ============================================================
   进度环 + 时间 + 控制按钮
   ============================================================ */
.mt-display-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-lg);
}
@media (max-width: 520px) {
  .mt-display-row { flex-direction: column; }
}

.mt-progress-wrap {
  position: relative;
  width: 120px;
  height: 120px;
  flex-shrink: 0;
}
.mt-progress-ring {
  width: 100%;
  height: 100%;
}
.mt-progress-fill {
  transition: stroke-dashoffset calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-linear);
  filter: drop-shadow(0 0 6px var(--accent, #c8b48c));
  opacity: 0.8;
}
.mt-progress-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-xxs);
}
.mt-time {
  font-size: var(--hf-f-2xl);
  font-weight: var(--hf-fw-light);
  color: rgba(var(--hf-ink-white-rgb), 0.92);
  font-variant-numeric: tabular-nums;
  letter-spacing: 1px;
}
.mt-state-label {
  font-size: var(--hf-f-micro);
  color: var(--w2-mt-state-label-fg, rgba(255, 255, 255, 0.85));
  letter-spacing: 0.1em;
}

/* ---- 控制按钮 ---- */
.mt-controls {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  align-items: stretch;
  flex: 1;
  min-width: 140px;
}
.mt-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-pill);
  border: 1px solid transparent;
  font-size: var(--hf-f-sm);
  cursor: pointer;
  transition: all var(--hf-motion-md);  color: var(--w2-mt-btn-fg, rgb(32, 20, 123));
}
.mt-btn-primary {
  background: linear-gradient(180deg, rgba(var(--accent-rgb, 200, 180, 140), 0.2), rgba(var(--accent-rgb, 200, 180, 140), 0.12));
  border-color: rgba(var(--accent-rgb, 200, 180, 140), 0.3);
  color: var(--accent-text, #c8b48c); /* W2: accent 4.02 on deep -> accent-text; light override below unchanged */
}
.mt-btn-primary:hover {
  background: linear-gradient(180deg, rgba(var(--accent-rgb, 200, 180, 140), 0.28), rgba(var(--accent-rgb, 200, 180, 140), 0.16));
  transform: translateY(-1px);
}
.mt-btn-ghost {
  background: var(--hf-overlay-white-2);
  border-color: var(--hf-overlay-white-6);
  color: var(--w2-mt-btn-fg, rgba(var(--hf-ink-white-rgb), 0.65));
}
.mt-btn-ghost:hover {
  background: var(--hf-overlay-white-6);
}
.mt-btn-skip {
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--hf-overlay-white-4);
  color: var(--hf-ink-strong-1);
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
}
.mt-btn-skip:hover {
  color: rgba(var(--hf-ink-white-rgb), 0.6);
}

/* ============================================================
   INCR-661 · 心率显示 strip
   ============================================================ */
.mt-hr-strip {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-xs) var(--hf-s-md);
  background: var(--bg-surface);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-5);
  font-size: 0.78rem;
}
.mt-hr-icon {
  color: #e88;
  font-size: 0.9rem;
  flex-shrink: 0;
}
.mt-hr-value {
  font-weight: var(--hf-fw-bold);
  font-size: 0.95rem;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}
.mt-hr-unit {
  color: var(--text-muted, rgba(var(--hf-ink-white-rgb), 0.45));
  font-size: var(--hf-f-micro);
}
.mt-hr-badge {
  margin-left: var(--hf-s-xxs);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  font-size: var(--hf-f-micro);
  color: rgba(200, 200, 255, 0.8);
  background: rgba(200, 200, 255, 0.08);
  border-radius: var(--hf-r-xs);
}
.mt-hr-hint {
  margin-left: auto;
  color: var(--text-muted, rgba(var(--hf-ink-white-rgb), 0.38));
  font-size: var(--hf-f-micro);
}

/* ============================================================
   完成温和提示（不评价好坏）
   ============================================================ */
.mt-complete-note {
  margin-top: var(--hf-s-lg);
  padding: var(--hf-s-md);
  text-align: center;
  font-size: var(--hf-f-sm);
  line-height: 1.7;
  color: rgba(var(--accent-rgb, 200, 180, 140), 0.8);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb, 200, 180, 140), 0.06);
  border: 1px solid rgba(var(--accent-rgb, 200, 180, 140), 0.15);
}

/* ============================================================
   音效设置（折叠面板）
   ============================================================ */
.mt-audio-settings {
  margin-top: var(--hf-s-lg);
  border-top: 1px solid var(--hf-overlay-white-4);
  padding-top: var(--hf-s-sm);
}
.mt-audio-toggle {
  font-size: var(--hf-f-xs);
  color: var(--hf-ink-strong-1);
  cursor: pointer;
  user-select: none;
}
.mt-audio-toggle:hover { color: rgba(var(--hf-ink-white-rgb), 0.6); }
.mt-audio-options {
  margin-top: var(--hf-s-sm);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.mt-audio-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-white-rgb), 0.6);
  cursor: pointer;
}
.mt-audio-row input[type="checkbox"] {
  accent-color: var(--accent, #c8b48c);
}

.mt-interval-pick {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding-left: var(--hf-s-xl);
}
.mt-interval-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-white-rgb), 0.35);
}
.mt-interval-btn {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-6);
  background: var(--bg-surface);
  color: var(--hf-ink-strong-2);
  font-size: var(--hf-f-micro);
  cursor: pointer;
}
.mt-interval-btn.active {
  background: rgba(var(--accent-rgb, 200, 180, 140), 0.15);
  border-color: var(--accent, #c8b48c);
  color: var(--accent, #c8b48c);
}


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
/* 第60批 A4/A3：section-note α0.35 / 音效说明 α0.6 压中灰卡不足 ⇒ 浅底提 α */
[data-bg="light"] .section-note { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 1); }
[data-bg="light"] .mt-audio-row { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 1); }
/* mt-dur-btn.active 直接写 var(--accent) 绕过 base 令牌，浅底 accent 翻深靛 3.30 ⇒ 补覆写 */
[data-bg="light"] .mt-dur-btn.active { color: rgb(0,0,0); }
[data-bg="light"] .mt-type-name { --w2-mt-type-name-fg: rgba(31, 27, 22, 0.96); }
[data-bg="light"] .mt-duration-label { --w2-mt-duration-label-fg: rgba(31, 27, 22, 1.00); }
/* 浅底按钮底为中性灰(rgb139,138,137/144,143,142)，原深蓝 rgb(32,20,123)/(26,16,100)
   仅 4.21/4.48 未达 4.5；加深至近黑藏蓝 rgb(12,8,52) ⇒ 5.5+/5.9+ 达标。 */
[data-bg="light"] .mt-dur-btn { --w2-mt-dur-btn-fg: rgb(12,8,52); }
[data-bg="light"] .mt-state-label { --w2-mt-state-label-fg: rgba(31, 27, 22, 1.00); }
/* mt-btn 实际以变体出现：.mt-btn-primary 用 var(--accent)，浅底翻为深靛 rgb(32,20,123)，
   在中性灰按钮底(rgb144,143,142)仅 4.48 失败。变体直接写 color 绕过 base 令牌，
   故浅底单独覆写 .mt-btn-primary 为更深藏蓝 rgb(12,8,52) ⇒ 5.9+ 达标。
   base 兜底令牌同步加深，覆盖纯 .mt-btn（无变体）情形。 */
[data-bg="light"] .mt-btn { --w2-mt-btn-fg: rgb(12,8,52); }
[data-bg="light"] .mt-btn-primary { color: rgb(12,8,52); }
</style>
