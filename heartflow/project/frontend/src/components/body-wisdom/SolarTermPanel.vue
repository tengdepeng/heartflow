<template>
  <section class="stp" aria-label="节气养生">
    <div class="hf-panel-head stp-head">
      <span class="hf-panel-title stp-title">☀️ 节气养生</span>
      <span class="hf-panel-sub stp-sub">二十四节气养生日历 · 当前节气建议 · 节气打卡</span>
    </div>

    <!-- 当前节气 -->
    <div class="stp-block">
      <span class="stp-block-label">当前节气</span>
      <div class="stp-current">
        <span class="stp-season-icon">{{ seasonMeta.icon }}</span>
        <div class="stp-current-body">
          <strong class="stp-current-name">{{ current.name }} · {{ current.season }}季</strong>
          <span class="stp-current-theme">{{ current.theme }}</span>
          <span class="stp-current-meta">六气 {{ current.sixQi }} · 五行属{{ current.element }}</span>
        </div>
        <span v-if="next" class="stp-days">距{{ next.name }} {{ daysToNext }} 天</span>
      </div>
      <p v-if="insights.transition" class="stp-transition">{{ insights.transition }}</p>
      <div class="stp-highlights">
        <span v-for="h in insights.highlights" :key="h" class="stp-highlight">{{ h }}</span>
      </div>
    </div>

    <!-- 养生建议 -->
    <div class="stp-block">
      <span class="stp-block-label">养生建议 · {{ current.name }}</span>
      <div class="stp-advice">
        <div class="stp-advice-item">
          <span class="stp-advice-icon">🥗</span>
          <div class="stp-advice-body">
            <strong class="stp-advice-title">饮食</strong>
            <p v-for="d in current.diet" :key="d" class="stp-advice-line">{{ d }}</p>
          </div>
        </div>
        <div class="stp-advice-item">
          <span class="stp-advice-icon">🏃</span>
          <div class="stp-advice-body">
            <strong class="stp-advice-title">运动</strong>
            <p v-for="e in current.exercise" :key="e" class="stp-advice-line">{{ e }}</p>
          </div>
        </div>
        <div class="stp-advice-item">
          <span class="stp-advice-icon">💆</span>
          <div class="stp-advice-body">
            <strong class="stp-advice-title">穴位</strong>
            <p v-for="a in current.acupressure" :key="a.point" class="stp-advice-line">
              {{ a.point }} · {{ a.location }} · {{ a.benefit }}
            </p>
          </div>
        </div>
        <div class="stp-advice-item">
          <span class="stp-advice-icon">🛏</span>
          <div class="stp-advice-body">
            <strong class="stp-advice-title">起居</strong>
            <p v-for="l in current.lifestyle" :key="l" class="stp-advice-line">{{ l }}</p>
          </div>
        </div>
        <div class="stp-advice-item">
          <span class="stp-advice-icon">🧘</span>
          <div class="stp-advice-body">
            <strong class="stp-advice-title">情志</strong>
            <p v-for="e in current.emotional" :key="e" class="stp-advice-line">{{ e }}</p>
          </div>
        </div>
        <div class="stp-advice-item">
          <span class="stp-advice-icon">🚫</span>
          <div class="stp-advice-body">
            <strong class="stp-advice-title">禁忌</strong>
            <p v-for="t in current.taboo" :key="t" class="stp-advice-line">{{ t }}</p>
          </div>
        </div>
      </div>
    </div>

    <!-- 节气打卡 -->
    <div class="stp-block">
      <span class="stp-block-label">节气打卡 · 今年 {{ stats.total }} 次</span>
      <div class="stp-checkin-row">
        <button
          class="stp-checkin-btn"
          :class="{ done: checkedIn }"
          :disabled="checkedIn"
          @click="toggleCheckIn"
        >
          {{ checkedIn ? '✅ 已打卡 ' + current.name : '☑ 打卡 ' + current.name }}
        </button>
        <input v-model="checkInNote" class="stp-input" placeholder="打卡备注（可选）" />
      </div>
      <div v-if="stats.records.length" class="stp-checkin-list">
        <div v-for="r in stats.records" :key="r.term" class="stp-checkin">
          <span class="stp-checkin-term">{{ r.term }}</span>
          <span class="stp-checkin-note">{{ r.note || '已打卡' }}</span>
          <span class="stp-checkin-time">{{ fmtDate(r.checkedAt) }}</span>
        </div>
      </div>
      <p v-else class="stp-empty">今年还没有节气打卡，从 {{ current.name }} 开始记录吧。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { getSolarTermStore } from '../../modules/body-wisdom/solar-term'
import {
  getCurrentSolarTerm,
  getNextSolarTerm,
  daysToNextSolarTerm,
  solarTermInsights,
  SOLAR_SEASON_META,
} from '../../modules/body-wisdom/solar-term'

const store = getSolarTermStore()

const current = getCurrentSolarTerm()
const next = getNextSolarTerm(current.name)
const daysToNext = daysToNextSolarTerm(current.name)
const insights = solarTermInsights()
const seasonMeta = SOLAR_SEASON_META[current.season]

const checkInNote = ref('')
const checkedIn = computed(() => store.isCheckedIn(current.name))
const stats = computed(() => store.checkInStats.value)

function toggleCheckIn() {
  if (checkedIn.value) return
  store.checkIn(current.name, checkInNote.value.trim())
  checkInNote.value = ''
}

function fmtDate(iso: string): string {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()}`
}
</script>

<style scoped>
.stp {
  --text: #e8ece4;
  /* Step3 纯字面量收编：本地 RGB 通道，alpha 写在使用处；深底取值=原字面量 ⇒ 零视觉变化 */
  --st-sage-rgb: 138, 154, 122;
  --st-sage-dark-rgb: 120, 140, 120;
  --st-terra-rgb: 196, 106, 90;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border: 1px solid var(--border);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface, rgba(var(--hf-white-rgb), 0.03));
}
.stp-head {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.stp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text, #e8ece4);
}
.stp-sub {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.stp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}
.stp-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text, var(--accent));
}
.stp-current {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}
.stp-season-icon {
  font-size: var(--hf-icon-xl);
}
.stp-current-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  flex: 1;
}
.stp-current-name {
  font-size: var(--hf-f-base);
  color: var(--text, #e8ece4);
}
.stp-current-theme,
.stp-current-meta {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.stp-days {
  font-size: var(--hf-f-xs);
  color: var(--accent-text, var(--accent));
  white-space: nowrap;
}
.stp-transition {
  font-size: var(--hf-f-xs);
  color: rgb(var(--st-terra-rgb));
}
[data-bg='light'] .stp { --st-terra-rgb: 156, 74, 60; }
.stp-highlights {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.stp-highlight {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--st-sage-rgb), 0.15);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.stp-advice {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.stp-advice-item {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: flex-start;
}
.stp-advice-icon {
  font-size: var(--hf-icon-sm);
}
.stp-advice-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.stp-advice-title {
  font-size: var(--hf-f-xs);
  color: var(--text, #e8ece4);
}
.stp-advice-line {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  margin: 0;
}
.stp-checkin-row {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: center;
}
.stp-checkin-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid rgba(var(--st-sage-rgb), 0.4);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--accent-text, var(--accent));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.stp-checkin-btn.done {
  border-color: rgba(var(--st-sage-rgb), 0.6);
  background: rgba(var(--st-sage-rgb), 0.15);
}
.stp-input {
  flex: 1;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid rgba(var(--st-sage-dark-rgb), 0.25);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-black-7);
  color: var(--text, #e8ece4);
  font-size: var(--hf-f-xs);
}
.stp-checkin-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.stp-checkin {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: center;
  font-size: var(--hf-f-xs);
}
.stp-checkin-term {
  color: var(--accent-text, var(--accent));
  min-width: 48px;
}
.stp-checkin-note {
  color: var(--text, #e8ece4);
  flex: 1;
}
.stp-checkin-time {
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
}
.stp-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-dim, rgba(var(--text-primary-rgb), 0.48));
  margin: 0;
}

/* W2 第24批：--text 令牌此前从未定义 ⇒ var(--text, #e8ece4) fallback 恒生效、浅底不翻转。
   根类补定义（深底值与 fallback 一致，值守恒），浅底翻深墨。 */
[data-bg="light"] .stp {
  --text: #2b2723;
}
</style>
