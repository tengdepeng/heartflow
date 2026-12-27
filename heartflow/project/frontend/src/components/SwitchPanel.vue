<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
// ============================================================
// 三层空间 · 切换面板（键盘/长按空白触发）
// 重建件：原文件被循环删除进程清除且从未进 git，按 App.vue 接口契约
// 忠实重建。开合状态来自 useLayerSwitch()（与 useLayerSwitchTrigger 共享单例）；
// 切换目标 = config.worldShell.activeShell(底层氛围壳) / surfaceState(中层交互面)。
// 设计语言对齐《空间容器布局契约》：消费 --z-modal / --accent，禁裸 z-index。
// 根元素 class="switch-panel" 已被 useLayerSwitchTrigger 的 INTERACTIVE_SELECTOR 排除，
// 长按空白不会在面板内误触发自身。
// ============================================================
import { computed } from 'vue'
import { useLayerSwitch } from '../composables/useLayerSwitch'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'
import { useConfigStore } from '../stores/config'
import { rememberFourDSpaceMode, rememberLegacySpaceMode } from '../modules/canvas/space-mode'
import type { WorldShellType, SurfaceState } from '../types'

const { isOpen, close } = useLayerSwitch()
const configStore = useConfigStore()

// Esc 关闭契约：只有打开中才响应，嵌套时仅最上层响应
useEscapeDismiss(() => isOpen.value, close)
useBodyScrollLock(() => isOpen.value)

const shells: { value: WorldShellType; label: string }[] = [
  { value: 'solid', label: '纯色' },
  { value: 'stars', label: '星辰 2D' },
  { value: 'stars-3d', label: '星辰 3D' },
  { value: 'courtyard', label: '宅院 2D' },
  { value: 'courtyard-3d', label: '宅院 3D' },
  { value: 'video', label: '视频' },
  { value: 'custom', label: '自定义' },
]

// 中层交互面三态：屏风 / 3D 院落（宋明庭院可点触）/ 2D 宅院地图
const surfaces: { value: SurfaceState; label: string }[] = [
  { value: 'screen', label: '屏风' },
  { value: 'hall-3d', label: '院落 3D' },
  { value: 'map-2d', label: '地图 2D' },
]

const activeShell = computed<WorldShellType>(
  () => configStore.config.worldShell.activeShell,
)
const activeSurface = computed<SurfaceState>(() => {
  const raw = configStore.config.worldShell.surfaceState
  return raw === 'hall-3d' || raw === 'map-2d' ? raw : 'screen'
})
function pickShell(v: WorldShellType) {
  configStore.setActiveShell(v)
}
function pickSurface(v: SurfaceState) {
  configStore.setSurfaceState(v)
  // 选「屏风」= 明确退出 3D 院落/地图，旧版完整工作台内继续点房间不再被自动拽回 4D；
  // 选「院落 3D / 地图 2D」= 明确回到 3D/地图壳层，恢复主路由进 4D 房间的默认行为。
  if (v === 'screen') {
    rememberLegacySpaceMode()
    close()
  } else {
    rememberFourDSpaceMode()
  }
}
</script>

<template>
  <transition name="sp-fade">
    <div v-if="isOpen" class="sp-backdrop" @click.self="close">
      <div class="switch-panel" role="dialog" aria-modal="true" aria-label="三层空间切换面板">
        <header class="sp-head">
          <span class="sp-title">空间切换</span>
          <button class="sp-close" type="button" aria-label="关闭" @click="close"><UiIcon name="close" /></button>
        </header>

        <section class="sp-group">
          <h3 class="sp-group-title">底层氛围壳</h3>
          <div class="sp-grid">
            <button
              v-for="s in shells"
              :key="s.value"
              type="button"
              class="sp-chip"
              :class="{ active: activeShell === s.value }"
              @click="pickShell(s.value)"
            >
              {{ s.label }}
            </button>
          </div>
        </section>

        <section class="sp-group">
          <h3 class="sp-group-title">中层交互面</h3>
          <div class="sp-grid">
            <button
              v-for="s in surfaces"
              :key="s.value"
              type="button"
              class="sp-chip"
              :class="{ active: activeSurface === s.value }"
              @click="pickSurface(s.value)"
            >
              {{ s.label }}
            </button>
          </div>
        </section>
      </div>
    </div>
  </transition>
</template>

<style scoped>
.sp-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal);
  display: grid;
  place-items: center;
  background: rgba(20, 16, 11, 0.38);
  backdrop-filter: blur(3px);
  -webkit-backdrop-filter: blur(3px);
}

/* 纸白面板：与书页 / 底部白色浮岛同族，不再用深色玻璃 + 冷紫 */
.switch-panel {
  width: min(420px, calc(100vw - 32px));
  padding: 16px 20px 20px;
  background: rgba(250, 247, 240, 0.98);
  border: 1px solid rgba(47, 42, 36, 0.1);
  border-radius: 22px;
  box-shadow: 0 24px 60px rgba(20, 16, 11, 0.34), 0 1px 0 rgba(255, 255, 255, 0.8) inset;
  color: #2f2a24;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
}

.sp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-md);
}

.sp-title {
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: #2f2a24;
}

.sp-close {
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  color: rgba(47, 42, 36, 0.62);
  cursor: pointer;
  transition: background calc(var(--hf-motion-sm) + 10ms) var(--hf-ease-base), color calc(var(--hf-motion-sm) + 10ms) var(--hf-ease-base);
}
.sp-close:hover {
  background: rgba(196, 106, 90, 0.12);
  color: #a34c3e;
}

.sp-group + .sp-group {
  margin-top: 18px;
}

.sp-group-title {
  margin: 0 0 8px;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.1em;
  color: rgba(47, 42, 36, 0.5);
  text-transform: none;
}

.sp-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(94px, 1fr));
  gap: 8px;
}

.sp-chip {
  padding: 9px 10px;
  border: 1px solid rgba(47, 42, 36, 0.14);
  border-radius: 12px;
  background: #fffdf8;
  color: #3a332c;
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;
  transition: background calc(var(--hf-motion-sm) + 10ms) var(--hf-ease-base), border-color calc(var(--hf-motion-sm) + 10ms) var(--hf-ease-base), color calc(var(--hf-motion-sm) + 10ms) var(--hf-ease-base), transform calc(var(--hf-motion-sm) - 30ms) var(--hf-ease-base);
}
.sp-chip:hover {
  background: #fff;
  border-color: rgba(196, 106, 90, 0.4);
  transform: translateY(-1px);
}
.sp-chip.active {
  background: rgba(196, 106, 90, 0.14);
  border-color: #c46a5a;
  color: #8f3f32;
  font-weight: 600;
  box-shadow: 0 0 0 1px rgba(196, 106, 90, 0.28) inset;
}

.sp-fade-enter-active,
.sp-fade-leave-active {
  transition: opacity calc(var(--hf-motion-md) - 20ms) var(--hf-ease-base);
}
.sp-fade-enter-from,
.sp-fade-leave-to {
  opacity: 0;
}
</style>
