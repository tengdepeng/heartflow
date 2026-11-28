<template>
  <div
    class="breathing-layer"
    :style="styleBindings"
  >
    <!-- 核心光晕 -->
    <div class="br-glow" />
    <!-- 氛围光晕层（多层级呼吸） -->
    <div class="br-aura" />
    <!-- 微妙的线框光晕 -->
    <div class="br-ring" />
  </div>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import { useTimer } from '../../resonance/bridges/timer'
import { useRuntimeState } from '../../resonance/bridges/runtime'
import type { TimeOfDay } from './types'

import { useBreathing } from './breathing-core'

const props = withDefaults(defineProps<{
  /** 时段感知色温 0-5，默认 3=白昼，由 App.vue 传入 */
  timeOfDay?: TimeOfDay
}>(), {
  timeOfDay: 3,
})

const timer = useTimer()
const { isSanctuaryActive } = useRuntimeState()

const timeOfDayRef = computed(() => props.timeOfDay)

const br = useBreathing({
  focusMode: computed(() => timer.isFocusing),
  paused: isSanctuaryActive,
  timeOfDay: timeOfDayRef,
})

/** 将 styleVars 对象转为内联样式 */
const styleBindings = computed(() => {
  if (isSanctuaryActive.value) {
    return {
      '--br-glow-opacity': '0',
      '--br-glow-color': 'transparent',
      // 隐藏态虽 opacity=0，周期不能为 0ms：0s+infinite 会让浏览器每帧重启动画空转 CPU。
      // 给正常周期即可（视觉零变化），规避伪频闪与无谓重绘。
      '--br-cycle-ms': '8000ms',
      '--br-glow-calm': '0',
      '--br-glow-peak': '0',
      '--br-scale-calm': '1',
      '--br-scale-peak': '1',
    }
  }

  const v = br.phase.value.styleVars
  const ret: Record<string, string> = {}
  for (const [key, val] of Object.entries(v)) {
    ret[key] = val
  }
  return ret
})

// ---- 专注完成时触发脉冲 ----
watch(() => timer.isCompleted, (done) => {
  if (done) br.pulse()
})

// ---- 暴露引擎实例给父组件（可选：通过 defineExpose） ----
defineExpose({ br })
</script>

<style scoped>
.breathing-layer {
  position: fixed;
  inset: 0;
  z-index: var(--hf-z-raised);
  pointer-events: none;
  overflow: hidden;
  transition:
    --br-glow-opacity 1.2s var(--hf-ease-base),
    --br-glow-color  1.8s var(--hf-ease-base);
  /* 降级：不认得 @property 的浏览器直接忽略 transition */
}

/* ---- 核心光晕：中心径向呼吸（多段柔和衰减，避免硬截断边缘） ---- */
.br-glow {
  position: absolute;
  inset: 0;
  background: radial-gradient(
    circle at 50% 48%,
    var(--br-glow-color, transparent) 0%,
    color-mix(in srgb, var(--br-glow-color, transparent) 55%, transparent) 32%,
    color-mix(in srgb, var(--br-glow-color, transparent) 20%, transparent) 55%,
    transparent 78%
  );
  opacity: var(--br-glow-opacity, 0.15);
  animation: breathe-glow var(--br-cycle-ms, 8000ms) var(--hf-ease-sine) infinite;
  will-change: transform, opacity;
}

/* ---- 氛围光晕：更大半径、更低透明度、反相位 ---- */
.br-aura {
  position: absolute;
  inset: -20%;
  background: radial-gradient(
    circle at 50% 52%,
    color-mix(in srgb, var(--br-glow-color) 70%, transparent) 0%,
    color-mix(in srgb, var(--br-glow-color) 30%, transparent) 40%,
    transparent 62%
  );
  opacity: calc(var(--br-glow-opacity, 0.15) * 0.6);
  animation: breathe-aura calc(var(--br-cycle-ms, 8000ms) * 1.3) var(--hf-ease-sine) infinite;
  will-change: transform, opacity;
}

/* ---- 呼吸光环：静态 blur 烘焙成柔光晕（一次光栅化），与核心光晕错峰呼吸 ---- */
.br-ring {
  position: absolute;
  inset: 15%;
  border-radius: 50%;
  border: 1px solid var(--br-glow-color);
  filter: blur(8px);
  opacity: calc(var(--br-glow-opacity, 0.15) * 0.4);
  animation: breathe-ring calc(var(--br-cycle-ms, 8000ms) * 0.85) var(--hf-ease-sine) infinite;
  animation-delay: calc(var(--br-cycle-ms, 8000ms) * -0.4);
  will-change: transform, opacity;
}

/* ---- 呼吸动画 ---- */
@keyframes breathe-glow {
  0%, 100% {
    transform: scale(var(--br-scale-calm, 0.98));
    opacity: var(--br-glow-calm, 0.10);
  }
  50% {
    transform: scale(var(--br-scale-peak, 1.01));
    opacity: var(--br-glow-peak, 0.20);
  }
}

@keyframes breathe-aura {
  0%, 100% {
    transform: scale(0.96);
    opacity: calc(var(--br-glow-calm, 0.10) * 0.4);
  }
  50% {
    transform: scale(1.03);
    opacity: calc(var(--br-glow-peak, 0.20) * 0.5);
  }
}

@keyframes breathe-ring {
  0%, 100% {
    transform: scale(0.92);
    opacity: calc(var(--br-glow-calm, 0.10) * 0.3);
  }
  50% {
    transform: scale(1.04);
    opacity: calc(var(--br-glow-peak, 0.20) * 0.4);
  }
}
</style>
