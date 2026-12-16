<template>
  <section class="wrh" aria-label="工作节律">
    <div class="hf-panel-head wrh-head">
      <span class="hf-panel-title wrh-title">🌗 工作节律</span>
      <span class="hf-panel-sub wrh-sub">时段生产力 · 焦点时段 · 习惯节奏，找到你的工作韵律</span>
    </div>

    <div v-if="entries.length === 0" class="wrh-empty">
      <span>🕐</span>
      <p>还没有工作日志，记录后这里会生成你的工作节律画像。</p>
    </div>

    <template v-else>
      <!-- 节奏横幅 -->
      <div class="wrh-rhythm">
        <span class="wrh-rhythm-tag" :class="'rt-' + profile.rhythm.type">{{ rhythmLabel }}</span>
        <div class="wrh-rhythm-main">
          <b class="wrh-rhythm-desc">{{ profile.rhythm.description }}</b>
          <div class="wrh-rhythm-stats">
            <span>工作块 {{ profile.rhythm.avgBlockDuration }} 分</span>
            <span>每日 {{ profile.rhythm.avgBlocksPerDay }} 块</span>
            <span>日均 {{ profile.avgDailyEntries }} 条</span>
            <span>日均专注 {{ profile.avgDailyFocus }} 分</span>
          </div>
        </div>
      </div>

      <!-- 时段生产力 -->
      <div class="wrh-block">
        <span class="wrh-block-label">时段生产力</span>
        <div class="wrh-slots">
          <div
            v-for="s in sortedSlots"
            :key="s.slot"
            :class="['wrh-slot', { 'wrh-slot--peak': s.isPeak }]"
            :title="`${s.label}: ${s.productivityScore} 分 · ${s.entryCount} 条`"
          >
            <div class="wrh-slot-head">
              <span class="wrh-slot-label">{{ s.label }}</span>
              <span class="wrh-slot-score">{{ s.productivityScore }}<small>分</small></span>
            </div>
            <div class="wrh-slot-bar"><i :style="{ width: slotPct(s.productivityScore) + '%' }"></i></div>
            <div class="wrh-slot-meta">
              <span class="wrh-slot-entry">{{ s.entryCount }} 条</span>
              <span v-if="s.isPeak" class="wrh-slot-peak">峰值</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 最佳/最差工作日 + 连续 -->
      <div class="wrh-block">
        <div class="wrh-days">
          <div class="wrh-day-card">
            <span class="wrh-day-kicker">最佳工作日</span>
            <b class="wrh-day-value">{{ profile.bestDayOfWeek || '—' }}</b>
          </div>
          <div class="wrh-day-card wrh-day-card--low">
            <span class="wrh-day-kicker">低谷工作日</span>
            <b class="wrh-day-value">{{ profile.worstDayOfWeek || '—' }}</b>
          </div>
          <div class="wrh-day-card">
            <span class="wrh-day-kicker">当前连续</span>
            <b class="wrh-day-value">{{ profile.streakPattern.currentStreak }}<small>天</small></b>
          </div>
          <div class="wrh-day-card">
            <span class="wrh-day-kicker">最长连续</span>
            <b class="wrh-day-value">{{ profile.streakPattern.longestStreak }}<small>天</small></b>
          </div>
        </div>
      </div>

      <!-- 焦点时段 -->
      <div class="wrh-block" v-if="focusBlocks.length > 0">
        <span class="wrh-block-label">专注焦点时段</span>
        <div class="wrh-focus">
          <div v-for="(f, i) in focusBlocks" :key="i" class="wrh-focus-item">
            <span class="wrh-focus-time">{{ f.startHour }}:00–{{ f.endHour }}:00</span>
            <span class="wrh-focus-day">{{ DAY_LABELS[f.dayOfWeek] }}</span>
            <span class="wrh-focus-reliability">{{ Math.round(f.reliability * 100) }}% 稳定</span>
          </div>
        </div>
      </div>

      <!-- 习惯洞察 -->
      <div class="wrh-block" v-if="profile.insights.length > 0">
        <span class="wrh-block-label">习惯洞察</span>
        <div class="wrh-insights">
          <div
            v-for="ins in profile.insights"
            :key="ins.title"
            class="wrh-insight"
            :class="'ins-' + ins.type"
          >
            <span class="wrh-insight-tag">{{ insightTagLabel(ins.type) }}</span>
            <div class="wrh-insight-main">
              <b class="wrh-insight-title">{{ ins.title }}</b>
              <p class="wrh-insight-desc">{{ ins.description }}</p>
            </div>
            <span class="wrh-insight-conf">{{ Math.round(ins.confidence * 100) }}%</span>
          </div>
        </div>
      </div>

      <!-- 高频标签 -->
      <div class="wrh-block" v-if="profile.topTags.length > 0">
        <span class="wrh-block-label">高频标签</span>
        <div class="wrh-tags">
          <span v-for="t in profile.topTags.slice(0, 8)" :key="t.tag" class="wrh-tag">{{ t.tag }} ×{{ t.count }}</span>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useWorklog } from '../modules/worklog/entries'
import { useWorklogHabits } from '../modules/worklog/worklog-habits'

const worklog = useWorklog()
const habits = useWorklogHabits()

const entries = computed(() => worklog.entries.value)
const profile = computed(() => habits.buildProfile(entries.value))
const focusBlocks = computed(() => habits.discoverFocusBlocks(entries.value).slice(0, 6))

const DAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
const RHYTHM_LABELS: Record<string, string> = {
  sprinter: '冲刺型',
  marathoner: '长跑型',
  steady: '稳健型',
  irregular: '不规律',
}

const sortedSlots = computed(() =>
  [...profile.value.timeSlotProductivity].sort((a, b) => b.productivityScore - a.productivityScore),
)

const maxSlotScore = computed(() =>
  Math.max(...profile.value.timeSlotProductivity.map(s => s.productivityScore), 1),
)

const rhythmLabel = computed(() => RHYTHM_LABELS[profile.value.rhythm.type] ?? '不规律')

function slotPct(score: number): number {
  return Math.round((score / maxSlotScore.value) * 100)
}

function insightTagLabel(type: string): string {
  const map: Record<string, string> = {
    strength: '优势',
    weakness: '短板',
    pattern: '模式',
    suggestion: '建议',
  }
  return map[type] ?? type
}

onMounted(() => worklog.load())
</script>

<style scoped>
.wrh {
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.14);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
}
.wrh-head { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.wrh-title { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); color: rgb(var(--hf-ink-warm-232-182-76-rgb)); letter-spacing: 1px; }
.wrh-sub { font-size: var(--hf-f-xs); color: rgba(232, 182, 76, 0.75); } /* W2: 0.5 deep 3.29 -> 0.75; light override below */
[data-bg="light"] .wrh-sub { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); } /* 金 α0.5 浅底 1.34→8.66 */
[data-bg="light"] .wrh-empty p { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); } /* 金 α0.35 浅底 1.22→8.66 */

.wrh-empty { text-align: center; padding: var(--hf-s-3xl) var(--hf-s-lg); color: rgba(232, 182, 76, 0.75); }
.wrh-empty span { font-size: var(--hf-f-3xl); display: block; margin-bottom: var(--hf-s-sm); }
.wrh-empty p { font-size: var(--hf-f-xs); }

/* ---- 节奏横幅 ---- */
.wrh-rhythm {
  display: flex;
  gap: var(--hf-s-md);
  align-items: flex-start;
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(232, 182, 76, 0.05);
  border: 1px solid rgba(232, 182, 76, 0.1);
}
.wrh-rhythm-tag {
  flex: 0 0 auto;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(232, 182, 76, 0.15);
  color: rgb(var(--hf-ink-warm-232-182-76-rgb));
}
.wrh-rhythm-tag.rt-marathoner { background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.wrh-rhythm-tag.rt-steady { background: rgba(107, 159, 196, 0.18); color: var(--accent-text); }
.wrh-rhythm-tag.rt-irregular { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.18); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.wrh-rhythm-main { flex: 1; display: flex; flex-direction: column; gap: var(--hf-s-xs); min-width: 0; }
.wrh-rhythm-desc { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-medium); color: rgba(240, 210, 150, 0.85); line-height: 1.5; }
.wrh-rhythm-stats { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-micro); color: rgba(232, 182, 76, 0.55); }

/* ---- 区块 ---- */
.wrh-block { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.wrh-block-label { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: rgba(232, 182, 76, 0.7); letter-spacing: 1px; }

/* ---- 时段 ---- */
.wrh-slots { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.wrh-slot { padding: var(--hf-s-sm) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(232, 182, 76, 0.04); border: 1px solid rgba(232, 182, 76, 0.07); }
.wrh-slot--peak { border-color: rgba(232, 182, 76, 0.35); background: rgba(232, 182, 76, 0.09); }
.wrh-slot-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--hf-s-xs); }
.wrh-slot-label { font-size: var(--hf-f-micro); color: rgba(232, 182, 76, 0.6); }
.wrh-slot-score { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: rgb(var(--hf-ink-warm-232-182-76-rgb)); }
.wrh-slot-score small { font-size: var(--hf-f-micro); font-weight: var(--hf-fw-regular); opacity: 0.6; margin-left: var(--hf-s-xxs); }
.wrh-slot-bar { height: 5px; border-radius: var(--hf-r-hair); background: rgba(232, 182, 76, 0.12); overflow: hidden; }
.wrh-slot-bar i { display: block; height: 100%; background: linear-gradient(90deg, rgba(232, 182, 76, 0.5), rgb(var(--hf-ink-warm-232-182-76-rgb))); transition: width var(--hf-motion-2xl); }
.wrh-slot-meta { display: flex; justify-content: space-between; align-items: center; margin-top: var(--hf-s-xs); }
.wrh-slot-entry { font-size: var(--hf-f-micro); color: rgba(232, 182, 76, 0.4); }
.wrh-slot-peak { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-xs); border-radius: var(--hf-r-xs); background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.2); color: var(--warning); }

/* ---- 工作日 ---- */
.wrh-days { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--hf-s-sm); }
.wrh-day-card {
  display: flex; flex-direction: column; gap: var(--hf-s-xs);
  padding: var(--hf-s-md) var(--hf-s-sm); border-radius: var(--hf-r-md);
  background: rgba(232, 182, 76, 0.05); border: 1px solid rgba(232, 182, 76, 0.08);
  text-align: center;
}
.wrh-day-kicker { font-size: var(--hf-f-micro); color: rgba(232, 182, 76, 0.5); }
.wrh-day-value { font-size: var(--hf-f-md); color: rgb(var(--hf-ink-warm-232-182-76-rgb)); }
.wrh-day-value small { font-size: var(--hf-f-micro); font-weight: var(--hf-fw-regular); opacity: 0.6; margin-left: var(--hf-s-xxs); }
.wrh-day-card--low { border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.25); }
.wrh-day-card--low .wrh-day-value { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }

/* ---- 焦点时段 ---- */
.wrh-focus { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.wrh-focus-item {
  display: flex; align-items: center; gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm);
  background: rgba(107, 159, 196, 0.08); border: 1px solid rgba(107, 159, 196, 0.15);
  font-size: var(--hf-f-micro);
}
.wrh-focus-time { color: var(--accent-text); font-weight: var(--hf-fw-semibold); }
.wrh-focus-day { color: rgba(232, 182, 76, 0.6); }
.wrh-focus-reliability { color: rgba(232, 182, 76, 0.4); }

/* ---- 洞察 ---- */
.wrh-insights { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.wrh-insight {
  display: flex; gap: var(--hf-s-sm); align-items: flex-start;
  padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md);
  background: rgba(232, 182, 76, 0.05); border: 1px solid rgba(232, 182, 76, 0.08);
  border-left: 3px solid rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.wrh-insight.ins-weakness { border-left-color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.wrh-insight.ins-pattern { border-left-color: var(--accent-blue); }
.wrh-insight.ins-suggestion { border-left-color: #cf8b6b; }
.wrh-insight-tag { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-xs); border-radius: var(--hf-r-xs); background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.18); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); flex: 0 0 auto; }
.wrh-insight.ins-weakness .wrh-insight-tag { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.18); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.wrh-insight-main { flex: 1; display: flex; flex-direction: column; gap: var(--hf-s-xxs); min-width: 0; }
.wrh-insight-title { font-size: var(--hf-f-xs); color: rgba(240, 210, 150, 0.9); }
.wrh-insight-desc { font-size: var(--hf-f-xs); color: rgba(232, 182, 76, 0.6); margin: 0; line-height: 1.5; }
.wrh-insight-conf { font-size: var(--hf-f-micro); color: rgba(232, 182, 76, 0.4); }

/* ---- 标签 ---- */
.wrh-tags { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.wrh-tag { font-size: var(--hf-f-micro); padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(232, 182, 76, 0.08); border: 1px solid rgba(232, 182, 76, 0.1); color: rgba(232, 182, 76, 0.7); }
</style>