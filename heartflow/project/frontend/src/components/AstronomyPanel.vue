<template>
  <section class="astro-panel">
    <header class="hf-panel-head astro-head">
      <h4 class="hf-panel-title astro-title">🌌 天文日历 · 观星时节</h4>
      <p class="astro-hint">月相与天象皆由本地计算，无网络依赖</p>
    </header>

    <!-- 今日月相 -->
    <div class="astro-moon">
      <div class="astro-moon-icon" :style="{ filter: `drop-shadow(0 0 10px ${moonGlow})` }">{{ moon.icon }}</div>
      <div class="astro-moon-body">
        <span class="astro-moon-label">{{ moon.label }} · 月龄 {{ moon.age }} 天</span>
        <div class="astro-moon-bar">
          <span class="astro-moon-fill" :style="{ width: `${moon.illumination * 100}%`, background: moonGlow }"></span>
        </div>
        <span class="astro-moon-sub">照亮 {{ Math.round(moon.illumination * 100) }}%</span>
      </div>
    </div>

    <!-- 近期流星雨 -->
    <div class="astro-block">
      <h5 class="astro-block-title">☄️ 近期流星雨</h5>
      <ul v-if="showers.length" class="astro-list">
        <li v-for="s in showers" :key="s.id" class="astro-item">
          <span class="astro-item-icon">{{ s.icon }}</span>
          <div class="astro-item-main">
            <span class="astro-item-name">{{ s.name }}</span>
            <span class="astro-item-sub">{{ s.peakDate }} · ZHR {{ s.zhr }}</span>
          </div>
          <span class="astro-item-note">{{ s.note }}</span>
        </li>
      </ul>
      <p v-else class="astro-empty">近期无流星雨峰值。</p>
    </div>

    <!-- 近期日月食 -->
    <div class="astro-block">
      <h5 class="astro-block-title">🌒 近期日月食</h5>
      <ul v-if="eclipses.length" class="astro-list">
        <li v-for="(e, i) in eclipses" :key="i" class="astro-item">
          <span class="astro-item-icon">{{ e.icon }}</span>
          <div class="astro-item-main">
            <span class="astro-item-name">{{ e.label }}</span>
            <span class="astro-item-sub">{{ e.date }} · {{ e.visibility }}</span>
          </div>
        </li>
      </ul>
      <p v-else class="astro-empty">近期无日月食事件。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { getMoonPhase, getUpcomingMeteorShowers, getUpcomingEclipses } from '../modules/timeline/astronomy'

const now = new Date()

const moon = computed(() => getMoonPhase(now))
const moonGlow = computed(() => {
  const illum = moon.value.illumination
  return `rgba(212, 208, 255, ${0.35 + illum * 0.4})`
})
const showers = computed(() => getUpcomingMeteorShowers(now, 3))
const eclipses = computed(() => getUpcomingEclipses(now, 3))
</script>

<style scoped>
.astro-panel {
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.astro-head { margin-bottom: var(--hf-s-md); }
.astro-title { margin: 0; font-size: var(--hf-f-base); letter-spacing: 2px; color: rgba(var(--accent-rgb), 0.85); }
.astro-hint { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs); opacity: 0.6; }

.astro-moon {
  display: flex; align-items: center; gap: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-md); border-radius: var(--hf-r-md);
  background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.07);
  margin-bottom: var(--hf-s-md);
}
.astro-moon-icon { font-size: var(--hf-icon-2xl); line-height: 1; }
.astro-moon-body { flex: 1; display: flex; flex-direction: column; gap: var(--hf-s-xs); min-width: 0; }
.astro-moon-label { font-size: var(--hf-f-sm); color: #e8dcc8; }
.astro-moon-bar { height: 5px; border-radius: var(--hf-r-pill); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1); overflow: hidden; }
.astro-moon-fill { display: block; height: 100%; border-radius: var(--hf-r-pill); transition: width var(--hf-motion-2xl); }
.astro-moon-sub { font-size: var(--hf-f-xs); opacity: 0.55; }

.astro-block { margin-top: var(--hf-s-md); }
.astro-block-title { margin: 0 0 var(--hf-s-sm); font-size: var(--hf-f-xs); letter-spacing: 1px; color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent 3.53 -> accent-text; light override below */
.astro-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.astro-item {
  display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
}
.astro-item-icon { font-size: var(--hf-icon-sm); }
.astro-item-main { flex: 1; display: flex; flex-direction: column; gap: var(--hf-s-xxs); min-width: 0; }
.astro-item-name { font-size: var(--hf-f-xs); color: #e8dcc8; }
.astro-item-sub { font-size: var(--hf-f-xs); opacity: 0.6; }
.astro-item-note { font-size: var(--hf-f-xs); opacity: 0.65; max-width: 40%; text-align: right; }
.astro-empty { margin: 0; font-size: var(--hf-f-xs); opacity: 0.5; }
/* W2 第十三批：浅底对比度翻深（深底基准色不变，覆写限定 [data-bg="light"]） */
[data-bg="light"] .astro-item-name { color: var(--text-secondary); }
[data-bg="light"] .astro-item-sub { opacity: 1; color: var(--text-secondary); }
[data-bg="light"] .astro-item-note { opacity: 1; color: var(--text-secondary); }
[data-bg="light"] .astro-hint { opacity: 1; color: var(--text-secondary); }
[data-bg="light"] .astro-moon-label { color: var(--text-secondary); }
[data-bg="light"] .astro-moon-sub { opacity: 1; color: var(--text-secondary); }
[data-bg="light"] .astro-block-title { color: var(--accent-text, #1a4fb0); }
</style>
