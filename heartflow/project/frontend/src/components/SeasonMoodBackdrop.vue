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

      <!-- 季节母题（剪影，随真实季节切换；轻量加法细化意境，不改既有路径结构） -->
      <!-- 春 · 新篁（加竹节与叶簇） -->
      <g v-if="motif === 'bamboo'" class="sm-motif">
        <path d="M120,1000 L120,560" />
        <path d="M150,1000 L150,520" />
        <path d="M180,1000 L180,580" />
        <path d="M120,600 q-26,-14 -44,-6 M120,640 q26,-12 46,-2 M150,560 q-28,-16 -48,-8 M150,600 q28,-12 50,-4 M180,620 q-24,-14 -42,-6" />
        <!-- 竹节 -->
        <path d="M113,640 L127,640 M143,612 L157,612 M173,652 L187,652" />
        <!-- 竹叶簇 -->
        <ellipse cx="78" cy="592" rx="14" ry="4" transform="rotate(-22 78 592)" />
        <ellipse cx="200" cy="552" rx="15" ry="4" transform="rotate(18 200 552)" />
        <ellipse cx="232" cy="614" rx="13" ry="4" transform="rotate(-14 232 614)" />
        <ellipse cx="64" cy="636" rx="12" ry="3.4" transform="rotate(-30 64 636)" />
        <ellipse cx="246" cy="582" rx="12" ry="3.4" transform="rotate(22 246 582)" />
      </g>
      <!-- 夏 · 荷（加花苞与莲蓬） -->
      <g v-else-if="motif === 'lotus'" class="sm-motif">
        <path d="M0,860 C160,840 240,880 360,852 C470,826 540,866 600,848 L600,1000 L0,1000 Z" />
        <path d="M180,860 q-30,-70 -10,-120 q26,40 10,120 Z" />
        <path d="M300,860 q-26,-86 -6,-150 q28,52 6,150 Z" />
        <ellipse cx="240" cy="770" rx="34" ry="10" transform="rotate(-12 240 770)" />
        <ellipse cx="340" cy="800" rx="30" ry="9" transform="rotate(10 340 800)" />
        <!-- 花苞 + 莲蓬 -->
        <ellipse cx="168" cy="724" rx="9" ry="22" transform="rotate(-6 168 724)" />
        <circle cx="294" cy="708" r="11" />
      </g>
      <!-- 秋 · 枯枝（加飘落叶） -->
      <g v-else-if="motif === 'withered'" class="sm-motif">
        <path d="M430,1000 L430,470 M430,560 q40,-30 86,-18 M430,630 q-44,-26 -88,-8 M430,700 q34,-34 80,-30" />
        <path d="M300,1000 L300,640 M300,720 q-36,-22 -70,-10 M300,780 q40,-26 78,-14" />
        <!-- 飘落叶 -->
        <ellipse cx="520" cy="560" rx="12" ry="4" transform="rotate(28 520 560)" />
        <ellipse cx="250" cy="700" rx="11" ry="4" transform="rotate(-18 250 700)" />
      </g>
      <!-- 冬 · 寒月 + 疏影（加梅枝与月晕） -->
      <g v-else class="sm-motif">
        <!-- 月晕（先画，淡外环） -->
        <circle cx="430" cy="240" r="74" />
        <circle cx="430" cy="240" r="58" />
        <path d="M150,1000 L150,560 M150,640 q34,-26 72,-16 M150,720 q-34,-20 -66,-6" />
        <!-- 梅枝 + 梅花 -->
        <path d="M150,600 q-30,-40 -10,-90 M140,560 q22,-12 42,6" />
        <circle cx="130" cy="510" r="4" />
        <circle cx="176" cy="494" r="4" />
        <circle cx="192" cy="568" r="4" />
      </g>
    </svg>
    <!-- 墨晕意境层：随节气主色缓慢晕染（aria-hidden，不参与文字盒模型） -->
    <div class="sm-ink" aria-hidden="true"></div>
    <!-- 雾岚层：远山之上极淡水平渐变带，营造烟岚纵深 -->
    <div class="sm-mist sm-mist--upper" aria-hidden="true"></div>
    <div class="sm-mist sm-mist--lower" aria-hidden="true"></div>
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

/** 墨晕定位：随母题落在意境主体附近（春篁左下 / 夏荷中下 / 秋枯右中 / 冬月右上） */
const INK_POS: Record<TMotif, { x: string; y: string }> = {
  bamboo: { x: '26%', y: '66%' },
  lotus: { x: '52%', y: '82%' },
  withered: { x: '72%', y: '54%' },
  moon: { x: '72%', y: '26%' },
}

const styleVars = computed(() => {
  const pos = INK_POS[props.motif]
  return {
    '--sm-accent-rgb': props.accentRgb,
    '--sm-ink-x': pos.x,
    '--sm-ink-y': pos.y,
  }
})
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

/* 墨晕意境层：随节气主色缓慢晕染扩散（引用全局 sm-ink-bloom 关键帧） */
.sm-ink {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(circle at var(--sm-ink-x, 50%) var(--sm-ink-y, 50%),
    rgba(var(--sm-accent-rgb), var(--ac-trad-ink-bloom, 0.16)) 0%,
    transparent 62%);
  transform-origin: center;
  animation: sm-ink-bloom 18s var(--hf-ease-in-out) infinite;
}
/* 雾岚层：远山之上极淡水平渐变带，模拟水墨远岫烟岚（静态零动画开销） */
.sm-mist {
  position: absolute;
  left: 0;
  right: 0;
  pointer-events: none;
  height: 130px;
}
.sm-mist--upper {
  top: 40%;
  background: linear-gradient(180deg, rgba(var(--sm-accent-rgb), 0.05) 0%, transparent 100%);
}
.sm-mist--lower {
  top: 56%;
  background: linear-gradient(180deg, transparent 0%, rgba(var(--sm-accent-rgb), 0.04) 55%, transparent 100%);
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
