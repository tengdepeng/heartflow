<template>
  <Teleport to="body">
    <div v-if="open" class="pd-slideshow" data-test="pd-slideshow">
      <div class="pd-slideshow-stage">
        <img v-if="current" :src="current.image" :alt="current.caption || '照片'" class="pd-slideshow-img" />
        <p v-else class="pd-slideshow-empty">没有可放映的照片。</p>
      </div>

      <div class="pd-slideshow-meta">
        <span v-if="current" class="pd-slideshow-date">{{ current.date }}</span>
        <span v-if="current && current.caption" class="pd-slideshow-caption">{{ current.caption }}</span>
        <span class="pd-slideshow-count" data-test="pd-slideshow-count">{{ idx + 1 }} / {{ slides.length }}</span>
      </div>

      <div class="pd-slideshow-progress" data-test="pd-slideshow-progress">
        <div class="pd-slideshow-progress-fill" :style="{ width: progressPct + '%' }" />
      </div>

      <div class="pd-slideshow-bar">
        <button class="pd-btn pd-mini" data-test="pd-slideshow-prev" @click="prev">‹ 上一张</button>
        <button class="pd-btn pd-mini" data-test="pd-slideshow-toggle" @click="toggle">
          {{ playing ? '⏸ 暂停' : '▶ 播放' }}
        </button>
        <button class="pd-btn pd-mini" data-test="pd-slideshow-next" @click="next">下一张 ›</button>
        <select v-model.number="intervalSec" class="pd-input pd-caption" data-test="pd-slideshow-interval">
          <option :value="2">2 秒</option>
          <option :value="5">5 秒</option>
          <option :value="10">10 秒</option>
          <option :value="20">20 秒</option>
        </select>
        <button class="pd-btn pd-mini pd-danger" data-test="pd-slideshow-close" @click="close">✕ 关闭</button>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, computed, watch, onUnmounted, onBeforeUnmount } from 'vue'
import type { IPhotoSlide } from '../modules/anchor/photo-diary-analytics'

const props = defineProps<{
  open: boolean
  slides: IPhotoSlide[]
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const idx = ref(0)
const playing = ref(true)
const intervalSec = ref(5)
/** 当前这一张已播放的毫秒数（用于进度条） */
const elapsed = ref(0)

const current = computed<IPhotoSlide | null>(() => props.slides[idx.value] ?? null)
const progressPct = computed(() => {
  if (!props.slides.length) return 0
  const total = Math.max(1, intervalSec.value) * 1000
  return Math.min(100, Math.round((elapsed.value / total) * 100))
})

let timer: ReturnType<typeof setInterval> | null = null

function clearTimer() {
  if (timer !== null) {
    clearInterval(timer)
    timer = null
  }
}

function arm() {
  clearTimer()
  if (!playing.value || !props.open || props.slides.length < 2) return
  timer = setInterval(tick, 100)
}

function tick() {
  if (!playing.value) return
  elapsed.value += 100
  if (elapsed.value >= Math.max(1, intervalSec.value) * 1000) {
    elapsed.value = 0
    idx.value = (idx.value + 1) % Math.max(1, props.slides.length)
  }
}

function next() {
  elapsed.value = 0
  if (!props.slides.length) return
  idx.value = (idx.value + 1) % props.slides.length
}

function prev() {
  elapsed.value = 0
  if (!props.slides.length) return
  idx.value = (idx.value - 1 + props.slides.length) % props.slides.length
}

function toggle() {
  playing.value = !playing.value
  if (playing.value) arm()
  else clearTimer()
}

function close() {
  emit('close')
}

function onKey(e: KeyboardEvent) {
  if (!props.open) return
  if (e.key === 'Escape') close()
  else if (e.key === 'ArrowRight') next()
  else if (e.key === 'ArrowLeft') prev()
  else if (e.key === ' ') {
    e.preventDefault()
    toggle()
  }
}

// ---- 生命周期与响应式清理（零泄漏）----
watch(
  () => props.open,
  (v) => {
    if (v) {
      idx.value = 0
      elapsed.value = 0
      playing.value = true
      arm()
      window.addEventListener('keydown', onKey)
    } else {
      clearTimer()
      window.removeEventListener('keydown', onKey)
    }
  },
  { immediate: true },
)
// 播放列表变化（切换视图 / 筛选）时重置进度，避免越界
watch(
  () => props.slides,
  () => {
    if (idx.value >= props.slides.length) idx.value = 0
    elapsed.value = 0
    arm()
  },
)
watch(intervalSec, () => {
  elapsed.value = 0
  arm()
})

onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
onUnmounted(() => {
  clearTimer()
  window.removeEventListener('keydown', onKey)
})
</script>

<style scoped>
.pd-slideshow {
  position: fixed;
  inset: 0;
  z-index: var(--hf-z-overlay);
  display: flex;
  flex-direction: column;
  background: rgba(8, 7, 6, 0.94);
  padding: var(--hf-s-lg);
  gap: var(--hf-s-md);
}
.pd-slideshow-stage {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 0;
}
.pd-slideshow-img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  border-radius: var(--hf-r-md);
}
.pd-slideshow-empty {
  color: var(--hf-f-muted, #9a958e);
  font-size: var(--hf-f-lg);
}
.pd-slideshow-meta {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-md);
  font-size: var(--hf-f-sm);
  color: var(--hf-f-muted, #9a958e);
}
.pd-slideshow-caption {
  flex: 1;
  color: var(--hf-f-primary, var(--text-primary));
  font-size: var(--hf-f-base);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pd-slideshow-progress {
  height: var(--hf-s-xxs);
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-white-8);
  overflow: hidden;
}
.pd-slideshow-progress-fill {
  height: 100%;
  background: var(--hf-primary, #c8b8a0);
  transition: width var(--hf-motion-xs) var(--hf-ease-linear);
}
.pd-slideshow-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hf-s-sm);
}
.pd-slideshow-bar .pd-input {
  width: auto;
}
</style>
