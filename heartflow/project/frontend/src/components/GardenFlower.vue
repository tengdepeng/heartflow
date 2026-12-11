<template>
  <div class="garden-flower" :class="stateClass" :style="flowerStyle">
    <svg viewBox="0 0 120 120" class="flower-svg">
      <!-- 水墨晕染滤镜：仅在自定义品种模式启用，旧模式不挂载（零行为变化） -->
      <defs v-if="customMode">
        <filter id="hf-ink-wash" x="-30%" y="-30%" width="160%" height="160%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.2" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>

      <!-- 茎 -->
      <line
        x1="60" y1="70" x2="60" y2="115"
        :stroke="activeColor"
        stroke-width="2"
        opacity="0.4"
        :class="{ 'stem-sway': !paused }"
      />

      <!-- 花瓣：外层摆动、内层档位缩放，避免 transform 互相覆盖 -->
      <g :class="{ 'petals-sway': !paused }">
        <g :transform="stageTransform">
          <path
            v-for="i in activePetals"
            :key="i"
            :d="petalPath()"
            :fill="activePetalColor"
            :opacity="petalOpacity(i)"
            :filter="customMode ? 'url(#hf-ink-wash)' : undefined"
            :transform="`rotate(${petalAngle(i)}, 60, 60)`"
          />
        </g>

        <!-- 叶片水墨块面：低透明度填充，给线稿骨架加墨色体量（对应参考图的墨叶）。
           放在描边骨架之前，描边压在填充上才有「墨勾轮廓」的水墨感。 -->
        <g v-if="customMode && leafFill.length" class="leaf-fill">
          <path
            v-for="(s, i) in leafFill"
            :key="`lf${i}`"
            :d="s"
            :fill="activeLeafColor"
            :opacity="leafFillOpacity"
          />
        </g>

        <!-- form 辨识骨架：竹节/兰叶/松针/藤蔓，描边不填充；放花瓣之后保持 path[0] 仍是花瓣。
             骨架不随档位缩放——参考图（generated-images 水墨图谱）里芽档已有可辨的
             荷/兰/竹茎叶轮廓；只有花朵随进度开合。早期版本把骨架一起缩到 0.34，
             导致 0% 首页只剩一根线，完全看不出品种。 -->
        <g v-if="customMode && formSkeleton.length" class="form-skeleton">
          <path
            v-for="(s, i) in formSkeleton"
            :key="`sk${i}`"
            :d="s"
            fill="none"
            :stroke="activeCoreColor"
            stroke-width="2.6"
            stroke-linecap="round"
            :opacity="inkOpacity"
          />
        </g>
      </g>

      <!-- 花心 -->
      <circle cx="60" cy="60" :r="activeCoreRadius" :fill="activeCoreColor" opacity="0.8" />
      <circle cx="60" cy="60" r="5" fill="rgba(255,255,255,0.2)" />

      <!-- 微光粒子 -->
      <circle
        v-for="gp in glowParticles"
        :key="gp.id"
        :cx="gp.cx"
        :cy="gp.cy"
        r="1.5"
        :fill="activeColor"
        opacity="0.4"
        class="glow-dot"
        :style="{ animationDelay: gp.delay }"
      />
    </svg>

    <!-- 标签 -->
    <span class="flower-label">{{ activeLabel }}</span>
    <!-- 情绪强度（INCR-550）：五格点阵，仅描述强弱不代表好坏 -->
    <span
      v-if="showIntensity"
      class="flower-intensity"
      :title="`强度：${intensityLabel}`"
    >
      <span
        v-for="n in 5"
        :key="n"
        class="fi-dot"
        :style="{ background: n <= intensityValue ? activeColor : 'rgba(255,255,255,0.18)' }"
      />
    </span>
    <span v-if="note" class="flower-note">{{ note }}</span>
    <span class="flower-time">{{ timeLabel }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { EmotionType } from '../modules/emotion/types'
import { EMOTION_FLOWERS, INTENSITY_LEVELS, normalizeIntensity } from '../modules/emotion/types'
import {
  FORM_SKELETON, GARDEN_PALETTES, LEAF_FILL, PLANT_VARIETIES, geometryOf, inkOpacityOf,
  normalizePalette, normalizeVariety, petalCountOf, skeletonCountOf, stageOf,
  type TGardenPalette, type TPlantVariety,
} from '../modules/emotion/garden-plants'

const props = withDefaults(defineProps<{
  type: EmotionType
  note?: string
  createdAt?: string
  paused?: boolean
  size?: number
  envScore?: number
  /** 情绪强度 1-5（INCR-550，可选） */
  intensity?: number
  /** 自定义品种（可选）：不传则完全走旧情绪花逻辑 */
  variety?: TPlantVariety
  /** 任务进度 0-100：仅自定义品种模式生效，驱动五档形态 */
  progress?: number
  /** 画风：默认 theme 跟随全局主题 */
  palette?: TGardenPalette
  /** 墨色浓淡 0-1：仅自定义品种模式生效 */
  inkDensity?: number
}>(), {
  note: '',
  paused: false,
  size: 100,
  envScore: undefined,
  intensity: undefined,
  variety: undefined,
  progress: undefined,
  palette: 'theme',
  inkDensity: 1,
})

const config = computed(() => EMOTION_FLOWERS[props.type] ?? EMOTION_FLOWERS.calm)

/** 脏 KV fail-soft：非法品种回落旧逻辑，不让组件崩 */
const activeVariety = computed(() => normalizeVariety(props.variety))
const customMode = computed(() => activeVariety.value !== null)
const activeStage = computed(() => stageOf(props.progress ?? 0))
const activePalette = computed(() => GARDEN_PALETTES[normalizePalette(props.palette)])
const varietyConfig = computed(() =>
  activeVariety.value ? PLANT_VARIETIES[activeVariety.value] : null,
)

// 旧模式原样取 config 色；新模式从画风色板注入（正交：品种管形态、画风管颜色）
const activeColor = computed(() => customMode.value ? activePalette.value.color : config.value.color)
const activePetalColor = computed(() => customMode.value ? activePalette.value.petalColor : config.value.petalColor)
const activeCoreColor = computed(() => customMode.value ? activePalette.value.coreColor : coreColor.value)
/** 叶片独立墨色通道：画风切换时叶色跟着变，但始终比花色深、不发黄 */
const activeLeafColor = computed(() => activePalette.value.leafColor)
const activeLabel = computed(() => varietyConfig.value?.label ?? config.value.label)
const activePetals = computed(() =>
  customMode.value && activeVariety.value
    ? petalCountOf(activeVariety.value, activeStage.value)
    : config.value.petals,
)
const activeCoreRadius = computed(() =>
  customMode.value && varietyConfig.value
    ? Math.max(2, varietyConfig.value.coreRadius * geometryOf(activeStage.value).core)
    : 10,
)
const stageTransform = computed(() => {
  if (!customMode.value) return undefined
  const s = geometryOf(activeStage.value).scale
  return `translate(60,60) scale(${s}) translate(-60,-60)`
})
const inkOpacity = computed(() => inkOpacityOf(props.inkDensity))

/** form 辨识骨架：按品种形态 + 档位取条数；旧模式恒空，零行为变化 */
const formSkeleton = computed(() => {
  if (!customMode.value || !varietyConfig.value) return []
  const form = varietyConfig.value.form
  const paths = FORM_SKELETON[form] ?? []
  const n = Math.min(skeletonCountOf(activeStage.value), paths.length)
  return paths.slice(0, n)
})

/** 叶片墨色块面：与骨架同形态的闭合 path，旧模式恒空，零行为变化 */
const leafFill = computed(() => {
  if (!customMode.value || !varietyConfig.value) return []
  return LEAF_FILL[varietyConfig.value.form] ?? []
})
/** 填充比描边更淡，避免块面盖过水墨线条；随墨色浓淡一起变化 */
const leafFillOpacity = computed(() => Number((inkOpacity.value * 0.32).toFixed(3)))

function petalOpacity(i: number): number {
  const base = 0.7 + (i % 3) * 0.1
  return customMode.value ? Number((base * inkOpacity.value).toFixed(3)) : base
}

/** 花瓣/叶的排列角度：花类放射 360°，草/木/藤按形态扇形展开（辨识度关键） */
function petalAngle(i: number): number {
  if (!customMode.value || !varietyConfig.value) return (360 / activePetals.value) * (i - 1)
  const form = varietyConfig.value.form
  if (form === 'flower') return (360 / activePetals.value) * (i - 1)
  const n = Math.max(1, activePetals.value - 1)
  const spread = form === 'grass' ? 120 : form === 'tree' ? 150 : 180
  return -spread / 2 + (spread / n) * (i - 1)
}

const glowParticles = computed(() =>
  [1, 2, 3].map(i => ({
    id: `gp${i}`,
    cx: 60 + Math.cos(i * 2.1) * 18,
    cy: 60 + Math.sin(i * 2.1) * 18,
    delay: `${i * 0.6}s`,
  }))
)

const timeLabel = computed(() => {
  if (!props.createdAt) return ''
  const d = new Date(props.createdAt)
  return `${d.getMonth() + 1}/${d.getDate()}`
})

// 情绪强度（INCR-550）：仅在显式记录时展示
const showIntensity = computed(() => props.intensity !== undefined)
const intensityValue = computed(() => normalizeIntensity(props.intensity))
const intensityLabel = computed(
  () => INTENSITY_LEVELS.find(l => l.value === intensityValue.value)?.label || '',
)

const flowerStyle = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size * 1.3}px`,
  // SVG 跟随 size 等比放大：旧版写死 80×100，导致首页传 size=150 时
  // 容器变大但植株本身仍是 80px 的小苗（水墨图谱里三株应是主视觉）。
  '--gf-svg-w': `${props.size}px`,
  '--gf-svg-h': `${Math.round(props.size * 1.3)}px`,
}))

const flowerState = computed(() => {
  if (props.envScore === undefined) return 'normal'
  if (props.envScore >= 70) return 'bloom'
  if (props.envScore >= 30) return 'normal'
  return 'wilt'
})

const stateClass = computed(() => `state-${flowerState.value}`)

const coreColor = computed(() => {
  if (flowerState.value === 'wilt') return '#666'
  return config.value.coreColor
})

function petalPath(): string {
  // 自定义品种优先用 12 品种 path，旧模式保持原有三档形状
  if (varietyConfig.value) return varietyConfig.value.petalPath
  const shape = config.value.petalShape
  if (shape === 'pointed') {
    return 'M60,60 C50,38 55,25 60,18 C65,25 70,38 60,60'
  }
  if (shape === 'wavy') {
    return 'M60,60 C48,42 50,28 56,22 C58,30 62,38 60,60'
  }
  // rounded (default)
  return 'M60,60 C45,42 48,25 60,22 C72,25 75,42 60,60'
}
</script>

<style scoped>
.garden-flower {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  transition: transform var(--hf-motion-xl);
}

.garden-flower:hover {
  transform: scale(1.15);
}

.flower-svg {
  width: var(--gf-svg-w, 80px);
  height: var(--gf-svg-h, 100px);
  filter: drop-shadow(0 2px 8px rgba(0,0,0,0.3));
  transition: filter calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base), opacity calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base);
}

.state-bloom .flower-svg {
  filter: drop-shadow(0 2px 8px rgba(0,0,0,0.3)) drop-shadow(0 0 6px rgba(255,255,200,0.6)) brightness(1.15);
}

.state-normal .flower-svg {
  filter: drop-shadow(0 2px 8px rgba(0,0,0,0.3));
}

.state-wilt .flower-svg {
  filter: drop-shadow(0 2px 8px rgba(0,0,0,0.3)) grayscale(0.4) sepia(0.3);
  opacity: 0.7;
}

.stem-sway {
  transform-origin: 60px 70px;
  animation: stem-sway 4s var(--hf-ease-in-out) infinite;
}

.petals-sway {
  transform-origin: 60px 60px;
  animation: petals-sway 5s var(--hf-ease-in-out) infinite;
}

@keyframes stem-sway {
  0%, 100% { transform: rotate(-0.5deg); }
  50% { transform: rotate(0.5deg); }
}

@keyframes petals-sway {
  0%, 100% { transform: rotate(-0.3deg); }
  50% { transform: rotate(0.3deg); }
}

.glow-dot {
  animation: dot-glow 2s var(--hf-ease-in-out) infinite;
}

@keyframes dot-glow {
  0%, 100% { opacity: 0.2; }
  50% { opacity: 0.6; }
}

.flower-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  opacity: 0.7;
}

.flower-note {
  font-size: var(--hf-f-micro);
  opacity: 0.5;
  max-width: 90px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: center;
}

/* ---- 情绪强度点阵（INCR-550） ---- */
.flower-intensity {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xxs);
  margin: var(--hf-s-xxs) 0;
}

.fi-dot {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  transition: background var(--hf-motion-xl);
}

.flower-time {
  font-size: var(--hf-f-micro);
  opacity: 0.35;
}
</style>
