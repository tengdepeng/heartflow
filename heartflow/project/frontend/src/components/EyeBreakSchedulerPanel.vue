<template>
  <section class="gsp-panel" aria-label="用眼休息调度">
    <div class="hf-panel-head gsp-panel-head">
      <span class="hf-panel-title gsp-panel-title">🕐 用眼休息调度</span>
      <span class="hf-panel-sub gsp-panel-sub">20-20-20 · 专注休息节律</span>
    </div>

    <!-- 关闭态 -->
    <div v-if="!enabled" class="gsp-disabled">
      <p class="gsp-disabled-text">
        20-20-20 用眼休息已关闭。在「护眼盾」配置里开启，我会在专注间轻声提醒你起身眺望。
      </p>
    </div>

    <template v-else>
      <!-- 实时倒计时 -->
      <div class="gsp-count" :class="{ due: due }">
        <span class="gsp-count-value">{{ formatCountdown(secondsLeft) }}</span>
        <span class="gsp-count-label">{{ due ? '该起来眺望 6 米外 20 秒了' : '距下次放松' }}</span>
        <p class="gsp-count-advice" v-if="due">起身走动，闭目或望向远处，让睫状肌松开。</p>
      </div>

      <!-- 动作 -->
      <div class="gsp-actions">
        <button v-if="due" class="hf-btn hf-btn--primary" @click="takeBreak">✅ 完成休息</button>
        <button v-if="due" class="hf-btn" @click="deferBreak">稍后 5 分钟</button>
        <button v-else class="hf-btn" :class="{ active: running }" @click="running ? stop() : start()">
          {{ running ? '⏸ 暂停计时' : '▶ 开始计时' }}
        </button>
      </div>

      <!-- 今日节律 -->
      <div class="gsp-stats">
        <span class="gsp-stat"><em>{{ stats.rests }}</em> 今日休息</span>
        <span class="gsp-stat"><em>{{ stats.defers }}</em> 稍后</span>
        <span class="gsp-stat" v-if="stats.lastRestAt">上次休息 {{ restTimeText }}</span>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useEyeBreakScheduler, formatCountdown } from '../modules/eye-shield'

const scheduler = useEyeBreakScheduler()
const enabled = computed(() => scheduler.breakMinutes.value > 0)
const running = computed(() => scheduler.running.value)
const due = computed(() => scheduler.due.value)
const secondsLeft = computed(() => scheduler.secondsLeft.value)
const stats = computed(() => scheduler.stats.value)

const restTimeText = computed(() => {
  const at = stats.value.lastRestAt
  if (!at) return ''
  const d = new Date(at)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
})

function start() {
  scheduler.start()
}
function stop() {
  scheduler.stop()
}
function takeBreak() {
  scheduler.takeBreak()
}
function deferBreak() {
  scheduler.deferBreak()
}

onMounted(() => {
  // 面板可见即开始计时，让倒计时实时流动（scope dispose 自动清理定时器）
  scheduler.start()
})
</script>

<style scoped>
.gsp-panel {
  width: 100%;
  max-width: 520px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.42);
  border: 1px solid var(--hf-overlay-white-4);
  backdrop-filter: blur(10px);
}
.gsp-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.gsp-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.gsp-panel-sub {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: var(--text-low);
}
.gsp-disabled {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.gsp-disabled-text {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-medium);
}
.gsp-count {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xl) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.gsp-count.due {
  border-color: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.45);
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.12);
}
.gsp-count-value {
  font-size: var(--hf-f-6xl);
  font-weight: var(--hf-fw-bold);
  font-variant-numeric: tabular-nums;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.94);
  line-height: 1;
}
.gsp-count.due .gsp-count-value {
  color: rgb(var(--hf-ink-warm-224-169-109-rgb));
}
.gsp-count-label {
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  color: var(--text-medium);
}
.gsp-count-advice {
  margin: var(--hf-s-xs) 0 0;
  font-size: var(--hf-f-xs);
  color: var(--text-high);
}
.gsp-actions {
  display: flex;
  gap: var(--hf-s-sm);
  justify-content: center;
  flex-wrap: wrap;
}
.gsp-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-white-2);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: background var(--hf-motion-md), border-color var(--hf-motion-md);
}
.gsp-btn:hover {
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.5);
}
.gsp-btn.active {
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.6);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18);
}
.gsp-btn--primary {
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.6);
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.22);
  color: var(--accent-text);
}
.gsp-btn--primary:hover {
  border-color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.32);
}
.gsp-stats {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-lg);
  flex-wrap: wrap;
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}
.gsp-stat em {
  font-style: normal;
  font-weight: var(--hf-fw-bold);
  color: var(--warning);
}
/* 第69批 A4 浅底中灰卡：.gsp-panel 硬深卡 rgba(14,16,24,0.42) 在浅底叠成
   rgb(146~149)；.gsp-btn 深靛 3.94、.gsp-stat em 金色 1.78。
   浅底翻浅面 + 前景走令牌深墨通道；es-panel 的 em/chip 属别文件，不动。 */
[data-bg="light"] .gsp-panel { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92); }
[data-bg="light"] .gsp-btn { color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85); }
[data-bg="light"] .gsp-stat em { color: rgb(var(--hf-ink-warm-232-192-96-rgb)); }
</style>