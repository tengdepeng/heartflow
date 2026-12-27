<template>
  <section class="wgp hf-paper" aria-label="词汇游戏">
    <div class="hf-panel-head wgp-head">
      <span class="hf-panel-title wgp-title">🎮 词汇游戏</span>
      <span class="hf-panel-sub wgp-sub">闪卡 · 配对 · 填空 · 词源</span>
    </div>

    <!-- 统计 -->
    <div v-if="stats.totalGames" class="wgp-stats">
      <div class="wgp-stat">
        <span class="wgp-stat-value">{{ stats.totalGames }}</span>
        <span class="wgp-stat-label">完成局数</span>
      </div>
      <div class="wgp-stat">
        <span class="wgp-stat-value">{{ stats.totalRounds }}</span>
        <span class="wgp-stat-label">总题数</span>
      </div>
      <div class="wgp-stat">
        <span class="wgp-stat-value">{{ stats.accuracy }}%</span>
        <span class="wgp-stat-label">正确率</span>
      </div>
    </div>

    <!-- 进行中的游戏 -->
    <div v-if="activeSession && activeSession.completedAt" class="wgp-done">
      <div class="wgp-done-head">
        <div class="wgp-result-ring" :style="resultRing">
          <span class="wgp-result-pct">{{ resultPct }}<i>%</i></span>
        </div>
        <div class="wgp-done-meta">
          <span class="wgp-done-title">🏆 本局完成</span>
          <span class="wgp-done-score">{{ activeSession.correctCount }}/{{ activeSession.totalCount }}</span>
        </div>
      </div>
      <div class="wgp-add-row">
        <button class="hf-btn hf-btn--primary" @click="startGame">再来一局</button>
        <button class="hf-btn" @click="exitGame">关闭</button>
      </div>
    </div>

    <div v-else-if="activeSession && shownRound" class="wgp-play">
      <div class="wgp-play-head">
        <span class="wgp-play-type">{{ GAME_TYPE_META[activeSession.gameType].icon }} {{ GAME_TYPE_META[activeSession.gameType].label }}</span>
        <span class="wgp-play-progress">{{ progress?.current }}/{{ progress?.total }}</span>
      </div>
      <p class="wgp-play-question">{{ shownRound.question }}</p>
      <div class="wgp-play-options">
        <button
          v-for="(opt, idx) in shownRound.options"
          :key="idx"
          class="wgp-option"
          :class="{
            'wgp-option--correct': answered && idx === shownRound.correctIndex,
            'wgp-option--wrong': answered && selectedIndex === idx && idx !== shownRound.correctIndex,
          }"
          :disabled="answered"
          @click="answer(idx)"
        >{{ opt }}</button>
      </div>
      <p v-if="shownRound.hint" class="wgp-play-hint">{{ shownRound.hint }}</p>
      <div v-if="answered" class="wgp-play-feedback" :class="lastCorrect ? 'ok' : 'bad'">
        {{ lastCorrect ? '✓ 回答正确' : '✗ 答错了' }}
        <button class="hf-btn hf-btn--sm" @click="next">下一题 →</button>
      </div>
    </div>

    <!-- 游戏类型选择 -->
    <div v-else class="wgp-start">
      <div class="wgp-add-label">选择游戏</div>
      <div class="wgp-add-row">
        <button
          v-for="t in GAME_ORDER"
          :key="t"
          class="wgp-chip"
          :class="{ on: formType === t }"
          @click="formType = t"
        >{{ GAME_TYPE_META[t].icon }} {{ GAME_TYPE_META[t].label }}</button>
      </div>
      <div class="wgp-add-row">
        <button class="hf-btn hf-btn--primary" :disabled="!canStart" @click="startGame">开始游戏</button>
      </div>
      <p v-if="!words.length" class="wgp-empty">还没有可用的词汇。先在字镜墙中收集词语，再来挑战。</p>
    </div>

    <!-- 会话列表 -->
    <div v-if="sessions.length" class="wgp-list">
      <div v-for="s in sessions" :key="s.id" class="wgp-item">
        <div class="wgp-item-head">
          <span class="wgp-item-type">{{ GAME_TYPE_META[s.gameType].icon }} {{ GAME_TYPE_META[s.gameType].label }}</span>
          <span class="wgp-item-score">{{ s.correctCount }}/{{ s.totalCount }}</span>
          <span class="wgp-item-state" :class="{ done: s.completedAt }">{{ s.completedAt ? '已完成' : '进行中' }}</span>
          <button class="hf-btn hf-btn--sm" @click="remove(s.id)">删除</button>
        </div>
      </div>
    </div>
    <p v-else-if="!activeSession" class="wgp-empty">暂无游戏记录。</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useWordGames } from '../modules/word-mirror/word-games'
import { GAME_TYPE_META } from '../modules/word-mirror/types'
import type { WordEntry, WordGameType, WordGameRound } from '../modules/word-mirror/types'

const props = defineProps<{
  words?: WordEntry[]
}>()

const {
  sessions,
  createSession,
  submitAnswer,
  getCurrentRound,
  getProgress,
  getGameStats,
  removeSession,
} = useWordGames()

const GAME_ORDER: WordGameType[] = ['flashcard', 'match', 'fill-blank', 'etymology-quiz']

const formType = ref<WordGameType>('flashcard')
const activeSessionId = ref('')
const answered = ref(false)
const selectedIndex = ref(-1)
const lastCorrect = ref(false)
const displayRound = ref<WordGameRound | null>(null)

const words = computed<WordEntry[]>(() => props.words ?? [])
const canStart = computed(() => words.value.length > 0)
const stats = computed(() => getGameStats())
const activeSession = computed(() => sessions.value.find((s) => s.id === activeSessionId.value) ?? null)
const currentRound = computed<WordGameRound | null>(() =>
  activeSessionId.value ? getCurrentRound(activeSessionId.value) : null,
)
const shownRound = computed<WordGameRound | null>(() => (answered.value ? displayRound.value : currentRound.value))
const progress = computed(() => (activeSessionId.value ? getProgress(activeSessionId.value) : null))

function startGame() {
  if (!canStart.value) return
  const session = createSession(formType.value, words.value)
  activeSessionId.value = session.id
  answered.value = false
  selectedIndex.value = -1
  displayRound.value = getCurrentRound(session.id)
}

function answer(idx: number) {
  if (!activeSessionId.value || answered.value) return
  displayRound.value = currentRound.value
  lastCorrect.value = submitAnswer(activeSessionId.value, idx)
  selectedIndex.value = idx
  answered.value = true
}

function next() {
  answered.value = false
  selectedIndex.value = -1
  if (activeSession.value?.completedAt) {
    activeSessionId.value = ''
  }
}

function exitGame() {
  activeSessionId.value = ''
  answered.value = false
}

function remove(id: string) {
  if (activeSessionId.value === id) {
    activeSessionId.value = ''
  }
  removeSession(id)
}

// 结算进度弧线环（并入自 WordGamePanel）：正确率 0~100 映射为弧线
const resultPct = computed(() => {
  const s = activeSession.value
  return s && s.totalCount ? Math.round((s.correctCount / s.totalCount) * 100) : 0
})
const resultRing = computed(() => {
  const p = resultPct.value
  const hue = p >= 80 ? 150 : p >= 60 ? 130 : p >= 40 ? 38 : 22
  return `conic-gradient(hsl(${hue} 50% 55%) ${p * 3.6}deg, rgba(255,255,255,0.06) ${p * 3.6}deg)`
})
</script>

<style scoped>
.wgp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border: 1px solid rgba(47, 42, 36, 0.1);
  border-radius: 20px;
  background: rgba(250, 247, 240, 0.97);
  box-shadow: 0 10px 30px rgba(47, 42, 36, 0.16), 0 1px 0 rgba(255, 255, 255, 0.8) inset;
  color: #2f2a24;
}
.wgp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}
.wgp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.wgp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.wgp-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
}
.wgp-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--border-color, var(--hf-overlay-white-4));
}
.wgp-stat-value {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-bold);
  color: var(--warning);
}
.wgp-stat-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.wgp-start,
.wgp-play,
.wgp-done {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.06);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.16);
}
.wgp-add-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.wgp-add-row {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
  align-items: center;
}
.wgp-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-md);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}
.wgp-chip.on {
  border-color: var(--warning);
  color: var(--warning);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
}
.wgp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-md);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.wgp-btn:hover:not(:disabled) {
  border-color: var(--warning);
  color: var(--warning);
}
.wgp-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.wgp-btn--primary {
  border-color: var(--warning);
  color: var(--warning);
}
.wgp-btn--small {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);

  min-height: var(--hf-ctrl-mini);
}
.wgp-play-head,
.wgp-done-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.wgp-play-type,
.wgp-done-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.wgp-play-progress,
.wgp-done-score {
  margin-left: auto;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.wgp-play-question {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.wgp-play-options {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.wgp-option {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
  text-align: left;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.wgp-option:hover:not(:disabled) {
  border-color: var(--warning);
}
.wgp-option--correct {
  border-color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
}
.wgp-option--wrong {
  border-color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.1);
}
.wgp-play-hint {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.wgp-play-feedback {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
}
.wgp-play-feedback.ok {
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.wgp-play-feedback.bad {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.wgp-done-icon {
  font-size: var(--hf-icon-sm);
}
.wgp-done-meta {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.wgp-result-ring {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  flex-shrink: 0;
}
.wgp-result-ring::before {
  content: '';
  position: absolute;
  inset: 6px;
  border-radius: 50%;
  background: rgba(22, 26, 21, 0.92);
}
.wgp-result-pct {
  position: relative;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-bold);
  color: var(--warning);
  font-variant-numeric: tabular-nums;
}
.wgp-result-pct i {
  font-style: normal;
  font-size: var(--hf-f-micro);
  opacity: 0.6;
  margin-left: var(--hf-s-xxs);
}
.wgp-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.wgp-item {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--border-color, var(--hf-overlay-white-5));
}
.wgp-item-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.wgp-item-type {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.wgp-item-score {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.wgp-item-state {
  margin-left: auto;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  background: var(--hf-overlay-white-2);
}
.wgp-item-state.done {
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.35);
}
.wgp-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
</style>
