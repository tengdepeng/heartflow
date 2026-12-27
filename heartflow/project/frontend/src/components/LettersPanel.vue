<template>
  <section class="lt-panel" aria-label="信笺">
    <div class="hf-panel-head lt-panel-head">
      <span class="hf-panel-title lt-panel-title">✉️ 信笺</span>
      <span class="hf-panel-sub lt-panel-sub">聊天信笺 · 按人分束 · 本地陈列</span>
    </div>

    <!-- 概览 -->
    <div class="lt-block">
      <div class="lt-stats">
        <div class="lt-stat">
          <span class="lt-stat-num">{{ stat.total }}</span>
          <span class="lt-stat-label">消息</span>
        </div>
        <div class="lt-stat">
          <span class="lt-stat-num">{{ stat.messageCount }}</span>
          <span class="lt-stat-label">信束</span>
        </div>
        <div class="lt-stat">
          <span class="lt-stat-num">{{ correspondents.length }}</span>
          <span class="lt-stat-label">对象</span>
        </div>
      </div>
      <p v-if="stat.dateRangeStart" class="lt-range-note">
        时间跨度：{{ stat.dateRangeStart.slice(0, 10) }} → {{ stat.dateRangeEnd?.slice(0, 10) }}
      </p>
    </div>

    <!-- 导入 -->
    <div class="lt-block">
      <span class="lt-block-label">导入信笺</span>
      <div class="lt-import-row">
        <input v-model="correspondent" class="lt-input lt-name" placeholder="信的对象（如：老友）" />
      </div>
      <textarea v-model="messagesText" class="lt-input lt-textarea" placeholder="每行一条消息，格式：时间|发送者|内容&#10;如：2026-08-01 20:00|我|今天过得怎么样？" />
      <button class="hf-btn hf-btn--primary" :disabled="!canImport" @click="importBundle">导入</button>
    </div>

    <!-- 列表 -->
    <div v-if="filteredBundles.length" class="lt-block">
      <div class="lt-list-head">
        <span class="lt-block-label">信束（{{ filteredBundles.length }}）</span>
        <input v-model="query" class="lt-input lt-search" placeholder="搜索对象或内容…" />
      </div>
      <div v-for="b in filteredBundles" :key="b.id" class="lt-bundle">
        <div class="lt-bundle-head">
          <span class="lt-bundle-name">{{ b.correspondent }}</span>
          <span class="lt-bundle-meta">{{ bundleMessageCount(b) }} 条 · {{ bundleRange(b) }}</span>
          <button class="hf-btn hf-btn--danger" @click="remove(b.id)">删除</button>
        </div>
        <div v-if="expandedId === b.id" class="lt-messages">
          <div v-for="(m, i) in b.messages" :key="i" class="lt-msg">
            <span class="lt-msg-from">{{ m.from }}</span>
            <span class="lt-msg-text">{{ m.text }}</span>
            <span class="lt-msg-time">{{ m.ts.slice(0, 16) }}</span>
          </div>
        </div>
        <button v-else class="lt-expand" @click="expandedId = b.id">展开 {{ b.messages.length }} 条消息</button>
      </div>
    </div>
    <p v-else class="lt-hint">还没有信笺。导入一段聊天记录，按人分束陈列。</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useLetters, lettersStat, distinctCorrespondents, searchLetterBundles, bundleMessageCount, bundleDateRange } from '../modules/study/letters'

const lettersApi = useLetters()

const correspondent = ref('')
const messagesText = ref('')
const query = ref('')
const expandedId = ref<string | null>(null)

const stat = computed(() => lettersStat(lettersApi.letters.value))
const correspondents = computed(() => distinctCorrespondents(lettersApi.letters.value))
const filteredBundles = computed(() => searchLetterBundles(lettersApi.letters.value, query.value))

const canImport = computed(() => correspondent.value.trim().length > 0 && parseMessages().length > 0)

function parseMessages(): { ts: string; from: string; text: string }[] {
  return messagesText.value
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const parts = line.split('|')
      if (parts.length >= 3) {
        return { ts: parts[0].trim(), from: parts[1].trim(), text: parts.slice(2).join('|').trim() }
      }
      return { ts: new Date().toISOString(), from: '我', text: line }
    })
    .filter(m => m.text)
}

function importBundle() {
  const messages = parseMessages()
  if (correspondent.value.trim() && messages.length > 0) {
    lettersApi.importBundle(correspondent.value, messages)
    correspondent.value = ''
    messagesText.value = ''
  }
}

function remove(id: string) {
  lettersApi.removeBundle(id)
  if (expandedId.value === id) expandedId.value = null
}

function bundleRange(b: { messages: { ts: string }[] }): string {
  const r = bundleDateRange(b as never)
  if (!r) return '—'
  return `${r.start.slice(0, 10)} → ${r.end.slice(0, 10)}`
}
</script>

<style scoped>
.lt-panel {
  background: linear-gradient(135deg, rgba(60, 70, 90, 0.35), rgba(40, 48, 64, 0.25));
  border: 1px solid rgba(140, 160, 190, 0.18);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
  margin: var(--hf-s-md) 0;
}
.lt-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.lt-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.lt-panel-sub {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
}
.lt-block { margin-bottom: var(--hf-s-md); }
.lt-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
  margin-bottom: var(--hf-s-sm);
}
.lt-stats {
  display: flex;
  gap: var(--hf-s-sm);
}
.lt-stat {
  flex: 1;
  background: rgba(20, 26, 38, 0.62);
  border: 1px solid rgba(140, 160, 190, 0.12);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm);
  text-align: center;
}
.lt-stat-num {
  display: block;
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.lt-stat-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
  margin-top: var(--hf-s-xxs);
}
.lt-range-note {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
  margin: var(--hf-s-sm) 0 0;
}
.lt-input {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.2);
  background: rgba(20, 26, 38, 0.6);
  color: #c6d0e0;
  font-size: var(--hf-f-sm);
}
.lt-name { width: 100%; margin-bottom: var(--hf-s-sm); }
.lt-textarea {
  width: 100%;
  min-height: 72px;
  resize: vertical;
  margin-bottom: var(--hf-s-sm);
  font-family: inherit;
}
.lt-search { width: 160px; }
.lt-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: transparent;
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.lt-btn-primary {
  background: rgba(var(--accent-rgb), .2);
  border-color: rgba(var(--accent-rgb), .5);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.lt-btn-danger {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4);
}
.lt-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.lt-list-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--hf-s-sm);
}
.lt-list-head .lt-block-label { margin-bottom: 0; }
.lt-bundle {
  background: rgba(20, 26, 38, 0.45);
  border: 1px solid rgba(140, 160, 190, 0.12);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  margin-bottom: var(--hf-s-sm);
}
.lt-bundle-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--hf-s-sm);
}
.lt-bundle-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: #9fc4e8;
}
.lt-bundle-meta {
  flex: 1;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-122-135-156-rgb));
}
.lt-messages {
  margin-top: var(--hf-s-sm);
  border-top: 1px solid rgba(140, 160, 190, 0.1);
  padding-top: var(--hf-s-xs);
}
.lt-msg {
  display: flex;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) 0;
  font-size: var(--hf-f-xs);
}
.lt-msg-from {
  color: #9fc4e8;
  min-width: 48px;
}
.lt-msg-text {
  flex: 1;
  color: #c6d0e0;
}
.lt-msg-time {
  color: rgb(var(--hf-ink-azure-122-135-156-rgb));
  font-size: var(--hf-f-xs);
}
.lt-expand {
  margin-top: var(--hf-s-xs);
  background: none;
  border: none;
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.lt-expand:hover { color: rgb(var(--hf-ink-azure-170-182-201-rgb)); }
.lt-hint {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-122-135-156-rgb));
  margin: var(--hf-s-sm) 0 0;
}

/* W2 第九批-A：浅底主题对比度收编（深底渲染逐字节不变）。
   真值像素裁定见 _w2_b9_truth3.mjs（抑制 night-dim 后抽样真实渲染像素）：
   面板区为浅底 rgb(177~186)，.lt-stat 卡片叠加 rgba(20,26,38,.62) 后降到 rgb(81)（深卡）；
   study 路由卡片落在更浅父卡（有效底 ~rgb(144)），白字仅 3.14 失败 ⇒ 提卡底不透明度 0.45→0.62 使有效底降到 ~rgb(105)，白字 5.5:1 达标（深底不变）。
   ⇒ 面板级文字（title/sub/block-label/hint/range-note）在浅底上用恒白仅 1.9~2.1:1（失败），
     改走深墨通道 --hf-ink-white-rgb（浅底值 rgb(31,27,22)，约 8.2:1，达标）；
   ⇒ 统计卡为深卡，恒白 4.92:1 达标，保留恒白。 */
[data-bg="light"] .lt-panel-title { color: rgb(var(--hf-ink-white-rgb)); } /* 面板标题（浅底 177）：白 2.10 → 深墨 8.16:1 ✅ */
[data-bg="light"] .lt-panel-sub { color: rgb(var(--hf-ink-white-rgb)); } /* 面板副标题（浅底 180）：白 2.05 → 深墨 8.16:1 ✅ */
[data-bg="light"] .lt-stat-num { color: rgb(255,255,255); } /* 统计数字（卡底提至 0.62→有效底~106）：白字 5.5:1 ✅（原 0.45 浅父卡 144 白字仅 3.14→改白字+调暗卡底，对齐 10-C「恒白」本意） */
[data-bg="light"] .lt-stat-label { color: rgb(255,255,255); } /* 统计标签（同 .lt-stat-num）：白字 5.5:1 ✅ */
[data-bg="light"] .lt-block-label { color: rgb(var(--hf-ink-white-rgb)); } /* 块标签（浅底 185）：白 1.93 → 深墨 8.16:1 ✅ */
[data-bg="light"] .lt-hint { color: rgb(var(--hf-ink-white-rgb)); } /* 提示（浅底 186）：白 1.92 → 深墨 8.16:1 ✅ */
[data-bg="light"] .lt-range-note { color: rgb(var(--hf-ink-white-rgb)); } /* 日期范围（浅底，与面板同级）：深墨达标 */
</style>
