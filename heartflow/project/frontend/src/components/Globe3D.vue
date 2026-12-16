<template>
  <div ref="containerRef" class="globe3d-container" :class="{ focused: !!focusedPlace }">
    <!-- WebGL 初始化延后到首帧之后：期间先显示轻量骨架，避免进入时整页卡住 -->
    <div v-if="!sceneReady && !webglFailed && places.length" class="globe3d-skeleton" role="status" aria-live="polite">
      <span class="hf-spinner" aria-hidden="true"></span>
      <span class="globe3d-skeleton__text">正在生成 3D 地球…</span>
    </div>
    <div v-if="!places.length" class="globe3d-empty">
      <span class="globe3d-empty-icon">🌍</span>
      <p class="globe3d-empty-text">添加带经纬度的地点后，3D 地球将自动标记</p>
    </div>
    <div v-if="webglFailed" class="globe3d-empty">
      <span class="globe3d-empty-icon">🌐</span>
      <p class="globe3d-empty-text">当前环境不支持 WebGL，3D 地球无法渲染，请使用上方足迹星图查看。</p>
    </div>
    <div v-if="focusedPlace" class="globe3d-tooltip">
      <span class="globe3d-tooltip-name">{{ focusedPlace.name }}</span>
      <span class="globe3d-tooltip-city">{{ focusedPlace.city }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useGlobeScene, type GlobePlace } from '../modules/globe/use-globe-scene'

const props = defineProps<{
  places: GlobePlace[]
}>()

const emit = defineEmits<{
  focus: [id: string]
}>()

const containerRef = ref<HTMLDivElement>()
const focusedPlace = ref<GlobePlace | null>(null)
const webglFailed = ref(false)

const { sceneReady } = useGlobeScene({
  places: () => props.places,
  emitFocus: (id) => emit('focus', id),
  containerRef, focusedPlace, webglFailed,
})
</script>


<style scoped>
.globe3d-container {
  position: relative;
  width: 100%;
  height: 400px;
  border-radius: var(--hf-r-md);
  overflow: hidden;
  background: radial-gradient(ellipse at center, rgba(15, 25, 50, 0.6), rgba(5, 10, 20, 0.8));
  border: 1px solid rgba(100, 180, 255, 0.08);
  transition: border-color var(--hf-motion-xl);
}
.globe3d-container:hover {
  border-color: rgba(100, 180, 255, 0.15);
}
.globe3d-container.focused {
  border-color: rgba(100, 180, 255, 0.25);
}

.globe3d-skeleton {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-md);
  z-index: var(--hf-z-raised);
  color: var(--text-muted);
  pointer-events: none;
}
.globe3d-skeleton__text { font-size: var(--hf-fs-sm, 13px); letter-spacing: 0.04em; }
.globe3d-empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  z-index: var(--hf-z-raised);
  pointer-events: none;
}
.globe3d-empty-icon {
  font-size: var(--hf-f-6xl);
  opacity: 0.3;
  margin-bottom: var(--hf-s-sm);
}
.globe3d-empty-text {
  font-size: var(--hf-f-xs);
  color: var(--w2-globe3d-empty-fg, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.85));
  text-align: center;
  max-width: 240px;
}

.globe3d-tooltip {
  position: absolute;
  top: var(--hf-s-md);
  left: 50%;
  transform: translateX(-50%);
  z-index: calc(var(--hf-z-raised) + 1);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  background: rgba(10, 18, 40, 0.85);
  border: 1px solid rgba(100, 180, 255, 0.15);
  pointer-events: none;
  animation: fade-in var(--hf-motion-xl) var(--hf-ease-base);
}
.globe3d-tooltip-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: rgba(180, 220, 255, 0.9);
}
.globe3d-tooltip-city {
  font-size: var(--hf-f-xs);
  color: rgba(100, 180, 255, 0.5);
}

@keyframes fade-in {
  from { opacity: 0; transform: translateX(-50%) translateY(-4px); }
  to { opacity: 1; transform: translateX(-50%) translateY(0); }
}
/* W2: base blue alpha 0.3 fails on deep and light; light uses deep ink via component variable. */
[data-bg="light"] .globe3d-empty-text { --w2-globe3d-empty-fg: rgba(62, 52, 40, 0.9); }
</style>