<template>
  <!--
    房间图标单点解析组件（超级自定义 · 图标可定制）。
    - 命中内置/覆盖 SVG path → 渲染矢量线描（吃 currentColor，随主题变化）。
    - 未命中 → 退化到传入的 emoji 兜底（零破坏：所有未迁移房间照常显示原图标）。
    尺寸默认 1.15em，跟随父级 font-size，方便在导航条 / 侧栏树里直接复用 .nav-icon 等现成排版。
  -->
  <svg
    v-if="svgPath"
    class="room-glyph"
    :class="rootClass"
    viewBox="0 0 24 24"
    :width="size"
    :height="size"
    fill="none"
    stroke="currentColor"
    :stroke-width="strokeWidth"
    stroke-linecap="round"
    stroke-linejoin="round"
    :aria-label="title || undefined"
    :role="title ? 'img' : undefined"
  >
    <path :d="svgPath" />
  </svg>
  <span
    v-else
    class="room-glyph room-glyph--emoji"
    :class="rootClass"
    :title="title || undefined"
    aria-hidden="true"
  >{{ displayEmoji }}</span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { getRoomGlyph, isSvgGlyph } from './roomGlyphs'

const props = withDefaults(
  defineProps<{
    /** 房间 id（优先用于查表） */
    roomId?: string
    /** emoji 兜底（通常来自 room.icon），无内置字形时显示 */
    fallback?: string
    /**
     * 显式字形覆盖：emoji 字符串直接渲染；SVG path 字符串优先渲染。
     * 传入时忽略 roomId 查表，便于个别视图强制某字形。
     */
    glyph?: string
    /** 渲染尺寸（CSS 长度），默认跟随父级字号 */
    size?: string
    /** 线描粗细，默认 1.6 */
    strokeWidth?: number
    /** 无障碍标题；省略则视为装饰性图标 */
    title?: string
  }>(),
  {
    size: '1.15em',
    strokeWidth: 1.6,
  },
)

// 解析优先级：显式 glyph > 房间覆盖层/内置表 > 无
const resolved = computed<string | undefined>(() => {
  if (props.glyph) return props.glyph
  if (props.roomId) {
    const g = getRoomGlyph(props.roomId)
    if (g) return g
  }
  return undefined
})

const svgPath = computed<string | null>(() => {
  return resolved.value && isSvgGlyph(resolved.value) ? resolved.value : null
})

// 未命中 SVG 时显示的字符：解析到的 emoji > room.icon 兜底 > 占位星
const displayEmoji = computed(() => {
  if (resolved.value && !isSvgGlyph(resolved.value)) return resolved.value
  return props.fallback || '✦'
})

const rootClass = computed(() => ({
  'is-overridden': !!props.glyph,
}))
</script>

<style scoped>
.room-glyph {
  display: inline-block;
  vertical-align: middle;
  flex-shrink: 0;
  line-height: 1;
}
.room-glyph--emoji {
  font-size: inherit;
  width: 1em;
  text-align: center;
}
</style>
