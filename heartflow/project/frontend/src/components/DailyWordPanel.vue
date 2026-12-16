<template>
  <section class="dwp">
    <div class="hf-panel-head dwp-head">
      <div class="dwp-title-wrap">
        <span class="hf-panel-title dwp-title">📖 每日荐字</span>
        <span class="hf-panel-sub dwp-sub">每天一个字，把词汇边界向外推一寸</span>
      </div>
      <button class="dwp-refresh" :disabled="!words.length" @click="generate">换一批</button>
    </div>

    <!-- 统计 -->
    <div v-if="stats" class="dwp-stats">
      <div class="dwp-stat">
        <b>{{ stats.totalRecommendations }}</b>
        <span>累计推荐</span>
      </div>
      <div class="dwp-stat">
        <b>{{ stats.currentStreak }}</b>
        <span>连续天数</span>
      </div>
      <div class="dwp-stat">
        <b>{{ stats.completionRate }}%</b>
        <span>完成率</span>
      </div>
      <div class="dwp-stat">
        <b>{{ stats.longestStreak }}</b>
        <span>最长连续</span>
      </div>
    </div>

    <!-- 今日推荐 -->
    <div v-if="pack" class="dwp-pack">
      <div class="dwp-pack-type" :style="{ '--dwp-pack-src': typeColor(pack.type) }">
        {{ typeLabel(pack.type) }}
      </div>

      <!-- 每日一词 -->
      <div v-if="pack.dailyWord" class="dwp-daily">
        <div class="dwp-word-line">
          <span class="dwp-word">{{ pack.dailyWord.word }}</span>
          <span class="dwp-def">{{ pack.dailyWord.definition }}</span>
        </div>
        <p class="dwp-example">「{{ pack.dailyWord.example }}」</p>
        <div class="dwp-etym">
          <span class="dwp-etym-label">词源</span>
          <span>{{ pack.dailyWord.etymology }}</span>
        </div>
        <div v-if="pack.dailyWord.relatedWords.length" class="dwp-tags">
          <span v-for="r in pack.dailyWord.relatedWords" :key="r" class="dwp-tag">{{ r }}</span>
        </div>
        <p v-if="pack.dailyWord.funFact" class="dwp-fun">✨ {{ pack.dailyWord.funFact }}</p>
      </div>

      <!-- 复习推荐 -->
      <div v-else-if="pack.reviewWords?.length" class="dwp-review">
        <div class="dwp-review-chips">
          <span v-for="w in pack.reviewWords" :key="w" class="dwp-chip">{{ w }}</span>
        </div>
      </div>

      <!-- 主题包 -->
      <div v-else-if="pack.themePack" class="dwp-theme">
        <div class="dwp-theme-head">
          <span class="dwp-theme-icon">{{ pack.themePack.icon }}</span>
          <div>
            <b class="dwp-theme-name">{{ pack.themePack.theme }}</b>
            <p class="dwp-theme-desc">{{ pack.themePack.description }}</p>
          </div>
        </div>
        <div class="dwp-theme-cols">
          <div class="dwp-theme-col">
            <span class="dwp-theme-col-label">核心词汇</span>
            <div class="dwp-theme-chips">
              <span v-for="w in pack.themePack.coreWords" :key="w" class="dwp-chip is-core">{{ w }}</span>
            </div>
          </div>
          <div class="dwp-theme-col">
            <span class="dwp-theme-col-label">扩展词汇</span>
            <div class="dwp-theme-chips">
              <span v-for="w in pack.themePack.extendedWords" :key="w" class="dwp-chip">{{ w }}</span>
            </div>
          </div>
        </div>
        <p class="dwp-writing-prompt">✍️ {{ pack.themePack.writingPrompt }}</p>
      </div>

      <!-- 个性化推荐 -->
      <div v-else-if="pack.personalizedWords?.length" class="dwp-personal">
        <div v-for="pw in pack.personalizedWords" :key="pw.word" class="dwp-personal-item">
          <div class="dwp-personal-head">
            <b>{{ pw.word }}</b>
            <span class="dwp-personal-score" :style="{ color: scoreColor(pw.matchScore) }">{{ pw.matchScore }}%</span>
          </div>
          <p class="dwp-personal-def">{{ pw.definition }}</p>
          <p class="dwp-personal-reason">{{ pw.reason }}</p>
        </div>
      </div>

      <!-- 推荐理由与学习建议 -->
      <div class="dwp-advice">
        <p class="dwp-reason">{{ pack.reason }}</p>
        <p class="dwp-tip">💡 {{ pack.studyTip }}</p>
      </div>
    </div>

    <!-- 空态 -->
    <div v-else class="dwp-empty">
      <span class="dwp-empty-icon">📖</span>
      <p>点击下方按钮生成今日推荐，或先添加词汇以获得复习与个性化推荐</p>
      <button class="hf-btn" @click="generate">生成今日推荐</button>
    </div>

    <!-- 历史 -->
    <div v-if="history.length" class="dwp-history">
      <span class="dwp-history-label">推荐足迹</span>
      <div class="dwp-history-list">
        <div v-for="h in history.slice(0, 8)" :key="h.date + h.type" class="dwp-history-item">
          <span class="dwp-history-date">{{ h.date }}</span>
          <span class="dwp-history-type">{{ typeLabel(h.type) }}</span>
          <span class="dwp-history-dot" :class="{ done: h.completed }">{{ h.completed ? '✓' : '·' }}</span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useDailyRecommendation } from '../modules/word-mirror/daily-recommendation'
import type { WordEntry } from '../modules/word-mirror/types'
import type { WordItem } from '../modules/word-mirror/word-mirror-store'

const props = defineProps<{ words: WordItem[] }>()

const rec = useDailyRecommendation()

// 组合式函数返回对象内的 ref 不会自动解包，抽成顶层 computed
const pack = computed(() => rec.todayRecommendation.value)
const history = computed(() => rec.history.value)
const stats = computed(() => rec.getRecommendationStats())

// WordItem → WordEntry 安全映射（缺 tags/reviewCount 补默认）
function toEntries(): WordEntry[] {
  return props.words.map(w => ({
    id: w.id,
    word: w.word,
    definition: w.definition,
    proficiency: Math.min(Math.max(w.proficiency, 1), 5) as 1 | 2 | 3 | 4 | 5,
    favorite: w.favorite,
    tags: [],
    createdAt: w.createdAt,
    lastReviewedAt: w.lastReviewedAt,
    reviewCount: 0,
  }))
}

function generate() {
  rec.generateTodayRecommendation(toEntries())
}

const TYPE_META: Record<string, { label: string; color: string }> = {
  daily_word: { label: '每日一词', color: '#f0c040' },
  review: { label: '复习巩固', color: '#6b9fc4' },
  theme: { label: '主题词汇包', color: '#8a9a7a' },
  personalized: { label: '个性化推荐', color: '#d98c7a' },
}

function typeLabel(t: string) {
  return TYPE_META[t]?.label ?? t
}
function typeColor(t: string) {
  return TYPE_META[t]?.color ?? '#8a9a7a'
}
function scoreColor(v: number) {
  if (v >= 85) return '#8a9a7a'
  if (v >= 75) return '#f0c040'
  return '#c46a5a'
}

onMounted(() => {
  if (!pack.value) generate()
})
</script>

<style scoped>
.dwp {
  margin: var(--hf-s-sm) 0 0;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg, rgba(18, 14, 11, 0.6));
  border: 1px solid var(--border, rgba(255, 255, 255, 0.08));
}
.dwp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.dwp-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.dwp-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.dwp-sub { font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); } /* W2: accent-rgb 3.53 on deep -> accent-text-rgb; light unchanged */
.dwp-refresh { font-size: var(--hf-f-xs); padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.3); background: rgba(var(--accent-rgb), 0.08); color: var(--accent); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); }
.dwp-refresh:hover:not(:disabled) { background: rgba(var(--accent-rgb), 0.18); border-color: rgba(var(--accent-rgb), 0.85); }
.dwp-refresh:disabled { opacity: 0.35; cursor: not-allowed; }

.dwp-stats { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.dwp-stat { flex: 1; display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); padding: var(--hf-s-sm) var(--hf-s-xs); border-radius: var(--hf-r-md); background: var(--bg-surface); }
.dwp-stat b { font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.dwp-stat span { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }

.dwp-pack { padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06); }
.dwp-pack-type { font-size: var(--hf-f-xs); letter-spacing: 1px; margin-bottom: var(--hf-s-sm); color: var(--w2-dwp-pack-type-fg, var(--dwp-pack-src, inherit)); }

.dwp-word-line { display: flex; align-items: baseline; gap: var(--hf-s-md); flex-wrap: wrap; }
.dwp-word { font-size: var(--hf-f-2xl); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); letter-spacing: 4px; }
.dwp-def { font-size: var(--hf-f-sm); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.7); }
.dwp-example { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55); margin: var(--hf-s-sm) 0; line-height: 1.6; }
.dwp-etym { display: flex; gap: var(--hf-s-sm); align-items: baseline; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.75); margin-bottom: var(--hf-s-sm); }
.dwp-etym-label { color: rgba(var(--accent-text-rgb), 0.85); flex-shrink: 0; } /* W2: accent-rgb -> accent-text-rgb */
.dwp-tags { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.dwp-tag { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-xs); background: rgba(var(--accent-rgb), 0.12); color: rgba(var(--accent-text-rgb), 0.85); }
.dwp-fun { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5); margin: 0; line-height: 1.6; }

.dwp-review-chips { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.dwp-chip { font-size: var(--hf-f-xs); padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm); background: rgba(var(--accent-rgb), 0.1); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.dwp-chip.is-core { background: rgba(var(--accent-rgb), 0.18); font-weight: var(--hf-fw-medium); }

.dwp-theme-head { display: flex; align-items: center; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.dwp-theme-icon { font-size: var(--hf-icon-lg); }
.dwp-theme-name { font-size: var(--hf-f-md); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.dwp-theme-desc { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5); margin: var(--hf-s-xxs) 0 0; }
.dwp-theme-cols { display: grid; grid-template-columns: 1fr 1fr; gap: var(--hf-s-md); margin-bottom: var(--hf-s-sm); }
.dwp-theme-col { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.dwp-theme-col-label { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4); }
.dwp-theme-chips { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.dwp-writing-prompt { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55); margin: 0; line-height: 1.6; }

.dwp-personal { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.dwp-personal-item { padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); }
.dwp-personal-head { display: flex; align-items: center; justify-content: space-between; }
.dwp-personal-head b { font-size: var(--hf-f-base); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.dwp-personal-score { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-medium); }
.dwp-personal-def { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.65); margin: var(--hf-s-xs) 0 var(--hf-s-xxs); }
.dwp-personal-reason { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.45); margin: 0; }

.dwp-advice { margin-top: var(--hf-s-md); padding-top: var(--hf-s-sm); border-top: 1px dashed rgba(var(--accent-rgb), 0.14); }
.dwp-reason { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55); margin: 0 0 var(--hf-s-xs); }
.dwp-tip { font-size: var(--hf-f-xs); color: rgba(var(--accent-rgb), 0.85); margin: 0; }

.dwp-empty { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-2xl) 0; text-align: center; }
.dwp-empty-icon { font-size: var(--hf-icon-xl); opacity: 0.5; }
.dwp-empty p { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5); margin: 0; }
.dwp-btn { font-size: var(--hf-f-xs); padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.3); background: rgba(var(--accent-rgb), 0.1); color: var(--accent); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); }
.dwp-btn:hover { background: rgba(var(--accent-rgb), 0.18); border-color: rgba(var(--accent-rgb), 0.85); }

.dwp-history { margin-top: var(--hf-s-md); }
.dwp-history-label { font-size: var(--hf-f-micro); letter-spacing: 1px; color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }
.dwp-history-list { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin-top: var(--hf-s-xs); }
.dwp-history-item { display: inline-flex; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: var(--bg-surface); font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5); }
.dwp-history-date { color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }
.dwp-history-type { color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }
.dwp-history-dot { color: var(--w2-dwp-history-dot-fg, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.85)); }
.dwp-history-dot.done { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }

@media (max-width: 639px) {
  .dwp { padding: var(--hf-s-md) var(--hf-s-md); }
  .dwp-theme-cols { grid-template-columns: 1fr; }
}
/* W2 dictionary 路由浅底对比度收编（深底 base 逐字节不变）。
   暖墨低 α 压浅白卡 → 深墨 0.9；dwp-history-dot 是 glyph need=3，
   用 :not(.done) 只修真正失败的未点亮态，保住 .done 语义色不变。 */
[data-bg="light"] .dwp-stat span,
[data-bg="light"] .dwp-reason,
[data-bg="light"] .dwp-history-label,
[data-bg="light"] .dwp-history-date,
[data-bg="light"] .dwp-history-type,
[data-bg="light"] .dwp-history-dot:not(.done) { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
/* dwp-pack-type 原为内联 :style color，改传 --dwp-pack-src；深底 fallback 取 typeColor 原值。 */
[data-bg="light"] .dwp-pack-type { --w2-dwp-pack-type-fg: #1a4fb0; }
[data-bg="light"] .dwp-theme-desc,
[data-bg="light"] .dwp-theme-col-label,
[data-bg="light"] .dwp-writing-prompt,
[data-bg="light"] .dwp-def,
[data-bg="light"] .dwp-example,
[data-bg="light"] .dwp-fun,
[data-bg="light"] .dwp-personal-def,
[data-bg="light"] .dwp-personal-reason,
[data-bg="light"] .dwp-empty p,
[data-bg="light"] .dwp-history-item { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
</style>