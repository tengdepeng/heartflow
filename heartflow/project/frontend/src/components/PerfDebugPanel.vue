<template>
  <!-- 性能调试（超级自定义 · 默认关闭：关闭时零 DOM、零 rAF 采样） -->
  <section class="perf-debug-panel" data-test="perf-debug-panel">
    <div class="sub-group__head" role="button" tabindex="0"
      @click="toggle" @keydown.enter.prevent="toggle" @keydown.space.prevent="toggle">
      <span class="sub-group__chevron">{{ open ? '▼' : '▶' }}</span>
      <div class="sub-group__heading">
        <h3 class="sub-title">性能调试</h3>
        <p class="sub-desc">实时帧率与资源占用；集中管理性能开关。默认关闭，开启才采样。</p>
      </div>
    </div>

    <div v-if="open" class="perf-debug-body">
      <div class="seg-row">
        <span class="seg-label">启用性能监控</span>
        <button class="seg-btn hf-press" type="button" :class="{ active: enabled }"
          :aria-checked="enabled" role="switch" data-test="perf-debug-toggle"
          @click="onToggle">
          {{ enabled ? '开启' : '关闭' }}
        </button>
      </div>

      <div v-if="enabled" class="perf-metrics" data-test="perf-debug-metrics">
        <div class="perf-metric">
          <span class="perf-metric__label">帧率</span>
          <strong class="perf-metric__value">{{ fps }} FPS</strong>
        </div>
        <div class="perf-metric">
          <span class="perf-metric__label">JS 内存</span>
          <strong class="perf-metric__value">{{ memoryMB === null ? '不支持' : memoryMB + ' MB' }}</strong>
        </div>
        <div class="perf-metric">
          <span class="perf-metric__label">背景媒体</span>
          <strong class="perf-metric__value">{{ mediaSize }}</strong>
        </div>
      </div>

      <div class="seg-row">
        <span class="seg-label">瓦片减负</span>
        <div class="seg">
          <button v-for="o in tileModes" :key="o.value" type="button"
            class="seg-btn hf-press" :class="{ active: tileLiteMode === o.value }"
            @click="setTileLiteMode(o.value)">{{ o.label }}</button>
        </div>
      </div>
      <div class="seg-row">
        <span class="seg-label">空闲预取路由</span>
        <button class="seg-btn hf-press" type="button" :class="{ active: prefetch.enabled.value }"
          :aria-checked="prefetch.enabled.value" role="switch"
          @click="prefetch.setEnabled(!prefetch.enabled.value)">
          {{ prefetch.enabled.value ? '开启' : '关闭' }}
        </button>
      </div>
      <p class="sub-desc">瓦片减负与空闲预取的设置与此前完全一致，这里只是集中入口；关闭监控不影响这两项。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { usePerfDebug } from '../modules/perf/use-perf-debug'
import { useAppearance } from '../modules/customization/useAppearance'
import { useRoutePrefetch } from '../modules/perf/prefetch-switch'

const perf = usePerfDebug()
const { enabled, fps, memoryMB, setEnabled } = perf
const { tileLiteMode, setTileLiteMode } = useAppearance()
const prefetch = useRoutePrefetch()

const open = ref(false)
const mediaSize = ref('—')
const tileModes = [
  { value: 'off' as const, label: '关闭' },
  { value: 'balanced' as const, label: '分层' },
  { value: 'performance' as const, label: '全量' },
]

function toggle() { open.value = !open.value }
function onToggle() { setEnabled(!enabled.value) }

async function refreshMediaSize() {
  mediaSize.value = await perf.mediaSummary()
}

watch(enabled, (v) => {
  if (v) { perf.startIfEnabled(); void refreshMediaSize() }
  else perf.stop()
}, { immediate: true })

onMounted(() => refreshMediaSize())
onBeforeUnmount(() => perf.dispose())
</script>

<style scoped>
/* 与设置页其它折叠组统一：胶囊三角靠右，不把三角单独留在左边占一行 */
.perf-debug-panel .sub-group__head {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  user-select: none;
}
.perf-debug-panel .sub-group__heading { flex: 1; min-width: 0; }
.perf-debug-panel .sub-group__chevron {
  flex: none;
  order: 9;
  margin-left: auto;
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 44px !important;
  min-width: 44px !important;
  max-width: 44px !important;
  height: 24px !important;
  min-height: 24px !important;
  max-height: 24px !important;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--hf-accent, #9cc4ff) 30%, transparent);
  background: var(--hf-accent-soft, rgba(120, 160, 220, 0.18));
  color: var(--hf-accent, #9cc4ff);
  font-size: 10px;
  line-height: 1;
}
.perf-debug-panel .sub-group__chevron::after {
  content: '';
  position: absolute;
  inset: -10px -4px;
}
.perf-debug-panel .sub-title {
  margin: 0 0 4px;
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary, #e8e0d8);
}
.perf-debug-panel .sub-desc {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
}
</style>
