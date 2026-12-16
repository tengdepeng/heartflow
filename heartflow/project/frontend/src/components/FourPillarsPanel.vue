<template>
  <section class="sm-panel" aria-label="四柱画像">
    <div class="hf-panel-head sm-panel-head">
      <span class="hf-panel-title sm-panel-title">🧭 四柱画像</span>
      <span class="hf-panel-sub sm-panel-sub">自我映射 · 非命理</span>
    </div>

    <!-- 出生信息 -->
    <div class="sm-block">
      <span class="sm-block-label">出生信息</span>
      <div class="sm-row">
        <input v-model.number="birth.year" type="number" class="sm-input sm-num" placeholder="年" />
        <input v-model.number="birth.month" type="number" min="1" max="12" class="sm-input sm-num" placeholder="月" />
        <input v-model.number="birth.day" type="number" min="1" max="31" class="sm-input sm-num" placeholder="日" />
        <input v-model.number="birth.hour" type="number" min="0" max="23" class="sm-input sm-num" placeholder="时" />
        <button class="hf-btn" @click="resetBirth">重置</button>
      </div>
      <div class="sm-row">
        <span class="sm-chip">生肖 {{ zodiac }}</span>
        <span class="sm-chip">星座 {{ constellation }}</span>
      </div>
    </div>

    <!-- 四柱 -->
    <div class="sm-pillars">
      <div v-for="p in profile.pillars" :key="p.label" class="sm-pillar" :style="{ borderColor: p.color + '44' }">
        <span class="sm-pillar-icon" :style="{ background: p.color + '22' }">{{ p.icon }}</span>
        <span class="sm-pillar-label" :style="{ color: p.color }">{{ p.label }}</span>
        <strong class="sm-pillar-keyword">{{ p.keyword }}</strong>
        <span class="sm-pillar-desc">{{ p.description }}</span>
      </div>
    </div>

    <!-- 总评 -->
    <div class="sm-block">
      <span class="sm-block-label">整体图景</span>
      <p class="sm-overall">{{ profile.overall }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue'
import { computeFourPillars, defaultBirthData, zodiacForYear, constellationFor } from '../modules/self-mirror'
import type { BirthData } from '../modules/self-mirror'

const birth = reactive<BirthData>(defaultBirthData())
const profile = computed(() => computeFourPillars(birth))
const zodiac = computed(() => zodiacForYear(birth.year))
const constellation = computed(() => constellationFor(birth))

function resetBirth() {
  const d = defaultBirthData()
  birth.year = d.year
  birth.month = d.month
  birth.day = d.day
  birth.hour = d.hour
}
</script>

<style scoped>
.sm-panel {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.42);
  border: 1px solid var(--hf-overlay-white-4);
  backdrop-filter: blur(10px);
}

.sm-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.sm-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}

.sm-panel-sub {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: var(--text-low);
}

.sm-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}

.sm-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-medium);
}

.sm-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.sm-input {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--hf-overlay-white-7);
  background: var(--hf-overlay-white-2);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.9);
  outline: none;
}

.sm-input:focus {
  border-color: rgba(var(--accent-rgb), 0.85);
}

.sm-num {
  width: 64px;
}

.sm-btn {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.35);
  background: rgba(var(--accent-rgb), 0.12);
  color: rgba(var(--accent-text-rgb), 0.9);
  cursor: pointer;
}

.sm-btn:hover {
  background: rgba(var(--accent-rgb), 0.22);
}

.sm-chip {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-white-3);
  color: var(--text-medium);
}

.sm-pillars {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: var(--hf-s-sm);
}

.sm-pillar {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}

.sm-pillar-icon {
  font-size: var(--hf-icon-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
}

.sm-pillar-label {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  /* W2 deep: inline p.color purple #8e44ad only 3.17; override via local var, light keeps deep ink. */
  color: var(--w2-sm-pillar-label-fg, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.9)) !important;
}

.sm-pillar-keyword {
  font-size: var(--hf-f-base);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}

.sm-pillar-desc {
  font-size: var(--hf-f-micro);
  line-height: 1.5;
  color: var(--text-low);
}

.sm-overall {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.8);
}

@media (max-width: 480px) {
  .sm-pillars {
    grid-template-columns: 1fr;
  }
}

/* 第57批 A4：.sm-panel rgba(--,0.42) 浅底叠中灰 rgb(148,148,148)；sub/legend α 文字 4.26~4.41。
   浅底翻卡底浅面 + 文字提 α 0.92；深底值守恒。 */
[data-bg="light"] .sm-panel { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.85); border-color: rgba(43, 38, 32, 0.14); }
[data-bg="light"] .sm-panel-sub { color: rgba(43, 38, 32, 0.92); }
[data-bg="light"] .sm-pillar-label { --w2-sm-pillar-label-fg: rgba(62, 52, 40, 0.9); }
</style>
