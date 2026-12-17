<template>
  <section class="clp-panel" data-enter aria-label="快贴剪贴板">
    <header class="hf-panel-head clp-header">
      <h4 class="hf-panel-title clp-title">📋 快贴 · 剪贴板</h4>
      <p class="hf-panel-sub clp-subtitle">历史 · 片段 · 清理</p>
    </header>

    <!-- 统计概览 -->
    <div class="clp-stats">
      <div class="clp-stat">
        <span class="clp-stat-num">{{ stats.total }}</span>
        <span class="clp-stat-label">历史</span>
      </div>
      <div class="clp-stat">
        <span class="clp-stat-num clp-stat-pinned">{{ stats.pinned }}</span>
        <span class="clp-stat-label">固定</span>
      </div>
      <div class="clp-stat">
        <span class="clp-stat-num">{{ stats.snippets }}</span>
        <span class="clp-stat-label">片段</span>
      </div>
      <div class="clp-stat">
        <span class="clp-stat-num clp-stat-top">{{ stats.topUsed.length }}</span>
        <span class="clp-stat-label">高频片段</span>
      </div>
    </div>

    <!-- 留存新内容 -->
    <div class="clp-add">
      <textarea v-model="newText" class="clp-textarea" placeholder="粘贴或输入要留存的文本…" @keydown.ctrl.enter="addItem"></textarea>
      <div class="clp-add-row">
        <input v-model="newTags" class="clp-input clp-input-inline" placeholder="标签（逗号分隔，可选）" @keyup.enter="addItem" />
        <button class="hf-btn hf-btn--primary" :disabled="!newText.trim()" @click="addItem">留存</button>
      </div>
    </div>

    <!-- 历史 -->
    <div class="clp-history">
      <span class="clp-block-label">历史（{{ filteredItems.length }}）</span>
      <input v-model="query" class="clp-input" placeholder="搜索历史正文 / 标签…" />
      <div v-if="filteredItems.length" class="clp-list">
        <div v-for="item in filteredItems" :key="item.id" class="clp-item" :class="{ 'is-pinned': item.isPinned }">
          <div class="clp-item-main">
            <span class="clp-item-text">{{ item.text }}</span>
            <span class="clp-item-meta">
              {{ fmtTime(item.copiedAt) }}
              <template v-if="item.tags.length"> · {{ item.tags.join('、') }}</template>
              <template v-if="item.isPinned"> · 📌</template>
            </span>
          </div>
          <div class="clp-item-actions">
            <button class="clp-mini" :class="{ 'is-on': item.isPinned }" title="固定 / 取消固定" @click="togglePin(item)">📌</button>
            <button class="clp-mini" title="复制回剪贴板" @click="copyBack(item)">📋</button>
            <button class="clp-mini" title="升级为片段" @click="promote(item)">⭐</button>
            <button class="clp-mini clp-mini-danger" title="删除" @click="remove(item)">🗑</button>
          </div>
        </div>
      </div>
      <p v-else class="clp-hint">还没有剪贴板历史。留存一段文本试试。</p>
    </div>

    <!-- 片段库 -->
    <div class="clp-snippets">
      <span class="clp-block-label">片段库（{{ snippets.length }}）</span>
      <div class="clp-snip-add">
        <input v-model="snipTitle" class="clp-input clp-input-inline" placeholder="片段标题…" />
        <input v-model="snipContent" class="clp-input clp-input-inline" placeholder="片段内容…" @keyup.enter="addSnippet" />
        <button class="hf-btn hf-btn--primary" :disabled="!snipContent.trim()" @click="addSnippet">保存片段</button>
      </div>
      <div v-if="snippets.length" class="clp-snip-list">
        <div v-for="s in snippets" :key="s.id" class="clp-snip">
          <div class="clp-snip-main">
            <span class="clp-snip-title">{{ s.title }}</span>
            <span class="clp-snip-content">{{ s.content }}</span>
            <span class="clp-snip-meta">复用 {{ s.usageCount }} 次 · {{ fmtTime(s.updatedAt) }}</span>
          </div>
          <div class="clp-snip-actions">
            <button class="clp-mini" title="复制到剪贴板" @click="useSnippet(s)">📋 取用</button>
            <button class="clp-mini clp-mini-danger" title="删除" @click="removeSnippet(s)">🗑</button>
          </div>
        </div>
      </div>
      <p v-else class="clp-hint">还没有片段。把常用文本点「⭐」升级为片段，随时一键取用。</p>
    </div>

    <!-- 清理策略 -->
    <div class="clp-clean">
      <span class="clp-block-label">清理策略</span>
      <div class="clp-clean-row">
        <label class="clp-clean-field">
          <span>条数上限</span>
          <input v-model.number="policyMaxItems" type="number" min="10" class="clp-input clp-input-num" />
        </label>
        <label class="clp-clean-field">
          <span>保留天数</span>
          <input v-model.number="policyMaxDays" type="number" min="1" class="clp-input clp-input-num" />
        </label>
        <label class="clp-clean-check">
          <input v-model="policyClearPinned" type="checkbox" />
          <span>固定条目一并清理</span>
        </label>
        <button class="hf-btn" @click="applyPolicy">保存策略</button>
        <button class="hf-btn clp-btn-clean" @click="cleanNow">立即清理</button>
      </div>
      <p v-if="lastCleaned" class="clp-hint">上次清理：{{ lastCleaned }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { showToast } from '../modules/toast'
import { useClipboard } from '../modules/output/clipboard'
import type { ClipItem, Snippet } from '../modules/output/clipboard'

const clip = useClipboard()

const newText = ref('')
const newTags = ref('')
const query = ref('')
const snipTitle = ref('')
const snipContent = ref('')

const initialPolicy = clip.getPolicy()
const policyMaxItems = ref(initialPolicy.maxItems)
const policyMaxDays = ref(initialPolicy.maxDays)
const policyClearPinned = ref(initialPolicy.clearPinned)
const lastCleaned = ref(initialPolicy.lastCleanedAt ? fmtTime(initialPolicy.lastCleanedAt) : '')

const stats = computed(() => clip.stats.value)
const snippets = computed(() => clip.snippets.value)
const filteredItems = computed(() => clip.search(query.value))

function addItem() {
  const text = newText.value.trim()
  if (!text) return
  const tags = newTags.value.split(/[,，]/).map((t) => t.trim()).filter(Boolean)
  clip.add(text, { tags })
  newText.value = ''
  newTags.value = ''
}

function togglePin(item: ClipItem) {
  clip.togglePin(item.id)
}

async function copyBack(item: ClipItem) {
  await clip.copyBack(item.id)
}

function promote(item: ClipItem) {
  clip.promoteToSnippet(item.id)
}

function remove(item: ClipItem) {
  clip.remove(item.id)
}

function addSnippet() {
  const content = snipContent.value.trim()
  if (!content) return
  clip.addSnippet({ title: snipTitle.value.trim(), content })
  snipTitle.value = ''
  snipContent.value = ''
}

async function useSnippet(s: Snippet) {
  await clip.useSnippet(s.id)
}

function removeSnippet(s: Snippet) {
  clip.removeSnippet(s.id)
}

function applyPolicy() {
  clip.updatePolicy({
    maxItems: policyMaxItems.value,
    maxDays: policyMaxDays.value,
    clearPinned: policyClearPinned.value,
  })
}

function cleanNow() {
  const removed = clip.clean()
  const policy = clip.getPolicy()
  lastCleaned.value = policy.lastCleanedAt ? fmtTime(policy.lastCleanedAt) : ''
  if (removed > 0) {
    showToast(`已清理 ${removed} 条过期剪贴板内容。`)
  } else {
    showToast('没有需要清理的内容。', 'info')
  }
}

function fmtTime(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
</script>

<style scoped>
.clp-panel {
  margin-top: var(--hf-s-lg);
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: rgba(var(--bg-card-rgb), 0.45);
}

.clp-header {
  margin-bottom: var(--hf-s-sm);
}

.clp-title {
  margin: 0;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  letter-spacing: 1px;
}

.clp-subtitle {
  margin: var(--hf-s-xxs) 0 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.45);
}

.clp-stats {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}

.clp-stat {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.05);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
}

.clp-stat-num {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--text-primary-rgb), 0.9);
}

.clp-stat-pinned {
  color: #d9a441;
}

.clp-stat-top {
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

.clp-stat-label {
  font-size: var(--hf-f-micro);
  color: rgba(var(--text-primary-rgb), 0.45);
}

.clp-add {
  margin-bottom: var(--hf-s-md);
}

.clp-textarea {
  width: 100%;
  box-sizing: border-box;
  min-height: 56px;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.16);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--bg-card-rgb), 0.6);
  color: rgba(var(--text-primary-rgb), 0.85);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  resize: vertical;
  margin-bottom: var(--hf-s-xs);
}

.clp-textarea:focus,
.clp-input:focus {
  outline: none;
  border-color: rgba(var(--accent-rgb), 0.35);
}

.clp-add-row {
  display: flex;
  gap: var(--hf-s-sm);
}

.clp-input {
  width: 100%;
  box-sizing: border-box;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.16);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--bg-card-rgb), 0.6);
  color: rgba(var(--text-primary-rgb), 0.85);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  margin-bottom: var(--hf-s-sm);
}

.clp-input-inline {
  flex: 1;
  margin-bottom: 0;
}

.clp-input-num {
  width: 72px;
  margin-bottom: 0;
}

.clp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
  white-space: nowrap;
}

.clp-btn:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.2);
}

.clp-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.clp-btn-primary {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.14);
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.3);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}

.clp-btn-primary:hover:not(:disabled) {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.2);
}

.clp-btn-clean {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.3);
}

/* W2 浅底对比度：本组件 .clp-btn 用 var(--accent-text)，浅底解析为深靛 rgb(32,20,123)，
   压自身 rgba(accent,0.14) 叠加后的底 rgb(139,136,150) 仅 4.18:1。
   浅底覆写更深藏蓝 rgb(15,9,56) ⇒ 5.3+:1；深底不动（值守恒）。
   ★ 用 :not() 排除 .clp-btn-primary / .clp-btn-clean 两个变体 ——
     它们走赭红 #c46a5a 且本就达标；若不排除，本覆写特异性(0,2,1)高于变体(0,1,1)，
     会把变体的赭红也一并改成藏蓝（误伤）。 */
[data-bg="light"] .clp-btn:not(.clp-btn-primary):not(.clp-btn-clean) { color: rgb(15,9,56); }
[data-bg="light"] .clp-btn-clean { color: #8a3a2a; }
/* 第62批 A4：.clp-panel 用 rgba(--bg-card-rgb,0.45) 浅底叠中灰 rgb150 ⇒ 翻浅面；
   卡上状态原色/低α深墨随之重算，逐类补覆写 */
[data-bg="light"] .clp-panel { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.88); }
[data-bg="light"] .clp-stat-num { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 1); }
[data-bg="light"] .clp-stat-pinned { color: #6b5410; }
[data-bg="light"] .clp-stat-top { color: #4a6b3a; }
[data-bg="light"] .clp-stat-label,
[data-bg="light"] .clp-block-label,
[data-bg="light"] .clp-subtitle,
[data-bg="light"] .clp-hint { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.9); }

.clp-block-label {
  display: block;
  margin-bottom: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.5);
}

.clp-history,
.clp-snippets,
.clp-clean {
  margin-bottom: var(--hf-s-md);
}

.clp-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  max-height: 260px;
  overflow-y: auto;
}

.clp-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--bg-card-rgb), 0.35);
}

.clp-item.is-pinned {
  border-color: rgba(217, 164, 65, 0.3);
  background: rgba(217, 164, 65, 0.06);
}

.clp-item-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.clp-item-text {
  font-size: var(--hf-f-sm);
  color: rgba(var(--text-primary-rgb), 0.85);
  word-break: break-all;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.clp-item-meta {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.4);
}

.clp-item-actions,
.clp-snip-actions {
  display: flex;
  gap: var(--hf-s-xs);
  flex-shrink: 0;
}

.clp-mini {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.16);
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: rgba(var(--text-primary-rgb), 0.6);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.clp-mini:hover {
  background: rgba(var(--accent-rgb), 0.08);
}

.clp-mini.is-on {
  color: #d9a441;
  border-color: rgba(217, 164, 65, 0.4);
}

.clp-mini-danger:hover {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4);
}

.clp-snip-add {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}

.clp-snip-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  max-height: 220px;
  overflow-y: auto;
}

.clp-snip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.05);
}

.clp-snip-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.clp-snip-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--text-primary-rgb), 0.9);
}

.clp-snip-content {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.65);
  word-break: break-all;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.clp-snip-meta {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.4);
}

.clp-clean-row {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.clp-clean-field {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.62);
}

.clp-clean-check {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.6);
  padding-bottom: var(--hf-s-sm);
}

.clp-hint {
  margin: var(--hf-s-xs) 0 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.4);
}

/* 第62批：深底既有低α暖白（0.4~0.5 压深卡 3.2~4.25）⇒ 提至 0.68；浅底块在前、零变化 */
html:not([data-bg="light"]) .clp-subtitle,
html:not([data-bg="light"]) .clp-stat-label,
html:not([data-bg="light"]) .clp-block-label,
html:not([data-bg="light"]) .clp-hint { color: rgba(var(--text-primary-rgb), 0.68); }
html:not([data-bg="light"]) .clp-btn-clean { color: var(--accent-text); }
</style>
