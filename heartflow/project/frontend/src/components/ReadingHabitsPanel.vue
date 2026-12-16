<template>
  <section class="rhp-panel" aria-label="阅读习惯分析">
    <div class="hf-panel-head rhp-panel-head">
      <span class="hf-panel-title rhp-panel-title">📚 阅读习惯</span>
      <span class="hf-panel-sub rhp-panel-sub">模式 · 一致性 · 洞察</span>
    </div>

    <!-- 习惯管理 -->
    <div class="rhp-block">
      <span class="rhp-block-label">🎯 阅读习惯 · {{ habitSummary.total }}</span>
      <div class="rhp-form">
        <input v-model="habitForm.name" class="rhp-input" placeholder="习惯名称" />
        <select v-model="habitForm.type" class="rhp-select" aria-label="阅读习惯类型">
          <option v-for="(meta, key) in HABIT_TYPE_META" :key="key" :value="key">{{ meta.icon }} {{ meta.label }}</option>
        </select>
        <button class="hf-btn hf-btn--primary" @click="createHabit">创建</button>
      </div>
      <ul v-if="habits.length" class="rhp-list">
        <li v-for="h in habits" :key="h.id" class="rhp-habit">
          <div class="rhp-habit-head">
            <span class="rhp-habit-name">{{ habitMeta(h.type).icon }} {{ h.name }}</span>
            <span class="rhp-habit-meta">🔥{{ h.streak }}天</span>
            <button class="hf-btn hf-btn--sm rhp-btn-del" @click="removeHabit(h.id)">删除</button>
          </div>
          <div class="rhp-habit-bar">
            <div class="rhp-habit-bar-fill" :style="{ width: Math.round(h.strength * 100) + '%' }"></div>
          </div>
          <div class="rhp-habit-foot">
            <input :value="strengthInputs[h.id] ?? h.strength" @input="strengthInputs[h.id] = ($event.target as HTMLInputElement).value" type="range" min="0" max="1" step="0.05" class="rhp-range" />
            <button class="hf-btn hf-btn--sm" @click="updateStrength(h.id)">设强度</button>
            <span class="rhp-hint">{{ Math.round(h.strength * 100) }}%</span>
          </div>
        </li>
      </ul>
      <p v-else class="rhp-empty">还没有阅读习惯，创建一个开始追踪吧。</p>
    </div>

    <!-- 阅读模式分析 -->
    <div class="rhp-block">
      <div class="rhp-block-head">
        <span class="rhp-block-label">📊 阅读模式 · {{ sessions.length }} 次会话</span>
        <button class="hf-btn hf-btn--sm" @click="runPattern">分析</button>
      </div>
      <template v-if="pattern">
        <div class="rhp-ov">
          <span>平均 {{ pattern.averageDuration }} 分钟</span>
          <span>最佳时段 {{ pattern.bestTimeSlot.label }}</span>
          <span>常读日 {{ pattern.favoriteDayOfWeek }}</span>
          <span>一致性 {{ pattern.consistency }}%</span>
        </div>
        <div class="rhp-slots">
          <div v-for="s in pattern.timeSlotDistribution.slice(0, 4)" :key="s.timeSlot" class="rhp-slot">
            <span class="rhp-slot-label">{{ s.timeSlot }}</span>
            <div class="rhp-slot-bar">
              <div class="rhp-slot-bar-fill" :style="{ width: s.frequencyPercent + '%' }"></div>
            </div>
            <span class="rhp-slot-val">{{ s.frequencyPercent }}%</span>
          </div>
        </div>
      </template>
      <p v-else class="rhp-empty">点击「分析」从阅读会话中提取模式。</p>
    </div>

    <!-- 习惯洞察 -->
    <div class="rhp-block">
      <div class="rhp-block-head">
        <span class="rhp-block-label">💡 习惯洞察 · {{ insights.length }}</span>
        <button class="hf-btn hf-btn--sm" @click="runInsights">生成洞察</button>
      </div>
      <ul v-if="insights.length" class="rhp-list">
        <li v-for="ins in insights" :key="ins.id" class="rhp-insight" :class="`rhp-iv-${ins.type}`">
          <div class="rhp-insight-head">
            <span class="rhp-insight-title">{{ ins.title }}</span>
            <span class="rhp-insight-pri">{{ priorityLabel(ins.priority) }}</span>
          </div>
          <p class="rhp-insight-desc">{{ ins.description }}</p>
          <span v-if="ins.suggestedAction" class="rhp-insight-action">→ {{ ins.suggestedAction }}</span>
        </li>
      </ul>
      <p v-else class="rhp-empty">基于藏书与阅读会话生成个性化洞察。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import { useReadingHabits, HABIT_TYPE_META } from '../modules/reading/reading-habits'
import { useReadingHall } from '../modules/reading/hall'
import type { HabitType, ReadingSessionPattern } from '../modules/reading/reading-habits'

const habitsApi = useReadingHabits()
const hall = useReadingHall()

const habits = habitsApi.habits
const insights = habitsApi.insights
const habitSummary = habitsApi.habitSummary
const sessions = hall.sessions
const books = hall.books

const habitForm = ref({ name: '', type: 'daily_reading' as HabitType })
const pattern = ref<ReadingSessionPattern | null>(null)
const strengthInputs = reactive<Record<string, string>>({})

function habitMeta(t: HabitType) { return HABIT_TYPE_META[t] ?? HABIT_TYPE_META.custom }

function createHabit() {
  const name = habitForm.value.name.trim()
  if (!name) return
  habitsApi.createHabit(name, '', habitForm.value.type)
  habitForm.value = { name: '', type: 'daily_reading' as HabitType }
}

function removeHabit(id: string) {
  habitsApi.deleteHabit(id)
}

function updateStrength(id: string) {
  const raw = strengthInputs[id]
  const v = raw === undefined || raw === '' ? NaN : Number(raw)
  if (Number.isFinite(v)) habitsApi.updateHabitStrength(id, v)
}

function runPattern() {
  pattern.value = habitsApi.analyzeReadingPatterns(sessions.value)
}

function runInsights() {
  habitsApi.generateHabitInsights(books.value, sessions.value)
}

function priorityLabel(p: string) {
  const map: Record<string, string> = { high: '高', medium: '中', low: '低' }
  return map[p] ?? p
}
</script>

<style scoped>
.rhp-panel {
  width: 100%;
  max-width: 720px;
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
.rhp-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.rhp-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.rhp-panel-sub {
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  color: var(--w2-rhp-panel-sub-fg, var(--text-low));
}
.rhp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.rhp-block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.rhp-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-medium);
}
.rhp-form {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.rhp-select,
.rhp-input {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}
.rhp-input { width: 150px; }
.rhp-select option { background: #14161d; color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85); }
.rhp-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-6);
  background: var(--hf-overlay-white-3);
  color: var(--w2-rhp-btn-fg, rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: background var(--hf-motion-md) var(--hf-ease-base);
}
.rhp-btn:hover { background: rgba(var(--hf-white-rgb), 0.09); }
.rhp-btn-primary {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18);
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
  color: var(--w2-rhp-btn-fg, #b8c4a0);
}
.rhp-btn-sm {
  display: inline-flex;
  align-items: center;
  justify-content: center;
   padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); 
  min-height: var(--hf-ctrl-mini);
}
.rhp-btn-del:hover { border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.35); color: var(--w2-rhp-btn-fg, #e0a090); }
.rhp-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.rhp-habit {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-white-rgb), 0.025);
  border: 1px solid var(--hf-overlay-white-2);
}
.rhp-habit-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-sm);
}
.rhp-habit-name { flex: 1; color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.9); }
.rhp-habit-meta { font-size: var(--hf-f-xs); color: var(--text-low); }
.rhp-habit-bar {
  height: 5px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-4);
  overflow: hidden;
}
.rhp-habit-bar-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, rgba(var(--hf-ink-moss-138-154-122-rgb), 0.6), #b8c4a0);
  transition: width var(--hf-motion-2xl) var(--hf-ease-base);
}
.rhp-habit-foot {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.rhp-range { flex: 1; min-width: 100px; accent-color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.rhp-hint { font-size: var(--hf-f-xs); color: var(--text-low); }
.rhp-ov {
  display: flex;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}
.rhp-slots {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.rhp-slot {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.rhp-slot-label { width: 84px; flex: none; color: var(--text-medium); }
.rhp-slot-bar {
  flex: 1;
  height: 4px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-4);
  overflow: hidden;
}
.rhp-slot-bar-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.7);
}
.rhp-slot-val { width: 34px; text-align: right; color: var(--text-low); }
.rhp-insight {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-white-rgb), 0.025);
  border: 1px solid var(--hf-overlay-white-3);
  border-left: 3px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.6);
}
.rhp-insight-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.rhp-insight-title { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.9); }
.rhp-insight-pri {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-6);
  color: var(--text-low);
}
.rhp-insight-desc { margin: 0; font-size: var(--hf-f-xs); color: var(--text-medium); line-height: 1.5; }
.rhp-insight-action { font-size: var(--hf-f-xs); color: #b8c4a0; }
.rhp-iv-warning { border-left-color: var(--warning); }
.rhp-iv-achievement { border-left-color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.rhp-iv-opportunity { border-left-color: var(--accent-blue); }
.rhp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .rhp-panel-sub { --w2-rhp-panel-sub-fg: rgba(31, 27, 22, 1.00); }
[data-bg="light"] .rhp-btn { --w2-rhp-btn-fg: rgb(40,44,55); }
</style>
