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

    <!-- 渐进计划：三阶段，均为通用节奏，不含具体医嘱 -->
    <div class="psp-plan">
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
        type="button"
        class="psp-cta"
        data-test="psp-create-ritual"
        :disabled="created"
        @click="createRitual"
      >{{ created ? '已排入日常仪式' : '排成日常仪式' }}</button>
      <span class="psp-disclaimer">通用提示，非个体医嘱</span>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useReadingHall } from '../modules/reading/hall'
import { useBookmarks } from '../modules/bookmarks/bookmarks'
import { useDisciplineWorkshop } from '../modules/discipline/workshop'
import {
  buildPracticeSeed, buildProgressivePlan, composeAdvisorNudge,
  type IPracticeBook, type IPracticeVideo,
} from '../modules/reading/practice-seed'

const hall = useReadingHall()
const bookmarks = useBookmarks()
const workshop = useDisciplineWorkshop()

// 书签是跨页共享的单例：只有书签页会主动 load。今日台直接消费时必须自取一次，
// 否则用户没进过书签页时，收藏的视频永远读不到。
onMounted(() => bookmarks.load())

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
const plan = computed(() => seed.value ? buildProgressivePlan(seed.value) : [])
const nudgeLines = computed(() => composeAdvisorNudge(seed.value).split('\n'))
const created = ref(false)

function createRitual(): void {
  if (!seed.value || created.value) return
  const steps = plan.value.map(p => `${p.label}：${p.durationHint}（${p.cadence}）`)
  workshop.addRitual(
    `${seed.value.topicLabel} · 练习`,
    '由书与收藏视频生成的通用练习节奏，按身体状态调整。',
    '🧘',
    steps,
    15,
    'anytime',
  )
  created.value = true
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
.psp-cta:disabled { opacity: 0.6; cursor: default; }
.psp-disclaimer { font-size: var(--hf-f-xs); color: var(--text-low); }
</style>
