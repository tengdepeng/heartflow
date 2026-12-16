<template>
  <section class="rlp">
    <div class="hf-panel-head rlp-head">
      <div class="rlp-title-wrap">
        <span class="hf-panel-title rlp-title">🧁 犒赏账本</span>
        <span class="hf-panel-sub rlp-sub">把兑现留下分量：成本、寄语、节奏与里程碑</span>
      </div>
    </div>

    <!-- 犒赏建议：由今日专注心流兑换而来 -->
    <div v-if="suggestion" class="rlp-suggest">
      <p class="rlp-suggest-kicker">今日已专注 {{ Math.round(todayFocusMinutes) }} 分钟，犒赏自己吧</p>
      <div class="rlp-suggest-main">
        <span class="rlp-suggest-icon">{{ suggestion.icon || '🎁' }}</span>
        <div class="rlp-suggest-body">
          <span class="rlp-suggest-title">{{ suggestion.title }}</span>
          <span v-if="suggestion.cost" class="rlp-suggest-cost">成本 {{ suggestion.cost }}</span>
        </div>
        <button class="rlp-suggest-redeem" @click="redeemSuggestion">兑现</button>
      </div>
      <input
        v-model="noteDraft"
        class="rlp-note-input"
        placeholder="此刻留一句兑现寄语（可选）"
        maxlength="60"
      />
      <span v-if="redeemedMsg" class="rlp-redeemed-msg">{{ redeemedMsg }}</span>
    </div>

    <!-- 账本统计 -->
    <div class="rlp-stats">
      <div class="rlp-stat"><b>{{ ledger.totalRedeemed }}</b><span>兑现次数</span></div>
      <div class="rlp-stat"><b>{{ ledger.totalCost }}</b><span>总成本</span></div>
      <div class="rlp-stat"><b>{{ ledger.cadenceDays ?? '—' }}</b><span>平均节奏(天)</span></div>
      <div class="rlp-stat"><b>{{ ledger.noteRate }}%</b><span>留过寄语</span></div>
    </div>

    <!-- 里程碑 -->
    <div class="rlp-milestones">
      <span class="rlp-milestone-label">犒赏里程碑</span>
      <span
        v-for="m in REWARD_MILESTONES"
        :key="m"
        class="rlp-milestone"
        :class="{ reached: milestones.reached.includes(m), next: milestones.next === m }"
      >{{ m }}次</span>
    </div>

    <!-- 按月分布 -->
    <div v-if="ledger.byMonth.length" class="rlp-months">
      <div v-for="m in ledger.byMonth.slice(0, 6)" :key="m.key" class="rlp-month" :title="`${m.label}：${m.count} 次`">
        <span class="rlp-month-label">{{ m.label }}</span>
        <div class="rlp-month-track">
          <div class="rlp-month-fill" :style="{ width: monthPct(m.count) }"></div>
        </div>
        <span class="rlp-month-count">{{ m.count }}</span>
      </div>
    </div>

    <!-- 最近兑现 -->
    <div v-if="ledger.recent.length" class="rlp-recent">
      <h4 class="rlp-section-title">最近兑现</h4>
      <ul class="rlp-recent-list">
        <li v-for="r in ledger.recent" :key="r.id" class="rlp-recent-item">
          <span class="rlp-recent-icon">{{ r.icon || '🎁' }}</span>
          <div class="rlp-recent-main">
            <span class="rlp-recent-title">{{ r.title }}</span>
            <span v-if="r.note" class="rlp-recent-note">「{{ r.note }}」</span>
          </div>
          <span class="rlp-recent-meta">{{ fmtDate(r.redeemedAt) }}</span>
        </li>
      </ul>
    </div>
    <p v-if="ledger.totalRedeemed === 0" class="rlp-empty">还没兑现过任何犒赏。先设一条奖励，好好对待自己。</p>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useSelfReward } from '../modules/self-reward'
import { getTodayFocusTime } from '../modules/timer'
import { rewardLedger, redemptionMilestones, suggestReward, REWARD_MILESTONES } from '../modules/self-reward/reward-machine'

const { rewards, redeem } = useSelfReward()
const noteDraft = ref('')
const redeemedMsg = ref('')
const tick = ref(0)

const todayFocusMinutes = computed(() => getTodayFocusTime() / 60000)
const ledger = computed(() => rewardLedger(rewards.value))
const milestones = computed(() => redemptionMilestones(rewards.value))
const suggestion = computed(() => {
  void tick.value
  return suggestReward(rewards.value, todayFocusMinutes.value)
})

function monthPct(count: number): string {
  const max = Math.max(1, ...ledger.value.byMonth.map((m) => m.count))
  return `${Math.max(8, Math.round((count / max) * 100))}%`
}

function redeemSuggestion() {
  if (!suggestion.value) return
  redeem(suggestion.value.id, { note: noteDraft.value || undefined })
  noteDraft.value = ''
  redeemedMsg.value = `已兑现「${suggestion.value.title}」· 好好享受这一刻`
  tick.value++
  setTimeout(() => { redeemedMsg.value = '' }, 4000)
}

function fmtDate(iso?: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return `${d.getFullYear()}年${d.getMonth() + 1}月`
}

onMounted(() => { tick.value++ })
</script>

<style scoped>
.rlp { display: flex; flex-direction: column; gap: var(--hf-s-md); margin-top: var(--hf-s-xs); }
.rlp-head { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.rlp-title { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); }
.rlp-sub { font-size: var(--hf-f-xs); color: var(--text-secondary); }

.rlp-suggest { display: flex; flex-direction: column; gap: var(--hf-s-sm); padding: var(--hf-s-md) var(--hf-s-md); border-radius: var(--hf-r-md); background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.07); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.3); }
.rlp-suggest-kicker { margin: 0; font-size: var(--hf-f-xs); color: var(--accent); }
.rlp-suggest-main { display: flex; align-items: center; gap: var(--hf-s-md); }
.rlp-suggest-icon { font-size: 1.6rem; }
.rlp-suggest-body { flex: 1; display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.rlp-suggest-title { font-size: var(--hf-f-base); color: var(--text-high); }
.rlp-suggest-cost { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.rlp-suggest-redeem { flex-shrink: 0; padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm); cursor: pointer; background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.18); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.45); color: var(--accent); font-size: var(--hf-f-xs); }
.rlp-suggest-redeem:hover { background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.3); }
.rlp-note-input { width: 100%; padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1); background: var(--bg-panel, #1a1612)); color: var(--text-high); font-size: var(--hf-f-xs); }
.rlp-redeemed-msg { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-232-192-96-rgb)); }

.rlp-stats { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; }
.rlp-stat { flex: 1; min-width: 90px; display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); padding: var(--hf-s-sm); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.07); }
.rlp-stat b { font-size: var(--hf-f-lg); font-weight: var(--hf-fw-semibold); color: var(--text-high); font-variant-numeric: tabular-nums; }
.rlp-stat span { font-size: var(--hf-f-xs); color: var(--text-secondary); }

.rlp-milestones { display: flex; align-items: center; gap: var(--hf-s-xs); flex-wrap: wrap; }
.rlp-milestone-label { font-size: var(--hf-f-xs); color: var(--text-secondary); margin-right: var(--hf-s-xs); }
.rlp-milestone { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1); color: var(--text-secondary); }
.rlp-milestone.reached { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.14); border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.45); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.rlp-milestone.next { background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.16); border-color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.5); color: var(--accent-text, var(--accent)); } /* W2: accent 3.7 on deep -> accent-text; light unchanged */

.rlp-months { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.rlp-month { display: flex; align-items: center; gap: var(--hf-s-sm); }
.rlp-month-label { flex: 0 0 48px; font-size: var(--hf-f-xs); color: var(--text-secondary); }
.rlp-month-track { flex: 1; height: 6px; border-radius: var(--hf-r-pill); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06); overflow: hidden; }
.rlp-month-fill { height: 100%; border-radius: var(--hf-r-pill); background: linear-gradient(90deg, rgb(var(--hf-ink-warm-232-192-96-rgb)), #d68a4a); }
.rlp-month-count { flex: 0 0 18px; font-size: var(--hf-f-xs); color: var(--text-medium); text-align: right; font-variant-numeric: tabular-nums; }

.rlp-section-title { margin: var(--hf-s-xs) 0; font-size: var(--hf-f-sm); color: var(--text-medium); }
.rlp-recent-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.rlp-recent-item { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: var(--bg-surface, rgba(255, 255, 255, 0.03)); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.07); }
.rlp-recent-icon { font-size: var(--hf-icon-micro); }
.rlp-recent-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.rlp-recent-title { font-size: var(--hf-f-sm); color: var(--text-high); }
.rlp-recent-note { font-size: var(--hf-f-xs); color: var(--text-secondary); font-style: italic; }
.rlp-recent-meta { flex-shrink: 0; font-size: var(--hf-f-xs); color: var(--text-secondary); }
.rlp-empty { margin: 0; font-size: var(--hf-f-xs); color: var(--text-secondary); opacity: var(--w2-rlp-empty-op, 1); }

/* W2 group-A: deep base drops the 0.8 opacity dilution; keep measured light value. */
[data-bg="light"] .rlp-empty { --w2-rlp-empty-op: 0.8; }
</style>