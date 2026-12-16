<template>
  <section class="lep" aria-label="生命刻度">
    <div class="hf-panel-head lep-head">
      <span class="hf-panel-title lep-title">⏳ 生命刻度</span>
      <span class="hf-panel-sub lep-sub">生之时 · 死之时 · 里程碑</span>
    </div>

    <!-- 生之时 · 已流逝 -->
    <p class="hf-panel-sub lep-subtitle">生之时 · 已流逝</p>
    <div class="lep-elapsed">
      <div class="lep-elapsed-item">
        <span class="lep-elapsed-value">{{ overview.elapsed.years }}</span>
        <span class="lep-elapsed-label">年</span>
      </div>
      <div class="lep-elapsed-item">
        <span class="lep-elapsed-value">{{ overview.elapsed.months }}</span>
        <span class="lep-elapsed-label">月</span>
      </div>
      <div class="lep-elapsed-item">
        <span class="lep-elapsed-value">{{ overview.elapsed.days }}</span>
        <span class="lep-elapsed-label">天</span>
      </div>
      <div class="lep-elapsed-item">
        <span class="lep-elapsed-value">{{ overview.elapsed.hours }}</span>
        <span class="lep-elapsed-label">时</span>
      </div>
      <div class="lep-elapsed-item">
        <span class="lep-elapsed-value">{{ overview.elapsed.minutes }}</span>
        <span class="lep-elapsed-label">分</span>
      </div>
      <div class="lep-elapsed-item">
        <span class="lep-elapsed-value">{{ overview.elapsed.seconds }}</span>
        <span class="lep-elapsed-label">秒</span>
      </div>
    </div>

    <!-- 生命进度 -->
    <p class="hf-panel-sub lep-subtitle">生命进度</p>
    <div class="lep-progress">
      <div class="lep-progress-bar">
        <div class="lep-progress-fill" :style="{ width: overview.progress + '%' }"></div>
      </div>
      <span class="lep-progress-value">{{ overview.progress }}%</span>
    </div>
    <p class="lep-remaining">剩余：{{ overview.remaining }}</p>

    <!-- 里程碑 -->
    <p class="hf-panel-sub lep-subtitle">里程碑</p>
    <div v-if="overview.milestones.length" class="lep-milestones">
      <div
        v-for="m in overview.milestones"
        :key="m.name"
        class="lep-milestone"
        :class="{ passed: m.passed }"
      >
        <span class="lep-milestone-name">{{ m.name }}</span>
        <span class="lep-milestone-date">{{ m.date }}</span>
        <span class="lep-milestone-status">{{ m.passed ? '已过' : '未至' }}</span>
      </div>
    </div>
    <p v-else class="lep-empty">暂无里程碑。</p>

    <!-- 配置 -->
    <p class="hf-panel-sub lep-subtitle">配置</p>
    <div class="lep-config">
      <label class="lep-field">
        <span>出生日期</span>
        <input type="date" :value="config.birthDate" @change="handleBirthDate" />
      </label>
      <label class="lep-field">
        <span>期望寿命（年）</span>
        <input
          type="number"
          min="1"
          max="150"
          :value="config.expectedLifespan"
          @change="handleLifespan"
        />
      </label>

      <form class="lep-add" @submit.prevent="handleAddMilestone">
        <input
          v-model="newMilestoneName"
          class="lep-input"
          type="text"
          placeholder="里程碑名（如：而立之年）"
          maxlength="20"
        />
        <input
          v-model.number="newMilestoneYear"
          class="lep-input lep-input--year"
          type="number"
          min="1"
          max="150"
          placeholder="第 N 年"
        />
        <button class="hf-btn" type="submit" :disabled="!canAddMilestone">添加</button>
      </form>

      <div v-if="config.milestones.length" class="lep-remove">
        <span class="lep-remove-label">删除：</span>
        <button
          v-for="m in config.milestones"
          :key="m.name"
          class="hf-btn hf-btn--sm"
          @click="removeMilestone(m.name)"
        >
          {{ m.name }}
        </button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useLifeEpoch } from '../modules/life-epoch/life-epoch'

const {
  config,
  overview,
  setBirthDate,
  setExpectedLifespan,
  addMilestone,
  removeMilestone,
} = useLifeEpoch()

const newMilestoneName = ref('')
const newMilestoneYear = ref<number>(30)

const canAddMilestone = computed(
  () => newMilestoneName.value.trim().length > 0 && newMilestoneYear.value > 0,
)

function handleBirthDate(e: Event): void {
  const v = (e.target as HTMLInputElement).value
  if (v) setBirthDate(v)
}

function handleLifespan(e: Event): void {
  const v = Number((e.target as HTMLInputElement).value)
  if (v > 0) setExpectedLifespan(v)
}

function handleAddMilestone(): void {
  if (!canAddMilestone.value) return
  addMilestone(newMilestoneName.value, newMilestoneYear.value)
  newMilestoneName.value = ''
  newMilestoneYear.value = 30
}
</script>

<style scoped>
/* =============================================
   生命刻度 · 生辰启发（INCR-99）
   ============================================= */

.lep {
  position: relative;
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.lep-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.lep-title {
  font-size: var(--hf-f-base);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 2px;
}

.lep-sub {
  font-size: var(--hf-f-xs);
  color: var(--w2-lep-sub-fg, var(--text-secondary));
  letter-spacing: 1px;
}

.lep-subtitle {
  margin: var(--hf-s-md) 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--w2-lep-subtitle-fg, var(--text-secondary));
  letter-spacing: 2px;
}

/* ---- 生之时 ---- */
.lep-elapsed {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.lep-elapsed-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 44px;
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.06);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.lep-elapsed-value {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  line-height: 1.2;
}

.lep-elapsed-label {
  font-size: var(--hf-f-micro);
  color: var(--w2-lep-elapsed-label-fg, var(--text-secondary));
  margin-top: var(--hf-s-xxs);
}

/* ---- 生命进度 ---- */
.lep-progress {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.lep-progress-bar {
  flex: 1;
  height: 8px;
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.08);
  overflow: hidden;
}

.lep-progress-fill {
  height: 100%;
  border-radius: var(--hf-r-xs);
  background: linear-gradient(90deg, rgba(var(--accent-rgb), 0.5), var(--accent));
  transition: width var(--hf-motion-2xl) var(--hf-ease-base);
}

.lep-progress-value {
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
  min-width: 36px;
  text-align: right;
}

.lep-remaining {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  color: var(--w2-lep-remaining-fg, var(--text-secondary));
}

/* ---- 里程碑 ---- */
.lep-milestones {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.lep-milestone {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  font-size: var(--hf-f-xs);
}

.lep-milestone.passed {
  background: rgba(var(--accent-rgb), 0.015);
  border-color: rgba(var(--accent-rgb), 0.04);
}

.lep-milestone-name {
  color: var(--w2-lep-milestone-name-fg, var(--accent-text));
}

.lep-milestone-date {
  color: var(--w2-lep-milestone-date-fg, var(--text-secondary));
  font-size: var(--hf-f-xs);
}

.lep-milestone-status {
  margin-left: auto;
  font-size: var(--hf-f-micro);
  color: var(--w2-lep-milestone-status-fg, var(--text-secondary));
}

/* passed 状态由 .lep-milestone-status 文案「已过」区分；文字保持满对比度（WCAG AA），
   不再用整块 opacity 稀释（稀释后即便不透明紫也 <4.5:1）。done 视觉由底色/描边弱化表达。 */

.lep-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

/* ---- 配置 ---- */
.lep-config {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.lep-field {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

.lep-field input {
  flex: 1;
  max-width: 180px;
  background: var(--hf-overlay-black-7);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text, #e8e4dc);
}

.lep-add {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.lep-input {
  flex: 1;
  min-width: 120px;
  background: var(--hf-overlay-black-7);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text, #e8e4dc);
}

.lep-input--year {
  flex: 0 0 80px;
  min-width: 80px;
}

.lep-btn {
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.1);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  cursor: pointer;
}

.lep-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.lep-remove {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

.lep-remove-label {
  font-size: var(--hf-f-xs);
  color: var(--w2-lep-remove-label-fg, var(--text-secondary));
}

.lep-btn--small {
  display: inline-flex;
  align-items: center;
  justify-content: center;

  font-size: var(--hf-f-xs);
  color: var(--w2-lep-btn-small-fg, var(--accent-text));
  background: transparent;
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}

.lep-btn--small:hover {
  color: rgba(var(--accent-text-rgb), 0.9);
  border-color: rgba(var(--accent-rgb), 0.3);
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .lep-sub { --w2-lep-sub-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .lep-subtitle { --w2-lep-subtitle-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .lep-elapsed-label { --w2-lep-elapsed-label-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .lep-remaining { --w2-lep-remaining-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .lep-milestone-name { --w2-lep-milestone-name-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .lep-milestone-date { --w2-lep-milestone-date-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .lep-milestone-status { --w2-lep-milestone-status-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .lep-remove-label { --w2-lep-remove-label-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .lep-btn--small { --w2-lep-btn-small-fg: rgba(32, 20, 123, 0.9); }
</style>
