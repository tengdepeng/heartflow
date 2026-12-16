<template>
  <section class="vfp" aria-label="访客足迹">
    <div class="hf-panel-head vfp-head">
      <span class="hf-panel-title vfp-title">🐾 访客足迹</span>
      <span class="hf-panel-sub vfp-sub">访客 · 足迹 · 问候</span>
    </div>

    <!-- 访客统计 -->
    <div v-if="stats" class="vfp-stats">
      <div class="vfp-stat">
        <span class="vfp-stat-value">{{ stats.totalVisitors }}</span>
        <span class="vfp-stat-label">访客</span>
      </div>
      <div class="vfp-stat">
        <span class="vfp-stat-value">{{ stats.totalFootprints }}</span>
        <span class="vfp-stat-label">足迹</span>
      </div>
      <div class="vfp-stat">
        <span class="vfp-stat-value">{{ stats.unrepliedCount }}</span>
        <span class="vfp-stat-label">未回复</span>
      </div>
      <div class="vfp-stat">
        <span class="vfp-stat-value">{{ Object.keys(stats.byType).length }}</span>
        <span class="vfp-stat-label">印记类型</span>
      </div>
    </div>

    <!-- 新增访客 -->
    <div class="vfp-add">
      <div class="vfp-add-row">
        <input
          v-model="visitorName"
          class="vfp-input"
          placeholder="访客昵称（如：清风、旅人…）"
          maxlength="12"
        />
      </div>
      <div class="vfp-add-row">
        <button
          v-for="t in FOOTPRINT_TYPES"
          :key="t.key"
          class="vfp-chip"
          :class="{ on: footprintType === t.key }"
          @click="footprintType = t.key"
        >{{ t.label }}</button>
      </div>
      <div class="vfp-add-row">
        <input
          v-model="footprintMessage"
          class="vfp-input"
          placeholder="留下印记内容（可选）"
          maxlength="40"
        />
      </div>
      <button class="hf-btn hf-btn--primary" :disabled="!visitorName.trim()" @click="addVisit">添加访客足迹</button>
    </div>

    <!-- 足迹列表 -->
    <div v-if="list.length" class="vfp-list">
      <div v-for="f in list" :key="f.id" class="vfp-item" :class="{ replied: f.replied }">
        <div class="vfp-item-head">
          <span class="vfp-item-name">{{ f.visitorName }}</span>
          <span class="vfp-tag">{{ TYPE_LABELS[f.footprintType] }}</span>
          <span class="vfp-item-time">{{ shortTime(f.visitedAt) }}</span>
        </div>
        <p v-if="f.message" class="vfp-item-msg">“{{ f.message }}”</p>
        <p v-if="f.targetFlower" class="vfp-item-flower">🌷 驻足于 {{ f.targetFlower }}</p>
        <p v-if="f.reply" class="vfp-item-reply">💬 回：{{ f.reply }}</p>
        <div v-else class="vfp-reply">
          <input
            v-model="replyInputs[f.id]"
            class="vfp-input"
            :placeholder="`给 ${f.visitorName} 回一句…`"
            maxlength="30"
          />
          <button
            class="hf-btn"
            :disabled="!hasReply(f.id)"
            @click="reply(f.id)"
          >回复</button>
        </div>
      </div>
    </div>
    <p v-else class="vfp-empty">暂无访客足迹。</p>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useVisitorFootprints } from '../modules/emotion/flower-season'
import type { VisitorFootprint } from '../modules/emotion/flower-season'

const {
  footprints,
  addFootprint,
  replyToFootprint,
  getVisitorStats,
} = useVisitorFootprints()

const visitorName = ref('')
const footprintMessage = ref('')
const footprintType = ref<VisitorFootprint['footprintType']>('like')
const replyInputs = reactive<Record<string, string>>({})

const FOOTPRINT_TYPES: { key: VisitorFootprint['footprintType']; label: string }[] = [
  { key: 'like', label: '👍 点赞' },
  { key: 'water', label: '💧 浇水' },
  { key: 'comment', label: '💬 留言' },
  { key: 'gift', label: '🎁 礼物' },
  { key: 'admire', label: '✨ 欣赏' },
]

const TYPE_LABELS: Record<VisitorFootprint['footprintType'], string> = {
  like: '👍 点赞',
  water: '💧 浇水',
  comment: '💬 留言',
  gift: '🎁 礼物',
  admire: '✨ 欣赏',
}

const stats = computed(() => getVisitorStats())
const list = computed<VisitorFootprint[]>(() => [...footprints.value].reverse())

function addVisit() {
  const name = visitorName.value.trim()
  if (!name) return
  addFootprint(
    `visitor-${Date.now()}`,
    name,
    footprintType.value,
    footprintMessage.value.trim() || undefined,
  )
  visitorName.value = ''
  footprintMessage.value = ''
}

function reply(id: string) {
  const text = replyInputs[id]?.trim()
  if (!text) return
  replyToFootprint(id, text)
  delete replyInputs[id]
}

function hasReply(id: string): boolean {
  return !!(replyInputs[id] && replyInputs[id].trim())
}

function shortTime(iso: string): string {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
</script>

<style scoped>
.vfp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-6));
  border-radius: var(--hf-r-md);
  background: var(--bg-panel, #1a1612);
}
.vfp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
}
.vfp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.vfp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.vfp-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}
.vfp-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--border-color, var(--hf-overlay-white-4));
}
.vfp-stat-value {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-bold);
  /* W2 第八批：--warning 浅底不翻转（浅态恒 #f0c040，本组实测 1.02~1.62）
     ⇒ 改暖金 ink 通道（深态 = #f0c040 逐字节值守恒；浅态翻保色相深版 #5a4209） */
  color: rgb(var(--hf-ink-warm-240-192-64-rgb));
}
.vfp-stat-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.vfp-add {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.06);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.16);
}
.vfp-add-row {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.vfp-input {
  flex: 1;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
  outline: none;
}
.vfp-input::placeholder {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.vfp-chip {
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
.vfp-chip.on {
  border-color: var(--warning);
  color: var(--warning);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
}
.vfp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-md);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.vfp-btn:hover:not(:disabled) {
  border-color: var(--warning);
  color: var(--warning);
}
.vfp-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.vfp-btn--primary {
  border-color: var(--warning);
  color: var(--warning);
}
.vfp-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.vfp-item {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-1);
  border: 1px solid var(--border-color, var(--hf-overlay-white-5));
}
.vfp-item.replied {
  opacity: 0.75;
}
.vfp-item-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.vfp-item-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.vfp-tag {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  font-size: var(--hf-f-xs);
  color: var(--warning);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.2);
}
.vfp-item-time {
  margin-left: auto;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.vfp-item-msg,
.vfp-item-flower,
.vfp-item-reply {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.vfp-reply {
  display: flex;
  gap: var(--hf-s-xs);
  align-items: center;
}
.vfp-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
</style>