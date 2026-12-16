<template>
  <section class="ghp-panel" data-enter>
    <header class="hf-panel-head ghp-head">
      <h2 class="hf-panel-title ghp-title">花园状态</h2>
      <span class="ghp-season" :class="`ghp-season--${season}`">
        <span class="ghp-season-icon">{{ seasonIcon }}</span>
        {{ seasonLabel }}
      </span>
    </header>

    <div class="ghp-metrics">
      <div class="ghp-metric">
        <span class="ghp-metric-num">{{ collection.completionRate }}<i>%</i></span>
        <span class="ghp-metric-label">图鉴收藏</span>
        <span class="ghp-metric-sub">{{ collection.unlocked.length }} / {{ collection.total }} 品种</span>
      </div>
      <div class="ghp-metric">
        <span class="ghp-metric-num">{{ health.score }}</span>
        <span class="ghp-metric-label">花园健康度</span>
        <span
          class="ghp-level"
          :class="`ghp-level--${health.level.key}`"
          :style="{ '--ghp-level-src': health.level.color }"
        >{{ health.level.label }}</span>
      </div>
    </div>

    <ul class="ghp-varieties">
      <li
        v-for="item in varietyDisplay"
        :key="item.emotion"
        class="ghp-var-row"
      >
        <span class="ghp-var-icon">{{ emotionMeta(item.emotion).icon }}</span>
        <span class="ghp-var-label">{{ emotionMeta(item.emotion).label }}</span>
        <span class="ghp-var-dot" :style="dotStyle(item.variety)" />
        <span
          v-if="item.variety"
          class="ghp-var-name"
          :class="`ghp-rarity--${item.variety.rarity}`"
        >
          {{ item.variety.chineseName }}
          <i class="ghp-rarity-tag">{{ rarityLabel(item.variety.rarity) }}</i>
        </span>
        <span v-else class="ghp-var-empty">尚未绽放</span>
        <span v-if="item.variety" class="ghp-var-size">{{ sizeLabel(item.variety) }}</span>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  useEmotionBridge,
  EMOTION_OPTIONS,
} from '../modules/emotion/emotion-bridge'
import type { EmotionType, FlowerVariety } from '../modules/emotion/emotion-bridge'
import { getVarietySize } from '../modules/emotion/flower-variety'

const bridge = useEmotionBridge()
const gardenState = bridge.gardenState
const health = bridge.emotionHealth

const collection = computed(() => gardenState.value.collection)
const varietyDisplay = computed(() => gardenState.value.varietyDisplay)
const season = computed(() => gardenState.value.season)

const SEASON_MAP: Record<string, { label: string; icon: string }> = {
  spring: { label: '春日', icon: '🌸' },
  summer: { label: '盛夏', icon: '🌻' },
  autumn: { label: '秋实', icon: '🍁' },
  winter: { label: '寒冬', icon: '❄' },
}
const seasonLabel = computed(() => SEASON_MAP[season.value]?.label ?? '春日')
const seasonIcon = computed(() => SEASON_MAP[season.value]?.icon ?? '🌸')

const RARITY_MAP: Record<string, string> = {
  common: '普通',
  uncommon: '稀少',
  rare: '珍稀',
  legendary: '传奇',
}
function rarityLabel(r: string): string {
  return RARITY_MAP[r] ?? r
}
function emotionMeta(type: EmotionType): { icon: string; label: string } {
  const opt = EMOTION_OPTIONS.find(o => o.type === type)
  return { icon: opt?.icon ?? '🌿', label: opt?.label ?? type }
}
function dotStyle(variety: FlowerVariety | null): Record<string, string> {
  if (!variety) return { background: 'transparent', border: '1px dashed rgba(255,255,255,0.25)' }
  return { background: variety.petalColor }
}
// 品种成熟尺寸（growthProgress=1 取 sizeRange 上限），在品种目录展示
function sizeLabel(variety: FlowerVariety | null): string {
  if (!variety) return '—'
  return `×${getVarietySize(variety, 1).toFixed(1)}`
}
</script>

<style scoped>
.ghp-panel {
  margin: var(--hf-s-lg) 0;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
  backdrop-filter: blur(6px);
}
.ghp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-md);
}
.ghp-title {
  margin: 0;
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.04em;
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92);
}
.ghp-season {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-sm);
  color: var(--bg-elevated);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1);
}
.ghp-season--spring { color: #f3a6c0; }
.ghp-season--summer { color: var(--warning); }
.ghp-season--autumn { color: #e08a4a; }
.ghp-season--winter { color: #9fc6e0; }
.ghp-metrics {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-lg);
}
.ghp-metric {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  background: var(--bg-surface);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
}
.ghp-metric-num {
  font-size: var(--hf-f-2xl);
  font-weight: var(--hf-fw-bold);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.95);
  line-height: 1.1;
}
.ghp-metric-num i {
  font-size: var(--hf-f-base);
  font-style: normal;
  margin-left: var(--hf-s-xxs);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.55);
}
.ghp-metric-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.8);
}
.ghp-metric-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.5);
}
.ghp-varieties {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.ghp-var-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.025);
}
.ghp-var-icon {
  font-size: var(--hf-icon-sm);
  width: 20px;
  text-align: center;
}
.ghp-var-label {
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.8);
  width: 52px;
  flex-shrink: 0;
}
.ghp-var-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  flex-shrink: 0;
  box-shadow: 0 0 8px rgba(255, 255, 255, 0.15);
}
.ghp-var-name {
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.9);
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
}
.ghp-rarity-tag {
  font-style: normal;
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
  color: var(--hf-surface);
}
.ghp-rarity--rare .ghp-rarity-tag { color: #9fc6ff; background: rgba(159, 198, 255, 0.14); }
.ghp-rarity--legendary .ghp-rarity-tag { color: var(--warning); background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.16); }
.ghp-rarity--uncommon .ghp-rarity-tag { color: #8fe0b0; background: rgba(143, 224, 176, 0.14); }
.ghp-var-empty {
  font-size: var(--hf-f-xs);
  /* W2 第47批：alpha 0.35 ⇒ 深底 3.22；提到 0.75（实测深 10.21）。 */
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.75);
  font-style: italic;
}
.ghp-var-size {
  margin-left: auto;
  padding-left: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.4);
  flex-shrink: 0;
}
/* W2 第十四批：健康度等级色改由「语义类 + CSS 令牌」承载。
   原实现用 :style="{ color: health.level.color }" 内联注入色值 —— 内联样式优先级高于
   任何作者样式表规则，导致浅底无法翻深；且 5 档等级色在浅底真实卡底（#faf9f7）上
   实测对比度 1.62~4.43，全部不达 WCAG AA 4.5:1（探针只捕到当前档「需要灌溉」4.44）。
   改法：
     · 深底色值仍由模块内联注入 --ghp-level-src（保留单一真源，深底渲染逐字节不变）；
     · 浅底按档给同色相翻深版（HSL 压明度，色相不变），实测 ≥5.0:1（#faf9f7 卡底）。
   令牌 --w2-ghp-level-fg 为浅底专用；未定义时回落到深底内联值。 */
.ghp-level {
  font-size: var(--hf-f-xs);
  color: var(--w2-ghp-level-fg, var(--ghp-level-src, #95a5a6));
}
.ghp-level--thirsty { --w2-ghp-level-fg: #d06868; }
[data-bg="light"] .ghp-level--sunny   { --w2-ghp-level-fg: #87650b; }
[data-bg="light"] .ghp-level--breeze  { --w2-ghp-level-fg: #34728d; }
[data-bg="light"] .ghp-level--cloudy  { --w2-ghp-level-fg: #735fa6; }
[data-bg="light"] .ghp-level--thirsty { --w2-ghp-level-fg: #b94343; }
[data-bg="light"] .ghp-level--sowing  { --w2-ghp-level-fg: #5e6f70; }
/* W2 第十三批：浅底对比度翻深（深底基准色不变，覆写限定 [data-bg="light"]） */
[data-bg="light"] .ghp-title { color: var(--text-primary); }
[data-bg="light"] .ghp-var-label { color: var(--text-secondary); }
[data-bg="light"] .ghp-var-empty { color: var(--text-secondary); }
[data-bg="light"] .ghp-metric-sub { color: var(--text-secondary); }
[data-bg="light"] .ghp-metric-label { color: var(--text-secondary); }
[data-bg="light"] .ghp-metric-num { color: var(--text-primary); }
[data-bg="light"] .ghp-metric-num i { color: var(--text-secondary); }
</style>
