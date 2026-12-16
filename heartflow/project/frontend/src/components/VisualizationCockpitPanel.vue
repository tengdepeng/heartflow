<template>
  <section class="vzp" data-test="visualization-cockpit-panel" aria-label="可视化·驾驶舱总览">
    <header class="hf-panel-head vzp-head">
      <div class="vzp-head-text">
        <h3 class="hf-panel-title vzp-title">🛰️ 可视化·驾驶舱总览</h3>
        <p class="hf-panel-sub vzp-sub">渲染性能 · 数据源健康 · 图表交互 · 仪表盘布局 — 一屏守望视觉工坊的运转</p>
      </div>
      <div class="hf-panel-status vzp-badge" data-test="vzp-badge">
        <span class="vzp-badge-dot" :class="statusKey" data-test="vzp-status"></span>
        <span class="vzp-badge-label">{{ statusLabel }}</span>
      </div>
    </header>

    <!-- 渲染性能 -->
    <div class="vzp-block" data-test="vzp-perf">
      <span class="vzp-block-label">渲染性能</span>
      <div class="vzp-grid">
        <div class="vzp-cell" data-test="vzp-cell">
          <b class="vzp-cell-value">{{ perf.fps }}</b>
          <span class="vzp-cell-label">FPS</span>
        </div>
        <div class="vzp-cell" data-test="vzp-cell">
          <b class="vzp-cell-value">{{ perf.layers }}</b>
          <span class="vzp-cell-label">图层</span>
        </div>
        <div class="vzp-cell" data-test="vzp-cell">
          <b class="vzp-cell-value">{{ perf.commands }}</b>
          <span class="vzp-cell-label">绘制命令</span>
        </div>
        <div class="vzp-cell" data-test="vzp-cell">
          <b class="vzp-cell-value">{{ perf.dirty }}</b>
          <span class="vzp-cell-label">脏区域</span>
        </div>
      </div>
    </div>

    <!-- 数据源健康 -->
    <div class="vzp-block" data-test="vzp-source">
      <span class="vzp-block-label">数据源健康</span>
      <div class="vzp-grid">
        <div class="vzp-cell" data-test="vzp-cell">
          <b class="vzp-cell-value">{{ source.connected }}</b>
          <span class="vzp-cell-label">已连接</span>
        </div>
        <div class="vzp-cell" data-test="vzp-cell">
          <b class="vzp-cell-value">{{ source.total }}</b>
          <span class="vzp-cell-label">源总数</span>
        </div>
        <div class="vzp-cell" data-test="vzp-cell">
          <b class="vzp-cell-value" :class="{ 'vzp-warn': source.errors > 0 }">{{ source.errors }}</b>
          <span class="vzp-cell-label">错误源</span>
        </div>
      </div>
    </div>

    <!-- 图表交互 -->
    <div class="vzp-block" data-test="vzp-interact">
      <span class="vzp-block-label">图表交互</span>
      <div class="vzp-grid">
        <div class="vzp-cell" data-test="vzp-cell">
          <b class="vzp-cell-value">{{ interact.annotations }}</b>
          <span class="vzp-cell-label">标注</span>
        </div>
        <div class="vzp-cell" data-test="vzp-cell">
          <b class="vzp-cell-value">{{ interact.scale }}</b>
          <span class="vzp-cell-label">缩放</span>
        </div>
        <div class="vzp-cell" data-test="vzp-cell">
          <b class="vzp-cell-value">{{ interact.state }}</b>
          <span class="vzp-cell-label">交互态</span>
        </div>
      </div>
    </div>

    <!-- 仪表盘布局 -->
    <div class="vzp-block" data-test="vzp-layout">
      <span class="vzp-block-label">仪表盘布局</span>
      <div class="vzp-grid">
        <div class="vzp-cell" data-test="vzp-cell">
          <b class="vzp-cell-value">{{ layout.panels }}</b>
          <span class="vzp-cell-label">面板</span>
        </div>
        <div class="vzp-cell" data-test="vzp-cell">
          <b class="vzp-cell-value">{{ layout.maxRow }}</b>
          <span class="vzp-cell-label">最大行</span>
        </div>
        <div class="vzp-cell" data-test="vzp-cell">
          <b class="vzp-cell-value">{{ layout.breakpoint }}</b>
          <span class="vzp-cell-label">断点</span>
        </div>
      </div>
    </div>

    <p v-if="isIdle" class="vzp-empty" data-test="vzp-empty">
      驾驶舱尚在待命。连接或创建数据源、开启一次渲染，性能与布局指标将在这里显影。
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed, unref } from 'vue'
import { useVisualizationBridge } from '../modules/visualization/visualization-bridge'

const bridge = useVisualizationBridge()
const s = computed(() => unref(bridge.state))

const perf = computed(() => {
  const st = s.value
  return { fps: st.fps, layers: st.layerCount, commands: st.commandCount, dirty: st.dirtyRegionCount }
})
const source = computed(() => {
  const st = s.value
  return { connected: st.connectedSources, total: st.totalSources, errors: st.errorSources }
})
const interact = computed(() => {
  const st = s.value
  const scale = Math.round((st.viewport?.scale ?? 1) * 100) / 100
  const state = st.isPanning ? '平移' : st.isTransitioning ? '过渡' : '就绪'
  return { annotations: st.annotationCount, scale, state }
})
const layout = computed(() => {
  const st = s.value
  const bp = typeof st.currentBreakpoint?.name === 'string' ? st.currentBreakpoint.name : '—'
  return { panels: st.panelCount, maxRow: st.maxRow, breakpoint: bp }
})

const isIdle = computed(() => s.value.totalSources === 0 && s.value.panelCount === 0)

const statusKey = computed(() => {
  const st = s.value
  if (st.isTransitioning) return 'busy'
  if (st.errorSources > 0) return 'warn'
  if (st.connectedSources > 0) return 'active'
  return 'idle'
})
const statusLabel = computed(() => {
  const st = s.value
  if (st.isTransitioning) return '转译中'
  if (st.errorSources > 0) return '有异常'
  if (st.connectedSources > 0) return '运转中'
  return '待命'
})
</script>

<style scoped>
.vzp {
  background: linear-gradient(160deg, rgba(var(--accent-rgb), 0.08), rgba(var(--accent-rgb), 0.02));
  border: 1px solid rgba(var(--accent-rgb), 0.14);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg) var(--hf-s-lg);
  color: var(--text);
}
.vzp-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-md);
}
.vzp-title {
  margin: 0;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.02em;
}
.vzp-sub {
  margin: var(--hf-s-xxs) 0 0;
  font-size: var(--hf-f-xs);
  opacity: 0.55;
}
.vzp-badge {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-shrink: 0;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb), 0.08);
}
.vzp-badge-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.vzp-badge-dot.idle { background: #95a5a6; }
.vzp-badge-dot.active { background: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.vzp-badge-dot.busy { background: #d0b269; }
.vzp-badge-dot.warn { background: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.vzp-badge-label { font-size: var(--hf-f-xs); opacity: 0.8; }
.vzp-block { margin-top: var(--hf-s-md); }
.vzp-block:first-of-type { margin-top: 0; }
.vzp-block-label {
  display: inline-block;
  font-size: var(--hf-f-xs);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  opacity: 0.55;
  margin-bottom: var(--hf-s-sm);
}
.vzp-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--hf-s-sm);
}
.vzp-cell {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.05);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.vzp-cell-value {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
}
.vzp-cell-value.vzp-warn { color: #d08a7a; }
.vzp-cell-label { font-size: var(--hf-f-xs); opacity: 0.6; }
[data-bg="light"] .vzp-cell-label { opacity: 0.9; }
.vzp-empty {
  margin: var(--hf-s-md) 0 0;
  font-size: var(--hf-f-xs);
  opacity: 0.55;
}

/* W2 visualization-studio 浅底对比度：三项均 opTotal 0.55 稀释型 → 浅底提 0.9，
   深底 base 不动（与既有 .vzp-cell-label 覆写同范式）。 */
[data-bg="light"] .vzp-sub,
[data-bg="light"] .vzp-block-label,
[data-bg="light"] .vzp-empty { opacity: 0.9; }
</style>