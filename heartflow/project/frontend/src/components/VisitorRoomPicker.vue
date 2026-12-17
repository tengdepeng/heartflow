<template>
  <div class="vrp" data-test="visitor-room-picker">
    <button
      type="button"
      class="vrp-toggle"
      data-test="vrp-toggle"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      <span class="vrp-label">🚪 开放房间</span>
      <span class="vrp-summary" data-test="vrp-summary">{{ summaryText }}</span>
      <span class="vrp-chevron" :class="{ open: expanded }" aria-hidden="true">⌄</span>
    </button>
    <div v-if="expanded" class="vrp-panel" data-test="vrp-panel">
      <div class="vrp-quick">
        <button type="button" class="vrp-mini" data-test="vrp-default" @click="pickDefault">仅默认两房</button>
        <button type="button" class="vrp-mini" data-test="vrp-all" @click="pickAll">全选</button>
        <button type="button" class="vrp-mini" data-test="vrp-none" @click="pickNone">清空</button>
        <span class="vrp-hint-text">客人仅能进入勾选的房间</span>
      </div>
      <div class="vrp-grid">
        <label
          v-for="r in rooms"
          :key="r.id"
          class="vrp-item"
          :class="{ on: modelValue.includes(r.id) }"
        >
          <input
            type="checkbox"
            :checked="modelValue.includes(r.id)"
            :aria-label="`允许访客进入${r.name}`"
            @change="toggle(r.id)"
          />
          <RoomGlyph class="vrp-item-icon" aria-hidden="true" :room-id="r.id" :fallback="r.icon" />
          <span class="vrp-item-name">{{ r.name }}</span>
        </label>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { getAllRooms } from '../engine/room-graph'
import RoomGlyph from './RoomGlyph.vue'

const props = defineProps<{
  modelValue: string[]
}>()
const emit = defineEmits<{
  'update:modelValue': [value: string[]]
}>()

/** 默认收起——不改现有视觉与行为，用户主动点开才交互 */
const expanded = ref(false)
const rooms = computed(() => getAllRooms())

const DEFAULT_ROOMS = ['garden', 'home-space']

const summaryText = computed(() => {
  const n = props.modelValue.length
  if (!n) return '未开放任何房间'
  if (n === rooms.value.length) return '全部房间'
  if (n <= 3) return props.modelValue.map(id => rooms.value.find(r => r.id === id)?.name ?? id).join('、')
  return `已选 ${n} 间`
})

function toggle(id: string): void {
  const set = new Set(props.modelValue)
  if (set.has(id)) set.delete(id)
  else set.add(id)
  emit('update:modelValue', [...set])
}
function pickDefault(): void {
  emit('update:modelValue', [...DEFAULT_ROOMS])
}
function pickAll(): void {
  emit('update:modelValue', rooms.value.map(r => r.id))
}
function pickNone(): void {
  emit('update:modelValue', [])
}
</script>

<style scoped>
.vrp { position: relative; z-index: var(--hf-z-raised); margin-bottom: var(--hf-s-md); }
.vrp-toggle {
  display: flex; align-items: center; gap: var(--hf-s-sm); width: 100%;
  padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04);
  color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-size: var(--hf-f-xs);
  font-family: inherit; cursor: pointer; text-align: left;
}
.vrp-toggle:hover { border-color: rgba(var(--accent-rgb), 0.5); }
.vrp-label { color: var(--accent-text, var(--accent)); white-space: nowrap; }
.vrp-summary { color: var(--text-mid, rgba(232, 221, 208, 0.65)); flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vrp-chevron { color: var(--text-mid, rgba(232, 221, 208, 0.65)); transition: transform var(--hf-motion-md); }
.vrp-chevron.open { transform: rotate(180deg); }
.vrp-panel { margin-top: var(--hf-s-sm); padding: var(--hf-s-md); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.2); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.025); }
.vrp-quick { display: flex; align-items: center; gap: var(--hf-s-xs); flex-wrap: wrap; margin-bottom: var(--hf-s-md); }
.vrp-mini { padding: 2px 8px; border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.12); background: transparent; color: var(--text-mid, rgba(232, 221, 208, 0.65)); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; }
.vrp-mini:hover { border-color: rgba(var(--accent-rgb), 0.85); color: var(--accent-text, var(--accent)); }
.vrp-hint-text { margin-left: auto; color: var(--text-low, rgba(232, 221, 208, 0.4)); font-size: var(--hf-f-xs); }
.vrp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 6px; max-height: 240px; overflow-y: auto; }
.vrp-item { display: flex; align-items: center; gap: 5px; padding: 5px 7px; border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02); cursor: pointer; font-size: var(--hf-f-xs); color: var(--text-mid, rgba(232, 221, 208, 0.65)); min-width: 0; }
.vrp-item:hover { border-color: rgba(var(--accent-rgb), 0.4); }
.vrp-item.on { border-color: rgba(var(--accent-rgb), 0.6); background: rgba(var(--accent-rgb), 0.1); color: var(--accent-text, var(--accent)); }
.vrp-item input { accent-color: var(--accent); margin: 0; flex: none; }
.vrp-item-icon { flex: none; }
.vrp-item-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
:focus-visible { outline: 2px solid var(--accent, #d4a574); outline-offset: 2px; }
</style>
