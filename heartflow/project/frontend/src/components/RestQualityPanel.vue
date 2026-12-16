<template>
  <section class="rqp-panel" aria-label="息壤质量">
    <div class="hf-panel-head rqp-head">
      <span class="hf-panel-title rqp-title">🌿 息壤质量</span>
      <span class="hf-panel-status rqp-badge">{{ seasonLabel }}</span>
    </div>

    <!-- 统计摘要 -->
    <div class="rqp-block">
      <h3 class="rqp-block-title">统计摘要</h3>
      <div class="rqp-grid">
        <div class="rqp-cell">
          <b>{{ summary.totalRecords }}</b><span>总休憩</span>
        </div>
        <div class="rqp-cell">
          <b>{{ summary.totalDuration }}</b><span>总时长(分)</span>
        </div>
        <div class="rqp-cell">
          <b>{{ summary.avgMood }}</b><span>平均心情</span>
        </div>
        <div class="rqp-cell">
          <b>{{ summary.plantCount }}</b><span>植物</span>
        </div>
      </div>
    </div>

    <!-- 记录休憩 -->
    <div class="rqp-block">
      <h3 class="rqp-block-title">记录休憩</h3>
      <div class="rqp-form">
        <select v-model="activity" class="rqp-select" aria-label="休憩活动">
          <option v-for="p in practices" :key="p.id" :value="p.name">{{ p.icon }} {{ p.name }}</option>
        </select>
        <input
          v-model.number="duration"
          type="number"
          min="1"
          max="600"
          class="rqp-input"
          placeholder="时长(分)"
          aria-label="休憩时长"
        />
        <div class="rqp-mood" aria-label="心情">
          <button
            v-for="m in 5"
            :key="m"
            type="button"
            class="rqp-mood-btn"
            :class="{ 'rqp-mood-btn--on': mood === m }"
            @click="mood = m"
          >{{ m }}</button>
        </div>
        <input
          v-model="note"
          type="text"
          class="rqp-input rqp-input--wide"
          placeholder="备注(可选)"
          aria-label="休憩备注"
        />
        <button class="rqp-save" :disabled="!canRecord" @click="onRecord">记录</button>
      </div>
    </div>

    <!-- 本周质量 -->
    <div class="rqp-block">
      <h3 class="rqp-block-title">本周质量</h3>
      <div class="rqp-grid">
        <div class="rqp-cell">
          <b>{{ analysis.weeklyCount }}</b><span>本周次数</span>
        </div>
        <div class="rqp-cell">
          <b>{{ analysis.weeklyAvgRecovery }}</b><span>平均恢复</span>
        </div>
        <div class="rqp-cell">
          <b>{{ analysis.weeklyAvgMood }}</b><span>平均心情</span>
        </div>
        <div class="rqp-cell">
          <b>{{ analysis.diversityScore }}%</b><span>多样性</span>
        </div>
      </div>
      <div class="rqp-freq">
        <span class="rqp-freq-badge" :class="'rqp-freq-badge--' + analysis.restFrequency">{{ frequencyLabel }}</span>
        <span class="rqp-freq-text">连续 {{ analysis.streakDays }} 天 · 理想间隔 {{ analysis.idealRestInterval }} 小时</span>
      </div>
      <div class="rqp-top" v-if="analysis.topPractices.length">
        <span class="rqp-top-label">常用方式</span>
        <span v-for="t in analysis.topPractices" :key="t.practice" class="rqp-top-chip">{{ t.practice }} ×{{ t.count }}</span>
      </div>
      <ul class="rqp-suggestions">
        <li v-for="s in analysis.suggestions" :key="s" class="rqp-suggestion">
          <span class="rqp-suggestion-mark">✦</span>
          <span class="rqp-suggestion-text">{{ s }}</span>
        </li>
      </ul>
    </div>

    <!-- 植被养成 -->
    <div class="rqp-block">
      <h3 class="rqp-block-title">植被养成</h3>
      <template v-if="plants.length">
        <div v-for="plant in plants" :key="plant.id" class="rqp-plant">
          <span class="rqp-plant-emoji">{{ plantEmoji(plant.name) }}</span>
          <div class="rqp-plant-info">
            <div class="rqp-plant-row">
              <span class="rqp-plant-name">{{ plant.name }}</span>
              <span class="rqp-plant-stage">{{ stageLabel(plant.growthStage) }}</span>
            </div>
            <div class="rqp-plant-bar"><i :style="{ width: plant.health + '%' }"></i></div>
            <span class="rqp-plant-meta">健康 {{ plant.health }} · 花开 {{ plant.bloomCount }} 次</span>
          </div>
        </div>
      </template>
      <p v-else class="rqp-empty">记录休憩后，关联的植物将在此萌芽生长。</p>
    </div>

    <!-- 季节推荐 -->
    <div class="rqp-block">
      <h3 class="rqp-block-title">季节推荐</h3>
      <div class="rqp-seasonal" v-if="seasonal.length">
        <span v-for="p in seasonal" :key="p.id" class="rqp-seasonal-chip">{{ p.icon }} {{ p.name }}</span>
      </div>
      <p v-else class="rqp-empty">当前季节暂无推荐休憩方式。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useRestQuality } from '../modules/rest'
import type { RestSeason, RestQualityAnalysis } from '../modules/rest'

const quality = useRestQuality()
const { practices, plants } = quality

const summary = computed(() => quality.getSummary())
const analysis = computed(() => quality.getQualityAnalysis())
const seasonal = computed(() => quality.getSeasonalRecommendations())
const season = computed(() => quality.getCurrentSeason())

const SEASON_LABEL: Record<RestSeason, string> = {
  spring: '春 · 生发',
  summer: '夏 · 蕃秀',
  autumn: '秋 · 容平',
  winter: '冬 · 闭藏',
}
const seasonLabel = computed(() => SEASON_LABEL[season.value] ?? '春 · 生发')

const FREQ_LABEL: Record<RestQualityAnalysis['restFrequency'], string> = {
  insufficient: '休息偏少',
  adequate: '节奏适中',
  excellent: '状态极佳',
}
const frequencyLabel = computed(() => FREQ_LABEL[analysis.value.restFrequency])

const STAGE_LABEL = ['种子', '萌芽', '生长', '开花', '丰收']
function stageLabel(stage: number): string {
  return STAGE_LABEL[stage] ?? '种子'
}

function plantEmoji(name: string): string {
  return quality.getPlantEmoji(name)
}

const activity = ref('')
const duration = ref(15)
const mood = ref(3)
const note = ref('')

if (practices.value.length > 0) {
  activity.value = practices.value[0].name
}

const canRecord = computed(() => activity.value !== '' && duration.value > 0)

async function onRecord(): Promise<void> {
  if (!canRecord.value) return
  await quality.recordBreak(activity.value, duration.value, mood.value, note.value || undefined)
  duration.value = 15
  mood.value = 3
  note.value = ''
}
</script>

<style scoped>
.rqp-panel {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(160deg, rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08), rgba(var(--hf-ink-warm-232-192-96-rgb), 0.04));
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.22);
}

.rqp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.rqp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: #d8dcd0;
}

.rqp-badge {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.16);
  color: rgb(var(--hf-ink-warm-232-192-96-rgb));
  border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.3);
}

.rqp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.rqp-block-title {
  margin: 0;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: #c8ccb8;
}

.rqp-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}

.rqp-cell {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.07);
  text-align: center;
}

.rqp-cell b {
  font-size: var(--hf-f-md);
  color: rgb(var(--hf-ink-warm-232-192-96-rgb));
}

.rqp-cell span {
  font-size: var(--hf-f-xs);
  color: #9aa090;
}

.rqp-form {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  align-items: center;
}

.rqp-select,
.rqp-input {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08);
  color: #d8dcd0;
  font-size: var(--hf-f-xs);
  outline: none;
}

.rqp-select {
  flex: 0 0 120px;
}

.rqp-input {
  flex: 0 0 80px;
}

.rqp-input--wide {
  flex: 1 1 140px;
  min-width: 120px;
}

.rqp-mood {
  display: flex;
  gap: var(--hf-s-xs);
}

.rqp-mood-btn {
  width: 26px;
  height: 26px;
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.25);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.08);
  color: #9aa090;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}

.rqp-mood-btn--on {
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.2);
  color: rgb(var(--hf-ink-warm-232-192-96-rgb));
  border-color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.4);
}

.rqp-save {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.4);
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.16);
  color: rgb(var(--hf-ink-warm-232-192-96-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}

.rqp-save:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.rqp-freq {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.rqp-freq-badge {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.14);
  color: var(--w2-rqp-freq-badge-fg, #c8ccb8);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3);
}

.rqp-freq-badge--insufficient {
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.16);
  color: var(--w2-rqp-freq-badge-fg, #e88a76);
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.35);
}

.rqp-freq-badge--excellent {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.2);
  color: var(--w2-rqp-freq-badge-fg, rgb(var(--hf-ink-moss-138-154-122-rgb)));
  border-color: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.4);
}

.rqp-freq-text {
  font-size: var(--hf-f-xs);
  color: #9aa090;
}

.rqp-top {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

.rqp-top-label {
  font-size: var(--hf-f-xs);
  color: #9aa090;
}

.rqp-top-chip {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
  color: #c8ccb8;
}

.rqp-suggestions {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.rqp-suggestion {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: flex-start;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: #b8bca8;
}

.rqp-suggestion-mark {
  color: rgb(var(--hf-ink-warm-232-192-96-rgb));
  flex: 0 0 auto;
}

.rqp-plant {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: center;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.07);
}

.rqp-plant-emoji {
  flex: 0 0 34px;
  font-size: var(--hf-icon-lg);
  text-align: center;
}

.rqp-plant-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.rqp-plant-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.rqp-plant-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: #d8dcd0;
}

.rqp-plant-stage {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-warm-232-192-96-rgb));
}

.rqp-plant-bar {
  height: 6px;
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.14);
  overflow: hidden;
}

.rqp-plant-bar i {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: linear-gradient(90deg, rgb(var(--hf-ink-moss-138-154-122-rgb)), rgb(var(--hf-ink-warm-232-192-96-rgb)));
}

.rqp-plant-meta {
  font-size: var(--hf-f-xs);
  color: #9aa090;
}

.rqp-seasonal {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.rqp-seasonal-chip {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
  color: #c8ccb8;
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.22);
}

.rqp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: #9aa090;
}


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .rqp-freq-badge { --w2-rqp-freq-badge-fg: rgb(200,204,184); }
</style>
