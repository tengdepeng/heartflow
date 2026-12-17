<template>
  <section class="qrb" data-test="quiet-recognition-bar" aria-label="今日被看见">
    <header class="qrb-head">
      <span class="qrb-title">今日被看见</span>
      <span v-if="data.todayCount" class="qrb-today" data-test="qrb-today">今天 +{{ data.todayCount }}</span>
      <span class="qrb-stance">{{ data.stance }}</span>
    </header>

    <div v-if="data.moments.length" class="qrb-moments" data-test="qrb-moments">
      <div v-for="m in data.moments" :key="m.id" class="qrb-moment">
        <span class="qrb-m-icon" aria-hidden="true">{{ m.icon }}</span>
        <span class="qrb-m-label">{{ m.label }}</span>
        <span class="qrb-m-title">{{ m.title }}</span>
        <span class="qrb-m-when">{{ m.when }}</span>
      </div>
    </div>
    <p v-else class="qrb-empty" data-test="qrb-empty">还没有被记下的足迹，慢慢来。</p>

    <p v-if="data.harvestCopy" class="qrb-harvest" data-test="qrb-harvest">{{ data.harvestCopy }}</p>
    <p v-if="data.rewardHint" class="qrb-reward" data-test="qrb-reward">{{ data.rewardHint }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { trackStorage } from '../engine/storage'
import { getLocalDateKey } from '../utils/time'
import { useAdvisorWitness } from '../modules/advisor/witness'
import { useSelfReward } from '../modules/self-reward/store'
import { redemptionMilestones } from '../modules/self-reward/reward-machine'
import { buildHarvestFeedbackCopy } from '../modules/garden/harvest-feedback'
import { useTimer } from '../resonance/bridges/timer'
import { buildQuietRecognition } from '../modules/companion/quiet-recognition'

const witness = useAdvisorWitness()
const selfReward = useSelfReward()
const timer = useTimer()

const data = computed(() => {
  trackStorage()
  const today = getLocalDateKey()
  const witnesses = witness.witnesses.value
  const stats = witness.getWitnessStats()
  const milestones = redemptionMilestones(selfReward.rewards.value)
  const focusCount = timer.todayCompletedCount ?? 0
  return buildQuietRecognition({
    today,
    witnesses,
    totalWitnessed: stats.totalWitnessed,
    unviewedCount: stats.totalWitnessed - witnesses.filter(w => w.viewed).length,
    redeemedCount: selfReward.stats.value.redeemed,
    nextMilestone: milestones.next,
    todayFocusCount: focusCount,
    harvestCopy: focusCount > 0 ? buildHarvestFeedbackCopy(focusCount) : '',
    limit: 3,
  })
})
</script>

<style scoped>
.qrb {
  --qrb-accent: var(--hf-accent, #d8a866);
  margin: var(--hf-s-sm, 12px) 0;
  padding: 10px 14px;
  border: 1px solid color-mix(in srgb, var(--qrb-accent) 18%, transparent);
  border-radius: 12px;
  background: color-mix(in srgb, var(--hf-panel, #1b2230) 88%, transparent);
}

.qrb-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}

.qrb-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--hf-text, #e8edf5);
}
.qrb-title::before { content: '✧'; margin-right: 6px; color: var(--qrb-accent); }

.qrb-today {
  padding: 1px 7px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--qrb-accent) 14%, transparent);
  color: var(--qrb-accent);
  font-size: var(--hf-f-micro);
}

.qrb-stance {
  font-size: var(--hf-f-micro);
  color: var(--hf-text-dim, #9aa7ba);
  opacity: .8;
}

.qrb-moments { display: flex; flex-direction: column; gap: 5px; }

.qrb-moment {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  min-width: 0;
}

.qrb-m-icon { flex: 0 0 auto; font-size: 14px; }
.qrb-m-label { flex: 0 0 auto; color: var(--qrb-accent); }
.qrb-m-title {
  flex: 1 1 auto;
  min-width: 0;
  color: var(--hf-text, #e8edf5);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.qrb-m-when { flex: 0 0 auto; color: var(--hf-text-dim, #9aa7ba); font-size: var(--hf-f-micro); }

.qrb-empty, .qrb-harvest, .qrb-reward {
  margin: 6px 0 0;
  font-size: 11px;
  color: var(--hf-text-dim, #9aa7ba);
}
.qrb-harvest { color: var(--qrb-accent); }
</style>
