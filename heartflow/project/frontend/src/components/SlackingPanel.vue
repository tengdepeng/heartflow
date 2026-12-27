<template>
  <section class="slk-panel">
    <header class="hf-panel-head slk-head">
      <div>
        <h4 class="hf-panel-title slk-title">🐟 摸鱼计算机 · 下班倒计时</h4>
        <p class="slk-hint">把「上班挣的钱」和「摸的鱼」都摊开给自己看</p>
      </div>
      <span class="slk-phase" :class="phaseClass">{{ phaseText }}</span>
    </header>

    <div class="slk-grid">
      <div class="slk-cell">
        <span class="slk-num">¥{{ earnedText }}</span>
        <span class="slk-label">今日已赚</span>
      </div>
      <div class="slk-cell">
        <span class="slk-num">{{ offText }}</span>
        <span class="slk-label">{{ countdownLabel }}</span>
      </div>
      <div class="slk-cell">
        <span class="slk-num">{{ slackingText }}</span>
        <span class="slk-label">今日摸鱼</span>
      </div>
    </div>

    <!-- 上班进度 -->
    <div class="slk-progress" :aria-label="`今日上班进度 ${Math.round(progress * 100)}%`">
      <div class="slk-progress-fill" :style="{ width: (progress * 100) + '%' }"></div>
    </div>

    <!-- 摸鱼计时控制 -->
    <div class="slk-controls">
      <button v-if="!isSlacking" class="hf-btn" @click="startSlacking">开始摸鱼</button>
      <button v-else class="hf-btn slk-btn-stop" @click="stopSlacking">收手（记账）</button>
      <button class="hf-btn hf-btn--ghost" :disabled="slackingMs === 0 && !isSlacking" @click="resetSlacking">清零</button>
    </div>

    <!-- 设置 -->
    <details class="slk-settings">
      <summary>⚙️ 设置（时薪 / 班次）</summary>
      <div class="slk-form">
        <label class="slk-field">
          <span>时薪 ¥/时</span>
          <input class="slk-input" type="number" min="0" max="9999" :value="config.hourlyRate" @change="onRate" />
        </label>
        <label class="slk-field">
          <span>上班（时）</span>
          <input class="slk-input" type="number" min="0" max="23" :value="config.workStartHour" @change="onStart" />
        </label>
        <label class="slk-field">
          <span>下班（时）</span>
          <input class="slk-input" type="number" min="0" max="23" :value="config.offWorkHour" @change="onOff" />
        </label>
      </div>
      <p class="slk-tip">时薪仅用于趣味估算，不连接真实账本；改班次实时影响倒计时。</p>
    </details>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue'
import { useSlackingWage } from '../modules/slacking'

const slk = useSlackingWage()

const config = slk.config
const working = slk.working
const earned = slk.earned
const msToOff = slk.msToOff
const progress = slk.progress
const slackingMs = slk.slackingMs
const isSlacking = slk.isSlacking

const earnedText = computed(() => earned.value.toFixed(2))

const phaseText = computed(() => {
  if (working.value) return '上班中'
  // 用当前时钟判断是「还没上班」还是「已下班」
  const h = slk.now.value.getHours() + slk.now.value.getMinutes() / 60
  return h < config.workStartHour ? '还没上班' : '已下班'
})
const phaseClass = computed(() => (working.value ? 'slk-phase-on' : 'slk-phase-off'))

const countdownLabel = computed(() => (working.value ? '距下班' : '距下班（非工时）'))
const offText = computed(() => formatMs(msToOff.value))
const slackingText = computed(() => formatMs(slackingMs.value))

function formatMs(ms: number): string {
  if (ms <= 0) return '00:00:00'
  const totalSec = Math.floor(ms / 1000)
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(h)}:${pad(m)}:${pad(s)}`
}

function onRate(e: Event) {
  slk.setHourlyRate(Number((e.target as HTMLInputElement).value))
}
function onStart(e: Event) {
  slk.setWorkStart(Number((e.target as HTMLInputElement).value))
}
function onOff(e: Event) {
  slk.setOffWork(Number((e.target as HTMLInputElement).value))
}
function startSlacking() {
  slk.startSlacking()
}
function stopSlacking() {
  slk.stopSlacking()
}
function resetSlacking() {
  slk.resetSlacking()
}

// 实时刷新（让倒计时 / 已赚走动），1s 一跳
let timer: ReturnType<typeof setInterval> | null = null
onMounted(() => {
  slk.refresh()
  timer = setInterval(() => slk.refresh(), 1000)
})
onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<style scoped>
.slk-panel {
  margin: 0 0 var(--hf-s-lg);
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--bg-card-rgb), 0.5);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
}
.slk-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.slk-title {
  margin: 0;
  font-size: var(--hf-f-base);
  color: var(--accent-text);
}
.slk-hint {
  margin: var(--hf-s-xxs) 0 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.6);
}
.slk-phase {
  flex-shrink: 0;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  white-space: nowrap;
}
.slk-phase-on {
  color: rgb(var(--hf-ink-azure-138-180-255-rgb));
  background: rgba(138, 180, 255, 0.12);
}
.slk-phase-off {
  color: rgba(var(--text-medium-rgb), 0.7);
  background: rgba(var(--accent-rgb), 0.06);
}

.slk-grid {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.slk-cell {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.6);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.slk-num {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text);
  font-variant-numeric: tabular-nums;
}
.slk-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.6);
}

.slk-progress {
  height: 6px;
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb), 0.1);
  overflow: hidden;
  margin-bottom: var(--hf-s-md);
}
.slk-progress-fill {
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: linear-gradient(90deg, rgba(var(--accent-rgb), 0.5), var(--accent));
  transition: width var(--hf-motion-2xl) var(--hf-ease-base);
}

.slk-controls {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.slk-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition: all var(--hf-motion-md);
}
.slk-btn:hover {
  background: rgba(var(--accent-rgb), 0.16);
}
.slk-btn-stop {
  border-color: rgba(var(--danger-rgb), .4);
  background: rgba(var(--danger-rgb), .12);
  color: var(--danger);
}
.slk-btn-ghost {
  border-color: rgba(var(--accent-rgb), 0.12);
  background: transparent;
  color: rgba(var(--text-medium-rgb), 0.7);
}
.slk-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.slk-settings {
  margin-top: var(--hf-s-xs);
}
.slk-settings > summary {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.55);
  cursor: pointer;
  user-select: none;
}
.slk-form {
  display: flex;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
  flex-wrap: wrap;
}
.slk-field {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.55);
}
.slk-input {
  width: 84px;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--bg-card-rgb), 0.6);
  color: rgba(var(--text-primary-rgb), 0.85);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  transition: border-color var(--hf-motion-md);
}
.slk-input:focus {
  border-color: rgba(var(--accent-rgb), 0.35);
}
.slk-tip {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.6);
}

/* W2 A4 中灰卡变体：.slk-panel rgba(--bg-card-rgb,0.5) / .slk-cell 0.6 在浅底未翻浅面，
   实测中灰 rgb(146,145,145) / 深灰 rgb(87,86,88) 卡；卡上 accent-text 深靛与低 α 暖墨物理无解。
   浅底翻高不透明浅面 + 文字翻深墨；深底 base 规则一字不改（值守恒）。 */
[data-bg="light"] .slk-panel { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92); }
[data-bg="light"] .slk-cell { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92); }

[data-bg="light"] .slk-hint,
[data-bg="light"] .slk-label,
[data-bg="light"] .slk-tip { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.82); }

[data-bg="light"] .slk-phase-on { color: #1e40af; }

/* 翻浅面后 var(--accent-text) 深靛压白 ≥14:1，.slk-num / .slk-btn 保留令牌联动，无需覆写。 */
/* .slk-btn-stop 的 #e08c8c 在浅面仅约 2.3:1，按同语义翻深红（对齐 cep-btn-danger）。 */
[data-bg="light"] .slk-btn-stop { color: #8a3226; }
</style>
