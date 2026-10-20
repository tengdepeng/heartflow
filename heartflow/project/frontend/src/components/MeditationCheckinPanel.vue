<!--
  INCR-654 · 冥想前/后情绪快照面板

  温和呈现原则：
    - 两个快照卡（冥想前 / 冥想后），用户填完前后 → 点"对比看看"
    - 只呈现事实（能量 2→4），不评价（"放松了" / "改善了"）
    - bodyTags 从预设多选，避免自由文本噪音
    - 所有滑块默认 3（中性档），不预设好或坏
-->
<script setup lang="ts">
import { computed, ref } from 'vue'
import type { MeditationSnapshot } from '../modules/light/light-checkin'
import {
  makeSnapshot,
  computeCheckinDiff,
} from '../modules/light/light-checkin'
import SnapshotInputs from './SnapshotInputs.vue'

// ---- 状态：两个快照（用户交互填值） ----
const before = ref<MeditationSnapshot>(makeSnapshot())
const after = ref<MeditationSnapshot>(makeSnapshot())
const showDiff = ref(false)

// ---- 计算 diff ----
const diff = computed(() =>
  computeCheckinDiff(before.value, after.value),
)

// ---- 更新辅助 ----
function updateSnap(which: 'before' | 'after', patch: Partial<MeditationSnapshot>) {
  const target = which === 'before' ? before : after
  target.value = { ...target.value, ...patch }
}

function toggleBodyTag(which: 'before' | 'after', tag: string) {
  const target = which === 'before' ? before : after
  const next = new Set(target.value.bodyTags)
  next.has(tag) ? next.delete(tag) : next.add(tag)
  updateSnap(which, { bodyTags: [...next] })
}

function setEmotion(which: 'before' | 'after', t: MeditationSnapshot['emotionType']) {
  updateSnap(which, { emotionType: t })
}

function setSlider(which: 'before' | 'after', key: 'energy' | 'pleasantness' | 'intensity', v: number) {
  updateSnap(which, { [key]: v })
}

// ---- 重置 ----
function resetAll() {
  before.value = makeSnapshot()
  after.value = makeSnapshot()
  showDiff.value = false
}
</script>

<template>
  <section data-enter class="panel checkin-panel">
    <header class="panel-header">
      <h2 class="panel-title">情绪快照</h2>
      <p class="panel-subtitle">冥想前后各花几秒记录一下 — 只呈现数值变化，不评价好坏</p>
    </header>

    <!-- 两个快照卡并排 -->
    <div class="checkin-pair">
      <!-- 冥想前 -->
      <article class="snapshot-card">
        <div class="snapshot-title">冥想前</div>
        <SnapshotInputs
          :snap="before"
          @toggle-tag="(t) => toggleBodyTag('before', t)"
          @set-emotion="(t) => setEmotion('before', t)"
          @set-slider="(k, v) => setSlider('before', k, v)"
        />
      </article>

      <!-- 冥想后 -->
      <article class="snapshot-card">
        <div class="snapshot-title">冥想后</div>
        <SnapshotInputs
          :snap="after"
          @toggle-tag="(t) => toggleBodyTag('after', t)"
          @set-emotion="(t) => setEmotion('after', t)"
          @set-slider="(k, v) => setSlider('after', k, v)"
        />
      </article>
    </div>

    <!-- 操作区 -->
    <div class="checkin-actions">
      <button class="btn-primary" @click="showDiff = !showDiff">
        {{ showDiff ? '收起对比' : '对比看看' }}
      </button>
      <button class="btn-ghost" @click="resetAll">重置</button>
    </div>

    <!-- diff 呈现（只报事实，零评价） -->
    <div v-if="showDiff && diff.gentleFacts.length > 0" class="diff-box">
      <div class="diff-heading">数值变化</div>
      <ul class="fact-list">
        <li v-for="(fact, i) in diff.gentleFacts" :key="i">{{ fact }}</li>
      </ul>
    </div>
    <div v-else-if="showDiff" class="diff-box diff-empty">
      前后快照数值一样 — 没有可呈现的变化
    </div>
  </section>
</template>

<style scoped>
.checkin-panel {
  background: var(--glass-bg, rgba(255, 255, 255, 0.65));
  backdrop-filter: blur(12px);
  border: 1px solid var(--glass-border, rgba(255, 255, 255, 0.4));
  border-radius: 16px;
  padding: 20px;
}

.panel-header { margin-bottom: 16px; }
.panel-title { font-size: 16px; font-weight: 500; margin: 0 0 4px; }
.panel-subtitle { font-size: 12px; color: #6b7280; margin: 0; }

.checkin-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

@media (max-width: 640px) {
  .checkin-pair { grid-template-columns: 1fr; }
}

.snapshot-card {
  background: rgba(255, 255, 255, 0.7);
  border-radius: 12px;
  padding: 14px;
  border: 1px solid rgba(0, 0, 0, 0.04);
}

.snapshot-title {
  font-size: 13px;
  font-weight: 500;
  color: #4b5563;
  margin-bottom: 12px;
  padding-bottom: 8px;
  border-bottom: 1px solid rgba(0, 0, 0, 0.06);
}

.checkin-actions {
  display: flex;
  gap: 8px;
  justify-content: center;
  margin-top: 16px;
}
.btn-primary {
  padding: 8px 20px;
  border-radius: 20px;
  background: #6366f1;
  color: white;
  border: none;
  cursor: pointer;
  font-size: 13px;
}
.btn-ghost {
  padding: 8px 16px;
  border-radius: 20px;
  background: transparent;
  color: #9ca3af;
  border: 1px solid rgba(0, 0, 0, 0.08);
  cursor: pointer;
  font-size: 12px;
}

.diff-box {
  margin-top: 16px;
  padding: 14px;
  background: rgba(99, 102, 241, 0.08);
  border-radius: 10px;
}
.diff-heading { font-size: 12px; color: #6366f1; margin-bottom: 8px; }
.fact-list { margin: 0; padding: 0; list-style: none; }
.fact-list li {
  font-size: 13px;
  color: #4b5563;
  padding: 3px 0;
  font-variant-numeric: tabular-nums;
}
.diff-empty {
  text-align: center;
  color: #9ca3af;
  font-size: 12px;
}
</style>
