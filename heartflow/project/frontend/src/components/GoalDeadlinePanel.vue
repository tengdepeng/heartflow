<script setup lang="ts">
// ============================================================
// 留光阁 · 目标截止日面板（OCTA 对标候选 E）
// 对标 octa: Study Notes「Scan Schedule 检测重要日期与截止日」的本地等价。
// 纪律：**只呈现不评判、不弹窗、不主动推送**（提醒经殿堂触角等既有通道）。
// ============================================================
import { ref, computed } from 'vue'
import {
  deadlineOverview,
  setDeadline,
  goalDeadlinesRef,
  pruneDeadlines,
} from '../modules/goal/goal-deadline'
import { useGoal } from '../modules/goal'
import type { Goal } from '../modules/goal/types'

const goal = useGoal()
/**
 * 截止日映射的响应式 ref —— 必须消费 ref 而非每次调getDeadline()：
 * 写操作是**整对象替换**，非响应式读取会让 UI 不刷新（与 study/subjects 同源坑）。
 */
const deadlines = goalDeadlinesRef()

/** 读某目标截止日（走响应式映射，保证编辑后即时刷新） */
function deadlineOf(goalId: string): string | undefined {
  return deadlines.value[goalId]
}

/** 本地今天（YYYY-MM-DD），用于 date input 的默认/边界 */
function localToday(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const today = localToday()

/** 正在编辑截止日的目标 id */
const editingId = ref<string | null>(null)
/** 编辑中的日期值（date input 绑定） */
const draftDate = ref('')

/** 开始编辑某目标截止日 */
function onEdit(g: Goal) {
  editingId.value = g.id
  draftDate.value = deadlineOf(g.id) ?? ''
}

/** 提交（空值=清除） */
function onSave(g: Goal) {
  setDeadline(g.id, draftDate.value.trim() === '' ? null : draftDate.value)
  editingId.value = null
}

/** 取消编辑 */
function onCancel() {
  editingId.value = null
  draftDate.value = ''
}

/** 汇总视图（含紧迫度分档） */
const overview = computed(() => deadlineOverview())

/** 清理孤儿截止日（目标已删的映射） */
function onPrune() {
  pruneDeadlines(goal.goals.value.map((g) => g.id))
}
</script>

<template>
  <section class="goal-deadline panel">
    <header class="gd-head">
      <h3>目标截止日</h3>
      <p class="gd-sub">只呈现日期事实，不催促、不评分</p>
    </header>

    <!-- 汇总一览 -->
    <div v-if="overview.length > 0" class="gd-block">
      <span class="gd-label">临近与逾期（{{ overview.length }}）</span>
      <ul class="gd-list">
        <li
          v-for="v in overview"
          :key="v.goalId"
          class="gd-item"
          :data-urgency="v.urgency"
        >
          <span class="gd-goal">{{ goal.goals.value.find((g) => g.id === v.goalId)?.title ?? v.goalId }}</span>
          <span class="gd-date">{{ v.date }}</span>
          <span class="gd-left">{{ v.text }}</span>
        </li>
      </ul>
    </div>
    <p v-else class="gd-empty">还没有目标设定截止日</p>

    <!-- 逐目标设置 -->
    <div class="gd-block">
      <span class="gd-label">设置截止日</span>
      <ul class="gd-list">
        <li v-for="g in goal.goals.value" :key="g.id" class="gd-row">
          <template v-if="editingId !== g.id">
            <span class="gd-goal">{{ g.title }}</span>
            <span class="gd-date" :class="{ none: !deadlineOf(g.id) }">
              {{ deadlineOf(g.id) ?? '未设' }}
            </span>
            <button type="button" class="gd-btn" @click="onEdit(g)">
              {{ deadlineOf(g.id) ? '改' : '设' }}
            </button>
          </template>
          <template v-else>
            <input
              v-model="draftDate"
              type="date"
              class="gd-input"
              :max="today"
            />
            <button type="button" class="gd-btn primary" @click="onSave(g)">存</button>
            <button type="button" class="gd-btn" @click="onCancel">撤</button>
          </template>
        </li>
      </ul>
      <button v-if="overview.length > 0" type="button" class="gd-prune" @click="onPrune">
        清理已删目标的残留截止日
      </button>
    </div>
  </section>
</template>

<style scoped>
.goal-deadline {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.85rem;
  border-radius: var(--radius-md, 12px);
  background: var(--bg-card, rgba(255, 255, 255, 0.04));
  border: 1px solid var(--border-color, rgba(255, 255, 255, 0.08));
}

.gd-head h3 {
  margin: 0;
  font-size: 0.95rem;
  color: var(--text-primary, #e8e0d8);
}

.gd-sub {
  margin: 0.15rem 0 0;
  font-size: 0.72rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.6));
}

.gd-block {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.gd-label {
  font-size: 0.75rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.65));
}

.gd-list {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.gd-item,
.gd-row {
  display: flex;
  gap: 0.4rem;
  align-items: center;
  padding: 0.28rem 0.4rem;
  font-size: 0.78rem;
  border-radius: var(--hf-r-xs);
}

.gd-item {
  background: var(--bg-card, rgba(255, 255, 255, 0.03));
  border: 1px solid var(--border-color, rgba(255, 255, 255, 0.06));
}

/* 紧迫度只用色差表达，不加评价性图标/徽章 */
.gd-item[data-urgency='overdue'] { border-color: rgba(181, 113, 90, 0.4); }
.gd-item[data-urgency='today'] { border-color: rgba(var(--accent-rgb), 0.55); }
.gd-item[data-urgency='soon'] { border-color: rgba(var(--accent-rgb), 0.3); }

.gd-goal {
  flex: 1;
  overflow: hidden;
  color: var(--text-primary, #e8e0d8);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gd-date {
  flex-shrink: 0;
  font-size: 0.72rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.6));
}

.gd-date.none {
  opacity: 0.45;
}

.gd-left {
  flex-shrink: 0;
  font-size: 0.72rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.75));
}

.gd-btn {
  padding: 0.1rem 0.4rem;
  font-size: 0.72rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.75));
  cursor: pointer;
  background: var(--bg-card, rgba(255, 255, 255, 0.05));
  border: 1px solid var(--border-color, rgba(255, 255, 255, 0.1));
  border-radius: var(--hf-r-xs);
}

.gd-btn.primary {
  color: var(--text-primary, #e8e0d8);
  border-color: var(--accent, #d4a574);
}

.gd-input {
  flex: 1;
  padding: 0.15rem 0.3rem;
  font-size: 0.78rem;
  color: var(--text-primary, #e8e0d8);
  background: var(--bg-input, rgba(255, 255, 255, 0.05));
  border: 1px solid var(--accent, #d4a574);
  border-radius: var(--hf-r-xs);
}

.gd-prune {
  align-self: flex-start;
  padding: 0.2rem 0.55rem;
  margin-top: 0.2rem;
  font-size: 0.72rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.6));
  cursor: pointer;
  background: transparent;
  border: 1px solid var(--border-color, rgba(255, 255, 255, 0.1));
  border-radius: var(--hf-r-xs);
}

.gd-empty {
  margin: 0;
  padding: 0.5rem 0;
  font-size: 0.75rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.5));
  text-align: center;
}
</style>