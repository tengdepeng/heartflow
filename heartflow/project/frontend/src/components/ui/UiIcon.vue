<template>
  <!-- 统一界面图标：24×24 线描，颜色/尺寸跟随 currentColor 与 1em（可用 size 覆盖）。
       aria-hidden 由宿主按钮的 aria-label / title 提供语义；传 title 时升级为 img。 -->
  <svg
    class="hf-icon"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="strokeWidth"
    stroke-linecap="round"
    stroke-linejoin="round"
    :style="size ? { width: size, height: size } : undefined"
    :aria-label="title || undefined"
    :role="title ? 'img' : undefined"
    :aria-hidden="title ? undefined : 'true'"
  >
    <path :d="UI_ICONS[name]" />
  </svg>
</template>

<script setup lang="ts">
import { UI_ICONS, type UiIconName } from './hfIcons'

withDefaults(
  defineProps<{
    name: UiIconName
    /** CSS 长度；省略时按 1em 跟随宿主字号 */
    size?: string
    /** 线描粗细，默认 1.6（与 RoomGlyph 一致） */
    strokeWidth?: number
    title?: string
  }>(),
  { size: '', strokeWidth: 1.6, title: '' },
)
</script>

<style scoped>
.hf-icon {
  display: inline-block;
  width: 1em;
  height: 1em;
  flex-shrink: 0;
  vertical-align: -0.14em;
  overflow: visible;
}
</style>