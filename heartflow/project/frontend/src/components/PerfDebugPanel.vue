<template>
  <!-- 性能调试（超级自定义 · 默认关闭：关闭时零 DOM、零 rAF 采样） -->
  <section class="perf-debug-panel" data-test="perf-debug-panel">
    <div class="sub-group__head" role="button" tabindex="0"
      @click="toggle" @keydown.enter.prevent="toggle" @keydown.space.prevent="toggle">
      <span class="sub-group__chevron">{{ open ? '▾' : '▸' }}</span>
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
