<template>
  <!--
    房间图标单点解析组件（超级自定义 · 图标可定制）。
    - 命中内置/覆盖 SVG path → 渲染矢量线描（吃 currentColor，随主题变化）。
    - 未命中 → 退化到传入的 emoji 兜底（零破坏：所有未迁移房间照常显示原图标）。
    结构说明（关键）：
      根节点恒为 <span class="room-glyph">，**承载宿主组件的排版类**（宽度盒 / 字号 / 透明度 / 悬停动效）。
      矢量 SVG 作为**内层**元素，尺寸按 1em（即宿主 font-size，正是 emoji 原本的视觉尺寸），
      并用 margin:auto 在宿主的宽度盒里水平居中 —— 这样 CSS 里写了 width 的宿主
      （如 .adjacent-icon 36px 方块）不会把字形撑大，且矢量与 emoji 两种形态尺寸保持一致。
  -->
  <span
    class="room-glyph"
    :class="[rootClass, { 'room-glyph--emoji': !svgPath }]"
    :title="title || undefined"
    :aria-hidden="svgPath ? undefined : 'true'"
  >
    <svg
      v-if="svgPath"
      class="room-glyph__svg"
      viewBox="0 0 24 24"
      :style="{ width: size, height: size }"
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
    <template v-else>{{ displayEmoji }}</template>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { getRoomGlyph, isSvgGlyph } from './roomGlyphs'
import { isImageIcon } from '../utils/icon'
import { useRoomManager } from '../modules/room-manager'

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
    /**
     * 用户自定义图标（房间管理器「自定义图标」里选定的字形）。
     * 优先级**高于内置矢量表** —— 这是「图标可定制」真正生效的通道：
     * 用户的选择永远压过默认外观。图片型图标（data-uri / url）不由本组件渲染
     * （会退化到内置字形），由宿主自行走 <img> 分支，见 utils/icon.ts isImageIcon。
     */
    custom?: string | null
    /**
     * 矢量字形渲染尺寸（CSS 长度）。
     * 默认 1em —— 即宿主 font-size，与 emoji 兜底的视觉尺寸完全一致（字号由宿主掌控）。
     */
    size?: string
    /** 线描粗细，默认 1.6 */
    strokeWidth?: number
    /** 无障碍标题；省略则视为装饰性图标 */
    title?: string
  }>(),
  {
    size: '1em',
    strokeWidth: 1.6,
  },
)

// 解析优先级：显式 glyph > 显式 custom（调用方传入）> 用户在房间管理器选的自定义图标
// （按 roomId 从房间管理器单例读取，覆盖所有「仅传 room-id」的渲染点：面包屑/相邻房/星盘/门厅/收藏阁…）
// > 运行时覆盖层/内置表 > 房间默认 emoji。
// 用户自定义压过内置表，是「图标可定制」生效的关键（否则用户选了图标却被默认外观盖掉）。
// 注：显式 custom 与按 roomId 自动读取取自同一份房间管理器配置，值一致；此处两段并列是为
// 保证「调用方显式传入」在前、自动读取兜底在后，语义无二义。
const resolved = computed<string | undefined>(() => {
  if (props.glyph) return props.glyph
  if (props.custom && !isImageIcon(props.custom)) return props.custom
  if (props.roomId) {
    const cust = useRoomManager().getRoomConfig(props.roomId)?.customIcon
    if (cust && !isImageIcon(cust)) return cust
  }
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
  /* 矢量与 emoji 统一占 1em 正方形盒并居中，避免两套字形盒宽不同（emoji 17.9x14.4 / SVG 16x16）。 */
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1em;
  height: 1em;
  flex-shrink: 0;
  line-height: 1;
  text-align: center;
  vertical-align: middle;
}
.room-glyph--emoji {
  /* emoji 字面比 SVG 线描视觉更大，收 0.9em 让两者观感接近。 */
  font-size: 0.9em;
}
.room-glyph__svg {
  display: block;
  width: 1em;
  height: 1em;
  margin: 0;
}
</style>
