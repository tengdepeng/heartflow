<script setup lang="ts">
/**
 * 专注成功 · 水墨庆祝层
 *
 * - 触发：外部 prop active（由 Home 传 timer.isCompleted），组件内部只认 false→true 边沿，
 *   播放一次后自动隐藏；完成态保持 true 不会重复播放。
 * - 素材：生成的宣纸水墨图（普通 / 里程碑），CSS 裁掉右下角水印区。
 * - 护栏：全层 pointer-events:none、透明背景、不刷实底（b180bc1f 事故）；
 *   prefers-reduced-motion 降级为静态一帧；时长走 --hf-motion-* 带单位令牌。
 * - 宪法第二条：总开关由 useFocusCelebrationSettings 控制，关闭时零 DOM。
 */
import { computed, onUnmounted, ref, watch } from 'vue'
import { useFocusCelebrationSettings } from '../modules/focus/use-focus-celebration'

const props = withDefaults(defineProps<{
  active: boolean
  milestone?: boolean
}>(), {
  milestone: false,
})

const settings = useFocusCelebrationSettings()

/** 内部一次性播放状态：只在 active 的 false→true 边沿置位 */
const showing = ref(false)
let hideTimer: ReturnType<typeof setTimeout> | undefined

/** 总开关关闭 → 零渲染；强度决定播放时长 */
const visible = computed(() => settings.enabled.value && showing.value)
const intensityClass = computed(() => `celeb-${settings.intensity.value}`)
const durationMs = computed(() => ({
  calm: 1400, normal: 1800, vivid: 2400,
}[settings.intensity.value]))
const imageSrc = computed(() => props.milestone
  ? '/icons/focus-celebration-milestone.png'
  : '/icons/focus-celebration.png')

watch(() => props.active, (now, was) => {
  if (now && !was) {
    showing.value = true
    if (hideTimer) clearTimeout(hideTimer)
    hideTimer = setTimeout(() => { showing.value = false }, durationMs.value + 120)
  }
})

onUnmounted(() => {
  if (hideTimer) clearTimeout(hideTimer)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="visible"
      class="focus-celebration"
      :class="intensityClass"
      role="status"
      aria-live="polite"
      aria-label="专注圆满"
    >
      <!-- 宣纸水墨图：CSS 裁掉右下角水印，居中缩放 -->
      <div class="celeb-art" :style="{ backgroundImage: `url(${imageSrc})` }" aria-hidden="true" />
      <!-- 无障碍文本（视觉隐藏，屏幕阅读器可读） -->
      <span class="celeb-sr">专注圆满</span>
    </div>
  </Teleport>
</template>

<style scoped>
.focus-celebration {
  position: fixed;
  inset: 0;
  z-index: 9999;
  pointer-events: none;
  background: transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.celeb-art {
  width: min(92vw, 960px);
  aspect-ratio: 3 / 2;
  /* 素材已在源头裁掉右下「AI生成」水印（保留完整印章），此处完整显示不做二次裁切 */
  background-position: center;
  background-repeat: no-repeat;
  background-size: contain;
  opacity: 0;
  transform: scale(var(--celeb-scale-end, 1.06));
  animation: celeb-ink-in var(--celeb-duration, 1800ms) var(--hf-ease-base) forwards;
}

/* 强度档：只调动画时长与缩放幅度，不改图 */
.celeb-calm { --celeb-duration: 1400ms; --celeb-scale-end: 1.02; }
.celeb-normal { --celeb-duration: 1800ms; --celeb-scale-end: 1.06; }
.celeb-vivid { --celeb-duration: 2400ms; --celeb-scale-end: 1.12; }

@keyframes celeb-ink-in {
  0% { opacity: 0; transform: scale(0.94); }
  22% { opacity: 0.92; }
  62% { opacity: 0.92; }
  100% { opacity: 0; transform: scale(var(--celeb-scale-end, 1.06)); }
}

.celeb-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
}

@media (prefers-reduced-motion: reduce) {
  .celeb-art {
    animation: none;
    opacity: 0.86;
    transform: none;
  }
}
</style>
