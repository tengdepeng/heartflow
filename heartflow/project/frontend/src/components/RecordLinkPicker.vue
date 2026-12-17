<template>
  <div class="rlp" data-test="rlp-root">
    <div class="rlp-head">
      <span class="rlp-title">🔗 关联到记录</span>
      <button class="rlp-close" type="button" data-test="rlp-close" aria-label="关闭关联选择" @click="emit('close')"><UiIcon name="close" /></button>
    </div>
    <div class="rlp-list" data-test="rlp-list">
      <button
        v-for="opt in options"
        :key="opt.ref.kind + ':' + opt.ref.id"
        class="rlp-item"
        type="button"
        :data-test="'rlp-option-' + opt.ref.kind + '-' + opt.ref.id"
        @click="pick(opt.ref)"
      >
        <span class="rlp-item-icon">{{ opt.icon }}</span>
        <span class="rlp-item-label">{{ opt.label }}</span>
      </button>
    </div>
    <p v-if="!options.length" class="rlp-empty">还没有可关联的手札或笔记。</p>
  </div>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, onMounted } from 'vue'
import { useAnchorJournal } from '../modules/anchor/anchor-journal'
import { useStudy } from '../modules/study'
import { addRecordLink, type IRecordRef } from '../modules/anchor/record-links'

const props = defineProps<{ from: IRecordRef }>()
const emit = defineEmits<{
  (e: 'linked'): void
  (e: 'close'): void
}>()

const journalStore = useAnchorJournal()
const study = useStudy()

onMounted(() => {
  // 打开时刷新一次，保证列出的是当前可见记录（手札 / 笔记均为本地 KV）
  journalStore.load()
  study.load()
})

interface IOption {
  ref: IRecordRef
  label: string
  icon: string
}

function sameRef(a: IRecordRef, b: IRecordRef): boolean {
  return a.kind === b.kind && a.id === b.id
}

const options = computed<IOption[]>(() => {
  const out: IOption[] = []
  for (const j of journalStore.getAll()) {
    const ref: IRecordRef = { kind: 'journal', id: j.id }
    if (sameRef(props.from, ref)) continue
    out.push({ ref, label: j.title || '（无标题手札）', icon: '📖' })
  }
  // 笔记来源是本地 schema.notes（经 useStudy().notes 暴露），非 kvStore 单键；
  // 语丝里 plan / habit 也归到 kind='note'，但它们不是 study 笔记，故只作为 from 不作为候选。
  for (const n of study.notes.value) {
    if (n.deletedAt || n.archived) continue
    const ref: IRecordRef = { kind: 'note', id: n.id }
    if (sameRef(props.from, ref)) continue
    out.push({ ref, label: n.title || n.content.slice(0, 24) || '（无标题笔记）', icon: '📝' })
  }
  return out
})

function pick(target: IRecordRef): void {
  addRecordLink(props.from, target)
  emit('linked')
  emit('close')
}
</script>

<style scoped>
.rlp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--hf-overlay-white-8);
  background: var(--hf-overlay-black-8);
  color: #e4e6ed;
  font-size: var(--hf-f-xs);
}
.rlp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.rlp-title {
  font-weight: var(--hf-fw-semibold);
}
.rlp-close {
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border: 1px solid var(--hf-overlay-white-8);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: rgba(var(--hf-ink-cool-232-230-240-rgb), 0.7);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  min-height: var(--hf-ctrl-mini);
}
.rlp-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  max-height: calc(var(--hf-s-2xl) * 8);
  overflow-y: auto;
}
.rlp-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  color: #e4e6ed;
  font-size: var(--hf-f-xs);
  text-align: left;
  cursor: pointer;
  min-height: var(--hf-ctrl-mini);
}
.rlp-item:hover {
  border-color: rgba(140, 170, 255, 0.6);
  background: var(--hf-overlay-white-4);
}
.rlp-item-icon {
  flex: 0 0 auto;
}
.rlp-item-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rlp-empty {
  margin: 0;
  color: rgba(var(--hf-ink-cool-232-230-240-rgb), 0.5);
}
</style>
