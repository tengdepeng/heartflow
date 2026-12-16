<template>
  <div class="hall-3d-surface" aria-label="3D 正厅 · 行走触碰">
    <!-- 提示：进入交互，长按空白/快捷键可再唤出切换面板 -->
    <div class="surface-hint">3D 正厅 · 拖拽环视 / 滚轮远近 · 长按空白唤出切换</div>
  </div>
</template>

<script setup lang="ts">
// ============================================================
// 中层交互面 · 3D 正厅（行走触碰物件）
// 复用 courtyard-3d 世界壳，作为整屏交互表面（独立于底层氛围壳）。
// 第二/三阶段再落地：第一人称行走碰撞 + 物件点触开浮层。
// 3D 壳自建 body-fixed canvas，OrbitControls 绑到 SurfaceStage 提供的 .shell-hit-layer。
// ============================================================

import { onMounted, onUnmounted } from 'vue'
import { createShell, ensureShellRegistered, buildShellRoomAnchors } from '../../modules/world-shell'
import { useConfigStore } from '../../stores/config'

const configStore = useConfigStore()
let raf = 0
let shell: ReturnType<typeof createShell> | null = null
// 异步加载期间组件可能已被卸载 ⇒ 卸载后不得再启动 rAF 循环 / 注册监听
let disposed = false

function currentConfig() {
  return { ...configStore.config.worldShell.shellConfig }
}

onMounted(async () => {
  // ★ 3D 壳按需加载（2026-11-25 移动端性能收口）：
  //   courtyard-3d 依赖 three.js（258KB gzip），此前经 world-shell 桶被静态引入
  //   ⇒ 整包打进首屏入口 chunk。此处改为进入 3D 面时才动态 import 注册，
  //   首屏（surfaceState='screen'）不再为 three.js 付费。
  await ensureShellRegistered('courtyard-3d')
  if (disposed) return

  const w = window.innerWidth
  const h = window.innerHeight
  // courtyard-3d 不使用 ctx（自带 WebGL canvas），但 WorldShellRenderer 接口要求 ctx；用占位 2D canvas 满足类型
  const dummy = document.createElement('canvas')
  const ctx = dummy.getContext('2d')
  shell = createShell('courtyard-3d')
  if (!shell || !ctx) return
  shell.mount({
    ctx,
    canvas: undefined,
    width: w,
    height: h,
    intensity: 1,
    sanctuary: false,
    config: currentConfig(),
    rooms: buildShellRoomAnchors(),
  })

  const loop = (ts: number) => {
    shell?.render(ts)
    raf = requestAnimationFrame(loop)
  }
  raf = requestAnimationFrame(loop)

  window.addEventListener('resize', onResize)
})

function onResize() {
  shell?.resize(window.innerWidth, window.innerHeight)
}

onUnmounted(() => {
  disposed = true
  cancelAnimationFrame(raf)
  shell?.destroy()
  shell = null
  window.removeEventListener('resize', onResize)
})
</script>

<style scoped>
.hall-3d-surface {
  position: fixed;
  inset: 0;
  z-index: calc(var(--hf-z-raised) + 1); /* 高于底层氛围壳(z:0/底层容器)，低于浮层/导航；3D 壳自身 canvas z:3 */
  /* 尺寸交给 inset:0 铺满视口：fixed 定位下 top+height 并存会让 bottom 被忽略
     （CSS over-constrained），而 100vh 在移动端 > 100dvh（含可折叠地址栏/工具栏）
     → 底部实裁一段且无法滚动。删掉 vw/vh 即恢复整屏自适应。 */
  pointer-events: none; /* 交互交给 .shell-hit-layer（SurfaceStage 提供） */
}
.surface-hint {
  position: fixed;
  left: 50%;
  bottom: 18px;
  transform: translateX(-50%);
  font-size: var(--hf-f-xs);
  letter-spacing: 0.5px;
  color: color-mix(in srgb, var(--accent-text, var(--accent)) 80%, transparent);
  background: rgba(8, 11, 20, 0.5);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  backdrop-filter: blur(4px);
  pointer-events: none;
  opacity: 0.7;
}
</style>
