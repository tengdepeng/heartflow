<template>
  <div class="entrance-hall">
    <!-- 氛围背景 -->
    <div class="entrance-atmos">
      <div class="atmos-warm-glow"></div>
      <div class="atmos-door-light"></div>
    </div>

    <header class="hf-panel-head entrance-header">
      <div class="header-ornament">
        <span class="orn-line"></span>
        <span class="orn-diamond">✦</span>
        <span class="orn-line"></span>
      </div>
      <h1 class="hf-panel-title entrance-title">玄关</h1>
      <p class="hf-panel-sub entrance-subtitle">一日之计 · 由此启程</p>
      <div class="header-ornament">
        <span class="orn-line"></span>
        <span class="orn-diamond">✦</span>
        <span class="orn-line"></span>
      </div>
    </header>

    <!-- 时间信息 -->
    <section class="time-section">
      <div class="time-display">{{ timeStr }}</div>
      <div class="date-display">{{ dateStr }}</div>
      <div class="greeting">{{ greeting }}</div>
    </section>

    <!-- 今日心情快速入口 -->
    <section class="mood-section spatial-section">
      <h3 class="section-label">今日心情</h3>
      <div class="mood-grid">
        <button
          v-for="mood in moodOptions"
          :key="mood.type"
          class="hf-btn"
          :class="{ active: todayMood === mood.type }"
          :style="{ '--mood-color': mood.color }"
          @click="recordMood(mood.type)"
        >
          <span class="mood-icon">{{ mood.icon }}</span>
          <span class="mood-label">{{ mood.label }}</span>
        </button>
      </div>
      <div v-if="todayMood" class="today-mood-status">
        已记录 · {{ getMoodLabel(todayMood) }}
      </div>
      <div v-else class="today-mood-hint">
        轻触上方图标，记录此刻心情
      </div>
    </section>

    <!-- 近 7 日心情趋势 -->
    <section v-if="weekMoodTrend.some(t => t.count > 0)" class="mood-trend spatial-section">
      <h3 class="section-label">近 7 日心情</h3>
      <div class="trend-bars">
        <div
          v-for="t in weekMoodTrend"
          :key="t.type"
          class="trend-bar"
          :title="`${t.label} · ${t.count} 次`"
        >
          <div class="trend-bar-fill" :style="{ height: t.pct + '%', background: t.color }"></div>
          <span class="trend-bar-label">{{ t.label }}</span>
        </div>
      </div>
    </section>

    <!-- 出门提醒 -->
    <section v-if="leaveReminder" class="reminder-section spatial-section">
      <h3 class="section-label">出门提醒</h3>
      <div class="reminder-card">
        <span class="reminder-icon">⏰</span>
        <span class="reminder-text">{{ leaveReminder }}</span>
      </div>
    </section>

    <!-- 今日一瞥（真实数据联动） -->
    <section class="glimpse-section spatial-section">
      <h3 class="section-label">今日一瞥</h3>
      <div class="glimpse-grid">
        <div class="glimpse-card">
          <span class="glimpse-value">{{ todayNoteCount }}</span>
          <span class="glimpse-unit">篇</span>
          <span class="glimpse-label">今日笔记</span>
        </div>
        <div class="glimpse-card">
          <span class="glimpse-value">{{ todayFocusMinutes }}</span>
          <span class="glimpse-unit">分</span>
          <span class="glimpse-label">今日专注</span>
        </div>
        <div class="glimpse-card">
          <span class="glimpse-value">{{ todayEmotionCount }}</span>
          <span class="glimpse-unit">次</span>
          <span class="glimpse-label">今日心绪</span>
        </div>
      </div>
    </section>

    <!-- 导航 -->
    <section class="nav-section spatial-section">
      <h3 class="section-label">前往</h3>
      <div class="nav-grid">
        <button class="hf-btn" @click="navigateTo('living-room')">
          <span class="nav-icon">🛋</span>
          <span class="nav-label">走向客厅</span>
        </button>
        <button class="hf-btn" @click="navigateTo('kitchen')">
          <span class="nav-icon">🍳</span>
          <span class="nav-label">走向厨房</span>
        </button>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { storage, trackStorage } from '../../engine/storage'
import { getLocalDateKey } from '../../utils/time'

const emit = defineEmits<{
  navigate: [roomId: string]
}>()

// ---- 情绪选项 ----
const moodOptions = [
  { type: 'happy', label: '轻快', icon: '☀️', color: '#f0c040' },
  { type: 'calm', label: '平静', icon: '🌙', color: '#80b8d0' },
  { type: 'sad', label: '低落', icon: '🌧', color: '#9080b8' },
  { type: 'anxious', label: '紧绷', icon: '🌪', color: '#c05050' },
  { type: 'angry', label: '烦躁', icon: '⚡', color: '#e87030' },
] as const

type MoodType = (typeof moodOptions)[number]['type']

// ---- KV key 前缀 ----
const KV_PREFIX = 'hf:home:entrance'
const MOOD_KEY = `${KV_PREFIX}:todayMood`

// ---- 今日心情 ----
const todayMood = ref<MoodType | null>(null)

function getMoodLabel(type: MoodType): string {
  return moodOptions.find((m) => m.type === type)?.label ?? type
}

function recordMood(type: MoodType) {
  todayMood.value = type
  const today = getLocalDateKey(new Date())
  storage.setKV(MOOD_KEY, { type, date: today })

  // 同步写入真实情绪时间线（供庭院等跨房间汇聚）
  const emotions = storage.getEmotions()
  emotions.push({
    id: `hf-mood-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    note: '玄关心情打卡',
    createdAt: new Date().toISOString(),
  })
  storage.setEmotions(emotions)
}

function loadTodayMood() {
  const saved = storage.getKV<{ type: MoodType; date: string } | null>(MOOD_KEY, null)
  if (saved && saved.date === getLocalDateKey(new Date())) {
    todayMood.value = saved.type
  } else {
    todayMood.value = null
  }
}

// ---- 近 7 日心情趋势（接通真实情绪时间线）----
const weekMoodTrend = computed(() => {
  trackStorage()
  const emotions = storage.getEmotions()
  const weekAgo = new Date()
  weekAgo.setDate(weekAgo.getDate() - 6)
  weekAgo.setHours(0, 0, 0, 0)
  const byType: Record<string, number> = {}
  for (const e of emotions) {
    if (new Date(e.createdAt) >= weekAgo) byType[e.type] = (byType[e.type] ?? 0) + 1
  }
  const max = Math.max(1, ...Object.values(byType))
  return moodOptions
    .map((m) => ({
      type: m.type,
      label: m.label,
      color: m.color,
      count: byType[m.type] ?? 0,
      pct: Math.round(((byType[m.type] ?? 0) / max) * 100),
    }))
    .sort((a, b) => b.count - a.count)
})

// ---- 时间信息 ----
const now = ref(new Date())

const timeStr = computed(() => {
  const h = String(now.value.getHours()).padStart(2, '0')
  const m = String(now.value.getMinutes()).padStart(2, '0')
  const s = String(now.value.getSeconds()).padStart(2, '0')
  return `${h}:${m}:${s}`
})

const dateStr = computed(() => {
  const y = now.value.getFullYear()
  const mo = String(now.value.getMonth() + 1).padStart(2, '0')
  const d = String(now.value.getDate()).padStart(2, '0')
  const weekdays = ['日', '一', '二', '三', '四', '五', '六']
  const wd = weekdays[now.value.getDay()]
  return `${y} 年 ${mo} 月 ${d} 日 · 星期${wd}`
})

const greeting = computed(() => {
  const h = now.value.getHours()
  if (h < 6) return '夜深了，早些休息'
  if (h < 9) return '早安 · 新的一天开始了'
  if (h < 12) return '上午好 · 保持专注'
  if (h < 14) return '午间 · 稍作歇息'
  if (h < 18) return '下午 · 继续前行'
  if (h < 21) return '傍晚 · 回顾今日'
  return '夜晚 · 沉淀思绪'
})

let timerInterval: ReturnType<typeof setInterval> | null = null

// ---- 出门提醒 ----
const leaveReminder = computed(() => {
  trackStorage()
  const sessions = storage.getSessions()
  const activeSession = sessions.find(
    (s) => s.status === 'focusing' || s.status === 'paused',
  )
  if (activeSession) {
    return '当前有进行中的专注，别忘了回来继续'
  }

  // 检查是否有未完成的目标
  const goals = storage.getGoals?.() ?? []
  const todayTasks = goals.filter((g: any) => {
    const deadline = g.deadline ? new Date(g.deadline) : null
    if (!deadline) return false
    const today = new Date()
    return (
      deadline.getFullYear() === today.getFullYear() &&
      deadline.getMonth() === today.getMonth() &&
      deadline.getDate() === today.getDate() &&
      g.status !== 'completed'
    )
  })
  if (todayTasks.length > 0) {
    return `今日有 ${todayTasks.length} 项待办未完成，出门前记得检查`
  }

  return null
})

// ---- 今日一瞥（真实数据联动）----
function isToday(iso?: string | null): boolean {
  if (!iso) return false
  return getLocalDateKey(new Date(iso)) === getLocalDateKey(new Date())
}

const todayNoteCount = computed(() => {
  trackStorage()
  const notes = storage.getNotes()
  return notes.filter((n) => isToday(n.createdAt)).length
})

const todayFocusMinutes = computed(() => {
  trackStorage()
  const sessions = storage.getSessions()
  return sessions
    .filter((s) => isToday(s.startedAt))
    .reduce((acc, s) => acc + Math.round((s.elapsed || s.plannedDuration || 0) / 60), 0)
})

const todayEmotionCount = computed(() => {
  trackStorage()
  const emotions = storage.getEmotions()
  return emotions.filter((e) => isToday(e.createdAt)).length
})

// ---- 导航 ----
function navigateTo(roomId: string) {
  emit('navigate', roomId)
}

// ---- 生命周期 ----
onMounted(() => {
  loadTodayMood()

  now.value = new Date()
  timerInterval = setInterval(() => {
    now.value = new Date()
  }, 1000)
})

onUnmounted(() => {
  if (timerInterval !== null) {
    clearInterval(timerInterval)
    timerInterval = null
  }
})
</script>

<style scoped>
/* ============================================================
   深夜食堂暖琥珀主题 · 玄关
   ============================================================ */

/* ---- 布局 ---- */
.entrance-hall {
  position: relative;
  max-width: 860px;
  margin: 0 auto;
  padding: var(--hf-s-5xl) var(--hf-s-3xl) 100px;
  min-height: 100%;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-4xl);
}

/* ---- 内部区块入场错位动画 ---- */
.entrance-hall > section {
  animation: entrance-rise calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-smooth) both;
}
.entrance-hall > section:nth-of-type(1) { animation-delay: calc(var(--hf-motion-xs) - 60ms); }
.entrance-hall > section:nth-of-type(2) { animation-delay: var(--hf-motion-xs); }
.entrance-hall > section:nth-of-type(3) { animation-delay: calc(var(--hf-motion-sm) + 10ms); }
.entrance-hall > section:nth-of-type(4) { animation-delay: calc(var(--hf-motion-lg) - 30ms); }
.entrance-hall > section:nth-of-type(5) { animation-delay: calc(var(--hf-motion-xl) - 20ms); }
.entrance-hall > section:nth-of-type(6) { animation-delay: calc(var(--hf-motion-xl) + 40ms); }

@keyframes entrance-rise {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: translateY(0); }
}

@media (prefers-reduced-motion: reduce) {
  .entrance-hall > section { animation: none; }
}

/* ---- 氛围背景 ---- */
.entrance-atmos {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
  overflow: hidden;
}

.atmos-warm-glow {
  position: absolute;
  top: -8%;
  left: 5%;
  width: 90%;
  height: 55%;
  background: radial-gradient(
    ellipse at 40% 30%,
    rgba(252, 228, 179, 0.08) 0%,
    rgba(var(--accent-rgb), 0.04) 30%,
    transparent 65%
  );
  animation: entrance-breathe 7s var(--hf-ease-in-out) infinite;
}

.atmos-door-light {
  position: absolute;
  bottom: -12%;
  right: 8%;
  width: 55%;
  height: 50%;
  background: radial-gradient(
    ellipse at center,
    rgba(252, 228, 179, 0.03) 0%,
    transparent 55%
  );
  animation: entrance-breathe 9s var(--hf-ease-in-out) infinite 2s;
}

@keyframes entrance-breathe {
  0%, 100% { opacity: 0.5; }
  50% { opacity: 1; }
}

/* ---- 头部 ---- */
.entrance-header {
  text-align: center;
  position: relative;
  z-index: var(--hf-z-raised);
}

.header-ornament {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm);
  margin: var(--hf-s-md) 0;
}

.orn-line {
  display: block;
  width: 60px;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(var(--accent-rgb), 0.25),
    transparent
  );
}

.orn-diamond {
  font-size: var(--hf-f-micro);
  color: var(--accent-text);
  opacity: 0.85;
}

.entrance-title {
  font-size: var(--hf-f-3xl);
  font-weight: var(--hf-fw-semibold);
  font-family: var(--font-heading-zh);
  letter-spacing: 3px;
  color: var(--text-high);
  margin: 0;
}

.entrance-subtitle {
  font-size: var(--hf-f-sm);
  color: var(--text-secondary);
  margin: var(--hf-s-sm) 0 0;
  letter-spacing: 1px;
}

/* ---- 通用 section ---- */
.section-label {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-secondary);
  margin: 0 0 var(--hf-s-lg);
  letter-spacing: 0.5px;
}

.spatial-section {
  position: relative;
  z-index: var(--hf-z-raised);
}

/* ---- 时间信息 ---- */
.time-section {
  position: relative;
  z-index: var(--hf-z-raised);
  text-align: center;
  padding: var(--hf-s-3xl) var(--hf-s-2xl);
  border-radius: var(--hf-r-lg);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.time-display {
  font-size: var(--hf-f-7xl);
  font-weight: var(--hf-fw-light);
  font-family: 'Noto Sans Mono', 'Courier New', monospace;
  color: var(--amber-50);
  letter-spacing: 4px;
  line-height: 1.2;
  text-shadow: 0 0 40px rgba(252, 228, 179, 0.15);
}

.date-display {
  font-size: var(--hf-f-sm);
  color: var(--text-dim);
  margin-top: var(--hf-s-sm);
  letter-spacing: 0.5px;
}

.greeting {
  font-size: var(--hf-f-base);
  color: var(--text-secondary);
  margin-top: var(--hf-s-md);
  letter-spacing: 0.5px;
}

/* ---- 今日心情 ---- */
.mood-section {
  text-align: center;
}

.mood-grid {
  display: flex;
  justify-content: center;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
}

.mood-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-lg) var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: var(--bg-card);
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  min-width: 72px;
  font-family: inherit;
}

.mood-btn:hover {
  background: rgba(var(--bg-card-hover-rgb), 0.5);
  border-color: rgba(var(--accent-rgb), 0.2);
  transform: translateY(-2px);
}

.mood-btn.active {
  border-color: var(--mood-color, var(--accent));
  background: color-mix(in srgb, var(--mood-color, var(--accent)) 12%, var(--bg-card));
  box-shadow: 0 0 20px color-mix(in srgb, var(--mood-color, #d4a574) 10%, transparent);
}

.mood-icon {
  font-size: var(--hf-icon-xl);
  line-height: 1;
}

.mood-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  letter-spacing: 0.3px;
}

.mood-btn.active .mood-label {
  color: var(--mood-color, var(--accent-text));
}

.today-mood-status {
  font-size: var(--hf-f-sm);
  color: var(--accent-text);
  margin-top: var(--hf-s-md);
  letter-spacing: 0.3px;
}

.today-mood-hint {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  margin-top: var(--hf-s-md);
  letter-spacing: 0.3px;
}

/* ---- 近 7 日心情趋势 ---- */
.mood-trend {
  text-align: center;
}

.trend-bars {
  display: flex;
  justify-content: center;
  align-items: flex-end;
  gap: var(--hf-s-md);
  height: 96px;
  padding: var(--hf-s-sm) var(--hf-s-xs) 0;
}

.trend-bar {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: var(--hf-s-xs);
  height: 100%;
  flex: 0 0 auto;
}

.trend-bar-fill {
  width: 22px;
  min-height: 4px;
  border-radius: var(--hf-r-xs) var(--hf-r-xs) var(--hf-r-hair) var(--hf-r-hair);
  opacity: 0.85;
  transition: height var(--hf-motion-2xl) var(--hf-ease-base);
}

.trend-bar-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  letter-spacing: 0.3px;
}

/* ---- 出门提醒 ---- */
.reminder-card {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.06);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
}

.reminder-icon {
  font-size: var(--hf-icon-md);
  flex-shrink: 0;
}

.reminder-text {
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  color: var(--text-secondary);
}

/* ---- 今日一瞥 ---- */
.glimpse-section {
  text-align: center;
}

.glimpse-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-md);
}

.glimpse-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-lg) var(--hf-s-sm);
  border-radius: var(--hf-r-lg);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  transition: transform var(--hf-motion-xl) var(--hf-ease-smooth),
              border-color var(--hf-motion-xl) var(--hf-ease-base), background var(--hf-motion-xl) var(--hf-ease-base);
}

.glimpse-card:hover {
  background: rgba(var(--bg-card-hover-rgb), 0.5);
  border-color: rgba(var(--accent-rgb), 0.18);
  transform: translateY(-2px);
}

.glimpse-value {
  font-size: var(--hf-f-2xl);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}

.glimpse-unit {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  margin-top: -2px;
}

.glimpse-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  letter-spacing: 0.5px;
  margin-top: var(--hf-s-xxs);
}

/* ---- 导航 ---- */
.nav-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: var(--hf-s-md);
}

.nav-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-2xl) var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: var(--bg-card);
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  font-family: inherit;
}

.nav-btn:hover {
  background: rgba(var(--bg-card-hover-rgb), 0.5);
  border-color: rgba(var(--accent-rgb), 0.2);
  transform: translateY(-2px);
}

.nav-icon {
  font-size: var(--hf-icon-2xl);
  line-height: 1;
}

.nav-label {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  letter-spacing: 0.5px;
}

/* ---- 响应式 ---- */
@media (max-width: 860px) {
  .entrance-hall {
    padding: var(--hf-s-2xl) var(--hf-s-xl) 100px;
    gap: var(--hf-s-3xl);
  }

  .time-display {
    font-size: var(--hf-f-6xl);
  }

  .time-section {
    padding: var(--hf-s-2xl) var(--hf-s-xl);
  }

  .mood-btn {
    padding: var(--hf-s-md) var(--hf-s-md);
    min-width: 64px;
  }

  .mood-icon {
    font-size: var(--hf-icon-lg);
  }

  .entrance-title {
    font-size: var(--hf-f-2xl);
  }

  .header-ornament {
    gap: var(--hf-s-sm);
  }

  .orn-line {
    width: 40px;
  }
}

@media (max-width: 639px) {
  .entrance-hall {
    padding: var(--hf-s-xl) var(--hf-s-md) 90px;
    gap: var(--hf-s-2xl);
  }

  .entrance-header {
    padding-top: var(--hf-s-4xl);
  }

  .entrance-title {
    font-size: var(--hf-f-xl);
    letter-spacing: 2px;
  }

  .entrance-subtitle {
    font-size: var(--hf-f-xs);
  }

  .header-ornament {
    gap: var(--hf-s-xs);
  }

  .orn-line {
    width: 28px;
  }

  .orn-diamond {
    font-size: var(--hf-f-micro);
  }

  .time-display {
    font-size: var(--hf-f-4xl);
  }

  .time-section {
    padding: var(--hf-s-xl) var(--hf-s-lg);
  }

  .date-display {
    font-size: var(--hf-f-xs);
  }

  .greeting {
    font-size: var(--hf-f-sm);
  }

  .mood-grid {
    gap: var(--hf-s-sm);
  }

  .mood-btn {
    padding: var(--hf-s-md) var(--hf-s-sm);
    min-width: 56px;
    border-radius: var(--hf-r-md);
  }

  .mood-icon {
    font-size: var(--hf-icon-md);
  }

  .mood-label {
    font-size: var(--hf-f-xs);
  }

  .nav-grid {
    gap: var(--hf-s-sm);
  }

  .nav-btn {
    padding: var(--hf-s-lg) var(--hf-s-md);
  }

  .nav-icon {
    font-size: var(--hf-icon-lg);
  }

  .nav-label {
    font-size: var(--hf-f-sm);
  }

  .reminder-card {
    padding: var(--hf-s-md) var(--hf-s-lg);
  }

  .reminder-text {
    font-size: var(--hf-f-xs);
  }
}

/* W2 home-space 浅底对比度收编：深底 base 逐字节不动，仅加浅底后代覆写。
   .orn-diamond 本文件无「W2 回滚保护区 / 动画中间态」注释（保护区只在 EmotionGarden.vue），非豁免。 */
[data-bg="light"] .orn-diamond { opacity: 0.85; }
[data-bg="light"] .time-display { color: rgb(var(--hf-ink-warm-122-89-22-rgb)); }
/* 按钮内 span 未声明 color，浅底取 UA ButtonText 白字 ⇒ 显式深墨。 */
[data-bg="light"] .mood-icon,
[data-bg="light"] .nav-icon { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 1); }
</style>