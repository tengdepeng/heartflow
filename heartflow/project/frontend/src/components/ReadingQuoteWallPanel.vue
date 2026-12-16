<template>
  <section class="rqw-panel" aria-label="金句墙">
    <div class="hf-panel-head rqw-head">
      <span class="hf-panel-title rqw-title">💬 金句墙</span>
      <span class="hf-panel-sub rqw-sub">摘录的字句，是阅读留下的回声</span>
    </div>

    <div v-if="excerpts.length === 0" class="rqw-empty">
      <p>金句墙还空着。</p>
      <p class="rqw-empty-hint">在书卷中阅读时选中文字，即可把心动的句子摘录上墙。</p>
    </div>

    <div v-else class="rqw-wall">
      <article
        v-for="ex in excerpts"
        :key="ex.id"
        class="rqw-card"
        :data-test="'rqw-card-' + ex.id"
      >
        <p class="rqw-quote">“{{ ex.text }}”</p>
        <p v-if="ex.note" class="rqw-note">{{ ex.note }}</p>
        <div class="rqw-meta">
          <span class="rqw-source">{{ ex.source || '未命名文本' }}</span>
          <span class="rqw-time">{{ formatTime(ex.createdAt) }}</span>
        </div>
        <button class="rqw-del" type="button" :data-test="'rqw-del-' + ex.id" @click="remove(ex.id)">删除</button>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useReading } from '../modules/reading'

const { excerpts, saveExcerpts } = useReading()

function remove(id: string) {
  excerpts.value = excerpts.value.filter(e => e.id !== id)
  saveExcerpts()
}

function formatTime(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
</script>

<style scoped>
.rqw-panel {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  margin-bottom: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: var(--card-bg);
}

.rqw-head {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.rqw-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--text-primary-rgb), 0.85);
  letter-spacing: 1px;
}

.rqw-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 1px;
}

.rqw-empty {
  text-align: center;
  padding: var(--hf-s-5xl) var(--hf-s-xl);
  color: var(--text-secondary);
}

.rqw-empty p {
  margin: 0 0 var(--hf-s-xs);
  font-size: var(--hf-f-base);
}

.rqw-empty-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.18);
}

.rqw-wall {
  column-count: 2;
  column-gap: var(--hf-s-md);
}

.rqw-card {
  display: inline-block;
  width: 100%;
  break-inside: avoid;
  margin-bottom: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: rgba(var(--bg-card-rgb), 0.5);
  border-left: 3px solid rgba(var(--accent-rgb), 0.3);
  transition: background var(--hf-motion-md), transform var(--hf-motion-sm);
}

.rqw-card:hover {
  background: var(--bg-card);
  transform: translateY(-2px);
}

.rqw-quote {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-base);
  line-height: 1.6;
  color: var(--text-bright);
  font-style: italic;
}

.rqw-note {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  line-height: 1.5;
  color: var(--accent-text);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.06);
}

.rqw-meta {
  display: flex;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.25);
}

.rqw-source {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rqw-del {
  margin-top: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: none;
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: rgba(224, 112, 80, 0.4);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.rqw-del:hover {
  color: rgba(224, 112, 80, 0.7);
  background: rgba(224, 112, 80, 0.06);
}

@media (min-width: 640px) {
  .rqw-wall {
    column-count: 3;
  }
}

@media (min-width: 900px) {
  .rqw-wall {
    column-count: 4;
  }
}

@media (max-width: 480px) {
  .rqw-panel {
    padding: var(--hf-s-md) var(--hf-s-md);
  }

  .rqw-quote {
    font-size: var(--hf-f-sm);
  }
}
</style>
