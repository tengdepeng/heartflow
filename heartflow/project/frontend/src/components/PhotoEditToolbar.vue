<template>
  <div class="pd-edit-mask" @click.stop.self="$emit('close')">
    <div class="pd-edit-card" role="dialog" aria-label="编辑照片">
      <div class="pd-edit-head">
        <span class="pd-edit-title">✎ 编辑照片</span>
        <button class="pd-edit-x" data-test="pd-edit-close" @click="$emit('close')" aria-label="关闭照片编辑">×</button>
      </div>

      <!-- 实时预览：用 CSS transform / filter 模拟旋转·翻转·滤镜，无需 canvas -->
      <div class="pd-edit-preview">
        <img
          class="pd-edit-img"
          :src="image"
          alt="编辑预览"
          :style="previewStyle"
        />
      </div>

      <div class="pd-edit-row">
        <button class="pd-btn" data-test="pd-edit-rotate" @click="rotate">↻ 旋转 90°</button>
        <button class="pd-btn" data-test="pd-edit-flip" @click="flip">↔ 水平翻转</button>
      </div>

      <div class="pd-edit-filters">
        <button
          v-for="(label, id) in filters"
          :key="id"
          class="pd-edit-filter"
          :class="{ active: local.filter === id }"
          :data-test="`pd-edit-filter-${id}`"
          @click="applyFilter(id)"
        >{{ label }}</button>
      </div>

      <div class="pd-edit-row">
        <button class="pd-btn pd-ghost" data-test="pd-edit-reset" @click="reset">重置</button>
        <button class="pd-btn pd-btn-primary" data-test="pd-edit-done" @click="$emit('close')">完成</button>
      </div>

      <p class="pd-edit-note">🔒 所有处理都在本机完成，照片不离开设备。</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import type { IPhotoImageEdit } from '../modules/anchor/photo-diary'
import { normalizeEdit, filterToCssFilter } from '../modules/anchor/photo-edit'
import type { TPhotoEditOp } from '../modules/anchor/photo-diary'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'

const props = defineProps<{
  date: string
  index: number
  image: string
  thumb: string
  edit: IPhotoImageEdit
}>()

const emit = defineEmits<{
  (e: 'edit', payload: { date: string; index: number; op: TPhotoEditOp; filter?: string }): void
  (e: 'close'): void
}>()

// 本组件由父级 v-if 条件渲染 ⇒ 挂载即打开；Esc 关掉工具条（比它更下层的
// 查看器在栈里更靠前，故一次 Esc 只关最上层的工具条）
useEscapeDismiss(() => true, () => emit('close'))

// 本地预览态：面板是持久化唯一真源（点一下 → emit → 面板 store 更新 →  prop 回传）；
// 这里本地乐观更新是为了「连点旋转」时预览不卡帧，watch 负责与 prop 最终对齐。
const local = reactive<IPhotoImageEdit>({ ...normalizeEdit(props.edit) })
watch(
  () => props.edit,
  v => {
    const n = normalizeEdit(v)
    local.rotateTurns = n.rotateTurns
    local.flipped = n.flipped
    local.filter = n.filter
  },
  { deep: true },
)

const filters: Record<string, string> = {
  none: '原色',
  mono: '黑白',
  warm: '暖调',
  cool: '冷调',
  bright: '提亮',
}

const previewStyle = computed(() => ({
  transform: `rotate(${local.rotateTurns * 90}deg) scaleX(${local.flipped ? -1 : 1})`,
  filter: filterToCssFilter(local.filter),
}))

function rotate() {
  local.rotateTurns = (local.rotateTurns + 1) % 4
  emit('edit', { date: props.date, index: props.index, op: 'rotate' })
}
function flip() {
  local.flipped = !local.flipped
  emit('edit', { date: props.date, index: props.index, op: 'flip' })
}
function applyFilter(id: string) {
  local.filter = id
  emit('edit', { date: props.date, index: props.index, op: 'filter', filter: id })
}
function reset() {
  local.rotateTurns = 0
  local.flipped = false
  local.filter = 'none'
  emit('edit', { date: props.date, index: props.index, op: 'reset' })
}
</script>

<style scoped>
.pd-edit-mask {
  position: fixed;
  inset: 0;
  z-index: calc(var(--hf-z-overlay) + 1100);
  background: rgba(8, 10, 14, 0.78);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--hf-s-2xl);
}
.pd-edit-card {
  background: rgba(20, 26, 38, 0.96);
  border: 1px solid rgba(140, 160, 190, 0.22);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
  width: min(420px, 92vw);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}
.pd-edit-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-md);
}
.pd-edit-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: #dce4f0;
}
.pd-edit-x {
  border: none;
  background: transparent;
  color: #8a97ad;
  font-size: var(--hf-f-xl);
  cursor: pointer;
  line-height: 1;
}
.pd-edit-preview {
  width: 100%;
  height: 220px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--hf-overlay-black-10);
  border-radius: var(--hf-r-md);
  overflow: hidden;
  margin-bottom: var(--hf-s-md);
}
.pd-edit-img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  transition: transform var(--hf-motion-sm) var(--hf-ease-base);
}
.pd-edit-row {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.pd-edit-filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-md);
}
.pd-edit-filter {
  flex: 1;
  min-width: 56px;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: transparent;
  color: #aab6c9;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.pd-edit-filter.active {
  background: rgba(120, 150, 200, 0.22);
  border-color: rgba(140, 170, 220, 0.5);
  color: #dce4f0;
}
.pd-edit-note {
  font-size: var(--hf-f-xs);
  color: #6d7a90;
  margin: var(--hf-s-sm) 0 0;
  text-align: center;
}
</style>
