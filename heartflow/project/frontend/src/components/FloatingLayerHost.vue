<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
// ============================================================
// 三层空间 · 上层浮层宿主（从物件激活、可关闭）
// 重建件：原文件被循环删除进程清除且从未进 git，按 App.vue 接口契约
// 忠实重建。数据源 = useFloatingLayer() -> config.worldShell.floatingLayers。
// 渲染每个 visible 浮层为可拖拽定位的玻璃面板，提供关闭/移除。
// 设计语言对齐《空间容器布局契约》：消费 --z-floating / --accent，禁裸 z-index。
// ============================================================
import { computed } from 'vue'
import { useFloatingLayer } from '../composables/useFloatingLayer'
import type { FloatingLayerState } from '../types'

const { layers, close, remove } = useFloatingLayer()

const visibleLayers = computed<FloatingLayerState[]>(() =>
  layers().filter((l) => l.visible),
)

function onClose(layer: FloatingLayerState) {
  close(layer.id)
}
function onRemove(layer: FloatingLayerState) {
  remove(layer.id)
}
</script>

<template>
  <div class="floating-layer-host" aria-live="polite">
    <section
      v-for="layer in visibleLayers"
      :key="layer.id"
      class="floating-layer"
      :style="{ left: (layer.x ?? 96) + 'px', top: (layer.y ?? 96) + 'px' }"
      role="dialog"
      :aria-label="layer.title || '浮层'"
    >
      <header class="hf-panel-head fl-head">
        <span class="hf-panel-title fl-title">{{ layer.title || '浮层' }}</span>
        <div class="fl-actions">
          <button class="hf-btn" type="button" title="关闭" aria-label="关闭浮层" @click="onClose(layer)">
            <UiIcon name="close" />
          </button>
          <button
            class="hf-btn fl-remove"
            type="button"
            title="移除实例"
            aria-label="移除浮层实例"
            @click="onRemove(layer)"
          >
            🗑
          </button>
        </div>
      </header>
      <div class="fl-body">
        <slot :name="layer.id" :layer="layer">
          <p v-if="layer.source" class="fl-source">来源 · {{ layer.source }}</p>
          <p v-else class="fl-empty">空浮层</p>
        </slot>
      </div>
    </section>
  </div>
</template>

<style scoped>
.floating-layer-host {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: var(--z-floating);
}

.floating-layer {
  position: absolute;
  width: 320px;
  max-width: calc(100vw - 32px);
  pointer-events: auto;
  background: rgba(26, 22, 17, 0.72);
  backdrop-filter: blur(16px) saturate(140%);
  -webkit-backdrop-filter: blur(16px) saturate(140%);
  border: 1px solid rgba(212, 175, 116, 0.4);
  border-radius: var(--hf-r-lg);
  box-shadow:
    0 14px 44px rgba(var(--hf-black-rgb), 0.38),
    0 0 0 1px rgba(212, 175, 116, 0.12) inset;
  color: #ece6da;
  overflow: hidden;
  animation: fl-in calc(var(--hf-motion-lg) - 30ms) var(--hf-ease-out);
}

@keyframes fl-in {
  from {
    opacity: 0;
    transform: translateY(6px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.fl-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-bottom: 1px solid rgba(212, 175, 116, 0.18);
  background: linear-gradient(180deg, rgba(212, 175, 116, 0.1), transparent);
}

.fl-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.02em;
  color: var(--accent-text, var(--accent));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fl-actions {
  display: flex;
  gap: var(--hf-s-xs);
  flex: none;
}

.fl-btn {
  width: 26px;
  height: 26px;
  display: grid;
  place-items: center;
  border: 1px solid transparent;
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--accent-text);
  font-size: var(--hf-f-sm);
  cursor: pointer;
  transition: background calc(var(--hf-motion-sm) + 10ms) var(--hf-ease-base), color calc(var(--hf-motion-sm) + 10ms) var(--hf-ease-base);
}
.fl-btn:hover {
  background: rgba(var(--accent-rgb), .16);
  color: var(--accent-text, var(--accent));
}
.fl-remove:hover {
  background: rgba(180, 80, 60, 0.22);
  color: #e8a08a;
}

.fl-body {
  padding: var(--hf-s-md) var(--hf-s-lg);
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  min-height: 48px;
}

.fl-source {
  margin: 0;
  color: #b9ad97;
}
.fl-empty {
  margin: 0;
  color: #8c8270;
  font-style: italic;
}
</style>
