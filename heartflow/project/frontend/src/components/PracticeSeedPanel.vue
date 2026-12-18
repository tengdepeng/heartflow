<template>
  <section v-if="seed" class="psp" data-test="practice-seed" aria-label="读后成习">
    <header class="psp-head">
      <span class="psp-kicker">读后成习 · 幕僚提议</span>
      <span class="psp-topic" data-test="psp-topic">{{ seed.topicLabel }}</span>
    </header>

    <!-- 幕僚即时对话：不落盘，仅展示 -->
    <div class="psp-nudge" data-test="psp-nudge">
      <p v-for="(line, i) in nudgeLines" :key="i" :class="{ 'psp-nudge-safety': line.startsWith('·') }">{{ line }}</p>
    </div>

    <!-- 线索来源：书 + 视频 -->
    <div class="psp-sources">
      <div v-if="seed.books.length" class="psp-source-row" data-test="psp-books">
        <span class="psp-source-icon" aria-hidden="true">📖</span>
        <span class="psp-source-label">书</span>
        <span v-for="b in seed.books" :key="b.id" class="psp-chip">{{ b.title }}</span>
      </div>
      <div v-if="seed.videos.length" class="psp-source-row" data-test="psp-videos">
        <span class="psp-source-icon" aria-hidden="true">🎬</span>
        <span class="psp-source-label">视频</span>
        <span v-for="v in seed.videos" :key="v.id" class="psp-chip">{{ v.title }}</span>
      </div>
    </div>

    <!-- 本周一件事：八段锦主路径 -->
    <template v-if="isMicroTopic">
      <div class="psp-action" data-test="psp-action">
        <span class="psp-action-kicker">本周一件事</span>
        <p class="psp-action-title" data-test="psp-action-title">{{ action?.title }}</p>
        <p class="psp-action-cue">{{ action?.cue }}</p>
        <p class="psp-action-note">{{ action?.note }}</p>
      </div>

      <!-- 已创建：4/7 周目标，非连续、不清零 -->
      <div v-if="status" class="psp-week" data-test="psp-week">
        <div class="psp-week-head">
          <span class="psp-week-goal">本周 {{ status.target }}/7 即可</span>
          <span class="psp-week-done" data-test="psp-week-done">已记 {{ status.done }} 天</span>
        </div>
        <div class="psp-week-dots" data-test="psp-week-dots" role="group" aria-label="本周打卡">
          <span
            v-for="d in status.weekDays"
            :key="d.key"
            class="psp-week-dot"
            :class="{ done: d.done, today: d.isToday, future: d.future }"
            :title="`周${d.label}${d.done ? ' · 已记' : ''}`"
          >{{ d.label }}</span>
        </div>
        <p class="psp-week-nudge" data-test="psp-week-nudge">{{ weekNudge }}</p>
        <div class="psp-week-actions">
          <button
            type="button"
            class="psp-cta psp-cta--done"
            data-test="psp-toggle-day"
            @click="toggleDay"
          >{{ todayDone ? '今天已记 · 点此撤销' : '今天做到了' }}</button>
          <button
            type="button"
            class="psp-soft"
            data-test="psp-soft-skip"
            @click="softSkip"
          >今天没做到，明天从轻开始</button>
        </div>
        <p v-if="recoveryLine" class="psp-recovery" data-test="psp-recovery">{{ recoveryLine }}</p>
      </div>

      <!-- 来源脚注：默认折叠，展开看原文 -->
      <details class="psp-sources-fold" data-test="psp-source-fold">
        <summary class="psp-sources-summary" data-test="psp-source-summary">{{ sourceHint }}</summary>
        <div class="psp-sources-body">
          <p v-for="(s, i) in sourceRefs" :key="i" class="psp-source-ref">
            <a v-if="s.url" :href="s.url" target="_blank" rel="noopener noreferrer">{{ s.label }} ↗</a>
            <span v-else>{{ s.label }}</span>
          </p>
        </div>
      </details>
    </template>

    <!-- 其它主题：保留渐进三阶段，不写死剂量 -->
    <div v-else class="psp-plan">
      <div class="psp-plan-head">可持续节奏 <span>从短到长，按身体状态调整</span></div>
      <ol class="psp-steps" data-test="psp-steps">
        <li v-for="step in plan" :key="step.phase" class="psp-step">
          <span class="psp-step-num">{{ step.phase }}</span>
          <span class="psp-step-label">{{ step.label }}</span>
          <span class="psp-step-hint">{{ step.durationHint }}</span>
          <span class="psp-step-cadence">{{ step.cadence }}</span>
        </li>
      </ol>
    </div>

    <!-- 待定口径：DEFER，不臆造 -->
    <div v-if="seed.deferred.length" class="psp-deferred" data-test="psp-deferred">
      <span class="psp-deferred-title">还需你自己核对的部分</span>
      <div v-for="(d, i) in seed.deferred" :key="i" class="psp-deferred-item">
        <p>· {{ d.text }}</p>
        <p class="psp-deferred-source">
          来源：<a v-if="d.url" :href="d.url" target="_blank" rel="noopener noreferrer">{{ d.source }}</a><span v-else>{{ d.source }}</span>
        </p>
      </div>
    </div>

    <footer class="psp-foot">
      <button
        v-if="!created"
        type="button"
        class="psp-cta"
        data-test="psp-create-ritual"
        @click="createPlan"
      >{{ isMicroTopic ? '排成本周微计划' : '排成日常仪式' }}</button>
      <span v-if="created" class="psp-created" data-test="psp-created">{{ isMicroTopic ? '本周微计划已排好' : '已排入日常仪式' }}</span>
      <span class="psp-disclaimer">通用提示，非个体医嘱</span>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useReadingHall } from '../modules/reading/hall'
import { useBookmarks } from '../modules/bookmarks/bookmarks'
import { useDisciplineWorkshop } from '../modules/discipline/workshop'
import { useMicroPlan } from '../modules/reading/use-micro-plan'
import {
  buildSourceHint, buildSoftRecoveryLine, getMicroPlanSources,
} from '../modules/reading/micro-plan'
import {
  buildPracticeSeed, buildProgressivePlan, composeAdvisorNudge,
  type IPracticeBook, type IPracticeVideo,
} from '../modules/reading/practice-seed'

const hall = useReadingHall()
const bookmarks = useBookmarks()
const workshop = useDisciplineWorkshop()
const micro = useMicroPlan()

// 书签是跨页共享的单例：只有书签页会主动 load。今日台直接消费时必须自取一次，
// 否则用户没进过书签页时，收藏的视频永远读不到。
onMounted(() => {
  bookmarks.load()
  micro.load()
})

const seed = computed(() => {
  const books: IPracticeBook[] = hall.books.value.map(b => ({
    id: b.id, title: b.title, tags: b.tags ?? [], quotes: (b.quotes ?? []).map(q => ({ text: q.text })),
  }))
  const videos: IPracticeVideo[] = (bookmarks.bookmarks.value ?? []).map(b => ({
    id: b.bookmark_id, title: b.title, content_type: b.content_type,
    tags: b.tags ?? [], created_at: b.created_at, note: b.note,
  }))
  return buildPracticeSeed(books, videos)
})

// 未创建时也要展示「本周一件事」预览，与生成后的 action 同源同文案。
const MICRO_ACTION_PREVIEW = {
  title: '本周找 4 天，把最熟的一式练一遍',
  cue: '练完微微发热、精神舒畅就停，不硬撑。',
  note: '不设固定时长；具体频率按你身体的实际感觉调整。',
}

// 首版只跑通八段锦主路径；其它主题保留原渐进展示，零行为变化。
const isMicroTopic = computed(() => seed.value?.topicId === 'baduanjin')
const plan = computed(() => seed.value ? buildProgressivePlan(seed.value) : [])
const nudgeLines = computed(() => composeAdvisorNudge(seed.value).split('\n'))

const action = computed(() => micro.plan.value?.action ?? MICRO_ACTION_PREVIEW)
const status = computed(() => micro.status.value)
const weekNudge = computed(() => micro.nudge.value)
const todayDone = computed(() => status.value?.weekDays.some(d => d.isToday && d.done) ?? false)
const sourceRefs = computed(() => micro.plan.value?.sources ?? getMicroPlanSources(seed.value?.topicId ?? ''))
const sourceHint = computed(() => buildSourceHint(sourceRefs.value))

const legacyCreated = ref(false)
const created = computed(() => isMicroTopic.value ? !!micro.plan.value : legacyCreated.value)
const recoveryLine = ref('')

function createPlan(): void {
  if (!seed.value) return
  if (isMicroTopic.value) {
    // 微计划有独立 KV 状态，不写 workshop，避免双写不同步。
    micro.create(seed.value)
    return
  }
  const steps = plan.value.map(p => `${p.label}：${p.durationHint}（${p.cadence}）`)
  workshop.addRitual(
    `${seed.value.topicLabel} · 练习`,
    '由书与收藏视频生成的通用练习节奏，按身体状态调整。',
    '🧘',
    steps,
    0,
    'anytime',
  )
  legacyCreated.value = true
}

function toggleDay(): void {
  micro.toggleToday()
  recoveryLine.value = ''
}

function softSkip(): void {
  recoveryLine.value = buildSoftRecoveryLine()
}
</script>

<style scoped>
.psp {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.14);
  background: rgba(var(--accent-rgb), 0.05);
}
.psp-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-xs); flex-wrap: wrap; }
.psp-kicker { font-size: var(--hf-f-xs); color: var(--accent-text); letter-spacing: 0.5px; }
.psp-topic { font-size: var(--hf-f-xs); color: var(--text-low); }
.psp-nudge { display: flex; flex-direction: column; gap: 4px; padding: var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(var(--bg-card-rgb), 0.55); }
.psp-nudge p { margin: 0; font-size: var(--hf-f-xs); line-height: 1.65; color: var(--text-low); }
.psp-nudge .psp-nudge-safety { padding-left: var(--hf-s-sm); color: var(--text-low); }
.psp-source-row { display: flex; align-items: center; gap: var(--hf-s-xxs); flex-wrap: wrap; }
.psp-source-icon { font-size: var(--hf-f-xs); }
.psp-source-label { font-size: var(--hf-f-xs); color: var(--text-low); min-width: 28px; }
.psp-chip { font-size: var(--hf-f-xs); color: var(--text-low); padding: 2px var(--hf-s-xs); border: 1px solid rgba(var(--accent-rgb), 0.15); border-radius: var(--hf-r-sm); }

/* 视觉层级：本周一件事用 14px/600，正文 12px，元信息 12px —— 三级明确 */
.psp-action { display: flex; flex-direction: column; gap: var(--hf-s-xxs); padding: var(--hf-s-sm); border-left: 2px solid rgba(var(--accent-rgb), 0.5); border-radius: var(--hf-r-sm); background: rgba(var(--bg-card-rgb), 0.5); }
.psp-action-kicker { font-size: var(--hf-f-xs); color: var(--accent-text); letter-spacing: 0.5px; }
.psp-action-title { margin: 0; font-size: var(--hf-f-sm); font-weight: 600; line-height: 1.5; color: var(--text-high); }
.psp-action-cue, .psp-action-note { margin: 0; font-size: var(--hf-f-xs); line-height: 1.6; color: var(--text-low); }

/* 4/7 周目标：非连续、不清零、不显示完成率 */
.psp-week { display: flex; flex-direction: column; gap: var(--hf-s-xs); padding: var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(var(--bg-card-rgb), 0.55); border: 1px solid rgba(var(--accent-rgb), 0.1); }
.psp-week-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-xs); flex-wrap: wrap; }
.psp-week-goal { font-size: var(--hf-f-sm); font-weight: 600; color: var(--text-high); }
.psp-week-done { font-size: var(--hf-f-xs); color: var(--text-low); }
.psp-week-dots { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: var(--hf-s-xxs); }
.psp-week-dot { display: flex; align-items: center; justify-content: center; min-height: 44px; border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.2); background: rgba(var(--bg-card-rgb), 0.4); color: var(--text-low); font-size: var(--hf-f-xs); }
.psp-week-dot.done { background: rgba(var(--accent-rgb), 0.3); border-color: rgba(var(--accent-rgb), 0.6); color: var(--text-high); font-weight: 600; }
.psp-week-dot.today { outline: 2px solid rgba(var(--accent-rgb), 0.5); outline-offset: 1px; }
.psp-week-dot.future { opacity: 0.55; }
.psp-week-nudge { margin: 0; font-size: var(--hf-f-xs); line-height: 1.6; color: var(--text-low); }
.psp-week-actions { display: flex; align-items: stretch; gap: var(--hf-s-xs); flex-wrap: wrap; }
.psp-recovery { margin: 0; font-size: var(--hf-f-xs); color: var(--accent-text); line-height: 1.5; }

/* 来源折叠：默认只露一行摘要，展开才是长链接 */
.psp-sources-fold { border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.1); background: rgba(var(--bg-card-rgb), 0.4); }
.psp-sources-summary { min-height: 44px; display: flex; align-items: center; padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); color: var(--accent-text); cursor: pointer; }
.psp-sources-body { padding: 0 var(--hf-s-sm) var(--hf-s-xs); }
.psp-source-ref { margin: 4px 0 0; font-size: var(--hf-f-xs); line-height: 1.5; }
.psp-source-ref a { color: var(--accent-text); text-decoration: underline; text-underline-offset: 2px; }

.psp-plan-head { font-size: var(--hf-f-xs); color: var(--text-low); margin-bottom: var(--hf-s-xxs); }
.psp-plan-head span { margin-left: var(--hf-s-xs); color: var(--text-low); }
.psp-steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.psp-step { display: grid; grid-template-columns: 20px 44px 1fr; gap: var(--hf-s-xxs); align-items: baseline; font-size: var(--hf-f-xs); }
.psp-step-num { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; border-radius: 50%; background: rgba(var(--accent-rgb), 0.15); color: var(--accent-text); }
.psp-step-label { color: var(--text-low); }
.psp-step-hint { color: var(--text-low); }
.psp-step-cadence { grid-column: 3; color: var(--text-low); }
.psp-deferred { padding: var(--hf-s-xs) var(--hf-s-sm); border-left: 2px solid rgba(var(--accent-rgb), 0.4); }
.psp-deferred-title { font-size: var(--hf-f-xs); color: var(--accent-text); }
.psp-deferred p { margin: 4px 0 0; font-size: var(--hf-f-xs); color: var(--text-low); line-height: 1.5; }
.psp-deferred-item + .psp-deferred-item { margin-top: var(--hf-s-xs); }
.psp-deferred-source { padding-left: var(--hf-s-sm); }
.psp-deferred-source a { color: var(--accent-text); text-decoration: underline; text-underline-offset: 2px; }
.psp-foot { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; }
.psp-cta { min-height: 44px; border: 1px solid rgba(var(--accent-rgb), 0.45); background: rgba(var(--accent-rgb), 0.14); color: var(--accent-text); border-radius: var(--hf-r-sm); padding: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; }
.psp-cta--done { background: rgba(var(--accent-rgb), 0.24); }
.psp-soft { min-height: 44px; border: 1px solid rgba(var(--accent-rgb), 0.2); background: transparent; color: var(--text-low); border-radius: var(--hf-r-sm); padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; }
.psp-created { font-size: var(--hf-f-xs); color: var(--text-low); }
.psp-disclaimer { font-size: var(--hf-f-xs); color: var(--text-low); }

@media (max-width: 480px) {
  .psp-week-actions { flex-direction: column; }
  .psp-week-actions button { width: 100%; }
}
</style>
