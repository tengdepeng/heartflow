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
    <header class="hf-panel-head panel-header">
      <h2 class="hf-panel-title panel-title">情绪快照</h2>
      <p class="hf-panel-sub panel-subtitle">冥想前后各花几秒记录一下 — 只呈现数值变化，不评价好坏</p>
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
  background: var(--glass-bg, rgba(var(--hf-white-rgb), 0.65));
  backdrop-filter: blur(12px);
  border: 1px solid var(--glass-border, var(--hf-overlay-white-10));
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-xl);
}

.panel-header { margin-bottom: var(--hf-s-lg); }
.panel-title { font-size: var(--hf-f-md); font-weight: var(--hf-fw-medium); margin: 0 0 var(--hf-s-xs); color: rgba(var(--hf-white-rgb), 0.92); }
/* W2：本面板的 --glass-bg 被全局覆写为深褐 rgba(36,30,23,.86)，且**浅底主题下不翻转**
   （实测深底 rgb(32,27,22)、浅底 rgb(65,60,53)，两态都是深色）—— 这是一块「恒深」面板。
   因此这里的文字必须「恒亮」：--text-secondary 在浅底会翻成墨色（实测 1.57:1，比原来的
   #6b7280 还差），--hf-ink-*-rgb 同理会翻墨。只有 --hf-white-rgb 在浅底段未被重定义、
   恒为 255,255,255，故统一用它的 alpha 通道。
   注意 panel-subtitle 位于 panel-header（玻璃面板本体之内、快照卡片之外），
   与 .snapshot-title 所处的浅色 .snapshot-card 不是同一底色，两套灰阶不能混用。 */
.panel-subtitle { font-size: var(--hf-f-xs); color: rgba(var(--hf-white-rgb), 0.72); margin: 0; }

.checkin-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--hf-s-md);
}

@media (max-width: 640px) {
  .checkin-pair { grid-template-columns: 1fr; }
}

.snapshot-card {
  background: var(--hf-overlay-white-12);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md);
  border: 1px solid rgba(var(--hf-black-rgb), 0.04);
}

.snapshot-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: #1f2937;
  margin-bottom: var(--hf-s-md);
  padding-bottom: var(--hf-s-sm);
  border-bottom: 1px solid var(--hf-overlay-black-1);
}

.checkin-actions {
  display: flex;
  gap: var(--hf-s-sm);
  justify-content: center;
  margin-top: var(--hf-s-lg);
}
.btn-primary {
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-badge);
  /* W2：白字在 #6366f1 上仅 4.48:1（差 0.02），压深底色到 #4f46e5 → 6.29:1 */
  background: #4f46e5;
  color: white;
  border: none;
  cursor: pointer;
  font-size: var(--hf-f-sm);
}
.btn-ghost {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-badge);
  background: transparent;
  /* 同 panel-subtitle：透明底即那块恒深的玻璃面板本体 */
  color: rgba(var(--hf-white-rgb), 0.72);
  border: 1px solid var(--hf-overlay-black-2);
  cursor: pointer;
  font-size: var(--hf-f-xs);
}

.diff-box {
  margin-top: var(--hf-s-lg);
  padding: var(--hf-s-md);
  background: rgba(99, 102, 241, 0.08);
  border-radius: var(--hf-r-md);
}
/* diff-box 底为 rgba(99,102,241,.08) 叠在深色玻璃上（约 rgb(37,33,40)），仍是深色，
   原先的深灰/深靛蓝（#4b5563、#312e81）在这里只有 2.1:1 上下；三处同属「恒深」语境，
   与上面一致走 --hf-white-rgb 恒白通道（标题 0.85，正文 0.72）。 */
.diff-heading { font-size: var(--hf-f-xs); color: rgba(var(--hf-white-rgb), 0.85); margin-bottom: var(--hf-s-sm); }
.fact-list { margin: 0; padding: 0; list-style: none; }
.fact-list li {
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-white-rgb), 0.72);
  padding: var(--hf-s-xxs) 0;
  font-variant-numeric: tabular-nums;
}
.diff-empty {
  text-align: center;
  color: rgba(var(--hf-white-rgb), 0.72);
  font-size: var(--hf-f-xs);
}
</style>
