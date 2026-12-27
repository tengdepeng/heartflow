<template>
  <section class="brp" aria-label="荐书">
    <div class="hf-panel-head brp-head">
      <div class="brp-title-wrap">
        <span class="hf-panel-title brp-title">荐书</span>
        <span class="hf-panel-sub brp-sub">从阅读历史析出偏好，为你挑下一本</span>
      </div>
    </div>

    <div class="brp-tabs" role="tablist">
      <button
        v-for="t in TABS"
        :key="t.key"
        type="button"
        class="brp-tab"
        :class="{ 'is-active': tab === t.key }"
        role="tab"
        :aria-selected="tab === t.key"
        @click="tab = t.key"
      >
        {{ t.label }}
      </button>
    </div>

    <!-- ============ 荐书 ============ -->
    <div v-show="tab === 'recs'" class="brp-body">
      <div class="brp-actions">
        <button type="button" class="hf-btn" :disabled="!books.length" @click="runRecommend">
          {{ recommendations.length ? '重新生成推荐' : '从阅读历史生成推荐' }}
        </button>
        <span v-if="!books.length" class="brp-hint">先添加几本书，才能生成推荐</span>
      </div>

      <div v-if="summary.total > 0" class="brp-summary">
        <div class="brp-summary-metric"><b>{{ summary.total }}</b><span>推荐</span></div>
        <div class="brp-summary-metric"><b>{{ summary.averageMatchScore }}</b><span>平均匹配</span></div>
        <div class="brp-summary-metric"><b>{{ summary.topMatchedTags.length }}</b><span>匹配标签</span></div>
      </div>

      <p v-if="!recommendations.length" class="brp-empty">生成推荐后，这里会列出与你偏好匹配的书籍。</p>
      <div v-else class="brp-recs">
        <div v-for="r in recommendations" :key="r.id" class="brp-rec">
          <div class="brp-rec-head">
            <div class="brp-rec-title-wrap">
              <b class="brp-rec-title">《{{ r.title }}》</b>
              <span class="brp-rec-author">{{ r.author }}</span>
            </div>
            <span class="brp-rec-score">{{ r.reason.matchScore }}</span>
          </div>
          <div class="brp-rec-reason">
            <span class="brp-rec-reason-primary">{{ r.reason.primary }}</span>
            <span class="brp-rec-reason-detail">{{ r.reason.detail }}</span>
          </div>
          <div class="brp-rec-bar">
            <i :style="{ width: r.reason.matchScore + '%' }"></i>
          </div>
          <div class="brp-rec-foot">
            <div class="brp-rec-tags">
              <span v-for="t in r.reason.matchedTags.slice(0, 3)" :key="t" class="brp-rec-tag">{{ t }}</span>
            </div>
            <span class="brp-rec-meta">{{ r.estimatedReadingTime }} 分 · 难度 {{ '●'.repeat(r.difficulty) }}{{ '○'.repeat(5 - r.difficulty) }}</span>
            <button type="button" class="brp-rec-dismiss" @click="dismiss(r.id)" title="移除"><UiIcon name="close" /></button>
          </div>
        </div>
      </div>
    </div>

    <!-- ============ 偏好 ============ -->
    <div v-show="tab === 'prefs'" class="brp-body">
      <div class="brp-actions">
        <button type="button" class="hf-btn" :disabled="!books.length" @click="runAutoPrefs">从阅读历史更新偏好</button>
      </div>

      <div class="brp-pref-block">
        <span class="brp-block-label">偏好标签</span>
        <div v-if="preferences.preferredTags.length" class="brp-pref-list">
          <div v-for="p in preferences.preferredTags.slice(0, 8)" :key="p.tag" class="brp-pref-item">
            <span class="brp-pref-name">{{ p.tag }}</span>
            <div class="brp-pref-bar"><i :style="{ width: Math.round(p.weight * 100) + '%' }"></i></div>
            <span class="brp-pref-val">{{ Math.round(p.weight * 100) }}%</span>
          </div>
        </div>
        <p v-else class="brp-empty">更新偏好后，这里会显示你的标签偏好。</p>
      </div>

      <div class="brp-pref-block">
        <span class="brp-block-label">偏好作者</span>
        <div v-if="preferences.preferredAuthors.length" class="brp-pref-list">
          <div v-for="p in preferences.preferredAuthors.slice(0, 6)" :key="p.author" class="brp-pref-item">
            <span class="brp-pref-name">{{ p.author }}</span>
            <div class="brp-pref-bar"><i :style="{ width: Math.round(p.weight * 100) + '%' }"></i></div>
            <span class="brp-pref-val">{{ Math.round(p.weight * 100) }}%</span>
          </div>
        </div>
        <p v-else class="brp-empty">更新偏好后，这里会显示你的作者偏好。</p>
      </div>

      <div class="brp-pref-facts">
        <div class="brp-pref-fact">
          <span class="brp-pref-fact-label">偏好难度</span>
          <span class="brp-pref-fact-val">{{ '●'.repeat(preferences.preferredDifficulty) }}{{ '○'.repeat(5 - preferences.preferredDifficulty) }}</span>
        </div>
        <div class="brp-pref-fact">
          <span class="brp-pref-fact-label">偏好篇幅</span>
          <span class="brp-pref-fact-val">{{ LENGTH_META[preferences.preferredBookLength] }}</span>
        </div>
      </div>

      <div v-if="preferences.excludedTags.length || preferences.excludedAuthors.length" class="brp-pref-block">
        <span class="brp-block-label">已排除</span>
        <div class="brp-exclusions">
          <span v-for="t in preferences.excludedTags" :key="'t' + t" class="brp-exclusion">
            {{ t }}
            <button aria-label="取消排除标签" type="button" class="brp-exclusion-x" @click="unexclude('tag', t)"><UiIcon name="close" /></button>
          </span>
          <span v-for="a in preferences.excludedAuthors" :key="'a' + a" class="brp-exclusion">
            {{ a }}
            <button aria-label="取消排除作者" type="button" class="brp-exclusion-x" @click="unexclude('author', a)"><UiIcon name="close" /></button>
          </span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, onMounted, ref } from 'vue'
import { useReadingHall } from '../modules/reading/hall'
import { useBookRecommendations } from '../modules/reading/book-recommendations'
import type { Book } from '../modules/reading/types'

const TABS = [
  { key: 'recs', label: '荐书' },
  { key: 'prefs', label: '偏好' },
] as const

type TabKey = (typeof TABS)[number]['key']
const tab = ref<TabKey>('recs')

const hall = useReadingHall()
const books = computed(() => hall.books.value)

const recStore = useBookRecommendations()
const recommendations = computed(() => recStore.recommendations.value)
const preferences = computed(() => recStore.preferences.value)
const summary = computed(() => recStore.recommendationSummary.value)

const LENGTH_META: Record<string, string> = {
  short: '短篇',
  medium: '中篇',
  long: '长篇',
  any: '不限',
}

// 精选候选书库（供推荐引擎挑选）
const CANDIDATE_LIBRARY: Book[] = [
  { id: 'lib_1', title: '小王子', author: '圣埃克苏佩里', totalPages: 96, currentPage: 0, status: 'want_to_read', tags: ['哲学', '童话', '成长'], quotes: [], totalReadingTime: 0 },
  { id: 'lib_2', title: '百年孤独', author: '加西亚·马尔克斯', totalPages: 360, currentPage: 0, status: 'want_to_read', tags: ['文学', '魔幻', '家族'], quotes: [], totalReadingTime: 0 },
  { id: 'lib_3', title: '活着', author: '余华', totalPages: 191, currentPage: 0, status: 'want_to_read', tags: ['文学', '现实', '人生'], quotes: [], totalReadingTime: 0 },
  { id: 'lib_4', title: '人类简史', author: '尤瓦尔·赫拉利', totalPages: 440, currentPage: 0, status: 'want_to_read', tags: ['历史', '社科', '文明'], quotes: [], totalReadingTime: 0 },
  { id: 'lib_5', title: '思考，快与慢', author: '丹尼尔·卡尼曼', totalPages: 418, currentPage: 0, status: 'want_to_read', tags: ['心理', '思维', '决策'], quotes: [], totalReadingTime: 0 },
  { id: 'lib_6', title: '非暴力沟通', author: '马歇尔·卢森堡', totalPages: 190, currentPage: 0, status: 'want_to_read', tags: ['沟通', '心理', '成长'], quotes: [], totalReadingTime: 0 },
  { id: 'lib_7', title: '原则', author: '瑞·达利欧', totalPages: 550, currentPage: 0, status: 'want_to_read', tags: ['商业', '思维', '决策'], quotes: [], totalReadingTime: 0 },
  { id: 'lib_8', title: '月亮与六便士', author: '毛姆', totalPages: 275, currentPage: 0, status: 'want_to_read', tags: ['文学', '理想', '人生'], quotes: [], totalReadingTime: 0 },
  { id: 'lib_9', title: '被讨厌的勇气', author: '岸见一郎', totalPages: 194, currentPage: 0, status: 'want_to_read', tags: ['心理', '哲学', '成长'], quotes: [], totalReadingTime: 0 },
  { id: 'lib_10', title: '三体', author: '刘慈欣', totalPages: 302, currentPage: 0, status: 'want_to_read', tags: ['科幻', '宇宙', '文明'], quotes: [], totalReadingTime: 0 },
  { id: 'lib_11', title: '乡土中国', author: '费孝通', totalPages: 200, currentPage: 0, status: 'want_to_read', tags: ['社科', '社会', '文化'], quotes: [], totalReadingTime: 0 },
  { id: 'lib_12', title: '瓦尔登湖', author: '梭罗', totalPages: 292, currentPage: 0, status: 'want_to_read', tags: ['哲学', '自然', '生活'], quotes: [], totalReadingTime: 0 },
  { id: 'lib_13', title: '自控力', author: '凯利·麦格尼格尔', totalPages: 263, currentPage: 0, status: 'want_to_read', tags: ['心理', '习惯', '成长'], quotes: [], totalReadingTime: 0 },
  { id: 'lib_14', title: '围城', author: '钱锺书', totalPages: 359, currentPage: 0, status: 'want_to_read', tags: ['文学', '现实', '人生'], quotes: [], totalReadingTime: 0 },
  { id: 'lib_15', title: '时间简史', author: '史蒂芬·霍金', totalPages: 256, currentPage: 0, status: 'want_to_read', tags: ['科学', '宇宙', '物理'], quotes: [], totalReadingTime: 0 },
  { id: 'lib_16', title: '亲密关系', author: '罗兰·米勒', totalPages: 480, currentPage: 0, status: 'want_to_read', tags: ['心理', '关系', '成长'], quotes: [], totalReadingTime: 0 },
  { id: 'lib_17', title: '禅与摩托车维修艺术', author: '罗伯特·波西格', totalPages: 416, currentPage: 0, status: 'want_to_read', tags: ['哲学', '旅行', '思维'], quotes: [], totalReadingTime: 0 },
  { id: 'lib_18', title: '明朝那些事儿', author: '当年明月', totalPages: 296, currentPage: 0, status: 'want_to_read', tags: ['历史', '通俗', '文化'], quotes: [], totalReadingTime: 0 },
  { id: 'lib_19', title: '心流', author: '米哈里·契克森米哈赖', totalPages: 336, currentPage: 0, status: 'want_to_read', tags: ['心理', '专注', '成长'], quotes: [], totalReadingTime: 0 },
  { id: 'lib_20', title: '局外人', author: '加缪', totalPages: 128, currentPage: 0, status: 'want_to_read', tags: ['文学', '哲学', '存在'], quotes: [], totalReadingTime: 0 },
]

function runRecommend() {
  recStore.autoUpdatePreferences(books.value)
  recStore.generateRecommendations(books.value, CANDIDATE_LIBRARY, 8)
}

function runAutoPrefs() {
  recStore.autoUpdatePreferences(books.value)
}

function dismiss(id: string) {
  recStore.dismissRecommendation(id)
}

function unexclude(type: 'tag' | 'author', value: string) {
  recStore.removeExclusion(type, value)
}

onMounted(() => {
  hall.getReadingStats()
})
</script>

<style scoped>
.brp {
  position: relative;
  z-index: var(--hf-z-raised);
  width: 100%;
  background: rgba(16, 14, 11, 0.55);
  border: 1px solid rgba(138, 122, 106, 0.15);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
  backdrop-filter: blur(14px);
}
.brp-head { margin-bottom: var(--hf-s-md); }
.brp-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.brp-title { font-size: var(--hf-f-base); color: var(--w2-brp-title-fg, rgba(255, 246, 230, 0.92)); letter-spacing: 2px; font-weight: var(--hf-fw-semibold); }
.brp-sub { font-size: var(--hf-f-xs); color: var(--w2-brp-sub-fg, rgba(200, 180, 160, 0.9)); letter-spacing: 0.5px; }

.brp-tabs { display: flex; gap: var(--hf-s-xs); flex-wrap: wrap; margin-bottom: var(--hf-s-md); }
.brp-tab {
  border: 1px solid rgba(138, 122, 106, 0.15);
  background: transparent;
  color: var(--w2-brp-tab-fg, rgba(255, 246, 230, 0.5));
  font-size: var(--hf-f-xs);
  font-family: inherit;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-badge);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.brp-tab:hover { color: var(--w2-brp-tab-fg, rgba(255, 246, 230, 0.8)); }
.brp-tab.is-active {
  background: rgba(138, 122, 106, 0.14);
  border-color: rgba(138, 122, 106, 0.3);
  color: var(--w2-brp-tab-fg, #b8a088);
}

.brp-body { display: flex; flex-direction: column; gap: var(--hf-s-md); }
.brp-actions { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; }
.brp-btn {
  border: 1px solid rgba(138, 122, 106, 0.3);
  background: rgba(138, 122, 106, 0.1);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  cursor: pointer;
  transition: all var(--hf-motion-md);
  white-space: nowrap;
}
.brp-btn:hover:not(:disabled) { background: rgba(138, 122, 106, 0.18); border-color: rgba(138, 122, 106, 0.45); }
.brp-btn:disabled { opacity: 0.35; cursor: not-allowed; }
.brp-hint { font-size: var(--hf-f-xs); color: var(--w2-brp-hint-fg, rgba(255, 246, 230, 0.85)); }
.brp-empty { margin: var(--hf-s-sm) 0; font-size: var(--hf-f-xs); color: var(--w2-brp-empty-fg, rgba(255, 246, 230, 0.6)); text-align: center; padding: var(--hf-s-lg) 0; } /* W2: deep fallback 0.45 4.29 -> 0.6; light var override unchanged */
.brp-block-label { font-size: var(--hf-f-micro); color: rgba(255, 246, 230, 0.45); letter-spacing: 1px; }

.brp-summary { display: flex; gap: var(--hf-s-sm); }
.brp-summary-metric { flex: 1; display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); padding: var(--hf-s-sm) var(--hf-s-xs); border-radius: var(--hf-r-md); background: rgba(138, 122, 106, 0.05); }
.brp-summary-metric b { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); color: #b8a088; font-variant-numeric: tabular-nums; }
.brp-summary-metric span { font-size: var(--hf-f-micro); color: rgba(255, 246, 230, 0.4); }

.brp-recs { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.brp-rec { display: flex; flex-direction: column; gap: var(--hf-s-xs); padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(138, 122, 106, 0.1); }
.brp-rec-head { display: flex; align-items: center; gap: var(--hf-s-sm); }
.brp-rec-title-wrap { flex: 1; display: flex; flex-direction: column; gap: var(--hf-s-xxs); min-width: 0; }
.brp-rec-title { font-size: var(--hf-f-sm); color: rgba(255, 246, 230, 0.9); }
.brp-rec-author { font-size: var(--hf-f-micro); color: rgba(255, 246, 230, 0.4); }
.brp-rec-score { font-size: var(--hf-f-md); font-weight: var(--hf-fw-semibold); color: #b8a088; font-variant-numeric: tabular-nums; }
.brp-rec-reason { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.brp-rec-reason-primary { font-size: var(--hf-f-xs); color: #b8a088; }
.brp-rec-reason-detail { font-size: var(--hf-f-micro); color: rgba(255, 246, 230, 0.5); line-height: 1.5; }
.brp-rec-bar { height: 4px; border-radius: var(--hf-r-pill); background: rgba(138, 122, 106, 0.1); overflow: hidden; }
.brp-rec-bar i { display: block; height: 100%; border-radius: var(--hf-r-pill); background: linear-gradient(90deg, rgba(138, 122, 106, 0.4), #b8a088); }
.brp-rec-foot { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; }
.brp-rec-tags { display: flex; gap: var(--hf-s-xs); flex-wrap: wrap; }
.brp-rec-tag { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-xs); background: rgba(138, 122, 106, 0.1); color: rgba(255, 246, 230, 0.6); }
.brp-rec-meta { font-size: var(--hf-f-micro); color: rgba(255, 246, 230, 0.4); margin-left: auto; }
.brp-rec-dismiss {
  display: inline-flex;
  align-items: center;
  justify-content: center;
   border: none; background: transparent; color: rgba(255, 246, 230, 0.35); cursor: pointer; font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-xs); 
  min-height: var(--hf-ctrl-mini);
}
.brp-rec-dismiss:hover { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }

.brp-pref-block { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.brp-pref-list { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.brp-pref-item { display: flex; align-items: center; gap: var(--hf-s-sm); }
.brp-pref-name { width: 72px; flex-shrink: 0; font-size: var(--hf-f-xs); color: rgba(255, 246, 230, 0.7); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.brp-pref-bar { flex: 1; height: 4px; border-radius: var(--hf-r-pill); background: rgba(138, 122, 106, 0.1); overflow: hidden; }
.brp-pref-bar i { display: block; height: 100%; border-radius: var(--hf-r-pill); background: linear-gradient(90deg, rgba(138, 122, 106, 0.4), #b8a088); }
.brp-pref-val { width: 40px; flex-shrink: 0; font-size: var(--hf-f-micro); color: rgba(255, 246, 230, 0.45); text-align: right; font-variant-numeric: tabular-nums; }
.brp-pref-facts { display: flex; gap: var(--hf-s-sm); }
.brp-pref-fact { flex: 1; display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(138, 122, 106, 0.05); }
.brp-pref-fact-label { font-size: var(--hf-f-micro); color: rgba(255, 246, 230, 0.4); }
.brp-pref-fact-val { font-size: var(--hf-f-sm); color: #b8a088; }
.brp-exclusions { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.brp-exclusion {
  display: inline-flex; align-items: center; gap: var(--hf-s-xs); font-size: var(--hf-f-xs); padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.1); border: 1px solid rgba(var(--hf-ink-warm-196-106-90-rgb), 0.2); color: rgba(255, 246, 230, 0.7); }
.brp-exclusion-x { border: none; background: transparent; color: rgba(255, 246, 230, 0.4); cursor: pointer; font-size: var(--hf-f-micro); padding: 0; }
.brp-exclusion-x:hover { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .brp-title { --w2-brp-title-fg: rgb(255, 255, 255); }
[data-bg="light"] .brp-sub { --w2-brp-sub-fg: rgb(255, 255, 255); }
[data-bg="light"] .brp-tab { --w2-brp-tab-fg: rgb(60,52,40); }
[data-bg="light"] .brp-hint { --w2-brp-hint-fg: rgb(255, 255, 255); }
[data-bg="light"] .brp-empty { --w2-brp-empty-fg: rgb(255, 255, 255); }

/* 第71批 A4 浅底中灰卡：.brp 硬深卡 rgba(16,14,11,.55) 在浅底下叠成 rgb(119~122)，
   .brp-tab 透明（active 态另叠 rgba(138,122,106,.14)）⇒ 已翻深墨的 tab 文字压中灰仅 2.67~2.71。
   仅把承载 tab 的 .brp-tabs 翻浅面（active 态叠加后仍是浅面），文字色不动；
   卡片其余白字通道仍压中灰，保持原有 4.58+ 读数；深底 base 一字不改。 */
[data-bg="light"] .brp-tabs {
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92);
  border-radius: var(--hf-r-lg);
}
</style>
