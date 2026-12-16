<template>
  <section class="sdp">
    <div class="hf-panel-head sdp-head">
      <span class="hf-panel-title sdp-title">🌱 蜕变光茧</span>
      <span class="hf-panel-sub sdp-sub">记录每一次成长阶段的蜕壳</span>
    </div>

    <!-- 光茧概览 -->
    <div class="sdp-stats" v-if="stats.total > 0">
      <div class="sdp-stat"><b>{{ stats.total }}</b><span>光茧</span></div>
      <div class="sdp-stat"><b>{{ stats.completed }}</b><span>已化蝶</span></div>
      <div class="sdp-stat"><b>{{ stats.active }}</b><span>蜕变中</span></div>
      <div class="sdp-stat"><b>{{ Math.round(stats.avgTransitions * 10) / 10 }}</b><span>均蜕变次</span></div>
    </div>

    <!-- 阶段分布 -->
    <div class="sdp-stages" v-if="stats.total > 0">
      <div v-for="s in stats.byStage" :key="s.stage" class="sdp-stage">
        <span class="sdp-stage-dot" :style="{ background: s.color }"></span>
        <span class="sdp-stage-label">{{ s.label }}</span>
        <span class="sdp-stage-count">{{ s.count }}</span>
      </div>
    </div>

    <!-- 光茧列表 -->
    <div class="sdp-cocoons">
      <div v-for="c in cocoons" :key="c.id" class="sdp-cocoon">
        <div class="sdp-cocoon-head">
          <span class="sdp-cocoon-stage">{{ stageIcon(c.stage) }}</span>
          <span class="sdp-cocoon-name">{{ c.name }}</span>
          <span class="sdp-cocoon-season">{{ seasonLabel(c.season) }}</span>
        </div>
        <div class="sdp-cocoon-meta" v-if="c.drivingForce">
          <span class="sdp-drive" :style="{ color: driveColor(c.drivingForce) }">
            {{ driveLabel(c.drivingForce) }}
          </span>
        </div>
        <div class="sdp-cocoon-actions">
          <button
            v-for="next in nextStages(c.stage)"
            :key="next"
            class="sdp-advance"
            @click="onAdvance(c.id, next)"
          >→ {{ stageLabel(next) }}</button>
          <button v-if="c.stage !== 'gestating'" class="sdp-regress" @click="onRegress(c.id)">↺ 回退</button>
          <button class="sdp-del" @click="onRemove(c.id)" aria-label="删除这一层深度">×</button>
        </div>
      </div>
      <p v-if="cocoons.length === 0" class="sdp-empty">还没有光茧，记录一个正在成长的蜕变目标</p>
    </div>

    <!-- 创建光茧 -->
    <div class="sdp-form">
      <input v-model="newName" class="sdp-input" placeholder="光茧名称，如：学会非线性代数" @keyup.enter="submit" />
      <select v-model="newForce" class="sdp-select">
        <option disabled value="">驱动力…</option>
        <option v-for="(label, key) in DRIVES" :key="key" :value="key">{{ label }}</option>
      </select>
      <button class="sdp-submit" @click="submit" :disabled="!newName.trim()">孕育光茧</button>
    </div>

    <template v-if="journalEntries.length > 0 || yearReview">
      <div class="sdp-divider"></div>
      <div class="sdp-subhead">
        <span class="hf-panel-title sdp-title">📓 季节日志</span>
      </div>
      <div class="sdp-journals">
        <div v-for="e in journalEntries" :key="e.id" class="sdp-journal">
          <div class="sdp-journal-head">
            <span class="sdp-mood">{{ moodIcon(e.mood) }}</span>
            <span class="sdp-journal-title">{{ e.title }}</span>
            <span class="sdp-journal-season">{{ seasonLabel(e.season) }} {{ e.year }}</span>
          </div>
          <p class="sdp-journal-content">{{ e.content }}</p>
        </div>
      </div>

      <div v-if="yearReview" class="sdp-review">
        <div class="sdp-review-head">
          <span class="sdp-review-year">{{ yearReview.year }} 年度回顾</span>
          <span class="sdp-review-theme">{{ yearReview.yearTheme }}</span>
        </div>
        <div class="sdp-review-rows">
          <div v-for="s in yearReview.seasons" :key="s.season" class="sdp-review-season">
            <span>{{ seasonLabel(s.season) }}</span>
            <span>{{ s.dominantMood }}</span>
            <span>{{ s.entryCount }}篇</span>
          </div>
        </div>
      </div>
    </template>

    <!-- 创建日志 -->
    <div class="sdp-divider"></div>
    <div class="sdp-subhead">
      <span class="hf-panel-title sdp-title">✍️ 写一篇季节日志</span>
    </div>
    <div class="sdp-form sdp-form--col">
      <input v-model="logTitle" class="sdp-input" placeholder="标题" />
      <textarea v-model="logContent" class="sdp-textarea" rows="3" placeholder="记录此刻的感受…"></textarea>
      <select v-model="logMood" class="sdp-select">
        <option v-for="(label, key) in MOODS" :key="key" :value="key">{{ label }}</option>
      </select>
      <button class="sdp-submit" @click="submitJournal" :disabled="!logTitle.trim()">留下一篇日志</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { Cocoon, CocoonStage } from '../modules/seasonal'
import {
  COCOON_STAGE_LABELS,
  COCOON_STAGE_ICONS,
} from '../modules/seasonal'
import type { DrivingForce } from '../modules/seasonal/cocoon'
import { DRIVING_FORCE_LABELS, DRIVING_FORCE_COLORS } from '../modules/seasonal/cocoon'
import type { SeasonalJournalEntry, YearReview } from '../modules/seasonal'
import type { CocoonStats } from '../modules/seasonal'

defineProps<{
  cocoons: Cocoon[]
  stats: CocoonStats
  journalEntries: SeasonalJournalEntry[]
  yearReview: YearReview | null
  season: string
}>()

const emit = defineEmits<{
  (e: 'advance', id: string, to: CocoonStage): void
  (e: 'regress', id: string): void
  (e: 'remove', id: string): void
  (e: 'create', name: string, force: DrivingForce): void
  (e: 'journal', title: string, content: string, mood: SeasonalJournalEntry['mood']): void
}>()

const DRIVES = DRIVING_FORCE_LABELS as Record<string, string>
const MOODS: Record<SeasonalJournalEntry['mood'], string> = {
  excited: '兴奋', peaceful: '平静', reflective: '沉思',
  melancholic: '感伤', energetic: '充满活力', tired: '疲惫',
}

const newName = ref('')
const newForce = ref<DrivingForce>('for_goal')
const logTitle = ref('')
const logContent = ref('')
const logMood = ref<SeasonalJournalEntry['mood']>('reflective')

function submit() {
  const name = newName.value.trim()
  if (!name) return
  emit('create', name, newForce.value)
  newName.value = ''
}

function submitJournal() {
  if (!logTitle.value.trim()) return
  emit('journal', logTitle.value.trim(), logContent.value.trim(), logMood.value)
  logTitle.value = ''
  logContent.value = ''
}

function stageLabel(s: CocoonStage): string { return COCOON_STAGE_LABELS[s] }
function stageIcon(s: CocoonStage): string { return COCOON_STAGE_ICONS[s] }
function nextStages(s: CocoonStage): CocoonStage[] {
  const map: Record<CocoonStage, CocoonStage[]> = {
    gestating: ['cracking'], cracking: ['emerging'], emerging: ['flying'], flying: [],
  }
  return map[s] || []
}
function seasonLabel(s: string): string {
  const labels: Record<string, string> = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' }
  return labels[s] || s
}
function driveLabel(f: DrivingForce): string { return DRIVING_FORCE_LABELS[f] }
function driveColor(f: DrivingForce): string { return DRIVING_FORCE_COLORS[f] }
function moodIcon(m: SeasonalJournalEntry['mood']): string {
  const icons: Record<SeasonalJournalEntry['mood'], string> = {
    excited: '🎉', peaceful: '😌', reflective: '🤔', melancholic: '😢', energetic: '⚡', tired: '😴',
  }
  return icons[m]
}

function onAdvance(id: string, to: CocoonStage) { emit('advance', id, to) }
function onRegress(id: string) { emit('regress', id) }
function onRemove(id: string) { emit('remove', id) }
</script>

<style scoped>
.sdp {
  position: relative;
  z-index: var(--hf-z-raised);
  max-width: 760px;
  margin: var(--hf-s-2xl) auto 0;
  padding: var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.sdp-head, .sdp-subhead {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.sdp-title { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: var(--accent-text); } /* W2: accent 4.4 on deep -> accent-text; light deep-indigo unchanged */
.sdp-sub { font-size: var(--hf-f-xs); color: var(--text-faint); }
.sdp-stats { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; margin-bottom: var(--hf-s-md); }
.sdp-stat { flex: 1 1 80px; padding: var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(var(--accent-rgb), 0.03); border: 1px solid rgba(var(--accent-rgb), 0.06); display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); }
.sdp-stat b { font-size: var(--hf-f-md); color: var(--text-bright); }
.sdp-stat span { font-size: var(--hf-f-xs); color: var(--text-low); }
.sdp-stages { display: flex; gap: var(--hf-s-md); flex-wrap: wrap; margin-bottom: var(--hf-s-md); }
.sdp-stage { display: flex; align-items: center; gap: var(--hf-s-xs); font-size: var(--hf-f-xs); color: var(--text-low); }
.sdp-stage-dot { width: 8px; height: 8px; border-radius: 50%; }
.sdp-stage-count { color: var(--text-bright); }
.sdp-cocoons { display: flex; flex-direction: column; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.sdp-cocoon { border: 1px solid rgba(var(--accent-rgb), 0.08); border-radius: var(--hf-r-md); padding: var(--hf-s-sm) var(--hf-s-md); background: rgba(var(--accent-rgb), 0.02); }
.sdp-cocoon-head { display: flex; align-items: center; gap: var(--hf-s-sm); }
.sdp-cocoon-stage { font-size: var(--hf-f-base); }
.sdp-cocoon-name { font-size: var(--hf-f-sm); color: var(--text-bright); flex: 1; }
.sdp-cocoon-season { font-size: var(--hf-f-micro); color: var(--text-faint); padding: var(--hf-s-xxs) var(--hf-s-xs); border-radius: var(--hf-r-xs); background: rgba(var(--accent-rgb), 0.05); }
.sdp-cocoon-meta { margin-top: var(--hf-s-xs); }
.sdp-drive { font-size: var(--hf-f-micro); }
.sdp-cocoon-actions { display: flex; gap: var(--hf-s-xs); align-items: center; margin-top: var(--hf-s-sm); flex-wrap: wrap; }
.sdp-advance {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  background: transparent;
  color: var(--accent-text);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}
.sdp-advance:hover { background: rgba(var(--accent-rgb), 0.06); }
.sdp-regress { border: none; background: transparent; color: var(--text-low); font-size: var(--hf-f-xs); cursor: pointer; font-family: inherit; }
.sdp-del { border: none; background: transparent; color: var(--text-faint); font-size: var(--hf-f-base); cursor: pointer; margin-left: auto; }
.sdp-empty { font-size: var(--hf-f-xs); color: var(--text-faint); padding: var(--hf-s-xs) 0; }
.sdp-form { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.sdp-form--col { flex-direction: column; }
.sdp-input, .sdp-select, .sdp-textarea {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  color: var(--text-bright);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}
.sdp-input { flex: 1; }
.sdp-select { min-width: 120px;
}
.sdp-textarea { resize: vertical; font-family: inherit; }
.sdp-submit {
  border: none;
  border-radius: var(--hf-r-sm);
  background: var(--accent);
  color: var(--hf-white);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.sdp-submit:disabled { opacity: 0.4; cursor: not-allowed; }
.sdp-divider { height: 1px; background: rgba(var(--accent-rgb), 0.08); margin: var(--hf-s-lg) 0; }
.sdp-journals { display: flex; flex-direction: column; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.sdp-journal { border-left: 2px solid rgba(var(--accent-rgb), 0.3); padding: var(--hf-s-xs) var(--hf-s-md); }
.sdp-journal-head { display: flex; align-items: center; gap: var(--hf-s-sm); }
.sdp-mood { font-size: var(--hf-f-sm); }
.sdp-journal-title { font-size: var(--hf-f-sm); color: var(--text-bright); flex: 1; }
.sdp-journal-season { font-size: var(--hf-f-micro); color: var(--text-faint); }
.sdp-journal-content { font-size: var(--hf-f-xs); color: var(--text-low); margin-top: var(--hf-s-xs); }
.sdp-review { border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.03); padding: var(--hf-s-md); }
.sdp-review-head { display: flex; justify-content: space-between; margin-bottom: var(--hf-s-sm); }
.sdp-review-year { font-size: var(--hf-f-xs); color: var(--accent-text); } /* W2: accent 4.26 on deep -> accent-text; light unchanged */
.sdp-review-theme { font-size: var(--hf-f-xs); color: var(--text-low); }
.sdp-review-rows { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; }
.sdp-review-season { display: flex; gap: var(--hf-s-sm); font-size: var(--hf-f-xs); color: var(--text-low); background: rgba(var(--accent-rgb), 0.04); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-xs); }
/* 窄屏：光茧面板与表单行收敛到视口宽，消除 .sdp 整块 +31px 溢出 */
@media (max-width: 639px) {
  .sdp {
    max-width: 100%;
    margin: var(--hf-s-lg) auto 0;
    padding: var(--hf-s-lg);
  }
  .sdp-form { flex-wrap: wrap; }
  .sdp-input,
  .sdp-select,
  .sdp-submit { min-width: 0; max-width: 100%; }
  .sdp-select { flex: 1 1 100%; }
}
</style>