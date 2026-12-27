<script setup lang="ts">
// ============================================================
// StackDeck · 可堆叠 / 旋转 / 滑动的卡片叠（纸白浮层用）
//  - 前卡完整展开可交互；后卡以「上移 + 缩小 + 左右交替微旋」露出标题条
//  - 在卡片标题条左右拖动：左滑下一张 / 右滑上一张；第一张下滑收起
//  - 点后卡露出的标题条：把该卡提到最前；键盘 ←/→ 换卡、Esc 收起
//  - 纯本地 UI，零网络；纸白配色由 .hf-paper 令牌驱动
// ============================================================
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import {
  resolveStackSwipe,
  nextStackIndex,
  stackCardTransform,
  stackDepth,
} from '../modules/ui/card-stack'
import type { IStackCardMeta } from '../modules/ui/card-stack'

const props = withDefaults(
  defineProps<{
    /** 当前最前的卡片下标 */
    modelValue: number
    /** 卡片元数据（key 同时是插槽名） */
    cards: IStackCardMeta[]
    /** 允许第一张下滑收起 */
    dismissible?: boolean
  }>(),
  { dismissible: false },
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: number): void
  (e: 'dismiss'): void
}>()

const dragging = ref(false)
const drag = reactive({ dx: 0, dy: 0, startX: 0, startY: 0, id: -1, source: null as HTMLElement | null })
/** 拖动松手后浏览器会补发一次 click（真机上会把刚切走的卡又点回最前），短暂吞掉它 */
let suppressClick = false
let suppressTimer: ReturnType<typeof setTimeout> | null = null
function suppressNextClick() {
  suppressClick = true
  if (suppressTimer) clearTimeout(suppressTimer)
  suppressTimer = setTimeout(() => { suppressClick = false }, 150)
}
onBeforeUnmount(() => {
  if (suppressTimer) clearTimeout(suppressTimer)
})

const total = computed(() => props.cards.length)
const front = computed(() => Math.min(Math.max(0, props.modelValue), Math.max(0, total.value - 1)))
/** 叠堆顶部要让出的高度（后卡逐层上移露出标题条；按最深一张的上移量算，另留旋转斜角余量避免顶卡被裁） */
const peekPx = computed(() => {
  const layers = Math.min(Math.max(0, total.value - 1), 4)
  return layers > 0 ? layers * 40 + 16 : 0
})

/** 拖动中的「接近度」0~1：让后卡在前卡被拖开时略微上浮，像下一张要顶上来 */
const approach = computed(() => {
  if (!dragging.value) return 0
  const pull = Math.max(-drag.dx, drag.dy)
  return Math.min(1, Math.max(0, pull / 120))
})

function cardStyle(i: number): Record<string, string | number> {
  const depth = stackDepth(i, front.value, total.value)
  if (depth === 0) {
    const z = total.value + 1
    if (dragging.value) {
      return {
        zIndex: z,
        transform: `translate3d(${drag.dx}px, ${drag.dy}px, 0) rotate(${(drag.dx * 0.05).toFixed(2)}deg)`,
        transition: 'none',
      }
    }
    return { zIndex: z, transform: 'translate3d(0, 0, 0) rotate(0deg)' }
  }
  const t = stackCardTransform(depth)
  const lift = t.liftPx * (1 - 0.55 * approach.value)
  const scale = t.scale + 0.02 * approach.value
  return {
    zIndex: total.value - depth,
    transform: `translate3d(0, ${(-lift).toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotate(${t.rotateDeg}deg)`,
    opacity: t.opacity,
  }
}

function bringToFront(i: number) {
  if (i === front.value) return
  emit('update:modelValue', i)
}

function onCardClick(i: number) {
  if (suppressClick) {
    suppressClick = false
    return
  }
  if (i !== front.value) bringToFront(i)
}

function onPointerDown(e: PointerEvent, i: number) {
  if (i !== front.value) return
  dragging.value = true
  drag.dx = 0
  drag.dy = 0
  drag.startX = e.clientX ?? 0
  drag.startY = e.clientY ?? 0
  drag.id = e.pointerId ?? -1
  drag.source = (e.currentTarget as HTMLElement | null) ?? null
  try {
    drag.source?.setPointerCapture?.(e.pointerId)
  } catch {
    /* happy-dom / 旧 WebView 无指针捕获，忽略 */
  }
}

function onPointerMove(e: PointerEvent) {
  if (!dragging.value) return
  drag.dx = (e.clientX ?? 0) - drag.startX
  drag.dy = (e.clientY ?? 0) - drag.startY
}

function endDrag(e?: PointerEvent) {
  if (!dragging.value) return
  const { dx, dy, id, source } = { ...drag }
  if (Math.abs(dx) > 6 || Math.abs(dy) > 6) suppressNextClick()
  const action = resolveStackSwipe({
    dx,
    dy,
    total: total.value,
    dismissible: props.dismissible,
    atFirst: front.value === 0,
  })
  dragging.value = false
  drag.dx = 0
  drag.dy = 0
  drag.source = null
  try {
    if (source && id >= 0 && e?.pointerId !== undefined) source.releasePointerCapture?.(e.pointerId)
  } catch {
    /* 忽略 */
  }
  if (action === 'dismiss') {
    emit('dismiss')
    return
  }
  if (action === 'next' || action === 'prev') {
    emit('update:modelValue', nextStackIndex(front.value, total.value, action))
  }
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'ArrowLeft') {
    e.preventDefault()
    emit('update:modelValue', nextStackIndex(front.value, total.value, 'prev'))
  } else if (e.key === 'ArrowRight') {
    e.preventDefault()
    emit('update:modelValue', nextStackIndex(front.value, total.value, 'next'))
  } else if (e.key === 'Escape' && props.dismissible) {
    e.preventDefault()
    emit('dismiss')
  }
}
</script>

<template>
  <div
    class="sdeck hf-paper"
    :class="{ 'is-dragging': dragging }"
    :style="{ '--sdeck-peek': `${peekPx}px` }"
    :aria-label="cards[front]?.title ?? '卡片叠'"
    tabindex="-1"
    @keydown="onKeydown"
  >
    <div class="sdeck-stage">
      <section
        v-for="(c, i) in cards"
        :key="c.key"
        class="sdeck-card"
        :class="[i === front ? 'is-front' : 'is-back', `sdeck-card--${c.key}`]"
        :style="cardStyle(i)"
        :aria-hidden="i !== front ? 'true' : undefined"
        @click="onCardClick(i)"
      >
        <header
          class="sdeck-card-head"
          :aria-label="i === front ? `${c.title}（左右滑动切换）` : `置顶：${c.title}`"
          @pointerdown="onPointerDown($event, i)"
          @pointermove="onPointerMove"
          @pointerup="endDrag"
          @pointercancel="endDrag"
        >
          <span class="sdeck-grip" aria-hidden="true"></span>
          <span class="sdeck-card-title">{{ c.title }}</span>
          <span v-if="c.hint" class="sdeck-card-hint">{{ c.hint }}</span>
          <span v-if="total > 1" class="sdeck-count">{{ i + 1 }}/{{ total }}</span>
        </header>
        <div class="sdeck-card-body" :inert="i !== front ? true : undefined">
          <slot :name="c.key" :active="i === front" />
        </div>
      </section>
    </div>
    <p v-if="total > 1" class="sdeck-tip">
      左右滑动换卡 · 点后卡置顶{{ dismissible ? ' · 下滑收起' : '' }}
    </p>
  </div>
</template>

<style scoped>
.sdeck {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: var(--sdeck-peek, 0px);
  color: var(--text-primary);
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
}

.sdeck-stage {
  position: relative;
}

.sdeck-card {
  border-radius: 20px;
  background: rgba(255, 253, 248, 0.86);
  border: 1px solid rgba(47, 42, 36, 0.09);
  box-shadow: 0 12px 32px rgba(47, 42, 36, 0.16), 0 1px 0 rgba(255, 255, 255, 0.9) inset;
  transform-origin: 50% 0%;
  transition: transform 0.34s cubic-bezier(0.2, 0.8, 0.25, 1), opacity 0.26s ease;
  will-change: transform;
}
.sdeck-card.is-front {
  position: relative;
}
.sdeck-card.is-back {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.sdeck.is-dragging .sdeck-card {
  transition: none;
}

.sdeck-card-head {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 16px 16px 6px;
  box-sizing: border-box;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  cursor: grab;
}
.sdeck-card.is-back .sdeck-card-head {
  cursor: pointer;
}
.sdeck.is-dragging .sdeck-card.is-front .sdeck-card-head {
  cursor: grabbing;
}
.sdeck-grip {
  position: absolute;
  left: 50%;
  top: 7px;
  transform: translateX(-50%);
  width: 34px;
  height: 4px;
  border-radius: 999px;
  background: rgba(47, 42, 36, 0.2);
}
.sdeck-card.is-front .sdeck-grip {
  display: block;
}
.sdeck-card.is-back .sdeck-grip {
  display: none;
}
.sdeck-card-title {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: #332d26;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sdeck-card-hint {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 11px;
  color: rgba(47, 42, 36, 0.55);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sdeck-count {
  flex: 0 0 auto;
  margin-left: auto;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: rgba(47, 42, 36, 0.45);
}

.sdeck-card-body {
  padding: 0 14px 14px;
}
.sdeck-card.is-back .sdeck-card-body {
  visibility: hidden;
}

.sdeck-tip {
  margin: 0;
  text-align: center;
  font-size: 11px;
  letter-spacing: 0.04em;
  color: rgba(47, 42, 36, 0.5);
  user-select: none;
}

@media (prefers-reduced-motion: reduce) {
  .sdeck-card {
    transition: none;
  }
}
</style>
