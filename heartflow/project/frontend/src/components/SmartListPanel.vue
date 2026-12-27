<template>
  <div class="slp" data-test="smart-lists-panel">
    <label class="slp-toggle">
      <input type="checkbox" data-test="smart-lists-toggle" :checked="enabled" @change="onToggle" />
      智能清单自动分组（默认关）
    </label>
    <p v-if="!enabled" class="slp-hint">默认关闭。开启后按已有字段派生四个视图，不复制任务、不改存储。</p>
    <template v-else>
      <div v-for="list in lists" :key="list.id" class="slp-group" :data-test="`smart-list-${list.id}`">
        <div class="slp-group-head">
          <span class="slp-group-title">{{ list.label }}</span>
          <span class="slp-group-hint">{{ list.hint }}</span>
          <span class="slp-count">{{ list.tasks.length }}</span>
        </div>
        <div v-if="list.tasks.length" class="slp-items">
          <div v-for="t in list.tasks" :key="t.id" class="slp-item" :class="{ done: t.done }">
            <button type="button" class="slp-check" :data-test="`smart-toggle-${list.id}-${t.id}`"
              :title="t.done ? '标记未完成' : '标记完成（写回原任务）'"
              @click="emit('toggle', t.id)">{{ t.done ? '✓' : '○' }}</button>
            <span class="slp-title">{{ t.title }}</span>
            <span class="slp-meta">{{ t.estimatedMinutes }}′</span>
          </div>
        </div>
        <p v-else class="slp-empty">暂无任务</p>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { PlannedTask, TimeBlock } from '../modules/clepsydra'
import {
  buildSmartLists,
  isSmartListsEnabled,
  setSmartListsEnabled,
} from '../modules/clepsydra/smart-lists'

const props = defineProps<{
  tasks: PlannedTask[]
  blocks: TimeBlock[]
  today: string
}>()
const emit = defineEmits<{ toggle: [taskId: string] }>()

const enabled = ref<boolean>(isSmartListsEnabled())
const lists = computed(() => buildSmartLists(props.tasks, props.blocks, props.today))

function onToggle(e: Event): void {
  enabled.value = setSmartListsEnabled((e.target as HTMLInputElement).checked)
}
</script>

<style scoped>
.slp { margin-top: var(--hf-s-md); }
.slp-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 0.82rem; cursor: pointer; }
.slp-toggle input { accent-color: var(--accent, #7dd3c0); }
.slp-hint { margin: 6px 0; font-size: 0.74rem; color: var(--text-secondary, #8b8d9a); }
.slp-group { margin: 8px 0; padding: var(--hf-s-sm); border-radius: var(--hf-r-sm); border: 1px solid rgba(140, 160, 190, 0.18); }
.slp-group-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.slp-group-title { font-size: 0.8rem; font-weight: 600; }
.slp-group-hint { font-size: 0.7rem; color: var(--text-secondary, #8b8d9a); flex: 1; }
.slp-count { font-size: 0.72rem; opacity: 0.7; }
.slp-items { display: flex; flex-direction: column; gap: 4px; margin-top: 6px; }
.slp-item { display: flex; align-items: center; gap: 6px; font-size: 0.76rem; }
.slp-item.done { opacity: 0.5; text-decoration: line-through; }
.slp-check { border: 1px solid rgba(140, 160, 190, 0.35); background: transparent; color: inherit; border-radius: 4px; padding: 1px 6px; cursor: pointer; }
.slp-title { flex: 1; min-width: 0; }
.slp-meta { font-size: 0.7rem; opacity: 0.6; }
.slp-empty { margin: 6px 0 0; font-size: 0.72rem; opacity: 0.5; }
</style>
