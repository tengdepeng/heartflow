<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance wm">
    <!-- Header pattern -->
    <RoomLayout
      title="字镜阁"
      kicker="字里行间，映照自我"
      data-enter
    >
      <template #actions>
        <button type="button" data-test="link-all-selves" @click="navigateToRoom('all-selves')">→ 众生象</button>
      </template>
      <template #meta>
        <p class="wm-positioning" data-test="positioning">字镜阁 = 文字表达反思；众生象 = 多面归档；镜我 = 年度对话 / 见证。</p>
      </template>

    <!-- Tab 导航 -->
    <div data-enter class="wm-tabs">
      <button class="wm-tab" :class="{ active: activeTab === 'analyze' }" @click="activeTab = 'analyze'">文字分析</button>
      <button class="wm-tab" :class="{ active: activeTab === 'vocabulary' }" @click="activeTab = 'vocabulary'">词汇自习室</button>
      <button class="wm-tab" :class="{ active: activeTab === 'association' }" @click="activeTab = 'association'">联想网络</button>
      <button class="wm-tab" :class="{ active: activeTab === 'writing' }" @click="activeTab = 'writing'">写作增强</button>
    </div>

    <!-- ============== Tab 1: 文字分析 ============== -->
    <template v-if="activeTab === 'analyze'">
    <div data-enter class="analyze-box">
      <textarea v-model="text" placeholder="粘贴一段文字…" rows="4" class="wm-input" aria-label="粘贴一段文字" />
      <button @click="analyze" class="hf-btn" :disabled="!text.trim()">映照</button>
    </div>

    <div data-enter v-if="analysis.words.length">
      <section><h3>高频字穹顶</h3>
        <div class="wm-star-cloud">
          <span v-for="w in analysis.words.slice(0,50)" :key="w.char" class="wm-star-word"
            :style="{fontSize:`${10+w.count*2}px`,opacity:0.25+w.count*0.08,color:w.emotionColor}">
            {{w.char}}
          </span>
        </div>
      </section>

      <section v-if="analysis.mood"><h3>墨色情绪</h3>
        <div class="wm-mood-bar" :style="{background:analysis.mood.color,width:analysis.mood.intensity+'%'}">
          <span>{{analysis.mood.label}} · {{analysis.mood.intensity}}%</span>
        </div>
      </section>

      <section v-if="analysis.pairs.length"><h3>字间关联</h3>
        <div class="wm-pair-cloud">
          <span v-for="p in analysis.pairs.slice(0,20)" :key="p.pair" class="wm-pair-chip"
            :style="{opacity:0.25+p.count*0.1}">{{p.pair}}</span>
        </div>
      </section>

      <section><h3>书写节奏</h3>
        <div class="wm-rhythm-bar">
          <span v-for="(seg,i) in analysis.rhythm" :key="i" class="wm-rhythm-seg"
            :style="{flex:seg.length,opacity:0.3+seg.density*0.5}"/>
        </div>
        <span class="rhythm-label">字距 {{analysis.avgSpacing}} · 句长 {{analysis.avgSentLen}}字</span>
      </section>

      <section v-if="history.length>=2"><h3>字的演化</h3>
        <div class="wm-evolve-compare">
          <div class="evolve-old">
            <span class="evolve-label">{{fmt(history[history.length-1].at)}}</span>
            <div class="evolve-words">{{history[history.length-1].topWords.slice(0,5).join(' ')}}</div>
          </div>
          <span class="evolve-arrow">→</span>
          <div class="evolve-new">
            <span class="evolve-label">{{fmt(history[0].at)}}</span>
            <div class="evolve-words">{{history[0].topWords.slice(0,5).join(' ')}}</div>
          </div>
        </div>
      </section>
    </div>
    </template>

    <!-- ============== Tab 2: 词汇自习室 ============== -->
    <template v-if="activeTab === 'vocabulary'">
    <section data-enter class="wm-divider">
      <h2>词汇自习室</h2>
      <button class="wm-stale-toggle" :class="{ active: dimStale }" @click="dimStale = !dimStale">
        {{ dimStale ? '生疏词已变暗' : '生疏词不变暗' }}
      </button>
    </section>

    <!-- 间隔重复：今日待复习（F9，纯本地调度，可折叠） -->
    <section data-enter class="wm-review-section" v-if="dueList.length">
      <div
        class="wm-review-head"
        role="button"
        tabindex="0"
        :aria-expanded="reviewOpen"
        aria-label="今日待复习折叠"
        @click="reviewOpen = !reviewOpen"
        @keydown.enter="reviewOpen = !reviewOpen"
      >
        <span class="wm-review-title">🌱 今日待复习 <b>{{ dueList.length }}</b></span>
        <span class="group-toggle">{{ reviewOpen ? '▾' : '▸' }}</span>
      </div>
      <div v-if="reviewOpen" class="wm-review-body">
        <div v-for="item in dueList" :key="item.id" class="wm-review-row">
          <span class="rr-word">{{ item.word }}</span>
          <span class="rr-def">{{ item.definition }}</span>
          <button class="wm-review-btn" @click="reviewWord(item.id)">已复习</button>
        </div>
      </div>
    </section>

    <!-- 每日词汇推荐（INCR-01：逐日心锚·时间流 · 每日固定一词） -->
    <DailyRecommendationPanel />

    <!-- 统计概览行 - 3 卡片 -->
    <section data-enter class="wm-stats-section">
      <div class="wm-stat-item">
        <span class="wm-stat-value">{{ stats.total }}</span>
        <span class="wm-stat-label">总词汇</span>
      </div>
      <div class="wm-stat-item">
        <span class="wm-stat-value">{{ stats.memorized }}</span>
        <span class="wm-stat-label">熟记</span>
      </div>
      <div class="wm-stat-item">
        <span class="wm-stat-value">{{ stats.learning }}</span>
        <span class="wm-stat-label">学习中</span>
      </div>
    </section>

    <!-- 词汇画像 -->
    <section data-enter v-if="vocabProfile" class="wm-profile-section">
      <h3>学习画像</h3>
      <div class="wm-profile-grid">
        <div class="wm-profile-item">
          <span class="profile-label">熟练度</span>
          <span class="profile-value">{{ Math.round(vocabProfile.avgProficiency * 20) }}%</span>
        </div>
        <div class="wm-profile-item">
          <span class="profile-label">连续天数</span>
          <span class="profile-value">{{ vocabProgress?.streak ?? 0 }}天</span>
        </div>
        <div class="wm-profile-item">
          <span class="profile-label">今日复习</span>
          <span class="profile-value">{{ vocabProgress?.reviewedToday ?? 0 }}词</span>
        </div>
      </div>
      <div v-if="vocabProfile.strengths?.length" class="wm-profile-tags">
        <span class="profile-tag-label">优势：</span>
        <span v-for="s in vocabProfile.strengths.slice(0, 3)" :key="s" class="profile-tag tag-strength">{{ s }}</span>
      </div>
      <div v-if="vocabProfile.weaknesses?.length" class="wm-profile-tags">
        <span class="profile-tag-label">待提升：</span>
        <span v-for="w in vocabProfile.weaknesses.slice(0, 3)" :key="w" class="profile-tag tag-weakness">{{ w }}</span>
      </div>
    </section>

    <!-- 添加词汇表单 -->
    <section data-enter class="wm-add-section">
      <div class="wm-add-row">
        <input v-model="newWord" placeholder="词汇" class="wm-form-input" @keydown.enter="addWord" aria-label="词汇" />
        <input v-model="newDef" placeholder="释义" class="wm-form-input" @keydown.enter="addWord" aria-label="释义" />
        <button @click="addWord" class="hf-btn" :disabled="!newWord.trim()">添加</button>
      </div>
    </section>

    <!-- 搜索和筛选 -->
    <section data-enter class="wm-search-section">
      <div class="wm-toolbar">
        <input v-model="searchQuery" class="wm-search-input" placeholder="搜索词汇或释义…" aria-label="搜索词汇或释义" />
        <select v-model="filterProficiency" class="wm-filter-select" aria-label="按熟练度筛选词汇" >
          <option value="">全部熟练度</option>
          <option value="learning">学习中</option>
          <option value="memorized">熟记</option>
          <option value="favorites">收藏</option>
        </select>
      </div>
    </section>

    <!-- 词汇分类分组 -->
    <section data-enter class="wm-word-groups">
      <div v-for="group in displayGroups" :key="group.key" class="wm-word-group">
        <div
          class="wm-group-header"
          role="button"
          tabindex="0"
          :aria-expanded="group.expanded"
          aria-label="词汇分组折叠"
          @click="toggleGroup(group.key)"
          @keydown.enter="toggleGroup(group.key)"
        >
          <span class="group-label">{{ group.label }}</span>
          <span class="group-count">{{ group.count }}</span>
          <span class="group-toggle">{{ group.expanded ? '▾' : '▸' }}</span>
        </div>
        <div v-if="group.expanded" class="group-body">
          <div v-for="item in group.items" :key="item.id" class="wm-word-card" :class="{ 'wm-word-card--stale': dimStale && isStale(item, Date.now()) }">
            <button aria-label="删除词条" class="wm-del-btn" @click="deleteWord(item.id)"><UiIcon name="close" /></button>
            <div class="card-top">
              <span class="card-word">{{ item.word }}</span>
              <span v-if="item.favorite" class="fav-badge">♥</span>
            </div>
            <p class="card-def">{{ item.definition }}</p>
            <div class="card-bottom">
              <div
                class="star-row"
                role="button"
                tabindex="0"
                :aria-label="'熟练度 ' + item.proficiency + '/5，点击提升'"
                @click="upgradeProficiency(item.id)"
                @keydown.enter.prevent="upgradeProficiency(item.id)"
                @keydown.space.prevent="upgradeProficiency(item.id)"
                :title="'熟练度 ' + item.proficiency + '/5'"
              >
                <span v-for="s in 5" :key="s" class="star" :class="{ filled: s <= item.proficiency }">★</span>
              </div>
              <span class="card-time">{{ fmt(item.createdAt) }}</span>
              <button v-if="!item.favorite" class="wm-fav-btn" @click.stop="toggleFavorite(item.id)" title="收藏">♡</button>
              <button v-else class="wm-fav-btn active" @click.stop="toggleFavorite(item.id)" title="取消收藏">♥</button>
            </div>
          </div>
          <EmptyState v-if="!group.items.length" icon="📖" title="暂无词汇" :glow="false" cta-label="" />
        </div>
      </div>
    </section>

    <!-- 原有分析历史 -->
    <section data-enter v-if="history.length" class="history-section">
      <h3>分析历史</h3>
      <div v-for="h in history.slice(0,5)" :key="h.id" class="hist-item">
        <span class="hist-date">{{fmt(h.at)}}</span>
        <span class="hist-top">高频: {{h.topWords.slice(0,5).join(' ')}}</span>
        <span class="hist-mood">标签: {{h.mood||'-'}}</span>
      </div>
    </section>

    <EmptyState data-enter v-if="!analysis.words.length && !history.length && !words.length" icon="🪞" title="在这里映照你的文字，或添加词汇开始学习" :glow="false" cta-label="" />

    <!-- 底部学习工坊：可堆叠 / 旋转 / 滑动的卡片叠（听书浮层同款 StackDeck） -->
    <div data-enter class="wm-study-deck">
      <StackDeck v-model="studyDeckIndex" :cards="studyDeckCards">
        <!-- 间隔复习会话 -->
        <template #review><ReviewSessionPanel :words="wordEntries" /></template>
        <!-- 词根词缀拆解（wisdom/word-roots 引擎，INCR-187） -->
        <template #roots><WordRootPanel /></template>
        <!-- 词汇游戏（word-mirror/word-games 引擎：闪卡·配对·填空·词源，INCR-192） -->
        <template #games><WordGamesPanel :words="wordEntries" /></template>
        <!-- 字镜档案（INCR-289 补挂载孤儿组件 WordMirrorArchivePanel：概览/熟练度分布/词条状态/复习节律/近期打磨词/字镜健康/温和回看，消费 word-mirror-analytics 纯函数，引擎应用库内唯一，零 props 自持读桥经 useWordMirror） -->
        <template #archive><WordMirrorArchivePanel /></template>
      </StackDeck>
    </div>
    </template>

    <!-- ============== Tab 3: 联想网络 ============== -->
    <template v-if="activeTab === 'association'">
      <section data-enter>
        <h3>联想网络探索</h3>
        <div class="wm-assoc-input-row">
          <input
            v-model="assocSeed"
            class="wm-form-input"
            placeholder="输入一个词作为种子…"
            @keydown.enter="buildAssocGraph"
          aria-label="输入一个词作为种子" />
          <button class="hf-btn" @click="buildAssocGraph" :disabled="!assocSeed.trim()">构建网络</button>
        </div>
      </section>

      <section data-enter v-if="assocGraph">
        <div class="wm-assoc-stats">
          <div class="wm-stat-item">
            <span class="wm-stat-value">{{ assocGraph.nodeCount }}</span>
            <span class="wm-stat-label">节点</span>
          </div>
          <div class="wm-stat-item">
            <span class="wm-stat-value">{{ assocGraph.edgeCount }}</span>
            <span class="wm-stat-label">关联</span>
          </div>
          <div class="wm-stat-item">
            <span class="wm-stat-value">{{ assocGraph.maxHop }}</span>
            <span class="wm-stat-label">跳数</span>
          </div>
          <div class="wm-stat-item">
            <span class="wm-stat-value">{{ Math.round(assocGraph.avgStrength * 100) }}%</span>
            <span class="wm-stat-label">平均强度</span>
          </div>
        </div>
      </section>

      <section data-enter v-if="assocGraph && assocGraph.nodes.length">
        <h3>节点列表</h3>
        <div class="wm-assoc-nodes">
          <span
            v-for="node in assocGraph.nodes"
            :key="node.id"
            class="wm-assoc-node"
            :class="'node-' + node.type"
            :style="{ opacity: 0.4 + node.strength * 0.6 }"
          >
            {{ node.word }}
            <small class="node-type">{{ node.type === 'seed' ? '种子' : node.type === 'direct' ? '直接' : node.type === 'indirect' ? '间接' : '桥接' }}</small>
          </span>
        </div>
      </section>

      <section data-enter v-if="assocGraph && assocGraph.edges.length">
        <h3>关联边</h3>
        <div class="wm-assoc-edges">
          <div v-for="edge in assocGraph.edges.slice(0, 30)" :key="edge.source + edge.target" class="wm-assoc-edge">
            <span class="edge-source">{{ edge.source }}</span>
            <span class="edge-arrow">→</span>
            <span class="edge-target">{{ edge.target }}</span>
            <span class="edge-relation" :style="{ color: getRelationColor(edge.relation) }">{{ edge.label }}</span>
            <span class="edge-strength">{{ Math.round(edge.strength * 100) }}%</span>
          </div>
        </div>
      </section>

      <section data-enter v-if="assocGraph">
        <h3>聚类分析</h3>
        <div class="wm-assoc-clusters">
          <div v-for="(cluster, i) in assocClusters" :key="i" class="wm-assoc-cluster">
            <span class="cluster-center">{{ cluster.center }}</span>
            <span class="cluster-theme">{{ cluster.theme }}</span>
            <div class="cluster-members">
              <span v-for="m in cluster.members" :key="m" class="cluster-member">{{ m }}</span>
            </div>
          </div>
        </div>
      </section>

      <EmptyState data-enter v-if="!assocGraph" icon="🔗" title="输入一个词，探索它的联想网络" :glow="false" cta-label="" />
    </template>

    <!-- ============== Tab 4: 写作增强 ============== -->
    <template v-if="activeTab === 'writing'">
      <section data-enter>
        <h3>写作模板</h3>
        <div class="wm-template-grid">
          <div
            v-for="tpl in writingEnhance.PRESET_TEMPLATES.slice(0, 8)"
            :key="tpl.id"
            class="wm-template-card"
            @click="selectedTemplate = tpl"
           role="button" tabindex="0" :aria-pressed="selectedTemplate === tpl" @keydown.enter.self.prevent="selectedTemplate = tpl" @keydown.space.self.prevent="selectedTemplate = tpl">
            <span class="tpl-name">{{ tpl.name }}</span>
            <span class="tpl-desc">{{ tpl.description }}</span>
            <span class="tpl-difficulty">{{ '★'.repeat(tpl.difficulty) }}{{ '☆'.repeat(5 - tpl.difficulty) }}</span>
          </div>
        </div>
      </section>

      <section data-enter v-if="selectedTemplate">
        <h3>当前模板：{{ selectedTemplate.name }}</h3>
        <p class="tpl-detail-desc">{{ selectedTemplate.description }}</p>
        <div class="tpl-structure">
          <span v-for="(s, i) in selectedTemplate.structure" :key="i" class="tpl-struct-item">{{ s }}</span>
        </div>
        <div class="tpl-prompts">
          <p v-for="(p, i) in selectedTemplate.prompts" :key="i" class="tpl-prompt">{{ p }}</p>
        </div>
      </section>

      <section data-enter>
        <h3>写作分析</h3>
        <div class="analyze-box">
          <textarea v-model="writingText" placeholder="输入写作内容进行分析…" rows="4" class="wm-input" aria-label="输入写作内容进行分析" />
          <button @click="analyzeWriting" class="hf-btn" :disabled="!writingText.trim()">分析</button>
        </div>
      </section>

      <section data-enter v-if="writingResult">
        <div class="wm-writing-score">
          <div class="score-circle">
            <span class="score-number">{{ writingResult.score.overall }}</span>
            <span class="score-label">综合评分</span>
          </div>
          <div class="score-details">
            <div class="score-row">
              <span>词汇丰富度</span>
              <div class="score-bar"><div class="score-fill" :style="{ width: writingResult.score.vocabularyRichness * 20 + '%' }" /></div>
              <span>{{ writingResult.score.vocabularyRichness }}/5</span>
            </div>
            <div class="score-row">
              <span>结构完整度</span>
              <div class="score-bar"><div class="score-fill" :style="{ width: writingResult.score.structureCompleteness * 20 + '%' }" /></div>
              <span>{{ writingResult.score.structureCompleteness }}/5</span>
            </div>
            <div class="score-row">
              <span>情感表达</span>
              <div class="score-bar"><div class="score-fill" :style="{ width: writingResult.score.emotionalExpression * 20 + '%' }" /></div>
              <span>{{ writingResult.score.emotionalExpression }}/5</span>
            </div>
            <div class="score-row">
              <span>流畅度</span>
              <div class="score-bar"><div class="score-fill" :style="{ width: writingResult.score.fluency * 20 + '%' }" /></div>
              <span>{{ writingResult.score.fluency }}/5</span>
            </div>
          </div>
        </div>

        <div v-if="writingResult.analysis.suggestions.length" class="wm-suggestions">
          <h4>改进建议</h4>
          <div v-for="(s, i) in writingResult.analysis.suggestions" :key="i" class="wm-suggestion" :class="'sev-' + s.severity">
            <span class="sug-type">{{ s.type }}</span>
            <span class="sug-msg">{{ s.message }}</span>
          </div>
        </div>
      </section>

      <EmptyState data-enter v-if="!selectedTemplate && !writingResult" icon="✍️" title="选择一个模板开始写作，或粘贴文字进行分析" :glow="false" cta-label="" />

      <!-- 写作辅助 -->
      <WritingAssistantPanel :words="wordEntries" />
    </template>

    <!-- 文字分析（词频 + 风格） -->
    <TextAnalysisPanel :words="wordEntries" />

    <!-- 词源与语义网络（word-mirror/etymology 引擎，INCR-184） -->
    <WordNetworkPanel />
  </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import { ref, onMounted, watch } from 'vue'
import { storage } from '../engine/storage'
import { useViewEntrance } from '../composables/useViewEntrance'
import { navigateToRoom } from '../composables/useRoomNavigation'
import { useWordAssociation } from '../modules/word-mirror/word-association'
import { useWritingEnhance } from '../modules/word-mirror/writing-enhance'
import { usePersonalVocabulary } from '../modules/word-mirror/personal-vocabulary'
import { useWordMirror } from '../modules/word-mirror/word-mirror-store'
import { isStale } from '../modules/word-mirror/stale'
import { dueWords } from '../modules/word-mirror/spaced-repetition'
import { useWordAnalysis } from '../modules/word-mirror/use-word-analysis'
import { useWordVocab } from '../modules/word-mirror/use-word-vocab'
import { useWordAssocWriting } from '../modules/word-mirror/use-word-assoc-writing'
import TextAnalysisPanel from '../components/TextAnalysisPanel.vue'
import WordNetworkPanel from '../components/WordNetworkPanel.vue'
import WordRootPanel from '../components/WordRootPanel.vue'
import WordGamesPanel from '../components/WordGamesPanel.vue'
import WritingAssistantPanel from '../components/WritingAssistantPanel.vue'
import ReviewSessionPanel from '../components/ReviewSessionPanel.vue'
import DailyRecommendationPanel from '../components/DailyRecommendationPanel.vue'
import WordMirrorArchivePanel from '../components/WordMirrorArchivePanel.vue'
import StackDeck from '../components/StackDeck.vue'
import type { IStackCardMeta } from '../modules/ui/card-stack'

const { entranceRef, entranceClass } = useViewEntrance()
const wordAssoc = useWordAssociation()
const writingEnhance = useWritingEnhance()
const vocab = usePersonalVocabulary()

const dimStale = ref(storage.getKV<boolean>('hf:wordmirror_dim_stale', true))
watch(dimStale, (v) => storage.setKV('hf:wordmirror_dim_stale', v))
const reviewOpen = ref(true)
type WmTab = 'analyze' | 'vocabulary' | 'association' | 'writing'
const activeTab = ref<WmTab>('analyze')

/** 底部学习工坊叠堆：当前最前卡与卡片元数据（key 同时是 StackDeck 具名插槽） */
const studyDeckIndex = ref(0)
const studyDeckCards: IStackCardMeta[] = [
  { key: 'review', title: '🔁 间隔复习会话', hint: '艾宾浩斯 · 会话式复习' },
  { key: 'roots', title: '🔍 词根词缀拆解', hint: '拆词根 · 记词义' },
  { key: 'games', title: '🎮 词汇游戏', hint: '闪卡 · 配对 · 填空 · 词源' },
  { key: 'archive', title: '✨ 字镜档案', hint: '概览 · 熟练度 · 节律' },
]

const wm = useWordMirror()
const words = wm.words
const history = wm.history
onMounted(() => wm.load())

const analysisMod = useWordAnalysis({ history, saveHistory: () => wm.saveHistory() })
const { text, analysis, analyze } = analysisMod
const vocabMod = useWordVocab({ words, saveWords: () => wm.saveWords(), vocab, dueWords })
const {
  newWord, newDef, searchQuery, filterProficiency, dueList, wordEntries, stats,
  vocabProfile, vocabProgress, displayGroups,
  toggleGroup, addWord, upgradeProficiency, reviewWord, toggleFavorite, deleteWord,
} = vocabMod
const assocMod = useWordAssocWriting({ words, wordAssoc, writingEnhance })
const {
  assocSeed, assocGraph, assocClusters, writingText, selectedTemplate, writingResult,
  buildAssocGraph, getRelationColor, analyzeWriting,
} = assocMod

function fmt(iso: string): string {
  const d = new Date(iso)
  const now = new Date()
  const diff = now.getTime() - d.getTime()
  if (diff < 86400000) return '今天'
  if (diff < 172800000) return '昨天'
  return `${d.getMonth() + 1}/${d.getDate()}`
}
</script>



<style scoped>
/* ============== 根容器 ============== */
.wm {
  position: relative;
  max-width: var(--hf-content-width, 600px);
  margin: 0 auto;
  min-height: 100%;
  overflow: hidden;
  background: transparent;
  color: var(--text-primary);
}

/* Desktop content width customization: narrow screens keep original 600px, wide screens follow user setting */
@media (min-width: 1024px) {
  .wm { max-width: var(--hf-content-width-wide, 860px); }
}
  .wm :deep(.room-layout){position:relative;z-index: var(--hf-z-raised)}

/* 环境辉光 */
.wm::before {
  content: '';
  position: fixed;
  top: -20%;
  left: -10%;
  width: 50%;
  height: 60%;
  background: radial-gradient(ellipse, rgba(var(--accent-rgb), 0.06) 0%, transparent 70%);
  pointer-events: none;
  z-index: var(--hf-z-base);
}
.wm::after {
  content: '';
  position: fixed;
  bottom: -10%;
  right: -10%;
  width: 50%;
  height: 50%;
  background: radial-gradient(ellipse, rgba(var(--accent-rgb), 0.04) 0%, transparent 70%);
  pointer-events: none;
  z-index: var(--hf-z-base);
}

/* 所有子元素置于辉光之上 */
.wm > * {
  position: relative;
  z-index: var(--hf-z-raised);
}

/* ============== Header 装饰 ============== */
.header-ornament {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-sm);
}
.orn-line {
  display: inline-block;
  width: 40px;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(var(--accent-rgb), 0.4), transparent);
}
.orn-diamond {
  color: var(--accent-text);
  font-size: var(--hf-f-base);
  opacity: 0.6;
}
.header-kicker {
  text-align: center;
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
  margin-bottom: var(--hf-s-xs);
  letter-spacing: 4px;
}
.wm-title {
  text-align: center;
  font-size: var(--hf-f-2xl);
  font-weight: var(--hf-fw-medium);
  letter-spacing: 6px;
  color: var(--accent-text);
  margin-bottom: var(--hf-s-2xl);
}

/* ============== 文字分析区域 ============== */
.analyze-box {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-2xl);
}
.wm-input {
  width: 100%;
  padding: var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  color: var(--text-primary);
  font-family: inherit;
  font-size: var(--hf-f-base);
  line-height: 1.6;
  outline: none;
  resize: vertical;
  transition: border-color var(--hf-motion-md);
}
.wm-input:focus {
  border-color: rgba(var(--accent-rgb), 0.35);
}
.wm-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  align-self: flex-end;
  transition: all var(--hf-motion-md);
}
.wm-btn:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.18);
  border-color: rgba(var(--accent-rgb), 0.85);
}
.wm-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

section {
  margin-bottom: var(--hf-s-2xl);
}
section h3 {
  font-size: var(--hf-f-base);
  opacity: 0.7;
  margin-bottom: var(--hf-s-sm);
  color: var(--text-primary);
}

/* ============== 高频字穹顶 ============== */
.wm-star-cloud {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xxs) var(--hf-s-xs);
  align-items: baseline;
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.wm-star-word {
  font-weight: var(--hf-fw-medium);
  transition: all var(--hf-motion-md);
  cursor: default;
  color: var(--accent-text);
}
.wm-star-word:hover {
  transform: scale(1.3);
  z-index: var(--hf-z-raised);
}

/* ============== 墨色情绪 ============== */
.wm-mood-bar {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  font-size: var(--hf-f-xs);
  color: var(--hf-white);
  min-width: 60px;
  transition: width var(--hf-motion-3xl);
}

/* ============== 字间关联 ============== */
.wm-pair-cloud {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.wm-pair-chip {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
}

/* ============== 书写节奏 ============== */
.wm-rhythm-bar {
  display: flex;
  height: 6px;
  border-radius: var(--hf-r-hair);
  overflow: hidden;
  margin-bottom: var(--hf-s-xs);
  background: var(--card-bg);
}
.wm-rhythm-seg {
  min-width: 2px;
  background: var(--accent);
}
.rhythm-label {
  font-size: var(--hf-f-xs);
  opacity: 0.35;
  color: var(--text-primary);
}

/* ============== 字的演化 ============== */
.wm-evolve-compare {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
}
.evolve-old,
.evolve-new {
  flex: 1;
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.evolve-label {
  font-size: var(--hf-f-micro);
  opacity: 0.4;
  display: block;
  margin-bottom: var(--hf-s-xs);
  color: var(--text-primary);
}
.evolve-words {
  font-size: var(--hf-f-base);
  color: var(--accent-text);
  letter-spacing: 2px;
}
.evolve-arrow {
  opacity: 0.3;
  font-size: var(--hf-f-xl);
  color: var(--accent-text);
}

/* ============== 分析历史 ============== */
.hist-item {
  display: flex;
  gap: var(--hf-s-md);
  padding: var(--hf-s-sm) 0;
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.06);
  font-size: var(--hf-f-xs);
}
.hist-date {
  opacity: 0.4;
  min-width: 40px;
  color: var(--text-primary);
}
.hist-top {
  flex: 1;
  color: var(--accent-text);
}
.hist-mood {
  opacity: 0.5;
  color: var(--text-primary);
}
.history-section h3 {
  font-size: var(--hf-f-base);
  opacity: 0.7;
  margin-bottom: var(--hf-s-sm);
  color: var(--text-primary);
}

/* ============== 词汇管理区域样式 ============== */
.wm-divider {
  margin: var(--hf-s-2xl) 0 var(--hf-s-lg);
  text-align: center;
  border-top: 1px solid rgba(var(--accent-rgb), 0.12);
  padding-top: var(--hf-s-xl);
}
.wm-divider h2 {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-medium);
  opacity: 0.8;
  letter-spacing: 1px;
  color: var(--accent-text);
}
.wm-stale-toggle {
  display: inline-block;
  margin-top: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-badge);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.wm-stale-toggle:hover {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.85);
}
.wm-stale-toggle.active {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.08);
}

/* ============== F9 间隔重复 · 今日待复习 ============== */
.wm-review-section {
  margin-bottom: var(--hf-s-lg);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.5);
  border: 1px solid rgba(var(--accent-rgb), 0.16);
}
.wm-review-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  cursor: pointer;
  border-radius: var(--hf-r-sm);
  transition: background-color var(--hf-motion-md);
}
.wm-review-head:hover,
.wm-review-head:focus-visible {
  background: rgba(var(--accent-rgb), 0.06);
}
.wm-review-head:focus-visible,
.wm-group-header:focus-visible {
  outline: 2px solid rgba(var(--accent-rgb), 0.5);
  outline-offset: 2px;
}
.wm-review-title {
  font-size: var(--hf-f-sm);
  color: var(--accent-text);
  letter-spacing: 0.5px;
}
.wm-review-title b {
  font-size: var(--hf-f-base);
}
.wm-review-body {
  margin-top: var(--hf-s-sm);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.wm-review-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.04);
}
.rr-word {
  font-size: var(--hf-f-sm);
  color: var(--text);
  font-weight: var(--hf-fw-semibold);
  min-width: 56px;
}
.rr-def {
  flex: 1;
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.55);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.wm-review-btn {
  flex: none;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: transparent;
  color: var(--accent-text);
  font-family: inherit;
  cursor: pointer;
  transition: background var(--hf-motion-md), border-color var(--hf-motion-md);
}
.wm-review-btn:hover {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.85);
}

/* ============== 统计概览 ============== */
.wm-stats-section {
  display: flex;
  gap: var(--hf-s-sm);
  justify-content: space-between;
  margin-bottom: var(--hf-s-xl);
}
.wm-stat-item {
  flex: 1;
  text-align: center;
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.wm-stat-value {
  display: block;
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text);
  line-height: 1.3;
}
.wm-stat-label {
  display: block;
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
  margin-top: var(--hf-s-xxs);
  opacity: 0.7;
}

/* ============== 添加词汇表单 ============== */
.wm-add-section {
  margin-bottom: var(--hf-s-lg);
}
.wm-add-row {
  display: flex;
  gap: var(--hf-s-sm);
}
.wm-form-input {
  flex: 1;
  min-width: 80px;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: var(--card-bg);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  transition: border-color var(--hf-motion-md);
}
.wm-form-input:focus {
  border-color: rgba(var(--accent-rgb), 0.85);
}
.wm-form-input::placeholder {
  color: rgba(var(--accent-text-rgb), 0.3);
}

/* ============== 搜索和筛选 ============== */
.wm-search-section {
  margin-bottom: var(--hf-s-lg);
}
.wm-toolbar {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.wm-search-input {
  flex: 1;
  min-width: 140px;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: var(--card-bg);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  transition: border-color var(--hf-motion-md);
}
.wm-search-input:focus {
  border-color: rgba(var(--accent-rgb), 0.85);
}
.wm-search-input::placeholder {
  color: rgba(var(--accent-text-rgb), 0.3);
}
.wm-filter-select {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: var(--card-bg);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
  cursor: pointer;
  transition: border-color var(--hf-motion-md);
}
.wm-filter-select:focus {
  border-color: rgba(var(--accent-rgb), 0.85);
}

/* ============== 词汇分组 ============== */
.wm-word-groups {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-2xl);
}
.wm-group-header {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  cursor: pointer;
  transition: all var(--hf-motion-md);
  user-select: none;
}
.wm-group-header:hover {
  background: var(--bg-card);
  border-color: rgba(var(--accent-rgb), 0.15);
}
.group-label {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  flex: 1;
  color: var(--text-primary);
}
.group-count {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.15);
  color: var(--accent-text);
  min-width: 20px;
  text-align: center;
}
.group-toggle {
  font-size: var(--hf-f-xs);
  opacity: 0.4;
  transition: transform var(--hf-motion-md);
  color: var(--accent-text);
}
.group-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) 0 var(--hf-s-xs) 0;
}

/* ============== 词汇卡片 ============== */
.wm-word-card {
  position: relative;
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: var(--card-bg);
  border-left: 3px solid var(--accent);
  transition: all var(--hf-motion-md);
}
.wm-word-card:hover {
  border-color: rgba(var(--accent-rgb), 0.18);
  background: rgba(var(--bg-card-rgb), 0.55);
}
.wm-word-card--stale {
  opacity: 0.45;
  filter: grayscale(0.4);
  transition: opacity var(--hf-motion-lg), filter var(--hf-motion-lg), border-color var(--hf-motion-md), background var(--hf-motion-md);
}
.wm-word-card--stale:hover {
  opacity: 0.85;
  filter: grayscale(0);
}
.card-top {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-xs);
}
.card-word {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
.fav-badge {
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
}
.card-def {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5);
  line-height: 1.5;
  margin-bottom: var(--hf-s-xs);
}
.card-bottom {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  justify-content: space-between;
}
.star-row {
  display: flex;
  gap: var(--hf-s-xxs);
  cursor: pointer;
  padding: var(--hf-s-xxs) 0;
}
.star {
  font-size: var(--hf-f-sm);
  color: rgba(var(--accent-text-rgb), 0.15);
  transition: color var(--hf-motion-sm);
}
.star.filled {
  color: var(--accent-text);
}
.star-row:hover .star {
  color: rgba(var(--accent-text-rgb), 0.85);
}
.star-row:hover .star.filled {
  color: #e8c39e;
}
.card-time {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55);
  white-space: nowrap;
}
.wm-del-btn {
  position: absolute;
  top: var(--hf-s-sm);
  right: 10px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: none;
  background: rgba(var(--accent-rgb), 0.08);
  color: rgba(var(--accent-text-rgb), 0.3);
  cursor: pointer;
  font-size: var(--hf-f-xs);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--hf-motion-md);
}
.wm-del-btn:hover {
  color: var(--danger);
  background: rgba(var(--danger-rgb), 0.15);
}
.wm-fav-btn {
  background: none;
  border: none;
  color: rgba(var(--accent-text-rgb), 0.25);
  cursor: pointer;
  font-size: var(--hf-f-base);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  transition: all var(--hf-motion-md);
}
.wm-fav-btn:hover {
  color: var(--accent-text);
}
.wm-fav-btn.active {
  color: var(--accent-text);
}
/* 已迁共享 EmptyState */

/* === Entrance Animation === */
@keyframes fade-slide-up {
  from { opacity: 0; transform: translateY(24px); }
  to   { opacity: 1; transform: translateY(0); }
}

/* === Responsive === */
@media (max-width: 860px) {
  .wm { padding: var(--hf-s-3xl) var(--hf-s-xl) var(--hf-s-6xl); }
  .wm-stats-section { gap: var(--hf-s-sm); }
  .wm-word-groups { grid-template-columns: 1fr; }
}

@media (max-width: 639px) {
  .wm { padding: var(--hf-s-2xl) var(--hf-s-md) var(--hf-s-5xl); }
  .wm-stats-section { flex-direction: column; }
  .wm-add-row { flex-direction: column; }
  .wm-assoc-input-row { flex-direction: column; }
}

@media (max-width: 480px) {
  .wm { padding: var(--hf-s-md); }
  .wm-stats-section { flex-direction: column; gap: var(--hf-s-xs); }
  .wm-stat-value { font-size: var(--hf-f-md); }
}

/* ============== Tab 导航 ============== */
.wm-tabs {
  display: flex;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.wm-tab {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border: none;
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
  white-space: nowrap;
}
.wm-tab:hover {
  color: rgba(var(--accent-text-rgb), 0.85);
}
.wm-tab.active {
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
  font-weight: var(--hf-fw-medium);
}

/* 细屏下 Tab 允许换行，避免文字挤压溢出 */
@media (max-width: 480px) {
  .wm-tabs { flex-wrap: wrap; }
  .wm-tab { flex: 1 1 45%; }
}

/* ============== 联想网络 ============== */
.wm-assoc-input-row {
  display: flex;
  gap: var(--hf-s-sm);
}
.wm-assoc-stats {
  display: flex;
  gap: var(--hf-s-sm);
  justify-content: space-between;
}
.wm-assoc-nodes {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.wm-assoc-node {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
}
.wm-assoc-node.node-seed {
  border-color: rgba(var(--accent-rgb), 0.35);
  font-size: var(--hf-f-base);
}
.wm-assoc-node.node-bridge {
  border-style: dashed;
}
.node-type {
  font-size: var(--hf-f-micro);
  opacity: 0.5;
  font-weight: var(--hf-fw-regular);
}
.wm-assoc-edges {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  max-height: 300px;
  overflow-y: auto;
}
.wm-assoc-edge {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: var(--card-bg);
  font-size: var(--hf-f-xs);
}
.edge-source, .edge-target {
  color: var(--accent-text);
  font-weight: var(--hf-fw-medium);
}
.edge-arrow {
  opacity: 0.3;
  font-size: var(--hf-f-xs);
}
.edge-relation {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.08);
}
.edge-strength {
  margin-left: auto;
  font-size: var(--hf-f-micro);
  opacity: 0.5;
}
.wm-assoc-clusters {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.wm-assoc-cluster {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.cluster-center {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text);
  display: block;
  margin-bottom: var(--hf-s-xxs);
}
.cluster-theme {
  font-size: var(--hf-f-micro);
  opacity: 0.5;
  display: block;
  margin-bottom: var(--hf-s-xs);
}
.cluster-members {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.cluster-member {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.08);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

/* ============== 写作增强 ============== */
.wm-template-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: var(--hf-s-sm);
}
.wm-template-card {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.wm-template-card:hover {
  border-color: rgba(var(--accent-rgb), 0.25);
  background: rgba(var(--bg-card-rgb), 0.55);
}
.tpl-name {
  display: block;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  margin-bottom: var(--hf-s-xs);
}
.tpl-desc {
  display: block;
  font-size: var(--hf-f-xs);
  opacity: 0.5;
  line-height: 1.4;
  margin-bottom: var(--hf-s-xs);
}
.tpl-difficulty {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
}
.tpl-detail-desc {
  font-size: var(--hf-f-xs);
  opacity: 0.6;
  margin: 0 0 var(--hf-s-sm);
}
.tpl-structure {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}
.tpl-struct-item {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.08);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}
.tpl-prompts {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.tpl-prompt {
  font-size: var(--hf-f-xs);
  opacity: 0.5;
  margin: 0;
  padding-left: var(--hf-s-md);
  border-left: 2px solid rgba(var(--accent-rgb), 0.2);
}
.wm-writing-score {
  display: flex;
  gap: var(--hf-s-lg);
  align-items: flex-start;
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.score-circle {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  border-radius: 50%;
  background: rgba(var(--accent-rgb), 0.1);
  border: 2px solid var(--accent);
  flex-shrink: 0;
}
.score-number {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-bold);
  color: var(--accent-text);
  line-height: 1;
}
.score-label {
  font-size: var(--hf-f-micro);
  opacity: 0.5;
  margin-top: var(--hf-s-xxs);
}
.score-details {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.score-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}
.score-bar {
  flex: 1;
  height: 4px;
  border-radius: var(--hf-r-hair);
  background: rgba(var(--accent-rgb), 0.1);
  overflow: hidden;
}
.score-fill {
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: var(--accent);
  transition: width var(--hf-motion-2xl) var(--hf-ease-base);
}
.wm-suggestions {
  margin-top: var(--hf-s-md);
}
.wm-suggestions h4 {
  font-size: var(--hf-f-sm);
  opacity: 0.7;
  margin-bottom: var(--hf-s-sm);
}
.wm-suggestion {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  margin-bottom: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
}
.wm-suggestion.sev-high {
  background: rgba(var(--danger-rgb), 0.1);
  border-left: 2px solid var(--danger);
}
.wm-suggestion.sev-medium {
  background: rgba(255, 193, 7, 0.08);
  border-left: 2px solid #ffc107;
}
.wm-suggestion.sev-low {
  background: rgba(100, 180, 255, 0.08);
  border-left: 2px solid #64b4ff;
}
.sug-type {
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  white-space: nowrap;
}
.sug-msg {
  opacity: 0.7;
}

/* ============== 词汇画像 ============== */
.wm-profile-section {
  margin-bottom: var(--hf-s-xl);
}
.wm-profile-grid {
  display: flex;
  gap: var(--hf-s-sm);
  justify-content: space-between;
  margin-bottom: var(--hf-s-sm);
}
.wm-profile-item {
  flex: 1;
  text-align: center;
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.profile-label {
  display: block;
  font-size: var(--hf-f-micro);
  opacity: 0.5;
  margin-bottom: var(--hf-s-xxs);
}
.profile-value {
  display: block;
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text);
}
.wm-profile-tags {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-xs);
  flex-wrap: wrap;
}
.profile-tag-label {
  font-size: var(--hf-f-micro);
  opacity: 0.4;
}
.profile-tag {
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-micro);
}
.tag-strength {
  background: rgba(var(--success-rgb), 0.12);
  color: var(--success);
}
.tag-weakness {
  background: rgba(var(--error-rgb), 0.1);
  color: var(--error);
}

/* ============== 底部学习工坊 · 卡片叠（StackDeck） ============== */
.wm-study-deck {
  margin-top: 20px;
}
/* 卡片头由 StackDeck 承担：隐藏各面板自带的标题条，避免双标题 */
.wm-study-deck :deep(.sdeck-card-body .hf-panel-head) {
  display: none;
}
.wm-study-deck :deep(.wmap-head) {
  justify-content: flex-end;
  margin-bottom: 8px;
}
.wm-study-deck :deep(.wmap-head .wmap-title) {
  display: none;
}
/* 去壳：面板自身的外框/底色/阴影交给叠堆卡片，避免卡中卡 */
.wm-study-deck :deep(.rs-panel),
.wm-study-deck :deep(.wroot),
.wm-study-deck :deep(.wgp),
.wm-study-deck :deep(.wmap-archive) {
  background: transparent;
  border: none;
  border-radius: 0;
  box-shadow: none;
  padding: 0;
}
</style>