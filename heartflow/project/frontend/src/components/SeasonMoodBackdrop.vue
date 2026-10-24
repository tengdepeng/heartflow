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
        <path class="sm-sway-item" d="M120,1000 L120,560" />
        <path class="sm-sway-item" d="M150,1000 L150,520" />
        <path class="sm-sway-item" d="M180,1000 L180,580" />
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
        <ellipse class="sm-shimmer-item" cx="240" cy="770" rx="34" ry="10" transform="rotate(-12 240 770)" />
        <ellipse class="sm-shimmer-item" cx="340" cy="800" rx="30" ry="9" transform="rotate(10 340 800)" />
        <!-- 花苞 + 莲蓬 -->
        <ellipse cx="168" cy="724" rx="9" ry="22" transform="rotate(-6 168 724)" />
        <circle cx="294" cy="708" r="11" />
      </g>
      <!-- 秋 · 枯枝（加飘落叶） -->
      <g v-else-if="motif === 'withered'" class="sm-motif">
        <path d="M430,1000 L430,470 M430,560 q40,-30 86,-18 M430,630 q-44,-26 -88,-8 M430,700 q34,-34 80,-30" />
        <path d="M300,1000 L300,640 M300,720 q-36,-22 -70,-10 M300,780 q40,-26 78,-14" />
        <!-- 飘落叶（sm-fall-item：随节气意境轻飘旋落） -->
        <ellipse class="sm-fall-item" cx="520" cy="560" rx="12" ry="4" />
        <ellipse class="sm-fall-item" cx="250" cy="700" rx="11" ry="4" />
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

      <!-- 节气细分母题（第七波 · 24 节气差异化点晴剪影，随精确节气流转；aria-hidden） -->
      <g v-if="termMotif" class="sm-term-motif">
        <!-- 立春 · 新柳 -->
        <template v-if="termMotif === 'willow'">
          <path class="sm-sway-item" d="M110,620 q12,46 -6,96 M142,600 q16,48 4,102 M126,664 q-18,10 -36,2" />
          <ellipse cx="86" cy="712" rx="7" ry="2.4" transform="rotate(-26 86 712)" />
          <ellipse cx="150" cy="700" rx="6" ry="2.2" transform="rotate(20 150 700)" />
        </template>
        <!-- 雨水 · 润雨初芽 -->
        <template v-else-if="termMotif === 'spring-rain'">
          <path d="M104,600 l-14,30 M134,612 l-14,30 M164,600 l-14,30" />
          <ellipse cx="140" cy="772" rx="9" ry="3.4" transform="rotate(-8 140 772)" />
        </template>
        <!-- 惊蛰 · 启蛰虫醒 -->
        <template v-else-if="termMotif === 'insect'">
          <path d="M108,724 q22,-12 44,2 M152,724 q-18,14 -38,10" />
          <circle cx="120" cy="720" r="3" />
          <circle cx="150" cy="726" r="3" />
        </template>
        <!-- 春分 · 玄鸟 -->
        <template v-else-if="termMotif === 'swallow'">
          <path d="M138,648 q-30,-18 -54,-2 q26,6 42,20 M182,648 q30,-18 54,-2 q-26,6 -42,20" />
        </template>
        <!-- 清明 · 细雨 -->
        <template v-else-if="termMotif === 'qingming-rain'">
          <path d="M108,604 l-12,26 M138,614 l-12,26 M168,604 l-12,26" />
          <path d="M120,660 q14,30 2,64" />
        </template>
        <!-- 谷雨 · 牡丹 -->
        <template v-else-if="termMotif === 'peony'">
          <circle cx="160" cy="704" r="13" />
          <ellipse cx="160" cy="704" rx="20" ry="7" />
          <ellipse cx="160" cy="704" rx="7" ry="20" />
        </template>
        <!-- 立夏 · 新荷尖 -->
        <template v-else-if="termMotif === 'lotus-tip'">
          <path d="M260,864 q-8,-44 6,-76 q10,32 -6,76" />
        </template>
        <!-- 小满 · 麦穗 -->
        <template v-else-if="termMotif === 'wheat'">
          <path d="M300,864 l0,-54 M300,816 l-9,-7 M300,828 l9,-7 M300,840 l-9,-7 M300,852 l9,-7" />
        </template>
        <!-- 芒种 · 梅子 -->
        <template v-else-if="termMotif === 'plum'">
          <circle cx="324" cy="802" r="10" />
          <path d="M324,792 l0,-12" />
        </template>
        <!-- 夏至 · 日永 -->
        <template v-else-if="termMotif === 'sun'">
          <circle cx="300" cy="724" r="20" />
          <path d="M300,690 v-12 M300,758 v12 M268,724 h-12 M332,724 h12" />
        </template>
        <!-- 小暑 · 萤 -->
        <template v-else-if="termMotif === 'cicada'">
          <circle cx="276" cy="760" r="3" />
          <circle cx="304" cy="744" r="3" />
          <circle cx="332" cy="768" r="3" />
          <path d="M290,800 q14,-14 30,-4" />
        </template>
        <!-- 大暑 · 荷盛 -->
        <template v-else-if="termMotif === 'lotus-full'">
          <ellipse cx="300" cy="786" rx="42" ry="12" transform="rotate(-10 300 786)" />
          <path d="M300,774 q-10,-30 0,-54 q10,24 0,54 Z" />
        </template>
        <!-- 立秋 · 梧桐 -->
        <template v-else-if="termMotif === 'paulownia'">
          <path d="M430,560 q-32,32 -12,84 M430,604 q32,22 62,10" />
          <ellipse cx="470" cy="620" rx="10" ry="4" transform="rotate(40 470 620)" />
        </template>
        <!-- 处暑 · 云敛 -->
        <template v-else-if="termMotif === 'cloud'">
          <path d="M384,560 q30,-22 62,0 q22,-16 46,4 q-10,18 -34,14 q-22,16 -44,-2 q-20,12 -38,-4" />
        </template>
        <!-- 白露 · 露 -->
        <template v-else-if="termMotif === 'dew'">
          <ellipse cx="456" cy="636" rx="9" ry="6" />
          <ellipse cx="486" cy="660" rx="7" ry="5" />
          <ellipse cx="430" cy="668" rx="6" ry="4" />
        </template>
        <!-- 秋分 · 丹桂 -->
        <template v-else-if="termMotif === 'osmanthus'">
          <path d="M438,604 q-14,-30 4,-58" />
          <circle cx="432" cy="548" r="3" />
          <circle cx="446" cy="560" r="3" />
          <circle cx="440" cy="574" r="3" />
          <circle cx="452" cy="566" r="3" />
        </template>
        <!-- 寒露 · 菊 -->
        <template v-else-if="termMotif === 'chrys'">
          <circle cx="462" cy="620" r="10" />
          <ellipse cx="462" cy="620" rx="18" ry="5" />
          <ellipse cx="462" cy="620" rx="5" ry="18" />
          <ellipse cx="462" cy="620" rx="15" ry="6" transform="rotate(45 462 620)" />
          <ellipse cx="462" cy="620" rx="6" ry="15" transform="rotate(45 462 620)" />
        </template>
        <!-- 霜降 · 枫 -->
        <template v-else-if="termMotif === 'maple'">
          <path d="M500,584 q-16,8 -24,24 M500,584 q16,8 24,24 M500,560 v-18 M500,584 q-2,22 -2,40" />
          <ellipse cx="500" cy="566" rx="8" ry="5" />
        </template>
        <!-- 立冬 · 枯苇 -->
        <template v-else-if="termMotif === 'reed'">
          <path d="M440,560 q-12,42 4,94 M470,560 q12,42 -4,94" />
          <ellipse cx="442" cy="652" rx="7" ry="3" transform="rotate(-20 442 652)" />
          <ellipse cx="466" cy="652" rx="7" ry="3" transform="rotate(20 466 652)" />
        </template>
        <!-- 小雪 · 初雪 -->
        <template v-else-if="termMotif === 'light-snow'">
          <circle class="sm-fall-item" cx="416" cy="300" r="3" />
          <circle class="sm-fall-item" cx="448" cy="280" r="3" />
          <circle class="sm-fall-item" cx="436" cy="330" r="3" />
          <circle class="sm-fall-item" cx="464" cy="316" r="3" />
        </template>
        <!-- 大雪 · 雪枝 -->
        <template v-else-if="termMotif === 'snow-branch'">
          <path d="M428,360 q22,-32 52,-22" />
          <circle class="sm-fall-item" cx="430" cy="358" r="3" />
          <circle class="sm-fall-item" cx="452" cy="344" r="3" />
          <circle class="sm-fall-item" cx="476" cy="340" r="3" />
        </template>
        <!-- 冬至 · 数九梅 -->
        <template v-else-if="termMotif === 'plum-bloom'">
          <circle cx="440" cy="320" r="16" />
          <circle cx="440" cy="320" r="5" />
          <circle cx="424" cy="316" r="3" />
          <circle cx="456" cy="316" r="3" />
          <circle cx="440" cy="300" r="3" />
        </template>
        <!-- 小寒 · 腊梅 -->
        <template v-else-if="termMotif === 'wintersweet'">
          <path d="M448,300 q-18,-22 -2,-50" />
          <circle cx="446" cy="250" r="4" />
          <circle cx="432" cy="262" r="4" />
          <circle cx="458" cy="262" r="4" />
        </template>
        <!-- 大寒 · 冰棱 -->
        <template v-else-if="termMotif === 'ice'">
          <path d="M420,420 l0,42 M440,420 l0,48 M460,420 l0,38 M420,420 q20,8 40,0" />
        </template>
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
import { type TMotif, TERM_MOTIF, TERM_ACCENT, type TTermMotif } from '../modules/almanac/seasonal-mood'
import { solarTermOf } from '../modules/almanac/solar-term'

const props = defineProps<{
  /** 主色 RGB 通道，如 "110,156,142" */
  accentRgb: string
  /** 季节母题 */
  motif: TMotif
  /** 可选：显式指定节气名（覆盖组件内部按「今天」推算）；不传则组件按当天精确节气自算 */
  termName?: string
}>()

/** 节气细分母题（第七波）：父传优先，否则按今天精确节气推导 */
const resolvedTermName = computed(() => props.termName ?? solarTermOf(new Date())?.name ?? '')
const termMotif = computed<TTermMotif | undefined>(() => TERM_MOTIF[resolvedTermName.value])
/** 节气细分母题强调色（第十波）：令同季不同节气各有色调个性；取不到时回退四季主色 */
const termAccentRgb = computed<string>(() => (termMotif.value ? TERM_ACCENT[termMotif.value] : ''))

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
    '--sm-term-accent-rgb': termAccentRgb.value,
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

/* 季节母题剪影：极缓呼吸，赋予「活的画卷」生命感（引用全局 sm-motif-breathe） */
.sm-motif {
  fill: none;
  stroke: rgba(var(--sm-accent-rgb), 0.16);
  stroke-width: 2.4;
  stroke-linecap: round;
  animation: sm-motif-breathe 13s var(--hf-ease-in-out) infinite;
}
.sm-motif ellipse,
.sm-motif circle {
  fill: rgba(var(--sm-accent-rgb), 0.13);
  stroke: none;
}

/* 节气细分母题（第七波 · 点晴剪影，第十波改用语义强调色 var(--sm-term-accent-rgb)）；
   令同季不同节气各有色调个性；fallback 到四季主色防取不到；错周期呼吸（15s）避免机械感 */
.sm-term-motif {
  fill: none;
  stroke: rgba(var(--sm-term-accent-rgb, var(--sm-accent-rgb)), 0.22);
  stroke-width: 2;
  stroke-linecap: round;
  animation: sm-motif-breathe 15s var(--hf-ease-in-out) infinite;
}
.sm-term-motif ellipse,
.sm-term-motif circle {
  fill: rgba(var(--sm-term-accent-rgb, var(--sm-accent-rgb)), 0.18);
  stroke: none;
}

/* 飘落元素（秋叶 / 冬雪）：沿 viewBox 轻飘微旋。
   transform-box: fill-box ⇒ 以元素自身包围盒中心为基准，避免 SVG 原点乱飞；
   引用全局 sm-fall 关键帧（translateY + 轻 rotate）。 */
.sm-fall-item {
  transform-box: fill-box;
  transform-origin: center;
  animation: sm-fall 9s var(--hf-ease-in-out) infinite;
}

/* 春柳轻摆（引用全局 sm-sway）：作用于无 transform 表现属性的枝条（竹竿 / 柳丝）；
   transform-box:fill-box + transform-origin:top ⇒ 顶端固定、梢头摆动，避免 SVG 原点乱飞 */
.sm-sway-item {
  transform-box: fill-box;
  transform-origin: top;
  animation: sm-sway 8s var(--hf-ease-in-out) infinite;
}
/* 夏荷涟漪（引用全局 sm-shimmer）：仅 opacity 明灭，不与荷叶既有 SVG 旋转表现属性冲突 */
.sm-shimmer-item {
  animation: sm-shimmer 6s var(--hf-ease-in-out) infinite;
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
  /* 全部意境动效尊重系统「减少动态效果」偏好。关闭随动画定义同处 scoped 作用域
     （全局 media 规则特异性低于 .sm-*[data-v]，会被压制失效），统一在此关闭；
     !important 确保压制各 .sm-* 的 animation 简写定义。关键帧仍在 design-tokens.css。 */
  .sm-glow,
  .sm-motif,
  .sm-term-motif,
  .sm-fall-item,
  .sm-sway-item,
  .sm-shimmer-item,
  .sm-ink {
    animation: none !important;
  }
}
</style>
