<template>
  <!-- 中层交互面：仅在非「屏风功能面」态整屏接管屏幕；屏风态交由路由 Home（底层氛围壳透出） -->
  <transition name="surface-fade" mode="out-in">
    <div v-if="normalizedSurface !== 'screen'" class="surface-stage" :class="`state-${normalizedSurface}`">
      <!-- 共享空间命中层：3D 拖拽环视 / 2D 点触（z 在表面组件之下、交互内容之上） -->
      <div class="shell-hit-layer" aria-hidden="true"></div>
      <Map2DSurface v-if="normalizedSurface === 'map-2d'" />
      <Hall3DSurface v-else-if="normalizedSurface === 'hall-3d'" />
    </div>
  </transition>
</template>

<script setup lang="ts">
// ============================================================
// 中层交互面容器（三层架构之中层）
// 三态整屏互斥：屏风功能面(screen) / 3D 院落(hall-3d) / 2D 宅院俯瞰(map-2d)。
// screen 态不渲染此处（交给路由 Home，底层氛围壳透出）；其余态整屏覆盖、互不干扰。
// 自供 .shell-hit-layer 作为统一交互面（底层已按 screen 态隐藏其命中层）。
// 2D/3D 表面组件均异步加载：默认态 screen 不渲染 ⇒ 首屏不携带 three.js 与地图壳代码。
// ============================================================

import { computed, defineAsyncComponent } from 'vue'
import { useConfigStore } from '../../stores/config'

const Map2DSurface = defineAsyncComponent(() => import('./Map2DSurface.vue'))
const Hall3DSurface = defineAsyncComponent(() => import('./Hall3DSurface.vue'))

const configStore = useConfigStore()
/** 当前中层交互面（单一真源 worldShell.surfaceState；非法值回落 screen） */
const normalizedSurface = computed<'screen' | 'hall-3d' | 'map-2d'>(() => {
  const raw = configStore.config.worldShell.surfaceState
  return raw === 'map-2d' || raw === 'hall-3d' ? raw : 'screen'
})
</script>

<style scoped>
.surface-stage {
  position: fixed;
  inset: 0;
  z-index: calc(var(--hf-z-raised) + 4); /* 与命中层同层基座；表面组件/画布在其内各自抬升，顶层浮层(z:90)与导航(z:40)仍在其上 */
  /* 尺寸交给 inset:0 铺满视口：fixed 定位下 top+height 并存会让 bottom 被忽略
     （CSS over-constrained），而 100vh 在移动端 > 100dvh（含可折叠地址栏/工具栏）
     → 底部实裁一段且无法滚动。删掉 vw/vh 即恢复整屏自适应。 */
}
/* 共享命中层：透明、全屏、可接收指针（3D 拖拽 + 2D 点触均经此） */
.shell-hit-layer {
  position: fixed;
  inset: 0;
  z-index: calc(var(--hf-z-raised) + 4);
  pointer-events: auto;
  background: transparent;
}
.surface-fade-enter-active,
.surface-fade-leave-active {
  transition: opacity calc(var(--hf-motion-xl) + 20ms) var(--hf-ease-base);
}
.surface-fade-enter-from,
.surface-fade-leave-to {
  opacity: 0;
}

/* 手机端点底栏 bar-mode 循环世界壳三态时，整屏 surface-stage 会 0↔1 淡变，
   观感就是「点一下闪一下」。手机端直接切换到位，桌面保留淡入淡出。 */
@media (max-width: 640px) {
  .surface-fade-enter-active,
  .surface-fade-leave-active {
    transition: none !important;
  }
  .surface-fade-enter-from,
  .surface-fade-leave-to {
    opacity: 1 !important;
  }
}
</style>