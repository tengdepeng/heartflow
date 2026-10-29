<template>
  <div class="aura-theme-picker">
    <!-- 总开关：启用 / 关闭氛围层 -->
    <div
      class="atp-enable"
      role="switch"
      :aria-checked="enabled"
      tabindex="0"
      @click="toggleEnabled"
      @keydown.enter="toggleEnabled"
      @keydown.space.prevent="toggleEnabled"
    >
      <div class="atp-enable__info">
        <span class="atp-enable__label">启用氛围层</span>
        <span class="atp-enable__desc">{{ enabled ? '当前主题 · ' + currentName : '关闭后回到纯净界面' }}</span>
      </div>
      <span class="switch" :class="{ on: enabled }" aria-hidden="true">
        <span class="switch-knob"></span>
      </span>
    </div>

    <!-- 六类主题色卡 -->
    <div class="atp-grid">
      <button
        v-for="t in themeList"
        :key="t.id"
        type="button"
        class="atp-card"
        :class="{ 'is-active': enabled && t.id === themeId }"
        @click="pick(t.id)"
      >
        <span class="atp-card__swatch" :style="{ background: t.accent }"></span>
        <span class="atp-card__body">
          <span class="atp-card__name">{{ t.name }}</span>
          <span class="atp-card__desc">{{ t.desc }}</span>
        </span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useAura } from './auraLayer'
import { THEME_META, THEME_ORDER } from './themes'
import type { AuraThemeId } from './types'

const { enabled, themeId, setEnabled, setTheme } = useAura()

const themeList = computed(() =>
  THEME_ORDER.map((id) => ({
    id,
    name: THEME_META[id].name,
    desc: THEME_META[id].description,
    accent: THEME_META[id].defaults.accent,
  })),
)

const currentName = computed(() => THEME_META[themeId.value]?.name ?? '')

function pick(id: AuraThemeId): void {
  setTheme(id)
  if (!enabled.value) setEnabled(true)
}
function toggleEnabled(): void {
  setEnabled(!enabled.value)
}
</script>

<style scoped>
/* =========================================================
   AuraThemePicker · 共享氛围主题选择器
   复用项目琥珀金设计令牌，可嵌入设置页 / 幕僚阁等任意面板。
   ========================================================= */
.aura-theme-picker {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}

/* ---- 启用总开关行 ---- */
.atp-enable {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.03);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}
.atp-enable:hover {
  background: rgba(var(--accent-rgb), 0.06);
  border-color: rgba(var(--accent-rgb), 0.14);
}
.atp-enable__info {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}
.atp-enable__label {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--hf-ink-warm-255-240-224-rgb), 0.9);
}
.atp-enable__desc {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

/* ---- 主题色卡网格 ---- */
.atp-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--hf-s-sm);
}
.atp-card {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.03);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  cursor: pointer;
  text-align: left;
  font-family: inherit;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}
.atp-card:hover {
  background: rgba(var(--accent-rgb), 0.07);
  border-color: rgba(var(--accent-rgb), 0.16);
}
.atp-card.is-active {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.32);
  box-shadow: 0 0 0 1px rgba(var(--accent-rgb), 0.18) inset;
}
.atp-card__swatch {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  flex: none;
  box-shadow: 0 0 10px currentColor;
}
.atp-card__body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}
.atp-card__name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--hf-ink-warm-255-240-224-rgb), 0.9);
  letter-spacing: 0.5px;
}
.atp-card__desc {
  font-size: var(--hf-f-micro);
  line-height: 1.4;
  color: rgba(var(--accent-text-rgb), 0.85);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ---- 开关（本地 scoped，不依赖外部 .switch） ---- */
.switch {
  /* 原为 <button>（默认 inline-block）；改为纯装饰 <span> 后必须显式声明，
     否则 inline 盒不生效 width/height ⇒ 开关盒塌陷成一条线 */
  display: inline-block;
  position: relative;
  width: 40px;
  height: 22px;
  border-radius: var(--hf-r-pill);
  border: none;
  background: var(--hf-overlay-white-7);
  cursor: pointer;
  flex: none;
  transition: background var(--hf-motion-lg) var(--hf-ease-base);
}
.switch.on {
  background: var(--accent);
}
.switch-knob {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--hf-white);
  transition: transform var(--hf-motion-lg) var(--hf-ease-base);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
}
.switch.on .switch-knob {
  transform: translateX(18px);
}

@media (max-width: 520px) {
  .atp-grid {
    grid-template-columns: 1fr;
  }
}
</style>
