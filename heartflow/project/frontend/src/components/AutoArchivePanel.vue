<template>
  <section class="aap">
    <div class="hf-panel-head aap-head">
      <div class="aap-title-wrap">
        <span class="hf-panel-title aap-title">⚙️ 自动归档台</span>
        <span class="hf-panel-sub aap-sub">允许遗忘，归档而非删除 · 默认不静默动数据</span>
      </div>
      <span class="aap-gate" :class="gate.enabled ? 'is-on' : 'is-off'">{{ gate.icon }} {{ gate.label }}</span>
    </div>

    <p class="aap-hint">{{ gate.hint }}</p>

    <!-- 触发区 -->
    <div class="aap-run">
      <label class="aap-threshold-label">闲置阈值
        <select v-model.number="thresholdDays" class="aap-threshold">
          <option v-for="t in ARCHIVE_THRESHOLD_OPTIONS" :key="t" :value="t">{{ t }} 天</option>
        </select>
      </label>
      <button class="aap-run-btn" @click="run">触发一轮归档</button>
      <span v-if="lastSummary" class="aap-result">{{ lastSummary }}</span>
    </div>

    <!-- 审计日志 -->
    <div v-if="log.length" class="aap-log">
      <h4 class="aap-section-title">最近巡检</h4>
      <ul class="aap-log-list">
        <li v-for="(e, i) in log.slice(0, 5)" :key="i" class="aap-log-item">
          <span class="aap-log-time">{{ fmtLogTime(e.ranAt) }}</span>
          <span class="aap-log-text">归档 {{ e.total }} 条（冥想 {{ e.archivedMeditations }} · 释怀 {{ e.archivedReleases }} · 笔记 {{ e.archivedNotes }}）</span>
        </li>
      </ul>
    </div>

    <!-- 还原台 -->
    <div v-if="archivedItems.length" class="aap-restore">
      <h4 class="aap-section-title">已归档 · 可还原（{{ archivedItems.length }}）</h4>
      <ul class="aap-restore-list">
        <li v-for="it in archivedItems" :key="it.kind + it.id" class="aap-restore-item">
          <span class="aap-item-kind">{{ kindIcon(it.kind) }}</span>
          <div class="aap-item-main">
            <span class="aap-item-title">{{ it.title }}</span>
            <span class="aap-item-meta">{{ kindLabel(it.kind) }} · 归档{{ fmtDate(it.archivedAt) }}</span>
          </div>
          <button class="aap-restore-btn" @click="restore(it)">还原</button>
        </li>
      </ul>
    </div>
    <EmptyState v-else-if="!running" icon="🗄" title="暂无已归档内容" hint="触发归档后，长期未动的冥想、释怀与笔记会来到这里。" />
  </section>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import EmptyState from './EmptyState.vue'
import { getNoteStore } from '../modules/note'
import { useLightPavilion } from '../modules/light'
import { isTargetActive } from '../engine/constitution-effect'
import {
  getAutoArchiveLog,
  autoArchiveGateMeta,
  collectArchivedItems,
  describeAutoArchive,
  ARCHIVE_THRESHOLD_OPTIONS,
  DEFAULT_THRESHOLD_DAYS,
} from '../modules/archive/auto-archive'
import { runAutoArchiveIfEnabled } from '../modules/archive/useAutoArchive'
import type { ArchivedItem } from '../modules/archive/auto-archive'
import type { MeditationType } from '../modules/light'

const pavilion = useLightPavilion()
const noteStore = getNoteStore()

const thresholdDays = ref<number>(DEFAULT_THRESHOLD_DAYS)
const lastSummary = ref('')
const running = ref(false)
const refreshTick = ref(0)

const gate = computed(() => autoArchiveGateMeta(isTargetActive('data:auto-archive')))

const log = computed(() => getAutoArchiveLog())

const MED_LABEL: Record<MeditationType, string> = {
  breath: '呼吸', body_scan: '身体扫描', loving_kindness: '慈心',
  open_monitoring: '开放监控', mindful_eating: '正念进食',
  walking: '行禅', guided: '引导', silent: '静默', visualization: '观想', mantra: '持咒',
}

const archivedItems = computed<ArchivedItem[]>(() => {
  void refreshTick.value
  return collectArchivedItems<any>({
    meditations: pavilion.meditations.value as any[],
    releases: pavilion.releases.value as any[],
    notes: noteStore.allNotes.value as any[],
    getId: (i) => i.id,
    getTitle: (i) => {
      if (i && typeof i.type === 'string' && i.type in MED_LABEL) return MED_LABEL[i.type as MeditationType]
      return i.title || i.content || '未命名'
    },
    isArchived: (i) => Boolean(i.archived),
    getArchivedAt: (i) => i.archivedAt || i.timestamp || i.date || i.updatedAt || '',
  })
})

function run() {
  running.value = true
  const result = runAutoArchiveIfEnabled({ thresholdDays: thresholdDays.value })
  lastSummary.value = describeAutoArchive(result)
  refreshTick.value++
  running.value = false
}

function restore(it: ArchivedItem) {
  if (it.kind === 'note') { noteStore.restore(it.id) }
  else if (it.kind === 'meditation') { pavilion.restoreMeditation(it.id) }
  else if (it.kind === 'release') { pavilion.restoreRelease(it.id) }
  refreshTick.value++
}

function kindLabel(k: string): string {
  return k === 'note' ? '笔记' : k === 'release' ? '释怀' : '冥想'
}
function kindIcon(k: string): string {
  return k === 'note' ? '📝' : k === 'release' ? '🕊️' : '🧘'
}

function fmtDate(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return `${d.getMonth() + 1}月${d.getDate()}日`
}
function fmtLogTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

onMounted(() => { refreshTick.value++ })
</script>

<style scoped>
.aap {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  margin-top: var(--hf-s-xs);
}
.aap-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--hf-s-sm); }
.aap-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.aap-title { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); }
.aap-sub { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.aap-gate { font-size: var(--hf-f-xs); padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-pill); }
.aap-gate.is-on { background: rgba(90, 184, 160, 0.12); border: 1px solid rgba(90, 184, 160, 0.4); color: var(--accent-cyan, #5ab8a0); }
.aap-gate.is-off { background: rgba(128, 128, 128, 0.08); border: 1px solid rgba(128, 128, 128, 0.3); color: var(--text-secondary); }
.aap-hint { margin: 0; font-size: var(--hf-f-xs); color: var(--text-secondary); line-height: 1.6; }
.aap-run { display: flex; align-items: center; gap: var(--hf-s-md); flex-wrap: wrap; }
.aap-threshold-label { font-size: var(--hf-f-sm); color: var(--text-high); display: inline-flex; align-items: center; gap: var(--hf-s-sm); }
.aap-threshold { padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm); border: 1px solid var(--hf-overlay-white-8); background: var(--bg-panel, #1a1612)); color: var(--text-high); font-size: var(--hf-f-sm); }
.aap-run-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-sm); cursor: pointer;
  background: rgba(var(--accent-rgb), 0.15); border: 1px solid rgba(var(--accent-rgb), 0.4); color: var(--accent-text); /* W2: accent 3.69 on deep -> accent-text; light unchanged */
  font-size: var(--hf-f-sm); transition: background var(--hf-motion-sm);
}
.aap-run-btn:hover { background: rgba(var(--accent-rgb), 0.28); }
.aap-result { font-size: var(--hf-f-xs); color: var(--accent-cyan, #5ab8a0); }
.aap-section-title { margin: var(--hf-s-sm) 0 var(--hf-s-xs); font-size: var(--hf-f-sm); color: var(--text-medium); }
.aap-log-list, .aap-restore-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.aap-log-item { display: flex; gap: var(--hf-s-sm); align-items: center; font-size: var(--hf-f-xs); color: var(--text-secondary); }
.aap-log-time { flex: 0 0 90px; opacity: 0.7; font-variant-numeric: tabular-nums; }
.aap-log-text { flex: 1; }
.aap-restore-item { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: var(--bg-surface, rgba(var(--hf-white-rgb), 0.03)); border: 1px solid var(--hf-overlay-white-5); }
.aap-item-kind { font-size: var(--hf-f-base); }
.aap-item-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.aap-item-title { font-size: var(--hf-f-sm); color: var(--text-high); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.aap-item-meta { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.aap-restore-btn { flex-shrink: 0; padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-xs); cursor: pointer; background: rgba(90, 184, 160, 0.12); border: 1px solid rgba(90, 184, 160, 0.35); color: var(--accent-cyan, #5ab8a0); font-size: var(--hf-f-xs); }
.aap-restore-btn:hover { background: rgba(90, 184, 160, 0.24); }
</style>