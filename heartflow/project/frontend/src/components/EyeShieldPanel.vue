<template>
  <section class="es-panel" aria-label="护眼盾">
    <div class="hf-panel-head es-panel-head">
      <span class="hf-panel-title es-panel-title">🫐 护眼盾</span>
      <span class="hf-panel-sub es-panel-sub">昼夜分时 · 蓝光过滤 · 用眼休息</span>
    </div>

    <!-- 当前状态 -->
    <div class="es-block">
      <span class="es-block-label">当前护眼状态</span>
      <div class="es-state">
        <span class="es-phase">{{ phaseMeta.icon }} {{ current.phaseLabel }}</span>
        <span class="es-chip" :style="{ '--w2-es-chip-src': warmthColor(current.effectiveWarmth) }">色温 {{ current.effectiveWarmth }}</span>
        <span class="es-chip" v-if="current.preset">{{ current.presetLabel }}</span>
        <span class="es-chip" v-if="current.grayscale">灰度</span>
        <span class="es-chip" v-if="!config.enabled">已停用</span>
      </div>
      <div class="es-curve">
        <div v-for="p in curve" :key="p.hour" class="es-curve-col" :title="`${p.hour}:00 · ${p.warmth}`">
          <div class="es-curve-bar" :style="{ height: p.warmth + '%', background: warmthColor(p.warmth) }"></div>
        </div>
      </div>
      <p class="es-hint">一日色温曲线（{{ curve.length }} 小时采样）</p>
    </div>

    <!-- 配置 -->
    <div class="es-block">
      <span class="es-block-label">护眼配置</span>
      <label class="es-toggle-row">
        <span>启用护眼盾</span>
        <input type="checkbox" :checked="config.enabled" @change="patch({ enabled: ($event.target as HTMLInputElement).checked })" />
      </label>
      <label class="es-toggle-row">
        <span>随昼夜自动调节</span>
        <input type="checkbox" :checked="config.autoByTime" @change="patch({ autoByTime: ($event.target as HTMLInputElement).checked })" />
      </label>
      <label class="es-slider-row">
        <span>暖色温 <em>{{ config.warmth }}</em></span>
        <input type="range" min="0" max="100" :value="config.warmth" @input="patch({ warmth: Number(($event.target as HTMLInputElement).value) })" />
      </label>
      <label class="es-slider-row">
        <span>低亮度遮罩 <em>{{ config.dim }}</em></span>
        <input type="range" min="0" max="100" :value="config.dim" @input="patch({ dim: Number(($event.target as HTMLInputElement).value) })" />
      </label>
      <label class="es-toggle-row">
        <span>灰度模式</span>
        <input type="checkbox" :checked="config.grayscale" @change="patch({ grayscale: ($event.target as HTMLInputElement).checked })" />
      </label>
      <label class="es-select-row">
        <span>20-20-20 用眼休息</span>
        <select :value="config.eyeBreakMinutes" @change="patch({ eyeBreakMinutes: Number(($event.target as HTMLSelectElement).value) })">
          <option :value="0">关闭</option>
          <option :value="20">每 20 分钟</option>
          <option :value="30">每 30 分钟</option>
          <option :value="45">每 45 分钟</option>
          <option :value="60">每 60 分钟</option>
        </select>
      </label>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useEyeShield, DAY_PHASE_META } from '../modules/eye-shield'

const shield = useEyeShield()
const config = computed(() => shield.config.value)
const current = computed(() => shield.current.value)
const curve = computed(() => shield.dayCurve.value)

const phaseMeta = computed(() => DAY_PHASE_META[current.value.phase])

function patch(p: Partial<typeof config.value>) {
  shield.patch(p)
}
function warmthColor(w: number): string {
  if (w >= 70) return '#e0a96d'
  if (w >= 40) return '#f0c040'
  return '#6b9fc4'
}
</script>

<style scoped>
.es-panel {
  width: 100%;
  max-width: 520px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.42);
  border: 1px solid var(--hf-overlay-white-4);
  backdrop-filter: blur(10px);
}
.es-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.es-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.es-panel-sub {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: var(--text-low);
}
.es-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.es-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-medium);
}
.es-state {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.es-phase {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.9);
}
.es-chip {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-3);
  /* W2 内联色守卫：深底取模板传入的 warmthColor，浅底由下方覆写变量压深。 */
  color: var(--w2-es-chip-fg, var(--w2-es-chip-src, var(--text-medium)));
}
.es-curve {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-xxs);
  height: 64px;
  padding: var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
}
.es-curve-col {
  flex: 1;
  height: 100%;
  display: flex;
  align-items: flex-end;
}
.es-curve-bar {
  width: 100%;
  border-radius: var(--hf-r-hair) var(--hf-r-hair) 0 0;
  opacity: 0.75;
}
.es-hint {
  margin: 0;
  font-size: var(--hf-f-micro);
  color: var(--text-low);
  text-align: center;
}
.es-toggle-row,
.es-slider-row,
.es-select-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.8);
}
.es-slider-row em {
  font-style: normal;
  color: var(--warning);
}
.es-toggle-row input[type='checkbox'] {
  accent-color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.es-slider-row input[type='range'] {
  flex: 1;
  max-width: 200px;
  accent-color: rgb(var(--hf-ink-warm-224-169-109-rgb));
}
.es-select-row select {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--hf-overlay-white-7);
  background: var(--hf-overlay-white-2);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
}

/* W2 guard 路由浅底对比度收编：深底 base 逐字节不动，仅加浅底后代覆写。 */
[data-bg="light"] .es-chip { --w2-es-chip-fg: #5c410c; }
[data-bg="light"] .es-slider-row em { color: #5c410c; }
</style>
