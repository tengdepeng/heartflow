<script setup lang="ts">
import { useWidgetStyle, STYLE_VARIANTS, WIDGET_KINDS } from '../modules/widget-style'

const { styleOf, setStyle, resetKind, resetAll } = useWidgetStyle()

function variantOf(kindId: string) {
  const id = styleOf(kindId)
  return STYLE_VARIANTS.find((v) => v.id === id) ?? STYLE_VARIANTS[0]
}
</script>

<template>
  <section class="wsp-panel">
    <header class="hf-panel-head wsp-head">
      <span class="wsp-kicker">触角 · 组件外观</span>
      <h3 class="hf-panel-title wsp-title">组件款式 / 皮肤矩阵</h3>
      <p class="hf-panel-sub wsp-sub">为每个触角组件挑选一套外观款式（简约 / 拟物 / 像素）</p>
    </header>

    <div class="wsp-grid">
      <div v-for="k in WIDGET_KINDS" :key="k.id" class="wsp-card">
        <div
          class="wsp-preview"
          :class="{ 'is-pixel': variantOf(k.id).pixel, 'is-shadow': variantOf(k.id).shadow }"
          :style="{ borderRadius: variantOf(k.id).radius + 'px' }"
        >
          <span class="wsp-icon">{{ k.icon }}</span>
          <span class="wsp-name">{{ k.label }}</span>
          <span class="wsp-variant-tag">{{ variantOf(k.id).label }}</span>
        </div>
        <div class="wsp-variants">
          <button
            v-for="v in STYLE_VARIANTS"
            :key="v.id"
            type="button"
            :class="{ active: styleOf(k.id) === v.id }"
            :title="v.desc"
            @click="setStyle(k.id, v.id)"
          >{{ v.label }}</button>
        </div>
        <button class="wsp-kind-reset" type="button" @click="resetKind(k.id)">复位</button>
      </div>
    </div>

    <button class="wsp-reset" type="button" @click="resetAll">全部恢复默认</button>
  </section>
</template>

<style scoped>
.wsp-panel {
  margin: var(--hf-s-lg) 0;
  padding: var(--hf-s-lg) var(--hf-s-xl) var(--hf-s-xl);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(160deg, rgba(var(--bg-card-rgb), 0.55), rgba(var(--bg-card-rgb), 0.4));
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.18);
  color: var(--text-primary);
}

.wsp-head { margin-bottom: var(--hf-s-md); }
.wsp-kicker { font-size: var(--hf-f-xs); letter-spacing: 0.12em; color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb 3.85 on deep -> accent-text-rgb; light unchanged */
.wsp-title { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); }
.wsp-sub { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb -> accent-text-rgb */

.wsp-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: var(--hf-s-md);
}

.wsp-card {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  background: var(--hf-overlay-black-5);
  box-shadow: inset 0 0 0 1px rgba(var(--accent-rgb), 0.1);
}

.wsp-preview {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-xs);
  height: 84px;
  border: 1px solid rgba(var(--accent-rgb), 0.28);
  background: rgba(var(--accent-rgb), 0.08);
  transition: border-radius var(--hf-motion-md) var(--hf-ease-base), box-shadow var(--hf-motion-md) var(--hf-ease-base), background var(--hf-motion-md) var(--hf-ease-base);
}

.wsp-preview.is-shadow {
  box-shadow: 0 8px 18px rgba(0, 0, 0, 0.32);
  background: linear-gradient(160deg, rgba(var(--accent-rgb), 0.22), rgba(var(--accent-rgb), 0.06));
}

.wsp-preview.is-pixel {
  border-width: 2px;
  border-radius: 0 !important;
  box-shadow: 3px 3px 0 rgba(var(--accent-rgb), 0.35);
}

.wsp-icon { font-size: var(--hf-icon-md); }
.wsp-name { font-size: var(--hf-f-xs); }

.wsp-variant-tag {
  position: absolute;
  right: 6px;
  top: 6px;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.18);
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.wsp-variants { display: flex; gap: var(--hf-s-xs); }

.wsp-variants button {
  flex: 1;
  padding: var(--hf-s-xs) 0;
  border: none;
  border-radius: var(--hf-r-xs);
  background: var(--hf-overlay-black-7);
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: background var(--hf-motion-sm) var(--hf-ease-base), color var(--hf-motion-sm) var(--hf-ease-base);
}

.wsp-variants button.active { background: var(--accent); color: var(--bg-primary); font-weight: var(--hf-fw-semibold); }

.wsp-kind-reset {
  align-self: flex-end;
  border: none;
  background: none;
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}

.wsp-kind-reset:hover { color: var(--text-primary); }

.wsp-reset {
  display: block;
  margin: var(--hf-s-lg) auto 0;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.24);
  border-radius: var(--hf-r-sm);
  background: none;
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}

.wsp-reset:hover { color: var(--text-primary); }
</style>
