<template>
  <div class="snippet-insert" :class="{ 'snippet-insert--compact': compact }">
    <button
      type="button"
      class="snippet-insert__trigger hf-press"
      data-test="snippet-insert-trigger"
      :disabled="options.length === 0"
      :title="options.length === 0 ? '暂无常用片段' : '从常用片段插入'"
      @click="toggle"
    >
      📎 插入常用片段<span v-if="!compact">（{{ options.length }}）</span>
    </button>

    <div v-if="open" class="snippet-insert__menu" data-test="snippet-insert-menu">
      <button
        v-for="s in options"
        :key="s.id"
        type="button"
        class="snippet-insert__item hf-press"
        :data-test="`snippet-insert-item-${s.id}`"
        :title="s.content"
        @click="pick(s)"
      >
        <span class="snippet-insert__title">{{ s.title }}</span>
        <span class="snippet-insert__preview">{{ preview(s.content) }}</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useClipboard } from '../modules/output/clipboard'
import type { Snippet } from '../modules/output/clipboard'

const props = withDefaults(defineProps<{ compact?: boolean; limit?: number }>(), {
  compact: false,
  limit: 8,
})

const emit = defineEmits<{ (e: 'insert', content: string): void }>()

const clip = useClipboard()
const open = ref<boolean>(false)

/** 常用片段：useClipboard().snippets 已按 usageCount 降序，取前 N 条 */
const options = computed<Snippet[]>(() => {
  const limit = Number.isFinite(props.limit) ? Math.max(0, props.limit!) : 8
  return clip.snippets.value.slice(0, limit)
})

function toggle(): void {
  open.value = !open.value
}

function preview(content: string): string {
  const flat = content.replace(/\s+/g, ' ').trim()
  return flat.length > 24 ? `${flat.slice(0, 24)}…` : flat
}

function pick(s: Snippet): void {
  // 零数据层变更：直接读片段文本并 emit；「复制回剪贴板」原行为不受影响。
  emit('insert', s.content)
  open.value = false
}
</script>

<style scoped>
.snippet-insert {
  position: relative;
  display: inline-block;
}

.snippet-insert__trigger {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--hf-border);
  background: var(--hf-overlay-white-2);
  color: var(--hf-text-muted, #6b5d49);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: color var(--hf-motion-md) var(--hf-ease-base),
              border-color var(--hf-motion-md) var(--hf-ease-base);
}

.snippet-insert__trigger:hover:not(:disabled) {
  color: var(--hf-text, #5a4a36);
  border-color: var(--hf-c-gold, var(--hf-border));
}

.snippet-insert__trigger:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.snippet-insert__menu {
  position: absolute;
  inset-inline-start: 0;
  top: 100%;
  margin-top: var(--hf-s-xxs);
  min-width: var(--hf-s-6xl);
  max-width: var(--hf-s-6xl);
  padding: var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--hf-border);
  background: rgba(255, 252, 245, 0.96);
  backdrop-filter: blur(var(--hf-s-sm));
  -webkit-backdrop-filter: blur(var(--hf-s-sm));
  box-shadow: var(--hf-shadow-lg, 0 8px 24px rgba(0, 0, 0, 0.18));
}

.snippet-insert__item {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  width: 100%;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 0;
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--hf-text, #5a4a36);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}

.snippet-insert__item:hover {
  background: var(--hf-overlay-white-3);
}

.snippet-insert__title {
  font-weight: var(--hf-fw-semibold);
}

.snippet-insert__preview {
  opacity: 0.65;
  font-size: var(--hf-f-micro);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
