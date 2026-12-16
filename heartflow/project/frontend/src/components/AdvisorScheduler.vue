<template>
  <div class="advisor-scheduler">
    <h3 class="as-title">幕僚调度面板</h3>

    <!-- 任务感知概览 -->
    <div class="as-awareness-grid">
      <div class="as-awareness-card">
        <span class="as-card-icon">🎯</span>
        <span class="as-card-value">{{ awareness.focusCount }}</span>
        <span class="as-card-label">今日专注</span>
      </div>
      <div class="as-awareness-card">
        <span class="as-card-icon">📝</span>
        <span class="as-card-value">{{ awareness.noteCount }}</span>
        <span class="as-card-label">笔记</span>
      </div>
      <div class="as-awareness-card">
        <span class="as-card-icon">🌸</span>
        <span class="as-card-value">{{ awareness.emotionCount }}</span>
        <span class="as-card-label">情绪</span>
      </div>
      <div class="as-awareness-card">
        <span class="as-card-icon">⚓</span>
        <span class="as-card-value">{{ awareness.anchorCount }}</span>
        <span class="as-card-label">待锚点</span>
      </div>
    </div>

    <!-- 分身调度 -->
    <div class="as-dispatch-section">
      <h4 class="as-section-title">分身调度</h4>
      <div class="as-dispatch-grid">
        <button
          v-for="task in dispatchTasks"
          :key="task.type"
          class="as-dispatch-card"
          :class="{ 'as-dispatched': dispatchResult[task.type] }"
          @click="handleDispatch(task.type)"
        >
          <span class="as-dispatch-icon">{{ task.icon }}</span>
          <span class="as-dispatch-label">{{ task.label }}</span>
          <span v-if="dispatchResult[task.type]" class="as-dispatch-result">
            <span class="as-result-name">{{ dispatchResult[task.type]?.name }}</span>
            <span class="as-result-affinity">{{ dispatchResult[task.type]?.affinity }}%</span>
          </span>
          <span v-else class="as-dispatch-hint">点击调度</span>
        </button>
      </div>
    </div>

    <!-- 进度展示 -->
    <div class="as-progress-section">
      <h4 class="as-section-title">今日进度</h4>
      <div class="as-progress-list">
        <div
          v-for="item in progressItems"
          :key="item.key"
          class="as-progress-item"
        >
          <div class="as-progress-header">
            <span class="as-progress-label">{{ item.label }}</span>
            <span class="as-progress-count">{{ item.current }}/{{ item.total }}</span>
          </div>
          <div class="as-progress-track">
            <div
              class="as-progress-fill"
              :style="{ width: item.percent + '%' }"
              :class="'as-progress-' + item.key"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue'
import { useAdvisor } from '../resonance/bridges/advisor'

const advisor = useAdvisor()

/** 任务感知数据 */
const awareness = computed(() => advisor.getTaskAwareness())

/** 任务进度 */
const progress = computed(() => advisor.getTaskProgress())

/** 进度展示列表 */
const progressItems = computed(() => [
  {
    key: 'focus',
    label: progress.value.focus.label,
    current: progress.value.focus.current,
    total: progress.value.focus.total,
    percent: Math.min(100, (progress.value.focus.current / progress.value.focus.total) * 100),
  },
  {
    key: 'notes',
    label: progress.value.notes.label,
    current: progress.value.notes.current,
    total: progress.value.notes.total,
    percent: Math.min(100, (progress.value.notes.current / progress.value.notes.total) * 100),
  },
  {
    key: 'emotions',
    label: progress.value.emotions.label,
    current: progress.value.emotions.current,
    total: progress.value.emotions.total,
    percent: Math.min(100, (progress.value.emotions.current / progress.value.emotions.total) * 100),
  },
  {
    key: 'anchors',
    label: progress.value.anchors.label,
    current: progress.value.anchors.current,
    total: progress.value.anchors.total,
    percent: Math.min(100, (progress.value.anchors.current / progress.value.anchors.total) * 100),
  },
])

/** 调度任务定义 */
const dispatchTasks = [
  { type: 'focus', icon: '🎯', label: '专注调度' },
  { type: 'note', icon: '📝', label: '笔记调度' },
  { type: 'emotion', icon: '🌸', label: '情绪调度' },
  { type: 'anchor', icon: '⚓', label: '锚点调度' },
]

/** 调度结果状态 */
interface DispatchResult {
  id: string
  name: string
  role: string
  affinity: number
}

const dispatchResult = reactive<Record<string, DispatchResult | null>>({
  focus: null,
  note: null,
  emotion: null,
  anchor: null,
})

/** 执行分身调度 */
function handleDispatch(taskType: string) {
  const result = advisor.dispatchAvatar(taskType)
  dispatchResult[taskType] = result
}
</script>

<style scoped>
.advisor-scheduler {
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.92);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
  backdrop-filter: blur(14px);
  min-width: 280px;
}

.as-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--w2-as-title-fg, rgba(var(--hf-ink-white-rgb), 0.75));
  margin: 0 0 var(--hf-s-md);
  letter-spacing: 0.5px;
}

/* ========== 任务感知概览 ========== */
.as-awareness-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
}

.as-awareness-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  background: var(--bg-surface);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--hf-overlay-white-3);
}

.as-card-icon {
  font-size: var(--hf-icon-sm);
  line-height: 1;
}

.as-card-value {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-bold);
  color: var(--w2-as-card-value-fg, rgba(var(--hf-ink-white-rgb), 0.85));
  line-height: 1.2;
}

.as-card-label {
  font-size: var(--hf-f-xs);
  color: var(--w2-as-card-label-fg, rgba(var(--hf-ink-white-rgb), 0.6));
  letter-spacing: 0.3px;
}

/* ========== 分身调度 ========== */
.as-section-title {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: var(--w2-as-section-title-fg, rgba(var(--hf-ink-white-rgb), 0.45));
  margin: 0 0 var(--hf-s-sm);
  letter-spacing: 0.5px;
}

.as-dispatch-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
}

.as-dispatch-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-md) var(--hf-s-sm);
  border: 1px solid var(--hf-overlay-white-4);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  cursor: pointer;
  transition: all var(--hf-motion-md);
  font-family: inherit;
  color: inherit;
}

.as-dispatch-card:hover {
  background: var(--hf-overlay-white-4);
  border-color: var(--hf-overlay-white-8);
}

.as-dispatch-card.as-dispatched {
  border-color: rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.06);
}

.as-dispatch-icon {
  font-size: var(--hf-icon-md);
  line-height: 1;
}

.as-dispatch-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: var(--w2-as-dispatch-label-fg, rgba(var(--hf-ink-white-rgb), 0.6));
}

.as-dispatch-result {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  margin-top: var(--hf-s-xxs);
}

.as-result-name {
  font-size: var(--hf-f-micro);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.as-result-affinity {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.as-dispatch-hint {
  font-size: var(--hf-f-xs);
  color: var(--w2-as-dispatch-hint-fg, rgba(var(--hf-ink-white-rgb), 0.6));
  margin-top: var(--hf-s-xxs);
}

/* ========== 进度展示 ========== */
.as-progress-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.as-progress-item {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.as-progress-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.as-progress-label {
  font-size: var(--hf-f-xs);
  color: var(--w2-as-progress-label-fg, rgba(var(--hf-ink-white-rgb), 0.5));
}

.as-progress-count {
  font-size: var(--hf-f-xs);
  color: var(--w2-as-progress-count-fg, rgba(var(--hf-ink-white-rgb), 0.5));
  font-weight: var(--hf-fw-medium);
}

.as-progress-track {
  width: 100%;
  height: 4px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-4);
  overflow: hidden;
}

.as-progress-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  transition: width calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base);
}

.as-progress-focus {
  background: linear-gradient(90deg, rgba(var(--hf-ink-warm-240-192-64-rgb), 0.4), rgba(var(--hf-ink-warm-240-192-64-rgb), 0.7));
}

.as-progress-notes {
  background: linear-gradient(90deg, rgba(124, 196, 124, 0.4), rgba(124, 196, 124, 0.7));
}

.as-progress-emotions {
  background: linear-gradient(90deg, rgba(124, 197, 240, 0.4), rgba(124, 197, 240, 0.7));
}

.as-progress-anchors {
  background: linear-gradient(90deg, rgba(192, 124, 240, 0.4), rgba(192, 124, 240, 0.7));
}


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .as-title { --w2-as-title-fg: rgb(146, 144, 142); }
[data-bg="light"] .as-card-value { --w2-as-card-value-fg: rgba(31, 27, 22, 1.00); }
[data-bg="light"] .as-card-label { --w2-as-card-label-fg: rgba(31, 27, 22, 1.00); }
[data-bg="light"] .as-section-title { --w2-as-section-title-fg: rgb(146, 144, 142); }
[data-bg="light"] .as-dispatch-label { --w2-as-dispatch-label-fg: rgb(146, 144, 142); }
[data-bg="light"] .as-dispatch-hint { --w2-as-dispatch-hint-fg: rgb(146, 144, 142); }
[data-bg="light"] .as-progress-label { --w2-as-progress-label-fg: rgb(146, 144, 142); }
[data-bg="light"] .as-progress-count { --w2-as-progress-count-fg: rgb(146, 144, 142); }
</style>