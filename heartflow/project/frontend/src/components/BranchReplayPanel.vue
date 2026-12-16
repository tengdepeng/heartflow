<template>
  <section class="brp" aria-label="分支回放">
    <div class="hf-panel-head brp-head">
      <span class="hf-panel-title brp-title">🎬 分支回放</span>
      <span class="hf-panel-sub brp-sub">演化回放 · 决策点标记 · 速度控制</span>
    </div>

    <!-- 统计总览 -->
    <div class="brp-stats">
      <div class="brp-stat"><b>{{ stats.totalReplays }}</b><span>回放会话</span></div>
      <div class="brp-stat"><b>{{ stats.totalEvents }}</b><span>回放事件</span></div>
      <div class="brp-stat brp-stat--hot"><b>{{ stats.totalMarkers }}</b><span>决策标记</span></div>
    </div>

    <!-- 创建回放 -->
    <div class="brp-block">
      <span class="brp-block-label">新建回放</span>
      <div class="brp-create">
        <input v-model="createForm.name" class="brp-input" placeholder="回放名称，如：工作线演化" />
        <input v-model="createForm.description" class="brp-input" placeholder="回放描述（可选）" />
        <div v-if="branches.length" class="brp-scope">
          <span class="brp-scope-label">选择分支范围（不选则全部）</span>
          <div class="brp-scope-opts">
            <label v-for="b in branches" :key="b.id" class="brp-scope-opt">
              <input type="checkbox" :value="b.id" v-model="selectedBranchIds" />
              <span>{{ b.name }}</span>
              <i v-if="b.isActive">当前</i>
            </label>
          </div>
        </div>
        <button
          class="hf-btn hf-btn--primary brp-create-btn"
          :disabled="!createForm.name.trim() || branches.length === 0"
          @click="createReplay"
        >🎬 创建回放</button>
      </div>
    </div>

    <!-- 空态 -->
    <div v-if="!replays.length" class="brp-empty">
      <span>🌌</span>
      <p>还没有回放会话。先在上方「时间分支」区创建分支并留下检查点，再回来回放它们的故事。</p>
    </div>

    <!-- 回放列表 -->
    <div v-else class="brp-block">
      <span class="brp-block-label">回放会话</span>
      <div class="brp-list">
        <div
          v-for="r in replays"
          :key="r.id"
          class="brp-item"
          :class="{ active: r.id === currentReplayId }"
          role="button"
          tabindex="0"
          :aria-label="`回放会话 ${r.name}`"
          @click="selectReplay(r.id)"
          @keydown.enter.prevent="selectReplay(r.id)"
          @keydown.space.prevent="selectReplay(r.id)"
        >
          <span class="brp-item-icon">🎞️</span>
          <div class="brp-item-body">
            <strong class="brp-item-name">{{ r.name }}</strong>
            <span class="brp-item-meta">{{ r.totalEvents }} 个事件 · {{ r.markers.length }} 个标记</span>
          </div>
          <span class="brp-item-state" :class="stateClass(r.state)">{{ stateLabel(r.state) }}</span>
          <span class="brp-item-del" role="button" tabindex="0" :aria-label="`删除回放 ${r.name}`" @click.stop="removeReplay(r.id)" @keydown.enter.prevent.stop="removeReplay(r.id)" @keydown.space.prevent.stop="removeReplay(r.id)">✕</span>
        </div>
      </div>
    </div>

    <!-- 当前回放详情 -->
    <div v-if="currentReplay" class="brp-block brp-detail">
      <div class="brp-detail-head">
        <span class="brp-detail-name">{{ currentReplay.name }}</span>
        <span class="brp-item-state" :class="stateClass(currentReplay.state)">{{ stateLabel(currentReplay.state) }}</span>
      </div>

      <!-- 进度条 -->
      <div class="brp-progress">
        <div class="brp-progress-bar"><i :style="{ width: (progress * 100) + '%' }"></i></div>
        <span class="brp-progress-num">{{ Math.round(progress * 100) }}%</span>
      </div>

      <!-- 当前事件 -->
      <div v-if="currentEvent" class="brp-event" :class="{ decision: currentEvent.isDecisionPoint }">
        <span class="brp-event-icon">{{ eventIcon(currentEvent.type) }}</span>
        <div class="brp-event-body">
          <span class="brp-event-type">{{ eventLabel(currentEvent.type) }}</span>
          <strong class="brp-event-label">{{ currentEvent.label }}</strong>
          <p class="brp-event-desc">{{ currentEvent.description }}</p>
          <span class="brp-event-meta">{{ fmtTime(currentEvent.timestamp) }} · 事件 {{ currentReplay.currentEventIndex + 1 }} / {{ currentReplay.totalEvents }}</span>
        </div>
        <span v-if="currentEvent.isDecisionPoint" class="brp-event-badge">决策点</span>
      </div>
      <div v-else class="brp-event-empty">这个回放没有可回放的事件</div>

      <!-- 播放控制 -->
      <div class="brp-controls">
        <button
          v-if="currentReplay.state === 'playing'"
          class="hf-btn brp-play"
          @click="api.pauseReplay()"
        >⏸ 暂停</button>
        <button
          v-else-if="currentReplay.state === 'paused'"
          class="hf-btn hf-btn--primary brp-play"
          @click="api.resumeReplay()"
        >▶ 继续</button>
        <button
          v-else
          class="hf-btn hf-btn--primary brp-play"
          :disabled="currentReplay.totalEvents === 0"
          @click="api.startReplay(currentReplay.id)"
        >▶ 开始</button>
        <button
          v-if="currentReplay.state === 'playing' || currentReplay.state === 'paused'"
          class="hf-btn brp-stop"
          @click="api.stopReplay()"
        >⏹ 停止</button>
        <label class="brp-speed">
          <span>速度</span>
          <select :value="currentReplay.speed" @change="onSpeedChange">
            <option v-for="(label, key) in speedOptions" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
      </div>

      <!-- 事件导航 -->
      <div class="brp-nav">
        <button class="hf-btn hf-btn--sm brp-nav-start" @click="api.jumpToStart()">⏮ 开头</button>
        <button class="hf-btn hf-btn--sm brp-nav-prev" @click="api.previousEvent()">◀ 上一步</button>
        <button class="hf-btn hf-btn--sm brp-nav-next" @click="api.nextEvent()">下一步 ▶</button>
        <button class="hf-btn hf-btn--sm brp-nav-end" @click="api.jumpToEnd()">结尾 ⏭</button>
      </div>

      <!-- 事件时间线 -->
      <div v-if="currentReplay.events.length" class="brp-block">
        <span class="brp-block-label">事件时间线</span>
        <div class="brp-timeline">
          <div
            v-for="(ev, idx) in currentReplay.events"
            :key="ev.id"
            class="brp-tl-item"
            :class="{ current: idx === currentReplay.currentEventIndex, decision: ev.isDecisionPoint }"
            role="button"
            tabindex="0"
            :aria-label="`跳转到事件 ${idx + 1}：${ev.label}`"
            @click="api.jumpToEvent(idx)"
            @keydown.enter.prevent="api.jumpToEvent(idx)"
            @keydown.space.prevent="api.jumpToEvent(idx)"
          >
            <span class="brp-tl-dot">{{ eventIcon(ev.type) }}</span>
            <span class="brp-tl-label">{{ ev.label }}</span>
            <span class="brp-tl-idx">{{ idx + 1 }}</span>
          </div>
        </div>
      </div>

      <!-- 决策点 -->
      <div v-if="decisionPoints.length" class="brp-block">
        <span class="brp-block-label">关键决策点 · {{ decisionPoints.length }}</span>
        <div class="brp-decision-list">
          <div
            v-for="d in decisionPoints"
            :key="d.id"
            class="brp-decision"
            role="button"
            tabindex="0"
            :aria-label="`跳转到决策点 ${d.label}`"
            @click="jumpToDecision(d)"
            @keydown.enter.prevent="jumpToDecision(d)"
            @keydown.space.prevent="jumpToDecision(d)"
          >
            <span class="brp-decision-dot">✦</span>
            <span class="brp-decision-text">{{ d.label }}</span>
          </div>
        </div>
      </div>

      <!-- 标记管理 -->
      <div class="brp-block">
        <span class="brp-block-label">决策标记 · {{ markers.length }}</span>
        <div class="brp-marker-add">
          <input
            v-model="markerLabel"
            class="brp-input"
            placeholder="标记名称，如：关键抉择"
            @keydown.enter.prevent="addMarker"
          />
          <button class="hf-btn hf-btn--sm brp-marker-add-btn" :disabled="!markerLabel.trim()" @click="addMarker">📌 标记此处</button>
        </div>
        <div v-if="markers.length" class="brp-marker-list">
          <div v-for="m in markers" :key="m.id" class="brp-marker" :style="{ borderColor: m.color + '55' }">
            <span class="brp-marker-dot" :style="{ background: m.color }"></span>
            <span class="brp-marker-label" role="button" tabindex="0" :aria-label="`跳转到标记 ${m.label}`" @click="api.jumpToMarker(m.id)" @keydown.enter.prevent="api.jumpToMarker(m.id)" @keydown.space.prevent="api.jumpToMarker(m.id)">{{ m.label }}</span>
            <span class="brp-marker-event">事件 {{ m.eventIndex + 1 }}</span>
            <span class="brp-marker-del" role="button" tabindex="0" :aria-label="`删除标记 ${m.label}`" @click="api.removeMarker(m.id)" @keydown.enter.prevent.stop="api.removeMarker(m.id)" @keydown.space.prevent.stop="api.removeMarker(m.id)">✕</span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useBranchReplay, useParallelWorld, SPEED_LABELS } from '../modules/parallel-world'
import type { ReplayEvent, ReplayState, ReplaySpeed } from '../modules/parallel-world'

const parallelWorld = useParallelWorld()
const api = useBranchReplay()

const branches = parallelWorld.branches
const checkpoints = parallelWorld.checkpoints
const replays = api.replays
const currentReplay = api.currentReplay
const currentEvent = api.currentEvent
const currentReplayId = api.currentReplayId
const progress = api.replayProgress

const createForm = reactive({ name: '', description: '' })
const selectedBranchIds = ref<string[]>([])
const markerLabel = ref('')

const stats = computed(() => api.getReplayStats())
const markers = computed(() => api.getMarkers())
const decisionPoints = computed<ReplayEvent[]>(() => api.getDecisionPoints())

const speedOptions = SPEED_LABELS

const EVENT_META: Record<string, { icon: string; label: string }> = {
  'branch-created': { icon: '🌱', label: '分支创建' },
  'branch-switched': { icon: '🔀', label: '分支切换' },
  'checkpoint-created': { icon: '📍', label: '检查点' },
  'checkpoint-deleted': { icon: '🗑️', label: '检查点删除' },
  'branch-merged': { icon: '🔗', label: '分支合并' },
  'branch-deleted': { icon: '❌', label: '分支删除' },
  marker: { icon: '📌', label: '决策标记' },
}

const STATE_LABELS: Record<ReplayState, string> = {
  idle: '待机',
  playing: '回放中',
  paused: '已暂停',
  completed: '已完成',
  stopped: '已停止',
}

onMounted(() => {
  parallelWorld.load()
  api.loadReplays()
})

function createReplay() {
  const name = createForm.name.trim()
  if (!name || branches.value.length === 0) return
  const branchIds = selectedBranchIds.value.length > 0 ? [...selectedBranchIds.value] : undefined
  const replay = api.createReplay(name, createForm.description.trim(), branches.value, checkpoints.value, branchIds)
  createForm.name = ''
  createForm.description = ''
  selectedBranchIds.value = []
  if (replay) api.currentReplayId.value = replay.id
}

function selectReplay(id: string) {
  if (currentReplayId.value === id) return
  api.stopReplay()
  api.currentReplayId.value = id
}

function removeReplay(id: string) {
  api.deleteReplay(id)
}

function onSpeedChange(e: Event) {
  const v = (e.target as HTMLSelectElement).value as ReplaySpeed
  api.setSpeed(v)
}

function addMarker() {
  const label = markerLabel.value.trim()
  if (!label) return
  api.addMarker(label)
  markerLabel.value = ''
}

function jumpToDecision(d: ReplayEvent) {
  const replay = currentReplay.value
  if (!replay) return
  const idx = replay.events.indexOf(d)
  if (idx >= 0) api.jumpToEvent(idx)
}

function eventIcon(type: string) {
  return EVENT_META[type]?.icon ?? '•'
}

function eventLabel(type: string) {
  return EVENT_META[type]?.label ?? type
}

function stateLabel(s: ReplayState) {
  return STATE_LABELS[s] ?? s
}

function stateClass(s: ReplayState) {
  return 'brp-state--' + s
}

function fmtTime(iso: string) {
  const d = new Date(iso)
  const now = new Date()
  const diff = now.getTime() - d.getTime()
  if (diff < 60000) return '刚刚'
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
</script>

<style scoped>
.brp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-5);
}

.brp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}

.brp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.03em;
}

.brp-sub {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}

.brp-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
}

.brp-stat {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-2);
}

.brp-stat b {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
}

.brp-stat span {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}

.brp-stat--hot b {
  color: rgb(var(--hf-ink-warm-224-169-109-rgb));
}

.brp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.brp-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  opacity: 0.75;
  letter-spacing: 0.04em;
}

.brp-create {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.brp-input {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-white-3);
  color: inherit;
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
}

.brp-input::placeholder {
  opacity: 0.4;
}

.brp-input:focus {
  border-color: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.4);
}

.brp-scope {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.brp-scope-label {
  font-size: var(--hf-f-xs);
  opacity: 0.55;
}

.brp-scope-opts {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.brp-scope-opt {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-7);
  background: var(--bg-surface);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}

.brp-scope-opt i {
  font-style: normal;
  font-size: var(--hf-f-micro);
  color: rgb(var(--hf-ink-warm-224-169-109-rgb));
}

.brp-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xl) var(--hf-s-lg);
  text-align: center;
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}

.brp-empty span {
  font-size: var(--hf-f-2xl);
}

.brp-empty p {
  margin: 0;
  max-width: 340px;
  font-size: var(--hf-f-sm);
  line-height: 1.7;
  opacity: 0.65;
}

.brp-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.brp-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid transparent;
  cursor: pointer;
  transition: border-color var(--hf-motion-md), background var(--hf-motion-md);
}

.brp-item:hover {
  background: var(--hf-overlay-white-3);
}

.brp-item.active {
  border-color: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.35);
  background: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.07);
}

.brp-item-icon {
  font-size: var(--hf-icon-sm);
  flex-shrink: 0;
}

.brp-item-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.brp-item-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.brp-item-meta {
  font-size: var(--hf-f-xs);
  opacity: 0.55;
}

.brp-item-state {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  flex-shrink: 0;
  letter-spacing: 0.5px;
}

.brp-state--idle {
  background: var(--hf-overlay-white-6);
  color: var(--hf-ink-strong-3);
}

.brp-state--playing {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

.brp-state--paused {
  background: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.15);
  color: rgb(var(--hf-ink-warm-224-169-109-rgb));
}

.brp-state--completed {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.12);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

.brp-state--stopped {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.12);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}

.brp-item-del {
  cursor: pointer;
  opacity: 0.4;
  font-size: var(--hf-f-xs);
  flex-shrink: 0;
}

.brp-item-del:hover {
  opacity: 1;
}

.brp-detail {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
}

.brp-detail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.brp-detail-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
}

.brp-progress {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.brp-progress-bar {
  flex: 1;
  height: 6px;
  border-radius: var(--hf-r-hair);
  background: var(--hf-overlay-white-5);
  overflow: hidden;
}

.brp-progress-bar i {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, rgb(var(--hf-ink-moss-138-154-122-rgb)), rgb(var(--hf-ink-warm-224-169-109-rgb)));
  transition: width var(--hf-motion-xl);
}

.brp-progress-num {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-224-169-109-rgb));
  flex-shrink: 0;
}

.brp-event {
  display: flex;
  align-items: flex-start;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-4);
}

.brp-event.decision {
  border-color: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.3);
  background: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.05);
}

.brp-event-icon {
  font-size: var(--hf-icon-md);
  flex-shrink: 0;
  margin-top: var(--hf-s-xxs);
}

.brp-event-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.brp-event-type {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  opacity: 0.5;
}

.brp-event-label {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
}

.brp-event-desc {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  opacity: 0.7;
}

.brp-event-meta {
  font-size: var(--hf-f-xs);
  opacity: 0.45;
}

.brp-event-badge {
  flex-shrink: 0;
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.15);
  color: rgb(var(--hf-ink-warm-224-169-109-rgb));
  letter-spacing: 1px;
}

.brp-event-empty {
  padding: var(--hf-s-md);
  text-align: center;
  font-size: var(--hf-f-xs);
  opacity: 0.5;
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}

.brp-controls {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.brp-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-white-3);
  color: inherit;
  font-size: var(--hf-f-sm);
  cursor: pointer;
  font-family: inherit;
}

.brp-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.brp-btn--primary {
  background: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.18);
  border-color: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.35);
}

.brp-btn--sm {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}

.brp-speed {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  margin-left: auto;
  font-size: var(--hf-f-xs);
  opacity: 0.75;
}

.brp-speed select {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-white-3);
  color: inherit;
  font-size: var(--hf-f-xs);
  font-family: inherit;
}

.brp-nav {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

.brp-timeline {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  max-height: 200px;
  overflow-y: auto;
}

.brp-tl-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  cursor: pointer;
  font-size: var(--hf-f-xs);
  background: var(--hf-overlay-white-1);
  border: 1px solid transparent;
}

.brp-tl-item:hover {
  background: var(--hf-overlay-white-3);
}

.brp-tl-item.current {
  border-color: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.3);
  background: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.07);
}

.brp-tl-item.decision .brp-tl-dot {
  filter: drop-shadow(0 0 4px rgba(224, 169, 109, 0.5));
}

.brp-tl-dot {
  font-size: var(--hf-f-sm);
  flex-shrink: 0;
}

.brp-tl-label {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.brp-tl-idx {
  font-size: var(--hf-f-micro);
  opacity: 0.4;
  flex-shrink: 0;
}

.brp-decision-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.brp-decision {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.05);
  border: 1px solid rgba(var(--hf-ink-warm-224-169-109-rgb), 0.12);
  cursor: pointer;
  font-size: var(--hf-f-xs);
}

.brp-decision:hover {
  background: rgba(var(--hf-ink-warm-224-169-109-rgb), 0.09);
}

.brp-decision-dot {
  color: rgb(var(--hf-ink-warm-224-169-109-rgb));
  font-size: var(--hf-f-xs);
  flex-shrink: 0;
}

.brp-decision-text {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.brp-marker-add {
  display: flex;
  gap: var(--hf-s-sm);
}

.brp-marker-add .brp-input {
  flex: 1;
}

.brp-marker-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.brp-marker {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
  border: 1px solid transparent;
  font-size: var(--hf-f-xs);
}

.brp-marker-dot {
  width: 8px;
  height: 8px;
  flex: 0 0 auto;
  border-radius: 50%;
}

.brp-marker-label {
  flex: 1;
  min-width: 0;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.brp-marker-label:hover {
  color: rgb(var(--hf-ink-warm-224-169-109-rgb));
}

.brp-marker-event {
  font-size: var(--hf-f-micro);
  opacity: 0.45;
  flex-shrink: 0;
}

.brp-marker-del {
  cursor: pointer;
  opacity: 0.4;
  font-size: var(--hf-f-xs);
  flex-shrink: 0;
}

.brp-marker-del:hover {
  opacity: 1;
}

/* W2 parallel 路由浅底对比度收编（深底 base 逐字节不变）。
   opacity 稀释型（0.55~0.6）浅底给深墨色 + opacity:0.8。 */
[data-bg="light"] .brp-sub,
[data-bg="light"] .brp-stat span,
[data-bg="light"] .brp-scope-label {
  color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.9);
  opacity: 0.8;
}
</style>
