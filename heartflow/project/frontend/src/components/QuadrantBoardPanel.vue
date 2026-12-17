<template>
  <section class="qbp-archive" aria-label="四象限任务看板">
    <!-- 新增任务（并入 QuadrantKanban 交互能力 INCR-399） -->
    <div class="qbp-add">
      <input
        v-model="newTitle"
        class="qbp-add-input"
        placeholder="输入任务，回车加入"
        @keydown.enter.prevent="quickAdd"
      />
      <label class="qbp-add-check"><input type="checkbox" v-model="newUrgency" /> 紧急</label>
      <label class="qbp-add-check"><input type="checkbox" v-model="newImportance" /> 重要</label>
      <button class="qbp-add-btn" :disabled="!newTitle.trim()" @click="quickAdd">添加</button>
    </div>

    <!-- 空态（无任务） -->
    <template v-if="!hasData">
      <div class="qbp-head">
        <span class="qbp-title">🗂️ 四象限看板</span>
        <span class="qbp-badge qbp-badge-neutral">任务池未启</span>
      </div>
      <p class="qbp-empty">
        任务池还空着。记下第一件要事，它会落进四象限的某一格——紧急与重要，是取舍的两把尺子。
      </p>
    </template>

    <!-- 填充态 -->
    <template v-else>
      <div class="qbp-head">
        <span class="qbp-title">🗂️ 四象限看板</span>
        <span class="qbp-badge qbp-badge-gold">{{ totalStats.total }} 件任务</span>
      </div>
      <p v-if="linkMsg" class="qbp-link-msg">{{ linkMsg }}</p>

      <!-- 看板汇总 -->
      <div class="qbp-summary">
        <span v-for="col in board" :key="col.quadrant" class="qbp-sum-item" :style="{ '--qbp-c': col.color }">
          <i class="qbp-sum-dot"></i>{{ col.label }}<b>{{ col.tasks.length }}</b>
        </span>
      </div>

      <!-- 四列看板 -->
      <div class="qbp-board">
        <div
          v-for="col in board"
          :key="col.quadrant"
          class="qbp-col"
          :style="{ '--qbp-c': col.color }"
        >
          <div class="qbp-col-head">
            <span class="qbp-col-label">{{ col.label }}</span>
            <span class="qbp-col-count">{{ col.stats.total }} 件 · {{ Math.round(col.stats.completionRate * 100) }}%</span>
          </div>
          <p class="qbp-col-desc">{{ col.desc }}</p>
          <div v-if="col.tasks.length" class="qbp-task-list">
            <div
              v-for="t in col.tasks"
              :key="t.id"
              class="qbp-task"
              :class="{ done: t.status === 'done' }"
              role="checkbox"
              :aria-checked="t.status === 'done'"
              tabindex="0"
              @click="toggleTask(t.id)"
              @keydown.enter.self.prevent="toggleTask(t.id)"
              @keydown.space.self.prevent="toggleTask(t.id)"
              :title="t.status === 'done' ? '点击恢复为待办' : '点击推进状态'"
            >
              <span class="qbp-task-title">{{ t.title }}</span>
              <div class="qbp-task-meta">
                <span class="qbp-task-status" :class="`s-${t.status}`">{{ statusLabel(t.status) }}</span>
                <span v-if="t.focusCount > 0" class="qbp-task-focus" :title="`已投入专注 ${t.focusCount} 次${t.lastFocusAt ? '，最近 ' + fmtFocusAt(t.lastFocusAt) : ''}`">🔥 {{ t.focusCount }}</span>
                <span v-if="dueMeta(t).status !== 'none'" class="qbp-task-due" :class="dueClass(t)">{{ dueMeta(t).label }}</span>
                <!-- INCR-532：回溯式把最近一条未绑定的已完成专注补绑到本任务 -->
                <button
                  v-if="canLinkFocus"
                  class="qbp-task-link"
                  title="把最近一条未绑定的已完成专注关联到本任务（番茄数/专注时长随之计入）"
                  @click.stop="linkFocus(t.id)"
                >关联专注</button>
              </div>
              <button class="qbp-task-del" @click.stop="deleteTask(t.id)" title="删除"><UiIcon name="close" /></button>
            </div>
          </div>
          <p v-else class="qbp-col-empty">这一格还空着</p>
        </div>
      </div>

      <!-- 温和洞察 -->
      <ul v-if="insights.length" class="qbp-insights">
        <li v-for="ins in insights" :key="ins" class="qbp-insight">
          <span class="qbp-insight-mark">✦</span>
          <span class="qbp-insight-text">{{ ins }}</span>
        </li>
      </ul>
    </template>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, ref } from 'vue'
import { useTaskManager, buildQuadrantBoard, computeQuadrantStats, dueMeta, linkLatestFocus, hasLinkableSession } from '../modules/tasks'
import type { Task, TaskStatus } from '../modules/tasks'
import type { QuadrantBoardColumn } from '../modules/tasks'

const taskManager = useTaskManager()

const tasks = computed(() => taskManager.tasks.value)
const hasData = computed(() => tasks.value.length > 0)

// ---- 交互任务管理（并入 QuadrantKanban 独有能力 INCR-399） ----
const newTitle = ref('')
const newUrgency = ref(false)
const newImportance = ref(true)

function quickAdd() {
  const title = newTitle.value.trim()
  if (!title) return
  taskManager.addTask({ title, urgency: newUrgency.value, importance: newImportance.value })
  newTitle.value = ''
  newUrgency.value = false
  newImportance.value = true
}

function toggleTask(id: string) {
  taskManager.toggleStatus(id)
}

function deleteTask(id: string) {
  taskManager.removeTask(id)
}

// ---- INCR-532：回溯式任务↔专注绑定 ----
// 数据源是 discipline/pomodoro-forest 的 taskFocusRows（按 session.carrierId 聚合）。
// 这里把「最近一条未绑定的已完成专注」补绑到本任务，绑定后森林页番茄数/时长即真实计入。
const linkTick = ref(0) // 变更计数：绑定后驱动 canLinkFocus / hasLinkableSession 重算
const canLinkFocus = computed(() => {
  linkTick.value // 依赖收集（每次绑定后失效重算）
  return hasLinkableSession()
})
const linkMsg = ref('')
function linkFocus(taskId: string) {
  const res = linkLatestFocus(taskId)
  if (res.ok) {
    // 同步看板 🔍 计数：recordFocus 让本任务的 focusCount+1（与 pomodoro 聚合口径并存）
    taskManager.recordFocus(taskId)
    linkTick.value++
    linkMsg.value = '已关联最近一条专注'
  } else {
    linkMsg.value = res.reason === 'no-candidate' ? '没有可关联的未绑定专注' : '关联失败'
  }
  setTimeout(() => (linkMsg.value = ''), 2200)
}
function fmtFocusAt(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const board = computed(() => buildQuadrantBoard(tasks.value))
const totalStats = computed(() => computeQuadrantStats(tasks.value))

const insights = computed(() => {
  const list: string[] = []
  for (const col of board.value) {
    if (col.tasks.length > 0) list.push(insightFor(col))
  }
  if (totalStats.value.total > 0) {
    const rate = Math.round(totalStats.value.completionRate * 100)
    const assessment = rate >= 70 ? '节奏稳健' : rate >= 40 ? '渐入佳境' : '仍在起步'
    list.push(`整体完成率 ${rate}%——${assessment}。`)
  }
  return list.slice(0, 4)
})

function insightFor(col: QuadrantBoardColumn): string {
  const n = col.tasks.length
  switch (col.quadrant) {
    case 'q1':
      return `「${col.label}」有 ${n} 件——它们最该被优先安放。`
    case 'q2':
      return `「${col.label}」有 ${n} 件——重要的事值得提前规划，不必等到火烧眉毛。`
    case 'q3':
      return `「${col.label}」有 ${n} 件——试着委托或消解，别让琐碎占据要紧的时间。`
    case 'q4':
      return `「${col.label}」有 ${n} 件——它们可以稍后再看，或干脆放下。`
  }
}

function statusLabel(status: TaskStatus): string {
  const map: Record<TaskStatus, string> = { todo: '待办', doing: '进行中', done: '已完成' }
  return map[status]
}

function dueClass(t: Task): string {
  const s = dueMeta(t).status
  return s === 'overdue' ? 'overdue' : s === 'today' ? 'today' : ''
}
</script>

<style scoped>
.qbp-archive {
  display: block;
  width: 100%;
  max-width: 900px;
}
.qbp-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.qbp-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
  letter-spacing: 0.02em;
}
.qbp-badge {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  border: 1px solid;
}
.qbp-badge-gold {
  color: var(--warning);
  border-color: color-mix(in srgb, var(--warning) 45%, transparent);
  background: color-mix(in srgb, var(--warning) 12%, transparent);
}
.qbp-badge-neutral {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  border-color: var(--border-light, #3a332a);
  background: transparent;
}
.qbp-empty {
  font-size: var(--hf-f-base);
  line-height: 1.7;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.qbp-add {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  align-items: center;
  margin-bottom: var(--hf-s-md);
}
.qbp-add-input {
  flex: 1;
  min-width: 200px;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--border-light, #3a332a);
  background: color-mix(in srgb, var(--bg-card, #241f18) 55%, transparent);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
}
.qbp-add-input:focus {
  border-color: color-mix(in srgb, var(--warning) 45%, transparent);
}
.qbp-add-check {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  opacity: 0.85;
  cursor: pointer;
}
.qbp-add-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid color-mix(in srgb, var(--warning) 45%, transparent);
  background: color-mix(in srgb, var(--warning) 14%, transparent);
  color: var(--warning);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
}
.qbp-add-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.qbp-summary {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.qbp-sum-item {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  color: var(--text-primary);
  background: color-mix(in srgb, var(--bg-card, #241f18) 55%, transparent);
  border: 1px solid var(--border-light, #3a332a);
}
.qbp-sum-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--qbp-c, #f0c040);
  flex-shrink: 0;
}
.qbp-sum-item b {
  color: var(--qbp-c, #f0c040);
  font-weight: var(--hf-fw-semibold);
}
.qbp-board {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: var(--hf-s-sm);
}
.qbp-col {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: color-mix(in srgb, var(--bg-card, #241f18) 45%, transparent);
  border: 1px solid var(--border-light, #3a332a);
  border-top: 2px solid var(--qbp-c, #f0c040);
}
.qbp-col-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-xs);
}
.qbp-col-label {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--qbp-c, #f0c040);
}
.qbp-col-count {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  white-space: nowrap;
}
.qbp-col-desc {
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  margin: 0 0 var(--hf-s-sm);
}
.qbp-task-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.qbp-task {
  display: flex;
  flex-direction: column;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: color-mix(in srgb, var(--bg-card, #241f18) 60%, transparent);
  border: 1px solid var(--border-light, #3a332a);
  cursor: pointer;
  transition: background var(--hf-motion-sm);
}
.qbp-task:hover {
  background: color-mix(in srgb, var(--bg-card, #241f18) 78%, transparent);
}
.qbp-task-title {
  display: block;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  margin-bottom: var(--hf-s-xs);
  word-break: break-all;
}
.qbp-task.done {
  opacity: 0.55;
}
.qbp-task.done .qbp-task-title {
  text-decoration: line-through;
}
.qbp-task-del {
  margin-top: var(--hf-s-xs);
  align-self: flex-end;
  border: none;
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  opacity: 0.45;
  cursor: pointer;
  font-size: var(--hf-f-xs);
  padding: 0 var(--hf-s-xxs);
  min-height: 24px;
  min-width: 24px;
}
.qbp-task-del:hover {
  opacity: 1;
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.qbp-task-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs) var(--hf-s-xs);
  align-items: center;
}
.qbp-task-status {
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-micro);
  border: 1px solid;
}
.qbp-task-status.s-todo {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  border-color: var(--border-light, #3a332a);
}
.qbp-task-status.s-doing {
  color: var(--warning);
  border-color: color-mix(in srgb, var(--warning) 40%, transparent);
}
.qbp-task-status.s-done {
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  border-color: color-mix(in srgb, rgb(var(--hf-ink-moss-138-154-122-rgb)) 40%, transparent);
}
.qbp-task-focus {
  font-size: var(--hf-f-micro);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
/* INCR-532 · 回溯式关联最近专注 */
.qbp-task-link {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-pill);
  border: 1px solid color-mix(in srgb, var(--qbp-c, #f0c040) 40%, transparent);
  background: transparent;
  color: var(--qbp-c, #f0c040);
  cursor: pointer;
  transition: background var(--hf-motion-sm);
}
.qbp-task-link:hover {
  background: color-mix(in srgb, var(--qbp-c, #f0c040) 14%, transparent);
}
.qbp-link-msg {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--qbp-c, #f0c040);
}
.qbp-task-due {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.qbp-task-due.overdue {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.qbp-task-due.today {
  color: var(--warning);
}
.qbp-col-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  opacity: 0.7;
  margin: 0;
}
.qbp-insights {
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: color-mix(in srgb, var(--bg-card, #241f18) 40%, transparent);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  list-style: none;
}
.qbp-insight {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: flex-start;
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  color: var(--text-primary);
}
.qbp-insight-mark {
  color: var(--warning);
  flex-shrink: 0;
}
</style>
