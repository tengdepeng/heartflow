<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance rh">
    <RoomLayout title="阅览殿" kicker="在书卷中寻找答案" size="hero" content-first data-enter>
      <template #meta>
        <div class="overview-cards" :class="{ 'overview-cards--empty': !hasAnyStats }">
          <div class="overview-card">
            <span class="overview-num">{{ sessions.length }}</span>
            <span class="overview-label">专注次数</span>
          </div>
          <div class="overview-card">
            <span class="overview-num">{{ totalFocusMinutes }}</span>
            <span class="overview-label">专注时长(分钟)</span>
          </div>
          <div class="overview-card">
            <span class="overview-num">{{ crystalCount }}</span>
            <span class="overview-label">结晶数</span>
          </div>
          <span v-if="!hasAnyStats" class="overview-empty">尚无阅读记录 · 从下方粘贴文本开始</span>
        </div>
      </template>

    <!-- 选项卡 -->
    <div data-enter class="rh-tab-bar">
      <button
        v-for="t in tabs"
        :key="t.key"
        :class="['rh-tab', { active: activeTab === t.key }]"
        @click="activeTab = t.key"
      >{{ t.label }}</button>
    </div>

    <!-- ========== 今日台：一屏收束所有阅读入口（读 / 记 / 沉淀 / 回顾） ========== -->
    <div v-if="activeTab === 'today'" class="rh-panel rh-today-panel">
      <ReadingTodayPanel
        :tabs="tabs"
        :active="activeTab"
        @goto="activeTab = $event"
        @open-book="openBookForReading"
      />
    </div>

    <!-- ========== 书卷 ========== -->
    <div data-enter v-if="activeTab === 'book'" class="rh-panel rh-book-panel">
      <!-- 无文本时：来源输入 -->
      <div v-if="!readingText" class="rh-source-area">
        <textarea
          v-model="pastedText"
          class="rh-textarea"
          placeholder="在此粘贴文本内容……"
          rows="12"
        aria-label="在此粘贴文本内容" ></textarea>
        <div class="rh-actions">
          <button class="hf-btn" :disabled="!pastedText.trim()" @click="loadPastedText">载入</button>
          <label class="hf-btn rh-upload-label">
            上传 TXT / ePub / PDF / MD / HTML / DOCX / FB2 / ZIP
            <input type="file" :accept="BOOK_ACCEPT" hidden @change="handleFileUpload" />
          </label>
        </div>
      </div>

      <!-- 有文本时：沉浸阅读器（翻页/滚动 · 主题四色盘 · 分页 · 剩余时间） -->
      <div v-else class="reading-area">
        <ImmersiveReaderPanel
          :paragraphs="paragraphs"
          :marks="paragraphMark"
          :annotations="annotationLayer"
          :resume-index="resumeParagraph"
          :resume-token="resumeToken"
          :book-id="activeBookId"
          :title="activeBookTitle || '阅读'"
          @paragraph-click="onParagraphClick"
          @text-select="onTextSelect"
          @progress="onReaderProgress"
          @export-annotations="onExportAnnotations"
        />
        <div class="reading-toolbar">
          <span class="reading-label">{{ activeBookTitle || '阅读' }}</span>
          <button class="text-btn" @click="clearReadingText">清除文本</button>
        </div>
        <!-- 听书 · 本地朗读控制（INCR-276 挂载 · INCR-526 读↔听续接：从阅读段落起读 + 跟读回写） -->
        <TtsControlPanel
          :text="readingText"
          :title="activeBookTitle"
          :start-paragraph="resumeParagraph"
          :start-chunk-offset="resumeChunkOffset"
          :start-chunk-ratio="resumeChunkRatio"
          v-model:follow="ttsFollow"
          @progress="onTtsProgress"
        />
        <!-- 听书 · 朗读音色库（INCR-504，13 款本地音色，选中即作用于朗读） -->
        <VoiceLibraryPanel />
        <!-- 选中文本后的摘录按钮 -->
        <div v-if="pendingText" class="excerpt-float-bar">
          <span class="float-preview">"{{ pendingText.slice(0, 60) }}{{ pendingText.length > 60 ? '…' : '' }}"</span>
          <button class="hf-btn excerpt-btn" @click="openExcerptDialog">摘录</button>
          <button class="hf-btn excerpt-btn flow-btn" @click="flowHighlight">流入思绪书房</button>
          <button class="hf-btn excerpt-btn ask-btn" @click="openAskBook">问书</button>
          <span v-if="flowedHint" class="flow-hint">已归入思绪书房</span>
        </div>
        <!-- AI 问书（读书 #5）：就选中原文提问，本地模型作答，不外发 -->
        <AskBookPanel
          v-if="showAskBook && pendingText"
          :passage="pendingText"
          :book-title="activeBookTitle"
          @close="showAskBook = false"
        />
      </div>
    </div>

    <!-- ========== 著书 · 块编辑工作台（书内编辑/续编，切回阅读关闭） ========== -->
    <div data-enter v-if="activeTab === 'compose'" class="rh-panel rh-compose-panel">
      <ComposePanel @switch-to-read="activeTab = 'book'" />
    </div>

    <!-- ========== 摘录集 ========== -->
    <div data-enter v-if="activeTab === 'excerpts'" class="rh-panel excerpts-panel">
      <EmptyState
        v-if="excerpts.length === 0"
        icon=""
        title="还没有摘录。"
        hint="在书卷中阅读时，选中文字即可摘录。"
        :glow="false"
        cta-label=""
      />
      <div v-else>
        <div class="rh-export-bar">
          <span class="rh-export-hint">本地私有 · 仅存于本机</span>
          <div class="rh-export-actions">
            <button class="hf-btn rh-export-btn" data-test="export-excerpts" @click="readingExport.exportExcerpts">导出摘录(MD)</button>
            <button
              class="hf-btn rh-export-btn"
              data-test="export-all-json"
              :disabled="!excerpts.length && !readingExport.memoCount.value"
              @click="readingExport.exportAllJson"
            >导出全部(JSON)</button>
          </div>
        </div>
        <!-- 多色标记筛选栏（INCR-477） -->
        <div class="rh-mark-bar">
          <button
            class="rh-mark-chip"
            :class="{ active: markFilter === '' }"
            @click="markFilter = ''"
          >全部 {{ excerpts.length }}</button>
          <button
            v-for="s in markStats"
            :key="s.color.id"
            class="rh-mark-chip"
            :class="{ active: markFilter === s.color.value }"
            :title="s.color.label"
            @click="markFilter = markFilter === s.color.value ? '' : s.color.value"
          >
            <span class="rh-mark-dot" :style="{ background: s.color.value }"></span>{{ s.count }}
          </button>
        </div>
        <div class="rh-excerpts-list">
          <div
            v-for="ex in filteredExcerpts"
            :key="ex.id"
            class="rh-excerpt-card"
            :style="{ '--ex-mark': excerptMarkColor(ex) }"
          >
            <div class="excerpt-original">"{{ ex.text }}"</div>
            <div v-if="ex.note" class="rh-excerpt-note">{{ ex.note }}</div>
            <div class="excerpt-meta">
              <span class="meta-source">{{ ex.source || '未命名文本' }}</span>
              <span class="meta-time">{{ formatTime(ex.createdAt) }}</span>
            </div>
            <div class="excerpt-mark-picker">
              <button
                v-for="c in EXCERPT_MARK_COLORS"
                :key="c.id"
                class="excerpt-mark-swatch"
                :class="{ active: excerptMarkColor(ex) === c.value }"
                :style="{ background: c.value }"
                :title="c.label"
                @click="setExcerptMark(ex.id, c.value)"
              ></button>
            </div>
            <button class="text-btn delete-btn" @click="deleteExcerpt(ex.id)">删除</button>
          </div>
        </div>
      </div>
    </div>

    <!-- ========== 回顾 ========== -->
    <div data-enter v-if="activeTab === 'review'" class="rh-panel rh-review-panel">
      <div class="rh-review-stats">
        <div class="rh-review-stat">
          <span class="review-num">{{ totalFocusMinutes }}</span>
          <span class="review-label">专注总时间（分钟）</span>
        </div>
        <div class="rh-review-stat">
          <span class="review-num">{{ crystalCount }}</span>
          <span class="review-label">结晶数</span>
        </div>
        <div class="rh-review-stat">
          <span class="review-num">{{ noteCount }}</span>
          <span class="review-label">笔记数</span>
        </div>
        <div class="rh-review-stat">
          <span class="review-num">{{ emotionCount }}</span>
          <span class="review-label">情绪记录数</span>
        </div>
      </div>

      <!-- 阅读洞察 -->
      <div class="rh-insights-section">
        <h3 class="rh-insights-title">阅读洞察</h3>
        <div class="rh-review-stats">
          <div class="rh-review-stat">
            <span class="review-num">{{ readingAnalytics.totalBooks }}</span>
            <span class="review-label">藏书数</span>
          </div>
          <div class="rh-review-stat">
            <span class="review-num">{{ readingAnalytics.totalPages }}</span>
            <span class="review-label">总页数</span>
          </div>
          <div class="rh-review-stat">
            <span class="review-num">{{ readingAnalytics.streak }}</span>
            <span class="review-label">连续阅读天</span>
          </div>
          <div class="rh-review-stat">
            <span class="review-num">{{ speedStats.averageWPM }}</span>
            <span class="review-label">均速(字/分)</span>
          </div>
        </div>
      </div>

      <!-- 单书进度曲线：按阅读会话聚合的页数/时长趋势 + 会话清单（本地真实数据） -->
      <ReadingProgressPanel />

      <!-- 记忆回廊 · 每日回顾 + 随机漫游（P2 市面对标 flomo） -->
      <RecallPanel />
    </div>

    <!-- ========== 书架（接 hall 引擎：增书/改状态/记会话/评分/目标） ========== -->
    <div data-enter v-if="activeTab === 'shelf'" class="rh-panel rh-shelf-panel">
      <UnifiedShelfPanel @open-reading="openBookForReading" />
    </div>

    <!-- ========== 藏书阁（书架式文章收藏：文集 / 一文多归属 / 拖拽排序，T05–T07） ========== -->
    <div data-enter v-if="activeTab === 'library'" class="rh-panel rh-library-panel">
      <ArticleShelfPanel />
    </div>

    <!-- ========== 知识炼化（任意内容 → 导图 / 图谱 / 卡片 / 书架） ========== -->
    <div data-enter v-if="activeTab === 'alchemy'" class="rh-panel rh-alchemy-panel">
      <AlchemyPanel />
    </div>

    <!-- ========== 待读箱（乙-3：本地 content_snapshot，打开阅读 / 转正书架） ========== -->
    <div data-enter v-if="activeTab === 'inbox'" class="rh-panel rh-inbox-panel">
      <ReadingInboxPanel @open-item="openInboxItem" />
    </div>

    <!-- ========== 人生之书（路线甲：呼吸书 + 正/侧/横三维 + 8 维剖面） ========== -->
    <div data-enter v-if="activeTab === 'lifebook'" class="rh-panel rh-lifebook-panel">
      <LifeBookPanel />
    </div>

    <!-- ========== 读书便签（轻量随手记，独立于书评笔记系统） ========== -->
    <div data-enter v-if="activeTab === 'memo'" class="rh-panel rh-memo-panel">
      <ReadingMemoPanel :book-id="activeBookId" :book-title="activeBookTitle" />
    </div>

    <!-- ========== 阅读日历·热力图（#38：按日聚合阅读时长，月级热力小格） ========== -->
    <div data-enter v-if="activeTab === 'calendar'" class="rh-panel rh-calendar-panel">
      <ReadingCalendarPanel />
    </div>

    <!-- ========== 金句墙（#39：摘录卡片墙，数据源同书卷摘录集） ========== -->
    <div data-enter v-if="activeTab === 'quote'" class="rh-panel rh-quote-panel">
      <ReadingQuoteWallPanel />
    </div>

    <!-- ========== 年度阅读报告（#40：聚合 hall/insights/speed 的年度报告） ========== -->
    <div data-enter v-if="activeTab === 'report'" class="rh-panel rh-report-panel">
      <ReadingReportPanel />
    </div>

    <!-- ========== 年度叙事（Wrapped 式：分季 era + 阅读人格 + 叙事弧） ========== -->
    <div data-enter v-if="activeTab === 'narrative'" class="rh-panel rh-narrative-panel">
      <ReadingNarrativePanel />
    </div>

    <!-- ========== 可翻阅成书（年度人生之书 · 翻页体验，台账 §五 照片日记#8） ========== -->
    <div data-enter v-if="activeTab === 'flipbook'" class="rh-panel rh-flipbook-panel">
      <FlipBookPanel />
    </div>

    <!-- ========== 阅读速度·洞察（补挂孤儿 API：reading-speed / reading-insights） ========== -->
    <div data-enter v-if="activeTab === 'speed'" class="rh-panel rh-speed-panel">
      <ReadingSpeedInsightPanel />
    </div>

    <!-- 阅读总览仪表盘（INCR-160：已构建但从未接线的 reading-bridge + useReadingDashboard） -->
    <ReadingDashboardPanel />

    <!-- 间隔重复面板（P2 收口） -->
    <ReadingSrsPanel />

    <!-- 古籍竖排 -->
    <ClassicalVerticalPanel />

    <!-- 阅读习惯分析（reading·useReadingHabits） -->
    <ReadingHabitsPanel />

    <!-- 荐书面板（INCR-173：补挂载孤儿面板，reading 引擎完备） -->
    <BookRecommendationsPanel />

    <!-- 阅读挑战面板（INCR-173：补挂载孤儿面板，reading·useReadingChallenges 完备） -->
    <ReadingChallengesPanel />

    <!-- 书评 · 笔记面板（INCR-239：补挂载孤儿组件 BookReviewsPanel，reading·useBookReviews/useReadingNotes 完备） -->
    <BookReviewsPanel />

    <!-- 跨房间共鸣态势（仅其他房间，过滤本房回声）· 阅览殿已纳入 RoomKey -->
    <section data-enter class="cross-room-climate">
      <h2 class="climate-title">跨房间共鸣态势</h2>
      <EmptyState v-if="externalFeed.length === 0" icon="" title="各房间尚在静默，去其他房间留一道光痕吧。" :glow="false" cta-label="" />
      <ul v-else class="climate-list">
        <li v-for="s in externalFeed" :key="s.room" class="climate-item">
          <span class="climate-room">{{ roomLabel(s.room) }}</span>
          <span class="climate-signal">{{ s.label }}</span>
        </li>
      </ul>
    </section>

    <!-- ========== 摘录对话框 ========== -->
    <div data-enter v-if="showDialog" class="rh-dialog-overlay" @click.self="closeDialog">
      <div class="rh-dialog-card" role="dialog" aria-modal="true" aria-label="摘录">
        <div class="dialog-original">"{{ pendingText }}"</div>
        <!-- 标记色选择（INCR-477） -->
        <div class="dialog-mark-row">
          <span class="dialog-mark-label">标记色</span>
          <button
            v-for="c in EXCERPT_MARK_COLORS"
            :key="c.id"
            class="excerpt-mark-swatch"
            :class="{ active: excerptColor === c.value }"
            :style="{ background: c.value }"
            :title="c.label"
            @click="excerptColor = c.value"
          ></button>
        </div>
        <textarea
          v-model="excerptNote"
          class="dialog-input"
          placeholder="添加批注感悟……"
          rows="4"
        aria-label="添加批注感悟" ></textarea>
        <div class="rh-dialog-actions">
          <button class="text-btn" @click="closeDialog">取消</button>
          <button class="hf-btn" @click="confirmExcerpt">保存</button>
        </div>
      </div>
    </div>
    </RoomLayout>

    <!-- 悬浮迷你播放器（INCR-502）：听书时浮出，常驻可收起 -->
    <MiniPlayerBar />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import {
  useReadingInsights, useReadingSpeed, useReading, useReadingHall, useReadingInbox,
  useReadingExport, EXCERPT_MARK_COLORS, excerptMarkColor, BOOK_ACCEPT,
} from '../modules/reading'
import { useRoomResonance } from '../modules/room-resonance'
import { useReadingText } from '../modules/reading/use-reading-text'
import { useReadingExcerpts } from '../modules/reading/use-reading-excerpts'
import { useReadingStats } from '../modules/reading/use-reading-stats'
import { useReadingSignal } from '../modules/reading/use-reading-signal'
import ReadingSrsPanel from '../components/ReadingSrsPanel.vue'
import ClassicalVerticalPanel from '../components/ClassicalVerticalPanel.vue'
import ReadingHabitsPanel from '../components/ReadingHabitsPanel.vue'
import ReadingDashboardPanel from '../components/ReadingDashboardPanel.vue'
import ReadingTodayPanel from '../components/ReadingTodayPanel.vue'
import BookRecommendationsPanel from '../components/BookRecommendationsPanel.vue'
import ReadingChallengesPanel from '../components/ReadingChallengesPanel.vue'
import BookReviewsPanel from '../components/BookReviewsPanel.vue'
import TtsControlPanel from '../components/TtsControlPanel.vue'
import VoiceLibraryPanel from '../components/VoiceLibraryPanel.vue'
import MiniPlayerBar from '../components/MiniPlayerBar.vue'
import ImmersiveReaderPanel from '../components/ImmersiveReaderPanel.vue'
import UnifiedShelfPanel from '../components/UnifiedShelfPanel.vue'
import ReadingInboxPanel from '../components/ReadingInboxPanel.vue'
import LifeBookPanel from '../components/LifeBookPanel.vue'
import ReadingMemoPanel from '../components/ReadingMemoPanel.vue'
import ReadingCalendarPanel from '../components/ReadingCalendarPanel.vue'
import ReadingQuoteWallPanel from '../components/ReadingQuoteWallPanel.vue'
import ReadingReportPanel from '../components/ReadingReportPanel.vue'
import ReadingNarrativePanel from '../components/ReadingNarrativePanel.vue'
import RecallPanel from '../components/RecallPanel.vue'
import ReadingSpeedInsightPanel from '../components/ReadingSpeedInsightPanel.vue'
import AskBookPanel from '../components/AskBookPanel.vue'
import FlipBookPanel from '../components/FlipBookPanel.vue'
import ReadingProgressPanel from '../components/ReadingProgressPanel.vue'
import ArticleShelfPanel from '../components/library/ArticleShelfPanel.vue'
import AlchemyPanel from '../components/library/AlchemyPanel.vue'
import ComposePanel from '../components/ComposePanel.vue'

// ---- 选项卡 ----
const { entranceRef, entranceClass } = useViewEntrance()
const readingInsights = useReadingInsights()
const readingSpeed = useReadingSpeed()
const tabs = [
  { key: 'today', label: '今日' },
  { key: 'book', label: '书卷' }, { key: 'compose', label: '著书' }, { key: 'excerpts', label: '摘录集' },
  { key: 'review', label: '回顾' }, { key: 'inbox', label: '待读箱' },
  { key: 'lifebook', label: '人生之书' }, { key: 'shelf', label: '书架' },
  { key: 'library', label: '藏书阁' }, { key: 'alchemy', label: '知识炼化' },
  { key: 'calendar', label: '日历' }, { key: 'quote', label: '金句' },
  { key: 'report', label: '报告' }, { key: 'narrative', label: '叙事' },
  { key: 'flipbook', label: '成书' }, { key: 'memo', label: '读书便签' },
  { key: 'speed', label: '速度·洞察' },
] as const
const activeTab = ref<string>('book')

// ---- 共享状态（宿主持有，注入各簇） ----
const reading = useReading()
const { readingText, excerpts } = reading
const readingExport = useReadingExport()
const hall = useReadingHall()
const inbox = useReadingInbox()
const { crossRoomFeed, emitRoomSignal } = useRoomResonance()
const pendingText = ref('')
const activeBookId = ref('')
const activeBookTitle = ref('')

// ---- 逻辑簇 ----
const text = useReadingText({ hall, reading, activeTab, readingText, activeBookId, activeBookTitle, pendingText })
const ex = useReadingExcerpts({ reading, readingExport, activeBookTitle, readingText, pendingText, excerpts })
const stats = useReadingStats({ readingInsights, readingSpeed })
const signal = useReadingSignal({ hall, inbox, reading, readingText, activeTab, activeBookId, activeBookTitle, crossRoomFeed, emitRoomSignal })

const {
  pastedText, resumeParagraph, resumeChunkOffset, resumeChunkRatio, resumeToken,
  ttsFollow, deriveTitle, onReaderProgress,
  onTtsProgress, openBookForReading, loadPastedText, handleFileUpload, clearReadingText,
} = text
const {
  showDialog, excerptNote, showAskBook, excerptColor, markFilter, flowedHint,
  paragraphs, annotationLayer, paragraphMark, filteredExcerpts, markStats,
  flowHighlight, onExportAnnotations, setExcerptMark, onParagraphClick, onTextSelect,
  openExcerptDialog, openAskBook, closeDialog, confirmExcerpt, deleteExcerpt, formatTime,
} = ex
// 摘录对话框 / 问书面板打开期间锁住背景滚动（Esc 关闭分别由 use-reading-excerpts / AskBookPanel 负责）
useBodyScrollLock(computed(() => showDialog.value || (showAskBook.value && !!pendingText.value)))
const { sessions, totalFocusMinutes, crystalCount, noteCount, emotionCount, readingAnalytics, speedStats } = stats
// 手机端把三个 0 值卡降为一行引导；桌面仍显示原始统计，不改变数据口径
const hasAnyStats = computed(() =>
  (sessions.value?.length ?? 0) > 0 || Number(totalFocusMinutes.value) > 0 || Number(crystalCount.value) > 0,
)
const { externalFeed, openInboxItem, roomLabel, emitReadingSignal } = signal

// ---- 初始化 ----
onMounted(() => {
  reading.load()
  if (readingText.value) {
    const match = hall.books.value.find(b => b.title === deriveTitle(readingText.value))
    if (match) {
      activeBookId.value = match.id
      activeBookTitle.value = match.title
    }
  }
  emitReadingSignal()
})
watch(() => [hall.books.value.length, hall.sessions.value.length], emitReadingSignal)
</script>


<style scoped>
/* =============================================
   深夜食堂 · 暖琥珀
   阅览殿 — 在书卷中寻找答案
   ============================================= */

/* ---- 环境光晕 ---- */
.rh {
  position: relative;
  max-width: var(--hf-content-width, 600px);
  margin: 0 auto;
  min-height: 100%;
  overflow-y: auto;
  background: transparent;
}

/* 桌面宽屏试点：窄屏保持 600px 原值，仅宽屏放宽 */
@media (min-width: 1024px) {
  .rh { max-width: var(--hf-content-width-wide, 860px); }
}

.rh::before,
.rh::after {
  content: '';
  position: fixed;
  top: 0;
  width: 220px;
  height: 100dvh;
  pointer-events: none;
  z-index: var(--hf-z-base);
}

.rh::before {
  left: 0;
  background: radial-gradient(ellipse at left center, rgba(var(--accent-rgb), 0.05), transparent 70%);
}

.rh::after {
  right: 0;
  background: radial-gradient(ellipse at right center, rgba(var(--accent-rgb), 0.05), transparent 70%);
}

/* ---- 概览卡片 ---- */
.overview-cards {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  justify-content: center;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-xl);
}

/* 桌面恒显三张统计卡，零值引导行只给手机端（下方 media 打开） */
.overview-empty {
  display: none;
}

.overview-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  min-width: 72px;
  flex: 1;
}

.overview-num {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  line-height: 1.2;
}

.overview-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 1px;
  white-space: nowrap;
}

/* ---- 选项卡 ---- */
.rh-tab-bar {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  gap: var(--hf-s-xs);
  background: var(--card-bg);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-xxs);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  margin-bottom: var(--hf-s-lg);
  /* 15 个页签：窄屏横向滚动，避免 flex:1 挤压到重叠 */
  overflow-x: auto;
  scrollbar-width: thin;
}

.rh-tab {
  flex: 1 0 auto;
  min-width: max-content;
  padding: var(--hf-s-sm) 0;
  border-radius: var(--hf-r-sm);
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
  letter-spacing: 0.3px;
}

.rh-tab:hover {
  color: rgba(var(--text-primary-rgb), 0.75);
}

.rh-tab.active {
  background: rgba(var(--accent-rgb), 0.1);
  border-color: rgba(var(--accent-rgb), 0.2);
  color: var(--accent-text);
}

/* ---- 面板通用 ---- */
.rh-panel {
  position: relative;
  z-index: var(--hf-z-raised);
}

/* ---- 书卷：来源输入 ---- */
.rh-source-area {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
  padding-top: var(--hf-s-md);
}

.rh-textarea {
  width: 100%;
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: rgba(var(--bg-card-rgb), 0.5);
  color: var(--text-high);
  font-size: var(--hf-f-base);
  font-family: inherit;
  line-height: 1.6;
  resize: vertical;
  box-sizing: border-box;
  transition: border-color var(--hf-motion-lg);
}

.rh-textarea::placeholder {
  color: var(--text-secondary);
}

.rh-textarea:focus {
  outline: none;
  border-color: rgba(var(--accent-rgb), 0.25);
}

.rh-actions {
  display: flex;
  gap: var(--hf-s-sm);
  justify-content: center;
}

/* ---- 通用按钮 ---- */
.rh-btn {
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.rh-btn:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.15);
  border-color: rgba(var(--accent-rgb), 0.3);
}

.rh-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.text-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: none;
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: var(--text-low);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.text-btn:hover {
  color: rgba(var(--text-primary-rgb), 0.6);
  background: var(--hf-overlay-white-2);
}

.rh-upload-label {
  display: inline-block;
  cursor: pointer;
}

/* ---- 书卷：阅读区域 ---- */
.reading-area {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.reading-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: var(--hf-s-md);
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.08);
  flex-shrink: 0;
}

.reading-label {
  font-size: var(--hf-f-sm);
  color: var(--text-low);
}

/* 摘录浮条 */
.excerpt-float-bar {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  background: rgba(var(--bg-deep-rgb), 0.95);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  border-radius: var(--hf-r-md);
  position: sticky;
  bottom: 0;
  margin-top: var(--hf-s-sm);
  backdrop-filter: blur(8px);
}

.float-preview {
  flex: 1;
  font-size: var(--hf-f-sm);
  color: rgba(var(--text-primary-rgb), 0.45);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.excerpt-btn {
  flex: 0 0 auto;
}

.ask-btn {
  border-color: rgba(var(--accent-rgb), 0.32);
  background: rgba(var(--accent-rgb), 0.14);
}

/* ---- 摘录集 ---- */
.excerpts-panel {
  padding-top: var(--hf-s-xs);
}

/* ---- 本地导出工具条 ---- */
.rh-export-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
}

.rh-export-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.rh-export-actions {
  display: flex;
  gap: var(--hf-s-sm);
}

.rh-export-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
}

@media (max-width: 480px) {
  .rh-export-bar {
    flex-wrap: wrap;
  }
  .rh-export-actions {
    width: 100%;
  }
  .rh-export-btn {
    flex: 1;
    padding: var(--hf-s-xs) var(--hf-s-sm);
  }
}


.rh-excerpts-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}

.rh-excerpt-card {
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: var(--card-bg);
  border-left: 3px solid var(--ex-mark, rgba(var(--accent-rgb), 0.2));
  transition: background var(--hf-motion-md);
}

.rh-excerpt-card:hover {
  background: var(--bg-card);
}

.excerpt-original {
  font-size: var(--hf-f-base);
  line-height: 1.6;
  color: var(--text-bright);
  margin-bottom: var(--hf-s-sm);
  font-style: italic;
}

.rh-excerpt-note {
  font-size: var(--hf-f-sm);
  line-height: 1.5;
  color: var(--accent-text);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.06);
  margin-bottom: var(--hf-s-sm);
}

.excerpt-meta {
  display: flex;
  gap: var(--hf-s-md);
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.25);
}

.delete-btn {
  margin-top: var(--hf-s-sm);
  color: rgba(224, 112, 80, 0.4);
}

.delete-btn:hover {
  color: rgba(224, 112, 80, 0.7);
  background: rgba(224, 112, 80, 0.06);
}

/* ---- 多色标记（INCR-477） ---- */
.rh-mark-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}

.rh-mark-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.14);
  background: transparent;
  color: rgba(var(--text-primary-rgb), 0.5);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.rh-mark-chip:hover {
  background: rgba(var(--accent-rgb), 0.06);
}

.rh-mark-chip.active {
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
}

.rh-mark-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.2);
}

.excerpt-mark-picker {
  display: flex;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
}

.excerpt-mark-swatch {
  width: 16px;
  height: 16px;
  padding: 0;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.2);
  transition: transform var(--hf-motion-sm), border-color var(--hf-motion-sm);
}

.excerpt-mark-swatch:hover {
  transform: scale(1.12);
}

.excerpt-mark-swatch.active {
  border-color: rgba(var(--text-primary-rgb), 0.75);
}

.dialog-mark-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin: var(--hf-s-md) 0;
}

.dialog-mark-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb), 0.45);
}

/* ---- 回顾 ---- */
.rh-review-panel {
  padding-top: var(--hf-s-xs);
}

.rh-review-stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--hf-s-md);
  padding-top: var(--hf-s-sm);
}

.rh-review-stat {
  text-align: center;
  padding: var(--hf-s-2xl) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: var(--card-bg);
}

.review-num {
  display: block;
  font-size: var(--hf-f-2xl);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  margin-bottom: var(--hf-s-xs);
  line-height: 1.2;
}

.review-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

/* ---- 阅读洞察 ---- */
.rh-insights-section {
  margin-top: var(--hf-s-2xl);
}

.rh-insights-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  margin: 0 0 var(--hf-s-sm);
  letter-spacing: 1px;
}

/* ---- 跨房间共鸣态势（与思绪书房同源样式） ---- */
.cross-room-climate {
  position: relative;
  z-index: var(--hf-z-raised);
  margin: var(--hf-s-xl) 0 0;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
}

.climate-title {
  margin: 0 0 var(--hf-s-md);
  font-size: var(--hf-f-base);
  letter-spacing: 2px;
  color: rgba(var(--accent-text-rgb), 0.85);
}


.climate-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.climate-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  font-size: var(--hf-f-sm);
}

.climate-room {
  flex: 0 0 72px;
  color: rgba(var(--accent-text-rgb), 0.85);
}

.climate-signal {
  color: rgba(var(--accent-text-rgb), 0.9);
}

/* ---- 对话框 ---- */
.rh-dialog-overlay {
  position: fixed;
  inset: 0;
  background: rgba(var(--bg-deepest-rgb), 0.75);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: var(--hf-z-panel);
}

.rh-dialog-card {
  width: 400px;
  max-width: 90vw;
  padding: var(--hf-s-2xl);
  max-height: 86vh;
  overflow-y: auto;
  border-radius: var(--hf-r-lg);
  background: var(--bg-deep);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  box-shadow: 0 8px 40px rgba(0, 0, 0, 0.5);
}

.dialog-original {
  font-size: var(--hf-f-base);
  line-height: 1.6;
  color: rgba(var(--text-primary-rgb), 0.6);
  font-style: italic;
  margin-bottom: var(--hf-s-lg);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--bg-card-rgb), 0.5);
  max-height: 120px;
  overflow-y: auto;
}

.dialog-input {
  width: 100%;
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: rgba(var(--bg-card-rgb), 0.5);
  color: var(--text-high);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  line-height: 1.5;
  resize: vertical;
  box-sizing: border-box;
  margin-bottom: var(--hf-s-lg);
  transition: border-color var(--hf-motion-lg);
}

.dialog-input::placeholder {
  color: var(--text-secondary);
}

.dialog-input:focus {
  outline: none;
  border-color: rgba(var(--accent-rgb), 0.25);
}

.rh-dialog-actions {
  display: flex;
  gap: var(--hf-s-sm);
  justify-content: flex-end;
}

/* 滚动条 */
.rh::-webkit-scrollbar {
  width: 4px;
}

.rh::-webkit-scrollbar-track {
  background: transparent;
}

.rh::-webkit-scrollbar-thumb {
  background: rgba(var(--accent-rgb), 0.1);
  border-radius: var(--hf-r-hair);
}

/* ---- 响应式 ---- */
@media (max-width: 639px) {
  .overview-cards {
    flex-wrap: wrap;
    gap: var(--hf-s-sm);
    margin-bottom: var(--hf-s-lg);
  }

  .overview-cards--empty .overview-card {
    display: none;
  }

  .overview-empty {
    display: block;
    width: 100%;
    text-align: center;
    font-size: var(--hf-f-xs);
    color: var(--accent-text);
  }

  .overview-card {
    padding: var(--hf-s-sm) var(--hf-s-md);
    min-width: 56px;
    flex: 1;
  }

  .overview-num {
    font-size: var(--hf-f-md);
  }

  .overview-label {
    font-size: var(--hf-f-xs);
  }

  .rh-tab-bar {
    margin-bottom: var(--hf-s-md);
  }

  .rh-tab {
    font-size: var(--hf-f-xs);
    padding: var(--hf-s-xs) 0;
  }

  .rh-source-area {
    gap: var(--hf-s-md);
  }

  .rh-textarea {
    padding: var(--hf-s-md);
    font-size: var(--hf-f-sm);
    /* 手机首屏把「载入」按钮抬到底栏之上；仍可纵向拖拽放大 */
    height: 200px;
  }

  .rh-actions {
    gap: var(--hf-s-sm);
  }

  .rh-btn {
    padding: var(--hf-s-sm) var(--hf-s-lg);
    font-size: var(--hf-f-xs);
  }

  .reading-toolbar {
    flex-wrap: wrap;
    gap: var(--hf-s-xs);
  }

  .excerpt-float-bar {
    flex-wrap: wrap;
    gap: var(--hf-s-sm);
    padding: var(--hf-s-sm) var(--hf-s-md);
  }

  .float-preview {
    font-size: var(--hf-f-xs);
    width: 100%;
  }

  .flow-btn {
    background: rgba(var(--accent-rgb), 0.16);
    color: var(--accent-text);
    border-color: rgba(var(--accent-rgb), 0.28);
  }
  .flow-hint {
    font-size: var(--hf-f-xs);
    color: var(--success, #34d399);
  }

  .rh-excerpt-card {
    padding: var(--hf-s-md) var(--hf-s-lg);
  }

  .excerpt-original {
    font-size: var(--hf-f-sm);
  }

  .rh-excerpt-note {
    font-size: var(--hf-f-xs);
    padding: var(--hf-s-xs) var(--hf-s-sm);
  }

  .excerpt-meta {
    gap: var(--hf-s-sm);
    font-size: var(--hf-f-micro);
  }

  .rh-review-stats {
    grid-template-columns: 1fr 1fr;
    gap: var(--hf-s-sm);
  }

  .rh-review-stat {
    padding: var(--hf-s-lg) var(--hf-s-md);
  }

  .review-num {
    font-size: var(--hf-f-xl);
  }

  .review-label {
    font-size: var(--hf-f-micro);
  }
}

@media (max-width: 480px) {
  .overview-cards {
    flex-direction: column;
    gap: var(--hf-s-xs);
  }

  .overview-card {
    flex-direction: row;
    align-items: center;
    gap: var(--hf-s-sm);
    padding: var(--hf-s-xs) var(--hf-s-md);
    min-height: 36px;
  }

  .overview-num {
    font-size: var(--hf-f-base);
    min-width: 24px;
  }

  .overview-label {
    font-size: var(--hf-f-xs);
  }

  .rh-tab {
    font-size: var(--hf-f-xs);
    padding: var(--hf-s-xs) 0;
  }

  .rh-textarea {
    padding: var(--hf-s-sm);
    font-size: var(--hf-f-xs);
  }

  .rh-btn {
    padding: var(--hf-s-xs) var(--hf-s-md);
    font-size: var(--hf-f-xs);
  }

  .rh-review-stats {
    grid-template-columns: 1fr;
    gap: var(--hf-s-xs);
  }

  .rh-review-stat {
    padding: var(--hf-s-md);
    display: flex;
    align-items: center;
    gap: var(--hf-s-sm);
  }

  .review-num {
    font-size: var(--hf-f-xl);
    margin-bottom: 0;
    min-width: 36px;
  }

  .review-label {
    font-size: var(--hf-f-xs);
  }

  .rh-dialog-card {
    padding: var(--hf-s-lg);
  }

  .dialog-original {
    font-size: var(--hf-f-sm);
    max-height: 100px;
  }

  .dialog-input {
    font-size: var(--hf-f-xs);
    padding: var(--hf-s-sm);
  }
}
:deep(.room-layout){position:relative;z-index: var(--hf-z-raised)}
</style>