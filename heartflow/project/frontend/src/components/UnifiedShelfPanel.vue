<template>
  <div class="usp">
    <div class="usp-tabs" role="tablist" aria-label="书架分区">
      <button
        v-for="s in sections"
        :key="s.key"
        class="usp-tab"
        :class="{ active: active === s.key }"
        :data-test="`shelf-section-${s.key}`"
        :aria-selected="active === s.key"
        @click="active = s.key"
      >{{ s.label }}</button>
    </div>

    <div class="usp-body">
      <BookShelfPanel v-if="active === 'books'" @open-reading="onOpenReading" />
      <ArticleShelfPanel v-else-if="active === 'articles' && isTauriRuntime()" />
      <div v-else-if="active === 'articles'" class="usp-fallback">
        <p class="usp-fallback-title">文章书架需要桌面端本地书库</p>
        <p class="usp-fallback-hint">在 Tauri 桌面端打开阅览殿，即可使用文集、采集与拖拽排序；网页端其余书架不受影响。</p>
      </div>
      <div v-else-if="active === 'knowledge'" class="usp-knowledge">
        <BookshelfMode />
        <button class="usp-go" data-test="shelf-go-knowledge" @click="goKnowledge">去经略阁添书</button>
      </div>
      <LifeBookPanel v-else-if="active === 'life'" />
      <FeatureBookShelf v-else />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import BookShelfPanel from './BookShelfPanel.vue'
import ArticleShelfPanel from './library/ArticleShelfPanel.vue'
import BookshelfMode from './knowledge-tower/BookshelfMode.vue'
import LifeBookPanel from './LifeBookPanel.vue'
import FeatureBookShelf from './FeatureBookShelf.vue'
import { isTauriRuntime } from '../utils/platform'
import './knowledge-tower/knowledge-shared.css'

const emit = defineEmits<{ (e: 'open-reading', id: string): void }>()

const sections = [
  { key: 'features', label: '功能书' },
  { key: 'books', label: '藏书' },
  { key: 'articles', label: '文章书架' },
  { key: 'knowledge', label: '知识塔书架' },
  { key: 'life', label: '生命之书' },
] as const

const active = ref<string>('features')

function onOpenReading(id: string): void {
  emit('open-reading', id)
}

function goKnowledge(): void {
  window.location.hash = '#/knowledge'
}
</script>

<style scoped>
.usp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}

.usp-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xxs);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: var(--card-bg);
}

.usp-tab {
  flex: 1 0 auto;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid transparent;
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-secondary);
  font-family: inherit;
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: background var(--hf-motion-md), color var(--hf-motion-md);
}

.usp-tab:hover {
  color: var(--accent-text);
}

.usp-tab.active {
  border-color: rgba(var(--accent-rgb), 0.25);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
}

.usp-body {
  min-height: 180px;
}

.usp-fallback {
  padding: var(--hf-s-xl);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--card-bg);
}

.usp-fallback-title {
  margin: 0 0 var(--hf-s-xs);
  font-size: var(--hf-f-sm);
  color: var(--accent-text);
}

.usp-fallback-hint {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  line-height: 1.6;
}

.usp-knowledge {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.usp-go {
  align-self: flex-start;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
  font-family: inherit;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
</style>
