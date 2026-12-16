<template>
  <!-- 五运六气 · 精确层（默认关：只呈现传统历法推算事实，非医疗诊断/处方） -->
  <section class="fmp" aria-label="五运六气精确推算">
    <div class="hf-panel-head fmp-head">
      <span class="hf-panel-title fmp-title">🜀 五运六气 · 历法推算</span>
      <button
        type="button"
        class="fmp-toggle"
        :aria-pressed="enabled ? 'true' : 'false'"
        :aria-label="enabled ? '关闭五运六气精确推算' : '开启五运六气精确推算'"
        data-test="fmp-toggle"
        @click="toggle"
      >{{ enabled ? '● 已开启' : '○ 默认关闭' }}</button>
    </div>

    <template v-if="enabled">
      <div v-if="movement" class="fmp-result" data-test="fmp-result">
        <div class="fmp-year">
          <span class="fmp-year-num">{{ movement.year }} 年</span>
          <span class="fmp-year-ganzhi">{{ movement.heavenlyStem }}{{ movement.earthlyBranch }}</span>
        </div>
        <dl class="fmp-grid">
          <div class="fmp-item">
            <dt>大运</dt>
            <dd>{{ elementLabel[movement.greatMovement] }}运{{ movement.isExcess ? '太过' : '不及' }}</dd>
          </div>
          <div class="fmp-item">
            <dt>司天 / 在泉</dt>
            <dd>{{ movement.celestialManager }} / {{ movement.terrestrialSpring }}</dd>
          </div>
          <div class="fmp-item">
            <dt>主运 / 客运</dt>
            <dd>{{ movement.hostMovement }} / {{ movement.guestMovement }}</dd>
          </div>
          <div class="fmp-item">
            <dt>当前节气</dt>
            <dd>{{ movement.currentTerm }}</dd>
          </div>
          <div class="fmp-item">
            <dt>主气 / 客气</dt>
            <dd>{{ movement.currentHostQi }} / {{ movement.currentGuestQi }}</dd>
          </div>
        </dl>
        <p class="fmp-basis">推算依据：年干支定大运、年支定司天在泉、节气定主客气（本地历法规则，无网络）。</p>
        <p class="fmp-disclaimer">传统历法推算，仅供文化参考；不构成医疗诊断、处方或治疗承诺。</p>
      </div>
      <p v-else class="fmp-empty">暂无推算结果。</p>
    </template>
    <p v-else class="fmp-hint">开启后按精确历法展示本年五运六气推算（默认关闭，不改变既有养生口径）。</p>
  </section>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { getKV, setKV } from '../../engine/storage/kv'
import { useFiveMovements, type YearlyMovement } from '../../modules/body-wisdom/five-movements'
import type { FiveElement } from '../../modules/body-wisdom/types'

const KEY = 'hf:body-wisdom:five-movements-on'

const enabled = ref(false)
const movement = ref<YearlyMovement | null>(null)
const elementLabel: Record<FiveElement, string> = { wood: '木', fire: '火', earth: '土', metal: '金', water: '水' }
const { calculateYearlyMovement } = useFiveMovements()

onMounted(() => {
  enabled.value = getKV<boolean>(KEY, false)
  if (enabled.value) movement.value = calculateYearlyMovement(new Date().getFullYear())
})

function toggle() {
  enabled.value = !enabled.value
  setKV(KEY, enabled.value)
  if (enabled.value && !movement.value) movement.value = calculateYearlyMovement(new Date().getFullYear())
}
</script>

<style scoped>
.fmp {
  margin: var(--hf-s-xl) 0;
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.14);
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.05), transparent 70%);
}
.fmp-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); }
.fmp-title { font-size: var(--hf-f-md); font-weight: 600; color: var(--text-primary); }
.fmp-toggle {
  padding: 4px 12px; border-radius: 999px; cursor: pointer;
  font-size: var(--hf-f-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: transparent; color: var(--accent-text);
}
.fmp-toggle:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.fmp-hint, .fmp-empty { margin: var(--hf-s-sm) 0 0; font-size: var(--hf-f-xs); color: var(--text-secondary); }
.fmp-result { margin-top: var(--hf-s-md); }
.fmp-year { display: flex; align-items: baseline; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }
.fmp-year-num { font-size: var(--hf-f-lg); font-weight: 700; color: var(--text-primary); }
.fmp-year-ganzhi { font-size: var(--hf-f-md); color: var(--accent-text); }
.fmp-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: var(--hf-s-sm); margin: 0; }
.fmp-item { padding: var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(var(--accent-rgb), 0.06); }
.fmp-item dt { font-size: var(--hf-f-xs); color: var(--text-secondary); margin-bottom: 2px; }
.fmp-item dd { margin: 0; font-size: var(--hf-f-sm); color: var(--text-primary); }
.fmp-basis { margin: var(--hf-s-sm) 0 0; font-size: var(--hf-f-xs); color: var(--text-secondary); }
.fmp-disclaimer {
  margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs);
  color: var(--text-secondary); opacity: 0.85;
}
[data-bg="light"] .fmp { border-color: rgba(var(--hf-ink-azure-32-20-123-rgb), 0.16); background: linear-gradient(135deg, rgba(var(--hf-ink-azure-32-20-123-rgb), 0.04), transparent 70%); }
[data-bg="light"] .fmp-item { background: rgba(var(--hf-ink-azure-32-20-123-rgb), 0.05); }
</style>
