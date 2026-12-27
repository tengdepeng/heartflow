<script setup lang="ts">
import { ref, computed } from 'vue'
import { useAquarium, speciesById, growthStage, FISH_SPECIES, MAX_FISH } from '../modules/aquarium'

const { fish, fishCount, totalFeeds, todayFeeds, isEmpty, isFull, addFish, feed } = useAquarium()

const selectedSpecies = ref<string>(FISH_SPECIES[0].id)

const growthHint = computed(() => {
  if (isEmpty.value) return ''
  return fish.value.map((f) => `${f.name}·${growthStage(f.feedCount).label}`).join('  ')
})

function fishStyle(index: number, speciesId: string) {
  const sp = speciesById(speciesId)
  const back = index % 2 === 1
  return {
    top: `${12 + ((index * 37) % 62)}%`,
    animationDuration: `${9 + (index % 5) * 1.6}s`,
    animationDelay: `${-(index * 1.9)}s`,
    animationDirection: back ? 'reverse' : 'normal',
    '--aq-body': sp.color,
    '--aq-accent': sp.accent,
  } as Record<string, string>
}

function onAdd() {
  addFish(selectedSpecies.value)
}
</script>

<template>
  <section class="aq-panel">
    <header class="hf-panel-head aq-head">
      <div class="aq-head-text">
        <span class="aq-kicker">情绪花房 · 水族</span>
        <h3 class="hf-panel-title aq-title">电子水族箱</h3>
      </div>
      <span class="aq-count">{{ fishCount }} / {{ MAX_FISH }} 尾</span>
    </header>

    <div class="aq-tank" :class="{ 'is-empty': isEmpty }">
      <div class="aq-water" aria-hidden="true"></div>
      <div class="aq-bubbles" aria-hidden="true">
        <span v-for="n in 6" :key="n" class="aq-bubble" :style="{ left: `${8 + n * 14}%`, animationDelay: `${n * 0.8}s` }" />
      </div>

      <div
        v-for="(f, i) in fish"
        :key="f.id"
        class="aq-fish"
        :class="{ 'aq-fish--back': i % 2 === 1 }"
        :style="fishStyle(i, f.speciesId)"
      >
        <svg class="aq-fish-svg" viewBox="0 0 64 38" xmlns="http://www.w3.org/2000/svg">
          <path class="aq-fish-tail" d="M44 19 L60 8 L56 19 L60 30 Z" />
          <path class="aq-fish-body" d="M6 19 Q20 5 38 12 Q46 16 46 19 Q46 22 38 26 Q20 33 6 19 Z" />
          <circle class="aq-fish-eye" cx="18" cy="16" r="2.1" />
          <path class="aq-fish-stripe" d="M26 11 Q30 19 26 27" />
        </svg>
      </div>

      <p v-if="isEmpty" class="aq-empty">水中尚空，放养一尾吧。</p>
    </div>

    <div class="aq-controls">
      <div class="aq-species">
        <button
          v-for="sp in FISH_SPECIES"
          :key="sp.id"
          type="button"
          class="aq-species-btn"
          :class="{ 'is-active': selectedSpecies === sp.id }"
          :style="{ '--aq-body': sp.color }"
          @click="selectedSpecies = sp.id"
        >{{ sp.name }}</button>
      </div>
      <div class="aq-actions">
        <button class="hf-btn aq-btn--add" type="button" :disabled="isFull" @click="onAdd">放养一尾</button>
        <button class="hf-btn aq-btn--feed" type="button" :disabled="isEmpty" @click="feed">投食</button>
      </div>
    </div>

    <div class="aq-stats">
      <div class="aq-stat">
        <span class="aq-stat-num">{{ fishCount }}</span>
        <span class="aq-stat-label">鱼数</span>
      </div>
      <div class="aq-stat">
        <span class="aq-stat-num">{{ totalFeeds }}</span>
        <span class="aq-stat-label">累计投食</span>
      </div>
      <div class="aq-stat">
        <span class="aq-stat-num">{{ todayFeeds }}</span>
        <span class="aq-stat-label">今日投食</span>
      </div>
    </div>

    <p v-if="growthHint" class="aq-growth">{{ growthHint }}</p>
  </section>
</template>

<style scoped>
.aq-panel {
  margin: var(--hf-s-lg) 0;
  padding: var(--hf-s-lg) var(--hf-s-xl) var(--hf-s-xl);
  border: 1px solid rgba(var(--accent-rgb), .28);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(160deg, rgba(24, 44, 58, 0.55), rgba(18, 32, 44, 0.5));
  box-shadow: var(--hf-shadow-md);
  color: #dcecf5;
}

.aq-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-md);
}

.aq-kicker {
  font-size: var(--hf-f-xs);
  letter-spacing: 0.12em;
  color: #5aa9c9;
  opacity: 0.9;
}

.aq-title {
  margin: var(--hf-s-xxs) 0 0;
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: #eaf6f7;
}

.aq-count {
  flex: none;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(90, 169, 201, 0.16);
  font-size: var(--hf-f-xs);
  color: #a8d4e6;
  font-variant-numeric: tabular-nums;
}

.aq-tank {
  position: relative;
  height: 190px;
  border-radius: var(--hf-r-lg);
  overflow: hidden;
  border: 1px solid rgba(90, 169, 201, 0.22);
  background:
    linear-gradient(180deg, rgba(46, 104, 132, 0.5), rgba(14, 34, 48, 0.85));
}

.aq-water {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse at 30% 20%, rgba(150, 220, 245, 0.16), transparent 55%),
    radial-gradient(ellipse at 75% 80%, rgba(90, 169, 201, 0.14), transparent 60%);
  animation: aq-caustic 9s var(--hf-ease-in-out) infinite alternate;
}

@keyframes aq-caustic {
  0% { opacity: 0.75; transform: translateX(-2%); }
  100% { opacity: 1; transform: translateX(2%); }
}

.aq-bubbles { position: absolute; inset: 0; }

.aq-bubble {
  position: absolute;
  bottom: 6px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgba(200, 235, 250, 0.4);
  animation: aq-rise 7s var(--hf-ease-linear) infinite;
}

@keyframes aq-rise {
  0% { transform: translateY(0) scale(0.7); opacity: 0; }
  20% { opacity: 0.7; }
  100% { transform: translateY(-170px) scale(1.1); opacity: 0; }
}

.aq-fish {
  position: absolute;
  left: -14%;
  width: 54px;
  height: 32px;
  animation-name: aq-swim;
  animation-timing-function: var(--hf-ease-linear);
  animation-iteration-count: infinite;
  will-change: left;
}

.aq-fish--back .aq-fish-svg { transform: scaleX(-1); }

@keyframes aq-swim {
  0% { left: -14%; }
  100% { left: 114%; }
}

.aq-fish-svg { width: 100%; height: 100%; display: block; }

.aq-fish-body { fill: var(--aq-body); }
.aq-fish-tail { fill: var(--aq-body); opacity: 0.75; }
.aq-fish-eye { fill: #10202c; }
.aq-fish-stripe { fill: none; stroke: var(--aq-accent); stroke-width: 2.4; opacity: 0.65; stroke-linecap: round; }

.aq-empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  font-size: var(--hf-f-sm);
  color: #9dc2d4;
  letter-spacing: 0.05em;
}

.aq-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
  margin-top: var(--hf-s-md);
}

.aq-species { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; }

.aq-species-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), .3);
  border-radius: var(--hf-r-pill);
  background: var(--hf-overlay-black-6);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: border-color var(--hf-motion-sm) var(--hf-ease-base), color var(--hf-motion-sm) var(--hf-ease-base);
}

.aq-species-btn::before {
  content: '';
  display: inline-block;
  width: 7px;
  height: 7px;
  margin-right: var(--hf-s-xs);
  border-radius: 50%;
  background: var(--aq-body);
  vertical-align: middle;
}

.aq-species-btn.is-active {
  border-color: var(--aq-body);
  color: #eaf6f7;
  box-shadow: 0 0 0 1px var(--aq-body) inset;
}

.aq-actions { display: flex; gap: var(--hf-s-sm); }

.aq-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), .4);
  background: var(--hf-overlay-black-7);
  color: var(--accent-text);
  font-size: var(--hf-f-sm);
  cursor: pointer;
  transition: background var(--hf-motion-sm) var(--hf-ease-base), transform calc(var(--hf-motion-sm) - 30ms) var(--hf-ease-base);
}

.aq-btn:hover:not(:disabled) { background: rgba(var(--accent-rgb), .2); }
.aq-btn:active:not(:disabled) { transform: scale(0.95); }
.aq-btn:disabled { opacity: 0.4; cursor: not-allowed; }

.aq-btn--feed {
  border-color: rgba(var(--accent-rgb), .5);
  color: var(--accent-text);
}

.aq-btn--feed:hover:not(:disabled) { background: rgba(var(--accent-rgb), .2); }

.aq-stats {
  display: flex;
  justify-content: center;
  gap: var(--hf-s-2xl);
  margin-top: var(--hf-s-lg);
}

.aq-stat { display: flex; flex-direction: column; align-items: center; }

.aq-stat-num {
  font-size: var(--hf-f-2xl);
  font-weight: var(--hf-fw-bold);
  color: #eaf6f7;
  font-variant-numeric: tabular-nums;
}

.aq-stat-label {
  margin-top: var(--hf-s-xxs);
  font-size: var(--hf-f-xs);
  color: #8fb4c6;
  letter-spacing: 0.06em;
}

.aq-growth {
  margin: var(--hf-s-md) 0 0;
  text-align: center;
  font-size: var(--hf-f-xs);
  color: #8fb4c6;
  letter-spacing: 0.04em;
}
/* W2 第八批：浅底主题下的对比度收编（深底渲染逐字节不变）。
   本面板底随主题自适应，但文字硬编码深底专用浅色 ⇒ 浅底浅字压浅底
   （实测 1.0~2.66:1，全不达标；深底实测 0 违规）。
   浅底段改用墨色通道的深墨值（浅底实测 7.86~13.51:1）。 */
[data-bg="light"] .aq-title { color: rgb(var(--hf-ink-azure-236-238-252-rgb)); }
[data-bg="light"] .aq-species-btn { color: rgb(var(--hf-ink-azure-236-238-252-rgb)); }
[data-bg="light"] .aq-stat-num { color: rgb(var(--hf-ink-azure-236-238-252-rgb)); }
[data-bg="light"] .aq-btn { color: rgb(var(--hf-ink-azure-226-232-240-rgb)); }
[data-bg="light"] .aq-count { color: rgb(var(--hf-ink-azure-200-232-240-rgb)); }
[data-bg="light"] .aq-empty { color: rgb(var(--hf-ink-azure-200-232-240-rgb)); }
[data-bg="light"] .aq-stat-label { color: rgb(var(--hf-ink-azure-200-232-240-rgb)); }
[data-bg="light"] .aq-kicker { color: rgb(var(--hf-ink-azure-122-138-184-rgb)); }
</style>
