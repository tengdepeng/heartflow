<template>
  <section class="tp-panel" aria-label="通话磁带">
    <div class="hf-panel-head tp-panel-head">
      <span class="hf-panel-title tp-panel-title">📼 通话磁带</span>
      <span class="hf-panel-sub tp-panel-sub">老式磁带盒 · 本地陈列</span>
    </div>

    <!-- 概览 -->
    <div class="tp-block">
      <div class="tp-stats">
        <div class="tp-stat">
          <span class="tp-stat-num">{{ overview.count }}</span>
          <span class="tp-stat-label">磁带</span>
        </div>
        <div class="tp-stat">
          <span class="tp-stat-num">{{ overview.totalLabel }}</span>
          <span class="tp-stat-label">总时长</span>
        </div>
        <div class="tp-stat">
          <span class="tp-stat-num">{{ overview.participatedPeople.length }}</span>
          <span class="tp-stat-label">参与人</span>
        </div>
        <div class="tp-stat">
          <span class="tp-stat-num">{{ overview.transcriptWords }}</span>
          <span class="tp-stat-label">转录字数</span>
        </div>
        <!-- INCR-451：recentTapes 此前引擎已算好却零 UI 消费 -->
        <div class="tp-stat">
          <span class="tp-stat-num">{{ recentCount }}</span>
          <span class="tp-stat-label">近30天新增</span>
        </div>
      </div>
    </div>

    <!-- 导入 -->
    <div class="tp-block">
      <span class="tp-block-label">导入磁带</span>
      <div class="tp-import-row">
        <input v-model="title" class="hf-panel-title tp-input tp-title" placeholder="磁带标题" />
        <input v-model="participants" class="tp-input tp-participants" placeholder="参与人（逗号分隔）" />
        <input v-model.number="duration" type="number" min="0" class="tp-input tp-duration" placeholder="时长(秒)" />
      </div>
      <textarea v-model="transcript" class="tp-input tp-textarea" placeholder="转录文本（可选）" />
      <button class="hf-btn hf-btn--primary" :disabled="!title.trim()" @click="importTape">导入</button>
    </div>

    <!-- 列表 -->
    <div v-if="filteredTapes.length" class="tp-block">
      <div class="tp-list-head">
        <span class="tp-block-label">磁带架（{{ filteredTapes.length }}）</span>
        <input v-model="query" class="tp-input tp-search" placeholder="搜索标题/参与人/内容…" />
      </div>
      <div v-for="t in filteredTapes" :key="t.id" class="tp-tape">
        <div class="tp-tape-head">
          <span class="tp-tape-title">{{ t.title }}</span>
          <span class="tp-tape-duration">{{ formatTapeDuration(t.durationSeconds) }}</span>
          <button class="hf-btn hf-btn--danger" @click="remove(t.id)">删除</button>
        </div>
        <div class="tp-tape-meta">
          <span>{{ t.participants.join('、') || '—' }}</span>
          <span>{{ dayOf(t.importDate) }}</span>
        </div>
        <button v-if="t.transcript" class="tp-expand" @click="expandedId = expandedId === t.id ? null : t.id">
          {{ expandedId === t.id ? '收起转录' : '展开转录' }}
        </button>
        <p v-if="expandedId === t.id && t.transcript" class="tp-transcript">{{ t.transcript }}</p>
      </div>
    </div>
    <p v-else class="tp-hint">还没有磁带。导入一段通话记录，收进磁带架。</p>
  </section>
</template>

<script setup lang="ts">
import { getLocalDateKey } from '../utils/time'
import { computed, ref } from 'vue'
import { useTapes, tapeOverview, searchTapes, formatTapeDuration, recentTapes } from '../modules/study/tapes'

/** 本地日历日（dayOf）：UTC 串切日会把凌晨记录归到前一天 */
function dayOf(iso: string): string {
  return getLocalDateKey(new Date(iso))
}

const tapesApi = useTapes()

const title = ref('')
const participants = ref('')
const duration = ref(0)
const transcript = ref('')
const query = ref('')
const expandedId = ref<string | null>(null)

const overview = computed(() => tapeOverview(tapesApi.tapes.value))
const recentCount = computed(() => recentTapes(tapesApi.tapes.value))
const filteredTapes = computed(() => searchTapes(tapesApi.tapes.value, query.value))

function importTape() {
  if (!title.value.trim()) return
  const people = participants.value
    .split(/[,，]/)
    .map(p => p.trim())
    .filter(Boolean)
  tapesApi.importTape(title.value, people, duration.value || 0, transcript.value.trim())
  title.value = ''
  participants.value = ''
  duration.value = 0
  transcript.value = ''
}

function remove(id: string) {
  tapesApi.removeTape(id)
  if (expandedId.value === id) expandedId.value = null
}
</script>

<style scoped>
.tp-panel {
  background: linear-gradient(135deg, rgba(60, 70, 90, 0.35), rgba(40, 48, 64, 0.25));
  border: 1px solid rgba(140, 160, 190, 0.18);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
  margin: var(--hf-s-md) 0;
}
.tp-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.tp-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.tp-panel-sub {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
}
.tp-block { margin-bottom: var(--hf-s-md); }
.tp-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
  margin-bottom: var(--hf-s-sm);
}
.tp-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}
.tp-stat {
  background: rgba(20, 26, 38, 0.45);
  border: 1px solid rgba(140, 160, 190, 0.12);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm);
  text-align: center;
}
.tp-stat-num {
  display: block;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.tp-stat-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
  margin-top: var(--hf-s-xxs);
}
.tp-import-row {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.tp-input {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.2);
  background: rgba(20, 26, 38, 0.6);
  color: #c6d0e0;
  font-size: var(--hf-f-sm);
  min-width: 0;
  max-width: 100%;
}
.tp-title { flex: 2; }
.tp-participants { flex: 2; }
.tp-duration { flex: 1; }
.tp-textarea {
  width: 100%;
  min-height: 56px;
  resize: vertical;
  margin-bottom: var(--hf-s-sm);
  font-family: inherit;
}
.tp-search { width: 180px; }
.tp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: transparent;
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.tp-btn-primary {
  background: rgba(var(--accent-rgb), .2);
  border-color: rgba(var(--accent-rgb), .5);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.tp-btn-danger {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4);
}
.tp-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.tp-list-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--hf-s-sm);
}
.tp-list-head .tp-block-label { margin-bottom: 0; }
.tp-tape {
  background: rgba(20, 26, 38, 0.45);
  border: 1px solid rgba(140, 160, 190, 0.12);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  margin-bottom: var(--hf-s-sm);
}
.tp-tape-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--hf-s-sm);
}
.tp-tape-title {
  flex: 1;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: #9fc4e8;
}
.tp-tape-duration {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
}
.tp-tape-meta {
  display: flex;
  gap: var(--hf-s-md);
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-122-135-156-rgb));
  margin-top: var(--hf-s-xs);
}
.tp-expand {
  margin-top: var(--hf-s-xs);
  background: none;
  border: none;
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.tp-expand:hover { color: rgb(var(--hf-ink-azure-170-182-201-rgb)); }
.tp-transcript {
  font-size: var(--hf-f-xs);
  color: #c6d0e0;
  line-height: 1.6;
  margin: var(--hf-s-xs) 0 0;
  border-top: 1px solid rgba(140, 160, 190, 0.1);
  padding-top: var(--hf-s-xs);
}
.tp-hint {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-122-135-156-rgb));
  margin: var(--hf-s-sm) 0 0;
}
@media (max-width: 639px) {
  .tp-import-row {
    flex-wrap: wrap;
  }
  .tp-title,
  .tp-participants,
  .tp-duration {
    flex: 1 1 100%;
  }
  .tp-search {
    width: 100%;
  }
}
/* W2 第八批：浅底主题下的对比度收编（深底渲染逐字节不变）。
   本面板底随主题自适应，但文字硬编码深底专用浅色 ⇒ 浅底浅字压浅底
   （实测 1.0~2.66:1，全不达标；深底实测 0 违规）。
   浅底段改用墨色通道的深墨值（浅底实测 7.86~13.51:1）。 */
[data-bg="light"] .tp-panel-title { color: rgb(var(--hf-ink-azure-236-238-252-rgb)); }
[data-bg="light"] .tp-stat-num { color: rgb(var(--hf-ink-azure-236-238-252-rgb)); }
[data-bg="light"] .tp-panel-sub { color: rgb(var(--hf-ink-azure-200-232-240-rgb)); }
[data-bg="light"] .tp-stat-label { color: rgb(var(--hf-ink-azure-236-238-252-rgb)); } /* 该格底在浅底为中灰 rgb(144,145,148)，azure-200 通道仅 3.63:1 ⇒ 改 azure-236（4.75:1） */
[data-bg="light"] .tp-block-label { color: rgb(var(--hf-ink-azure-200-232-240-rgb)); }
[data-bg="light"] .tp-hint { color: rgb(var(--hf-ink-azure-122-138-184-rgb)); }
</style>
