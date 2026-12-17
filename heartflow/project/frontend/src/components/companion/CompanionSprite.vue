<!--
  幕僚球 / 桌面宠物 · 程序化动画立绘

  设计侧交付（规划文档/幕僚球形象/prototype/HANDOFF.md）的产品化落地：
  - 单一 requestAnimationFrame 循环，只写 transform / opacity，零重排重绘；
  - 呼吸 / 悬浮 / 摇摆 / 鼠标注意力跟随 / 脚下光晕，参数与真机实测原型逐字一致；
  - 平滑用 1-exp(-dt/180)，帧率无关；
  - 尊重 prefers-reduced-motion，卸载时清理 rAF / 监听 / 定时器；
  - 默认只作静态立绘渲染，draggable/attention 可按需开启，零行为变化。

  形象是可换皮肤：src 默认指向 public/companion/linxiaoman.png（林晓满透明立绘）。
-->
<template>
  <div
    ref="rootEl"
    class="cs-root"
    :class="{ 'cs-root--dragging': dragging }"
    :style="rootStyle"
    :role="draggable ? 'button' : undefined"
    :tabindex="draggable ? 0 : undefined"
    :aria-label="draggable ? `${alt}，点击对话，拖动移动` : undefined"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @click="onClick"
    @keydown.enter="onKeyboardTap"
    @keydown.space.prevent="onKeyboardTap"
  >
    <div ref="glowEl" class="cs-glow" aria-hidden="true" />
    <div ref="wrapEl" class="cs-wrap">
      <!-- cs-react 独立层挂一次性点击动作：cs-img 的 transform 由 rAF 每帧写 inline，
           CSS animation 加同层会被 inline 覆盖；此层无 inline transform，动画叠加在呼吸之上。 -->
      <div class="cs-react" :class="tapReaction">
        <div class="cs-pose" :class="figurePoseClass">
          <img ref="imgEl" class="cs-img" :src="figureFrameSrc" :alt="alt" draggable="false" />
        </div>
      </div>
    </div>
    <div
      v-if="bubbleText"
      class="cs-bubble"
      :class="{ 'cs-bubble--show': bubbleShow }"
      aria-live="polite"
    >
      <CompanionFace :mood="props.mood" :size="34" class="cs-bubble-face" />
      <span>{{ bubbleText }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { COMPANION_MOODS, type CompanionMood } from './companion-moods'
import CompanionFace from './CompanionFace.vue'
import { useCompanionInteraction } from '../../modules/companion/use-companion-interaction'
import { useCompanionFigure, DEFAULT_FIGURE_SKIN } from './useCompanionFigure'

const props = withDefaults(
  defineProps<{
    /** 立绘地址；可替换成任意 2D 图 / 3D 渲染导出图（可换皮肤，非硬编码身份） */
    src?: string
    alt?: string
    mood?: CompanionMood
    /** 立绘宽度（px），高度按原图 2:3 比例推导 */
    width?: number
    /** 开启拖拽 + 松手边缘吸附（仅置顶窗/浮层用；内嵌面板默认关） */
    draggable?: boolean
    /** 鼠标注意力跟随（内嵌面板可关，省一次全局监听） */
    attention?: boolean
    /** 点击气泡文案；留空则用当前情绪的默认台词 */
    line?: string
  }>(),
  {
    src: '/companion/linxiaoman.png',
    alt: '林晓满',
    mood: 'gentle',
    width: 200,
    draggable: false,
    attention: false,
    line: '',
  },
)

const emit = defineEmits<{
  (e: 'tap'): void
  (e: 'dragend', snapped: 'left' | 'right' | null): void
}>()

const rootEl = ref<HTMLElement | null>(null)
const wrapEl = ref<HTMLElement | null>(null)
const imgEl = ref<HTMLImageElement | null>(null)
const glowEl = ref<HTMLElement | null>(null)

const rootStyle = computed(() => ({
  width: `${props.width}px`,
  height: `${Math.round(props.width * 1.5)}px`,
}))

const dragging = ref(false)

/* 轻点反馈三形态同源：台词轮换 + 六档动作 + 气泡时长全部走共享能力层。
   mood 由宿主显式传入（桌面窗按照顾态、面板按选中气质），故 orbState 留空；
   props.line 若由宿主定制（如桌面窗带名字招呼）则覆盖台词，动作仍同源。 */
const {
  tapLine: bubbleText,
  tapLineShow: bubbleShow,
  tapReaction,
  triggerTap,
} = useCompanionInteraction({
  preferredMood: () => props.mood,
  orbState: () => '',
})

/* 默认林晓满皮肤启用姿态帧状态机（眨眼/招手/伸懒腰/踱步/按气质定格）；
   自定义皮肤 src 或非默认资源时 enabled=false，原样显示自定义立绘，零影响。 */
const {
  frameSrc: figureFrameSrc,
  poseClass: figurePoseClass,
  react: reactFigure,
} = useCompanionFigure({
  mood: () => props.mood,
  enabled: () => props.src === DEFAULT_FIGURE_SKIN,
  baseImage: () => props.src,
  settleDelay: 260,
})

function showBubble(text: string): void {
  // props.line 是宿主定制 ⇒ 保留原传值优先；否则共享层已按 mood 填好台词，直接用。
  triggerTap(text || undefined)
  reactFigure()
}

let rafId = 0
let last = 0
let t0 = 0
let targetX = 0
let targetY = 0
let curX = 0
let curY = 0
let posX = 0
let posY = 0
let reduced = false
let mediaQuery: MediaQueryList | null = null

function applyFilter(): void {
  if (imgEl.value) imgEl.value.style.filter = COMPANION_MOODS[props.mood].filter
}

function tick(now: number): void {
  const dt = Math.min(now - last, 100)
  last = now
  const t = (now - t0) / 1000
  const m = COMPANION_MOODS[props.mood]

  // 帧率无关的指数平滑（原型实测值，勿改固定系数）
  const k = 1 - Math.exp(-dt / 180)
  curX += (targetX - curX) * k
  curY += (targetY - curY) * k

  const breath = Math.sin(t * 1.6 * Math.PI * m.speed) * 0.012 * m.breath
  const float = Math.sin(t * 0.9 * Math.PI * m.speed) * 6 * m.amp
  const sway = Math.sin(t * 0.55 * Math.PI * m.speed) * 0.8 * m.amp
  const lookX = curX * 10 * m.amp
  const lookRotY = curX * 7
  const tilt = m.tilt + curX * 1.5

  if (wrapEl.value) {
    wrapEl.value.style.transform =
      `translate3d(${(lookX + sway).toFixed(2)}px,${float.toFixed(2)}px,0) rotate(${tilt.toFixed(2)}deg)`
  }
  if (imgEl.value) {
    imgEl.value.style.transform = `scaleY(${(1 + breath).toFixed(4)}) rotateY(${lookRotY.toFixed(2)}deg)`
  }
  if (glowEl.value) {
    // 光晕是 root 的子节点，拖拽偏移由 root 统一承担，此处只做呼吸缩放
    glowEl.value.style.transform = `scale(${(1 + breath * 3).toFixed(3)})`
    glowEl.value.style.opacity = (0.75 + Math.sin(t * 1.6 * Math.PI * m.speed) * 0.18).toFixed(3)
  }

  rafId = window.requestAnimationFrame(tick)
}

function paintStatic(): void {
  if (rootEl.value) rootEl.value.style.transform = `translate3d(${posX}px,${posY}px,0)`
  if (glowEl.value) glowEl.value.style.transform = 'scale(1)'
}

function startLoop(): void {
  cancelLoop()
  applyFilter()
  if (reduced) {
    paintStatic()
    return
  }
  last = performance.now()
  t0 = last
  rafId = window.requestAnimationFrame(tick)
}

function cancelLoop(): void {
  if (rafId) window.cancelAnimationFrame(rafId)
  rafId = 0
}

function onPointerAttention(e: PointerEvent): void {
  if (dragging.value || !rootEl.value) return
  const r = rootEl.value.getBoundingClientRect()
  // 以角色自身为视觉中心，鼠标在角色附近时目标趋近 0，远处才转头
  targetX = Math.max(-1, Math.min(1, ((e.clientX - (r.left + r.width / 2)) / Math.max(1, window.innerWidth / 2))))
  targetY = Math.max(-1, Math.min(1, ((e.clientY - (r.top + r.height / 2)) / Math.max(1, window.innerHeight / 2))))
}

let dragStartX = 0
let dragStartY = 0
let dragBaseX = 0
let dragBaseY = 0
let moved = false

function hostRect(): DOMRect | null {
  const parent = rootEl.value?.parentElement
  return parent ? parent.getBoundingClientRect() : null
}

function onPointerDown(e: PointerEvent): void {
  if (!props.draggable) return
  dragging.value = true
  moved = false
  dragStartX = e.clientX
  dragStartY = e.clientY
  dragBaseX = posX
  dragBaseY = posY
  rootEl.value?.setPointerCapture?.(e.pointerId)
}

function onPointerMove(e: PointerEvent): void {
  if (!dragging.value) return
  const dx = e.clientX - dragStartX
  const dy = e.clientY - dragStartY
  if (Math.abs(dx) + Math.abs(dy) > 6) moved = true
  const box = hostRect()
  const maxX = box ? Math.max(0, box.width - props.width) : Math.max(0, window.innerWidth - props.width)
  const maxY = box ? Math.max(0, box.height - Math.round(props.width * 1.5)) : Math.max(0, window.innerHeight - Math.round(props.width * 1.5))
  posX = Math.max(0, Math.min(maxX, dragBaseX + dx))
  posY = Math.max(0, Math.min(maxY, dragBaseY + dy))
  if (reduced) paintStatic()
  else if (rootEl.value) rootEl.value.style.transform = `translate3d(${posX.toFixed(2)}px,${posY.toFixed(2)}px,0)`
}

function onPointerUp(e: PointerEvent): void {
  if (!dragging.value) return
  dragging.value = false
  if (rootEl.value?.hasPointerCapture?.(e.pointerId)) rootEl.value.releasePointerCapture(e.pointerId)

  let snapped: 'left' | 'right' | null = null
  if (moved) {
    const box = hostRect()
    const centerX = posX + props.width / 2
    const mid = box ? box.width / 2 : window.innerWidth / 2
    snapped = centerX < mid ? 'left' : 'right'
    posX = snapped === 'left' ? 20 : Math.max(0, (box?.width ?? window.innerWidth) - props.width - 20)
    if (reduced) paintStatic()
    else if (rootEl.value) rootEl.value.style.transform = `translate3d(${posX.toFixed(2)}px,${posY.toFixed(2)}px,0)`
    emit('dragend', snapped)
  } else {
    onKeyboardTap()
  }
}

function onKeyboardTap(): void {
  emit('tap')
  // 台词由共享层按 mood 轮换产出（原 COMPANION_MOODS.line 含「别走嘛」依赖话术，已弃用）。
  showBubble(props.line)
}

/** 非拖拽态：pointerup 直接返回，靠 click 兜底（真鼠标点击必须能对话）。 */
function onClick(): void {
  if (props.draggable) return
  onKeyboardTap()
}

watch(() => props.mood, applyFilter)
watch(() => props.attention, (on) => {
  if (on) window.addEventListener('pointermove', onPointerAttention, { passive: true })
  else window.removeEventListener('pointermove', onPointerAttention)
})

onMounted(() => {
  if (typeof window.matchMedia === 'function') {
    mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    reduced = mediaQuery.matches
    mediaQuery.addEventListener?.('change', onReducedChange)
  }
  if (props.attention) window.addEventListener('pointermove', onPointerAttention, { passive: true })
  startLoop()
})

function onReducedChange(e: MediaQueryListEvent): void {
  reduced = e.matches
  startLoop()
}

onBeforeUnmount(() => {
  cancelLoop()
  if (props.attention) window.removeEventListener('pointermove', onPointerAttention)
  mediaQuery?.removeEventListener?.('change', onReducedChange)
})
</script>

<style scoped>
.cs-root {
  position: relative;
  display: block;
  flex: none;
  touch-action: none;
  user-select: none;
  cursor: default;
  will-change: transform;
}
.cs-root[role='button'] { cursor: grab; }
.cs-root--dragging { cursor: grabbing; }
.cs-wrap {
  position: absolute;
  inset: 0;
  transform-origin: 50% 100%;
  will-change: transform;
  pointer-events: none;
}
/* 一次性点击动作层：无 inline transform（rAF 只写 .cs-wrap/.cs-img），故全局
   .ms-tap-react--<mood> 动画生效，叠加在呼吸/悬浮之上；460ms 后 class 移除。 */
.cs-react {
  position: absolute;
  inset: 0;
  transform-origin: 50% 100%;
}
/* 姿态帧内层：无 inline transform，cf-pose--* 动画叠在 rAF 呼吸/悬浮之上 */
.cs-pose {
  position: absolute;
  inset: 0;
  transform-origin: 50% 100%;
}
.cs-img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: bottom center;
  transform-origin: 50% 100%;
  will-change: transform;
  pointer-events: none;
}
.cs-glow {
  position: absolute;
  left: 0;
  bottom: 2%;
  width: 100%;
  height: 12%;
  border-radius: 50%;
  background: radial-gradient(ellipse, rgba(var(--accent-rgb, 212, 165, 116), .38), transparent 70%);
  filter: blur(6px);
  will-change: transform, opacity;
  pointer-events: none;
}
.cs-bubble {
  position: absolute;
  left: 0;
  bottom: calc(100% - 8px);
  z-index: 2;
  max-width: min(260px, 90vw);
  padding: 8px 12px;
  border-radius: 12px;
  border: 1px solid rgba(var(--accent-rgb, 212, 165, 116), .22);
  background: rgba(var(--hf-ink-warm-26-22-18-rgb), .94);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  box-shadow: 0 10px 30px rgba(0, 0, 0, .5);
  opacity: 0;
  transform: translateY(6px);
  transition: opacity var(--hf-motion-sm), transform var(--hf-motion-sm);
  pointer-events: none;
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.cs-bubble-face {
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px rgba(212, 165, 116, .4);
}
.cs-bubble--show { opacity: 1; transform: translateY(0); }
</style>
