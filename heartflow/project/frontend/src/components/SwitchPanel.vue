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
  background: rgba(var(--hf-black-rgb), 0.32);
  backdrop-filter: blur(2px);
  -webkit-backdrop-filter: blur(2px);
}

.switch-panel {
  width: min(440px, calc(100vw - 32px));
  padding: var(--glass-pad-sm) 20px calc(var(--glass-pad-sm) + 8px);
  background:
    var(--glass-clear-sheen),
    rgba(26, 24, 30, var(--glass-clear-a-surface));
  backdrop-filter: blur(var(--glass-blur)) saturate(1.5) brightness(1.06);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(1.5) brightness(1.06);
  border: 1px solid var(--glass-clear-rim);
  border-radius: var(--glass-radius);
  box-shadow: var(--glass-shadow);
  color: var(--text-primary);
}

.sp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-md);
}

.sp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.04em;
  color: var(--accent-text, var(--accent));
}

.sp-close {
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  border: 1px solid transparent;
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  transition: background calc(var(--hf-motion-sm) + 10ms) var(--hf-ease-base), color calc(var(--hf-motion-sm) + 10ms) var(--hf-ease-base);
}
.sp-close:hover {
  background: rgba(var(--accent-rgb), 0.18);
  color: var(--accent-text, var(--accent));
}

.sp-group + .sp-group {
  margin-top: var(--hf-s-lg);
}

.sp-group-title {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  letter-spacing: 0.08em;
  color: #9b9079;
  text-transform: none;
}

.sp-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(92px, 1fr));
  gap: var(--hf-s-sm);
}

.sp-chip {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid rgba(212, 175, 116, 0.22);
  border-radius: var(--hf-r-md);
  background: rgba(212, 175, 116, 0.06);
  color: #d8cdb6;
  font-size: var(--hf-f-sm);
  cursor: pointer;
  transition: background calc(var(--hf-motion-sm) + 10ms) var(--hf-ease-base), border-color calc(var(--hf-motion-sm) + 10ms) var(--hf-ease-base), color calc(var(--hf-motion-sm) + 10ms) var(--hf-ease-base),
    transform calc(var(--hf-motion-sm) - 30ms) var(--hf-ease-base);
}
.sp-chip:hover {
  background: rgba(212, 175, 116, 0.16);
  transform: translateY(-1px);
}
.sp-chip.active {
  background: rgba(212, 175, 116, 0.28);
  border-color: var(--accent);
  color: #fff4e0;
  box-shadow: 0 0 0 1px rgba(212, 175, 116, 0.4) inset;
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
