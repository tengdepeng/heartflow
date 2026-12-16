<script setup lang="ts">
import { useDisciplineBridge } from '@/modules/discipline/workshop-bridge'
import { useGrowthToggles } from '@/modules/discipline/growth-toggles'

const props = defineProps<{ bridge: ReturnType<typeof useDisciplineBridge> }>()

const { bundles, BUNDLE_PRESETS, createBundleFromPreset } = props.bridge

/** 第09类红线「拒绝积分加成」：倍率数值默认不展示，由用户在成长维度开关里开启 */
const { toggles } = useGrowthToggles()

function quickBuild(preset: (typeof BUNDLE_PRESETS)[number]) {
  createBundleFromPreset(preset, props.bridge.habits?.value ?? [])
}
</script>

<template>
  <section class="hbp">
    <h3 class="hf-panel-title hbp-title">◈ 习惯组合</h3>
    <p class="hf-panel-sub hbp-sub">预设速建</p>

    <div class="hbp-presets">
      <button
        v-for="p in BUNDLE_PRESETS"
        :key="p.name"
        class="hbp-preset"
        type="button"
        @click="quickBuild(p)"
      >
        {{ p.name }}
      </button>
    </div>

    <h4 class="hbp-list-title">全部组合</h4>
    <ul v-if="bundles.length" class="hbp-list">
      <li v-for="b in bundles" :key="b.id" class="hbp-item">
        <span class="hbp-item__name">{{ b.name }}</span>
        <span class="hbp-item__meta">
          {{ b.habitIds.length }} 习惯<span v-if="toggles.bonusMultiplier"> · x{{ b.bonusMultiplier }}</span>
        </span>
      </li>
    </ul>
    <p v-else class="hbp-empty">还没有习惯组合</p>
  </section>
</template>

<style scoped>
.hbp {
  padding: calc(var(--hf-radius) * 0.8);
  background: var(--hf-surface);
  border: 1px solid var(--hf-border);
  border-radius: var(--hf-radius);
  box-shadow: var(--hf-shadow);
  color: var(--hf-text);
}
.hbp-title {
  margin: 0 0 var(--hf-s-xxs);
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--hf-primary);
}
.hbp-sub {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted);
}
.hbp-presets {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-md);
}
.hbp-preset {
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
  color: var(--hf-text);
  background: var(--hf-bg);
  border: 1px solid var(--hf-border);
  border-radius: var(--hf-r-pill);
  cursor: pointer;
}
.hbp-preset:hover {
  border-color: var(--hf-primary);
  color: var(--hf-primary);
}
.hbp-list-title {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--hf-text);
}
.hbp-list {
  margin: 0;
  padding: 0;
  list-style: none;
}
.hbp-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  margin-bottom: var(--hf-s-xs);
  background: var(--hf-bg);
  border: 1px solid var(--hf-border);
  border-radius: calc(var(--hf-radius) * 0.5);
}
.hbp-item__name {
  font-size: var(--hf-f-sm);
  color: var(--hf-text);
}
.hbp-item__meta {
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted);
}
.hbp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted);
}
</style>
