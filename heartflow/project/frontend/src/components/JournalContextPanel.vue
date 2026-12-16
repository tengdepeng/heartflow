<template>
  <section class="jcp" aria-label="手札建议">
    <div class="hf-panel-head jcp-head">
      <span class="hf-panel-title jcp-title">📓 今日手札建议</span>
      <span class="hf-panel-sub jcp-sub">数据驱动 · 点一张卡即预填，零输入成本</span>
    </div>

    <!-- 元数据条（Day One 式：紧凑只读、本地生成） -->
    <div v-if="metadataBar.length" class="jcp-meta" data-test="jcp-meta">
      <span
        v-for="c in metadataBar"
        :key="c.key"
        class="jcp-chip"
        :class="`jcp-chip--${c.tone}`"
        :data-test="`jcp-chip-${c.key}`"
      >
        <span class="jcp-chip-icon">{{ c.icon }}</span>
        <span class="jcp-chip-label">{{ c.label }}</span>
        <span class="jcp-chip-value">{{ c.value }}</span>
      </span>
    </div>
    <p v-else class="jcp-meta-empty" data-test="jcp-meta-empty">
      今日暂无运行数据 —— 仍可直接书写。
    </p>

    <!-- 建议卡（Apple Journal 式：点选即预填脚手架） -->
    <div class="jcp-cards" data-test="jcp-cards">
      <button
        v-for="card in suggestions"
        :key="card.id"
        type="button"
        class="jcp-card"
        :class="`jcp-card--${card.priority}`"
        :data-test="`jcp-card-${card.id}`"
        @click="apply(card)"
      >
        <span class="jcp-card-icon">{{ card.icon }}</span>
        <span class="jcp-card-body">
          <span class="jcp-card-title">{{ card.title }}</span>
          <span class="jcp-card-hint">{{ card.hint }}</span>
        </span>
        <span class="jcp-card-cta">记一笔</span>
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onMounted, toRef } from 'vue'
import { useJournalContext } from '../modules/anchor/journal-context'
import type { SuggestionCard } from '../modules/anchor/journal-context'
import type { Anchor } from '../modules/anchor/types'
import type { JournalType } from '../modules/anchor/anchor-journal'

const props = defineProps<{ anchors: Anchor[] }>()

const emit = defineEmits<{
  (e: 'apply', payload: { prefill: string; type: JournalType }): void
}>()

const { metadataBar, suggestions, refresh } = useJournalContext(toRef(props, 'anchors'))

onMounted(() => refresh())

function apply(card: SuggestionCard): void {
  emit('apply', { prefill: card.prefill, type: card.type })
}
</script>

<style scoped>
.jcp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2);
  border-radius: var(--hf-r-md);
  background: linear-gradient(160deg, rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08), rgba(var(--hf-white-rgb), 0.015));
}
.jcp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.jcp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.jcp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

/* 元数据条 */
.jcp-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.jcp-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  border: 1px solid var(--hf-overlay-white-6);
  background: var(--bg-surface);
  color: var(--text-primary);
}
.jcp-chip-icon {
  font-size: var(--hf-icon-micro);
  line-height: 1;
}
.jcp-chip-label {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.jcp-chip-value {
  font-weight: var(--hf-fw-semibold);
}
.jcp-chip--focus { border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.4); }
.jcp-chip--focus .jcp-chip-value { color: var(--warning); }
.jcp-chip--emotion { border-color: rgba(200, 138, 160, 0.4); }
.jcp-chip--emotion .jcp-chip-value { color: #c88aa0; }
.jcp-chip--weather { border-color: rgba(128, 184, 208, 0.4); }
.jcp-chip--weather .jcp-chip-value { color: #80b8d0; }
.jcp-chip--body { border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.4); }
.jcp-chip--body .jcp-chip-value { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.jcp-chip--anchor { border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4); }
.jcp-chip--anchor .jcp-chip-value { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.jcp-chip--memory { border-color: rgba(144, 128, 184, 0.4); }
.jcp-chip--memory .jcp-chip-value { color: #9080b8; }
.jcp-meta-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.45));
}

/* 建议卡 */
.jcp-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: var(--hf-s-sm);
}
.jcp-card {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--border-color, var(--hf-overlay-white-6));
  background: rgba(var(--hf-white-rgb), 0.025);
  color: var(--text-primary);
  text-align: left;
  cursor: pointer;
  transition: transform var(--hf-motion-sm) var(--hf-ease-base), border-color var(--hf-motion-sm) var(--hf-ease-base), background var(--hf-motion-sm) var(--hf-ease-base);
}
.jcp-card:hover {
  transform: translateY(-1px);
  background: var(--hf-overlay-white-3);
}
.jcp-card--high {
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.4);
}
.jcp-card--medium {
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.32);
}
.jcp-card--low {
  border-color: var(--hf-overlay-white-7);
}
.jcp-card-icon {
  font-size: var(--hf-icon-md);
  line-height: 1;
  flex-shrink: 0;
}
.jcp-card-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
  flex: 1;
}
.jcp-card-title {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.jcp-card-hint {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  /* 两行 clamp：手机窄卡（228→131px）单行截断会吞掉提示语义，放两行后仍不撑破卡片。 */
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  white-space: normal;
  overflow: hidden;
}
.jcp-card-cta {
  flex-shrink: 0;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  /* W2 第八批：--warning 浅底不翻转（浅态恒 #f0c040，本组实测 1.02~1.62）
     ⇒ 改暖金 ink 通道（深态 = #f0c040 逐字节值守恒；浅态翻保色相深版 #5a4209） */
  color: rgb(var(--hf-ink-warm-240-192-64-rgb));
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.1);
}
</style>
