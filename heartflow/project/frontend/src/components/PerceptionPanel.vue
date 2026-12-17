<template>
  <section class="pp" aria-label="文本速识">
    <div class="hf-panel-head pp-head">
      <span class="hf-panel-title pp-title">🔍 文本速识</span>
      <span class="hf-panel-sub pp-sub">剪贴板历史 · 实体速识 · 快捷卡片</span>
    </div>

    <!-- 操作栏 -->
    <div class="pp-actions">
      <button type="button" class="hf-btn" :class="{ on: listening }" @click="toggleListening">
        {{ listening ? '⏸ 停止监听' : '▶ 监听剪贴板' }}
      </button>
      <button type="button" class="hf-btn" @click="capture">📋 读取剪贴板</button>
      <button type="button" class="hf-btn hf-btn--danger" :disabled="!clips.length" @click="clearAll">
        清空
      </button>
    </div>

    <!-- 手动录入 -->
    <div class="pp-block">
      <div class="pp-input-row">
        <input v-model="draft" class="pp-input" placeholder="粘贴或输入一段文本，识别其中的链接 / 邮箱 / 电话…" @keyup.enter="addManual" />
        <button type="button" class="hf-btn" :disabled="!draft.trim()" @click="addManual">识别</button>
      </div>
      <p v-if="lastCaptured" class="pp-last">最近捕获：{{ lastCaptured.text.slice(0, 60) }}{{ lastCaptured.text.length > 60 ? '…' : '' }}</p>
    </div>

    <!-- 剪贴板历史 -->
    <div class="pp-block">
      <span class="pp-block-label">剪贴板历史 · {{ clips.length }} 条</span>
      <div v-if="clips.length" class="pp-list">
        <div v-for="c in clips" :key="c.id" class="pp-item">
          <div class="pp-item-head">
            <span class="pp-item-time">{{ fmtTime(c.capturedAt) }}</span>
            <span class="pp-item-len">{{ c.length }} 字</span>
            <button type="button" class="pp-item-del" @click="remove(c.id)" aria-label="删除这条感知记录"><UiIcon name="close" /></button>
          </div>
          <p class="pp-item-text">{{ c.text }}</p>
          <div v-if="c.entityTypes.length" class="pp-item-tags">
            <span v-for="t in c.entityTypes" :key="t" class="pp-tag">
              {{ ENTITY_TYPE_META[t].icon }} {{ ENTITY_TYPE_META[t].label }}
            </span>
          </div>
          <p v-else class="pp-item-none">未识别到常见实体</p>
        </div>
      </div>
      <p v-else class="pp-empty">暂无剪贴板记录。开启监听后，复制文本会自动收录。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, ref, onUnmounted } from 'vue'
import {
  useTextSense,
  ENTITY_TYPE_META,
} from '../modules/text-sense'

const sense = useTextSense()

const clips = computed(() => sense.clips.value)
const listening = computed(() => sense.listening.value)
const lastCaptured = computed(() => sense.lastCaptured.value)

const draft = ref('')

function toggleListening() {
  if (listening.value) sense.stopListening()
  else sense.startListening()
}

async function capture() {
  await sense.captureFromNavigator()
}

function addManual() {
  const text = draft.value.trim()
  if (!text) return
  try {
    sense.addClip(text)
    draft.value = ''
  } catch {
    /* 空文本已拦截 */
  }
}

function remove(id: string) {
  sense.removeClip(id)
}

function clearAll() {
  sense.clearClips()
}

function fmtTime(iso: string): string {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

onUnmounted(() => {
  sense.stopListening()
})
</script>

<style scoped>
.pp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}
.pp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.pp-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-bold);
}
.pp-sub {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}
.pp-actions {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.pp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.35);
  background: transparent;
  color: inherit;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.pp-btn.on {
  background: rgba(var(--accent-rgb), 0.18);
  border-color: var(--accent);
}
.pp-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.pp-btn--danger {
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.5);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}
.pp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.05);
}
.pp-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  opacity: 0.7;
}
.pp-input-row {
  display: flex;
  gap: var(--hf-s-sm);
}
.pp-input {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: transparent;
  color: inherit;
  font-size: var(--hf-f-xs);
}
.pp-last {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
  margin: 0;
}
.pp-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.pp-item {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
}
.pp-item-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.pp-item-time {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}
.pp-item-len {
  font-size: var(--hf-f-xs);
  opacity: 0.5;
}
.pp-item-del {
  margin-left: auto;
  border: none;
  background: transparent;
  color: inherit;
  opacity: 0.5;
  cursor: pointer;
  font-size: var(--hf-f-xs);
}
.pp-item-text {
  font-size: var(--hf-f-xs);
  margin: 0;
  word-break: break-all;
  line-height: 1.5;
}
.pp-item-tags {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.pp-tag {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb), 0.12);
}
.pp-item-none {
  font-size: var(--hf-f-xs);
  opacity: 0.5;
  margin: 0;
}
.pp-empty {
  font-size: var(--hf-f-xs);
  opacity: 0.55;
  margin: 0;
}
</style>
