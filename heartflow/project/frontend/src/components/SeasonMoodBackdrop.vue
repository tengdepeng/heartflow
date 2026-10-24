<template>
  <div class="sm-backdrop" :style="styleVars" aria-hidden="true">
    <svg class="sm-svg" viewBox="0 0 600 1000" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="smGlow" cx="50%" cy="20%" r="62%">
          <stop offset="0%" :stop-color="`rgba(${accentRgb}, 0.18)`" />
          <stop offset="55%" :stop-color="`rgba(${accentRgb}, 0.05)`" />
          <stop offset="100%" :stop-color="`rgba(${accentRgb}, 0)`" />
        </radialGradient>
      </defs>

      <!-- 季节色光晕（极缓呼吸，尊重 reduced-motion） -->
      <rect class="sm-glow" x="0" y="0" width="600" height="1000" fill="url(#smGlow)" />

      <!-- 远山三层（近浓远淡，模拟水墨远岫） -->
      <path class="sm-hill sm-hill--far" d="M0,640 C120,600 200,660 320,620 C440,580 520,640 600,610 L600,1000 L0,1000 Z" />
      <path class="sm-hill sm-hill--mid" d="M0,720 C140,680 240,740 360,700 C470,665 540,720 600,695 L600,1000 L0,1000 Z" />
      <path class="sm-hill sm-hill--near" d="M0,800 C160,770 260,820 380,790 C480,765 540,810 600,795 L600,1000 L0,1000 Z" />

      <!-- 季节母题（剪影，随真实季节切换） -->
      <!-- 春 · 新篁 -->
      <g v-if="motif === 'bamboo'" class="sm-motif">
        <path d="M120,1000 L120,560" />
        <path d="M150,1000 L150,520" />
        <path d="M180,1000 L180,580" />
        <path d="M120,600 q-26,-14 -44,-6 M120,640 q26,-12 46,-2 M150,560 q-28,-16 -48,-8 M150,600 q28,-12 50,-4 M180,620 q-24,-14 -42,-6" />
        <ellipse cx="78" cy="592" rx="14" ry="4" transform="rotate(-22 78 592)" />
        <ellipse cx="200" cy="552" rx="15" ry="4" transform="rotate(18 200 552)" />
        <ellipse cx="232" cy="614" rx="13" ry="4" transform="rotate(-14 232 614)" />
      </g>
      <!-- 夏 · 荷 -->
      <g v-else-if="motif === 'lotus'" class="sm-motif">
        <path d="M0,860 C160,840 240,880 360,852 C470,826 540,866 600,848 L600,1000 L0,1000 Z" />
        <path d="M180,860 q-30,-70 -10,-120 q26,40 10,120 Z" />
        <path d="M300,860 q-26,-86 -6,-150 q28,52 6,150 Z" />
        <ellipse cx="240" cy="770" rx="34" ry="10" transform="rotate(-12 240 770)" />
        <ellipse cx="340" cy="800" rx="30" ry="9" transform="rotate(10 340 800)" />
      </g>
      <!-- 秋 · 枯枝 -->
      <g v-else-if="motif === 'withered'" class="sm-motif">
        <path d="M430,1000 L430,470 M430,560 q40,-30 86,-18 M430,630 q-44,-26 -88,-8 M430,700 q34,-34 80,-30" />
        <path d="M300,1000 L300,640 M300,720 q-36,-22 -70,-10 M300,780 q40,-26 78,-14" />
      </g>
      <!-- 冬 · 寒月 + 疏影 -->
      <g v-else class="sm-motif">
        <circle cx="430" cy="240" r="58" />
        <path d="M150,1000 L150,560 M150,640 q34,-26 72,-16 M150,720 q-34,-20 -66,-6" />
      </g>
    </svg>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { TMotif } from '../modules/almanac/seasonal-mood'

const props = defineProps<{
  /** 主色 RGB 通道，如 "110,156,142" */
  accentRgb: string
  /** 季节母题 */
  motif: TMotif
}>()

const styleVars = computed(() => ({
  '--sm-accent-rgb': props.accentRgb,
}))
</script>

<style scoped>
.sm-backdrop {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}

.sm-svg {
  width: 100%;
  height: 100%;
  display: block;
}

/* 季节色光晕：极缓呼吸，营造「氛围」而非插画（透明度克制） */
.sm-glow {
  animation: sm-glow-breathe 14s var(--hf-ease-in-out) infinite;
  transform-origin: center;
}

/* 远山三层：近浓远淡（CSS 变量上色，表现属性 fill 不解析 var()） */
.sm-hill {
  fill: rgba(var(--sm-accent-rgb), 0.07);
}
.sm-hill--mid {
  fill: rgba(var(--sm-accent-rgb), 0.1);
}
.sm-hill--near {
  fill: rgba(var(--sm-accent-rgb), 0.14);
}

/* 季节母题剪影 */
.sm-motif {
  fill: none;
  stroke: rgba(var(--sm-accent-rgb), 0.16);
  stroke-width: 2.4;
  stroke-linecap: round;
}
.sm-motif ellipse,
.sm-motif circle {
  fill: rgba(var(--sm-accent-rgb), 0.13);
  stroke: none;
}

@keyframes sm-glow-breathe {
  0%,
  100% {
    opacity: 0.78;
  }
  50% {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .sm-glow {
    animation: none;
  }
}
</style>
