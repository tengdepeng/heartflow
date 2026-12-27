<template>
  <div :class="[entranceClass, { 'rh--reading': !!readingText }]" ref="entranceRef" class="view-entrance rh">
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
        <div class="rh-3d-actions">
          <button type="button" class="hf-btn rh-3d-entry" data-enter @click="enterReading3D">进入 3D 阅览殿</button>
          <button
            type="button"
            class="hf-btn hf-btn--ghost rh-3d-entry rh-3d-entry--plain"
            data-enter
            data-testid="reading-plain-entry"
            aria-label="素页阅览：无需 3D，键盘与读屏可达"
            title="素页阅览 · 无需 3D，键盘与读屏可达"
            @click="enterReadingPlain"
          >素页阅览</button>
        </div>
      </template>

    <!-- 选项卡：3 类胶囊分类 + 横向滑动小卡片 -->
    <nav data-enter class="rh-tab-bar rh-tab-deck" aria-label="阅览殿模块">
      <div class="rh-tab-groups" role="group" aria-label="模块分类">
        <button
          v-for="g in TAB_GROUPS"
          :key="g.key"
          type="button"
          class="rh-tab-group"
          :class="{ active: activeGroup === g.key }"
          :data-group="g.key"
          :aria-pressed="activeGroup === g.key"
          @click="openGroup(g.key)"
        >
          <span>{{ g.label }}</span>
          <em>{{ tabsInGroup(g.key).length }}</em>
        </button>
      </div>
      <div class="rh-tab-tracks">
        <div class="rh-tab-track active" ref="trackRef">
          <button
            v-for="t in tabs"
            v-show="t.group === activeGroup"
            :key="t.key"
            type="button"
            role="tab"
            :aria-selected="activeTab === t.key"
            :class="['rh-tab', { active: activeTab === t.key }]"
            :data-tab="t.key"
            :style="{ order: tabOrder(t) }"
            @click="selectTab(t.key)"
          >{{ t.label }}</button>
        </div>
      </div>
    </nav>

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
    <div data-enter v-if="activeTab === 'book'" class="rh-panel rh-book-panel" data-hf-open>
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

      <!-- 有文本时：全屏书页阅读器（目录 / 书签 / Aa 抽屉；听书与问书作为浮层）
           .rh--reading 会解除祖先 room-layout 的层叠上下文，保证全屏书页盖住全局侧边把手 -->
      <div v-else class="reading-area">
        <ImmersiveReaderPanel
          :paragraphs="paragraphs"
          :marks="paragraphMark"
          :annotations="annotationLayer"
          :resume-index="resumeParagraph"
          :resume-token="resumeToken"
          :book-id="activeBookId"
          :title="activeBookTitle || '阅读'"
          :chapters="activeChapters"
          @paragraph-click="onParagraphClick"
          @text-select="onTextSelect"
          @progress="onReaderProgress"
          @export-annotations="onExportAnnotations"
          @exit="exitReader"
          @audio="readingAudioOpen = !readingAudioOpen"
          @pomodoro-complete="onPomodoroComplete"
        />
        <!-- 听书 · 纸白叠堆浮层（听书/跟读 与 朗读音色 两张卡：左右滑换卡、点后卡置顶、下滑收起） -->
        <div
          v-show="readingAudioOpen"
          class="reading-audio-sheet hf-paper"
          data-test="reading-audio-sheet"
          role="dialog"
          aria-modal="false"
          aria-label="听书"
        >
          <div class="reading-audio-head">
            <span class="reading-audio-title">听书</span>
            <span class="reading-audio-sub">本地朗读 · 零出网</span>
            <button type="button" class="reading-audio-close" @click="readingAudioOpen = false">收起</button>
          </div>
          <StackDeck
            v-model="audioCardIndex"
            :cards="audioCards"
            dismissible
            @dismiss="readingAudioOpen = false"
          >
            <template #listen>
              <TtsControlPanel
                :text="readingText"
                :title="activeBookTitle"
                :start-paragraph="resumeParagraph"
                :start-chunk-offset="resumeChunkOffset"
                :start-chunk-ratio="resumeChunkRatio"
                v-model:follow="ttsFollow"
                @progress="onTtsProgress"
              />
            </template>
            <template #voice>
              <!-- 听书 · 朗读音色库（INCR-504，13 款本地音色，选中即作用于朗读） -->
              <VoiceLibraryPanel />
            </template>
          </StackDeck>
        </div>
        <!-- 选中文本后的摘录按钮（听书浮层打开时让位，避免底部两层叠在一起） -->
        <div v-if="pendingText && !readingAudioOpen" class="excerpt-float-bar">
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
    <div data-enter v-if="activeTab === 'excerpts'" class="rh-panel excerpts-panel" data-hf-open>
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
        <!-- 今日回看（Readwise Daily Review 借鉴）：按日期稳定取一条，可换一条 -->
        <div v-if="todayExcerpt" class="rh-daily-review" data-test="excerpt-daily-review">
          <div class="rh-daily-head">
            <span class="rh-daily-kicker">今日回看</span>
            <span class="rh-daily-sub">一天一条 · 重新遇见读过的句子</span>
            <button
              v-if="filteredExcerpts.length > 1"
              type="button"
              class="rh-daily-next"
              data-test="excerpt-daily-next"
              @click="nextDailyExcerpt"
            >换一条</button>
          </div>
          <div class="rh-daily-text">“{{ todayExcerpt.text }}”</div>
          <div v-if="todayExcerpt.note" class="rh-daily-note">{{ todayExcerpt.note }}</div>
          <div class="rh-daily-meta">
            <span class="rh-daily-dot" :style="{ background: excerptMarkColor(todayExcerpt) }"></span>
            <span>{{ todayExcerpt.source || '未命名文本' }}</span>
            <span>·</span>
            <span>{{ formatTime(todayExcerpt.createdAt) }}</span>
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
        <!-- 摘录检索 + 来源筛选（Readwise / 微信读书 借鉴） -->
        <div class="rh-excerpt-filter" data-test="excerpt-filter">
          <input
            v-model="excerptSearch"
            class="rh-excerpt-search"
            type="search"
            placeholder="搜索摘录、想法或来源…"
            aria-label="搜索摘录"
            data-test="excerpt-search"
          />
          <div v-if="excerptSources.length > 1" class="rh-source-chips" role="group" aria-label="按来源筛选">
            <button
              type="button"
              class="rh-source-chip"
              :class="{ active: excerptSource === '' }"
              @click="excerptSource = ''"
            >全部来源</button>
            <button
              v-for="s in excerptSources"
              :key="s.name"
              type="button"
              class="rh-source-chip"
              :class="{ active: excerptSource === s.name }"
              :title="`只看《${s.name}》的摘录`"
              @click="excerptSource = excerptSource === s.name ? '' : s.name"
            >{{ s.name }} {{ s.count }}</button>
          </div>
        </div>
        <div v-if="!filteredExcerpts.length" class="rh-excerpts-empty" data-test="excerpt-filter-empty">
          <span>没有匹配的摘录。</span>
          <button type="button" class="text-btn" @click="clearExcerptFilters">清空筛选</button>
        </div>
        <div v-else class="rh-excerpts-list">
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
    <div data-enter v-if="activeTab === 'shelf'" class="rh-panel rh-shelf-panel" data-hf-open>
      <UnifiedShelfPanel @open-reading="openBookForReading" />
    </div>

    <!-- ========== 藏书阁（书架式文章收藏：文集 / 一文多归属 / 拖拽排序，T05–T07） ========== -->
    <div data-enter v-if="activeTab === 'library'" class="rh-panel rh-library-panel" data-hf-open>
      <ArticleShelfPanel />
    </div>

    <!-- ========== 知识炼化（任意内容 → 导图 / 图谱 / 卡片 / 书架） ========== -->
    <div data-enter v-if="activeTab === 'alchemy'" class="rh-panel rh-alchemy-panel">
      <AlchemyPanel />
    </div>

    <!-- ========== 待读箱（乙-3：本地 content_snapshot，打开阅读 / 转正书架） ========== -->
    <div data-enter v-if="activeTab === 'inbox'" class="rh-panel rh-inbox-panel" data-hf-open>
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

    <!-- 更多工具：8 个扩展模块收进可折叠堆叠卡片，展开才占用页面高度 -->
    <section data-enter class="rh-extra-deck" aria-label="更多阅览工具">
      <div class="rh-extra-deck__head">
        <span class="rh-extra-deck__title">更多工具</span>
        <span class="rh-extra-deck__hint">8 个扩展模块 · 点开查看</span>
      </div>

      <details class="rh-extra-card">
        <summary>
          <span class="rh-extra-card__icon" aria-hidden="true">📊</span>
          <span class="rh-extra-card__text"><strong>阅读总览</strong><small>藏书 · 进度 · 成就 · 洞察</small></span>
          <span class="rh-extra-card__chev" aria-hidden="true"></span>
        </summary>
        <div class="rh-extra-card__body"><ReadingDashboardPanel /></div>
      </details>

      <details class="rh-extra-card">
        <summary>
          <span class="rh-extra-card__icon" aria-hidden="true">🧠</span>
          <span class="rh-extra-card__text"><strong>间隔重复</strong><small>待复习 · 三选一回顾</small></span>
          <span class="rh-extra-card__chev" aria-hidden="true"></span>
        </summary>
        <div class="rh-extra-card__body"><ReadingSrsPanel /></div>
      </details>

      <details class="rh-extra-card">
        <summary>
          <span class="rh-extra-card__icon" aria-hidden="true">📜</span>
          <span class="rh-extra-card__text"><strong>古籍竖排</strong><small>自右向左 · 注疏分层 · 句读切换</small></span>
          <span class="rh-extra-card__chev" aria-hidden="true"></span>
        </summary>
        <div class="rh-extra-card__body"><ClassicalVerticalPanel /></div>
      </details>

      <details class="rh-extra-card">
        <summary>
          <span class="rh-extra-card__icon" aria-hidden="true">📚</span>
          <span class="rh-extra-card__text"><strong>阅读习惯</strong><small>模式 · 一致性 · 洞察</small></span>
          <span class="rh-extra-card__chev" aria-hidden="true"></span>
        </summary>
        <div class="rh-extra-card__body"><ReadingHabitsPanel /></div>
      </details>

      <details class="rh-extra-card">
        <summary>
          <span class="rh-extra-card__icon" aria-hidden="true">🎁</span>
          <span class="rh-extra-card__text"><strong>荐书</strong><small>从阅读历史析出偏好，挑下一本</small></span>
          <span class="rh-extra-card__chev" aria-hidden="true"></span>
        </summary>
        <div class="rh-extra-card__body"><BookRecommendationsPanel /></div>
      </details>

      <details class="rh-extra-card">
        <summary>
          <span class="rh-extra-card__icon" aria-hidden="true">🏆</span>
          <span class="rh-extra-card__text"><strong>阅读挑战</strong><small>目标 · 进度追踪 · 达成奖励</small></span>
          <span class="rh-extra-card__chev" aria-hidden="true"></span>
        </summary>
        <div class="rh-extra-card__body"><ReadingChallengesPanel /></div>
      </details>

      <details class="rh-extra-card">
        <summary>
          <span class="rh-extra-card__icon" aria-hidden="true">✍️</span>
          <span class="rh-extra-card__text"><strong>书评 · 笔记</strong><small>记录读后感受，沉淀思考脉络</small></span>
          <span class="rh-extra-card__chev" aria-hidden="true"></span>
        </summary>
        <div class="rh-extra-card__body"><BookReviewsPanel /></div>
      </details>

      <details class="rh-extra-card">
        <summary>
          <span class="rh-extra-card__icon" aria-hidden="true">✨</span>
          <span class="rh-extra-card__text"><strong>跨房间共鸣态势</strong><small>其他房间留下的光痕</small></span>
          <span class="rh-extra-card__chev" aria-hidden="true"></span>
        </summary>
        <div class="rh-extra-card__body">
          <section class="cross-room-climate">
            <h2 class="climate-title">跨房间共鸣态势</h2>
            <EmptyState v-if="externalFeed.length === 0" icon="" title="各房间尚在静默，去其他房间留一道光痕吧。" :glow="false" cta-label="" />
            <ul v-else class="climate-list">
              <li v-for="s in externalFeed" :key="s.room" class="climate-item">
                <span class="climate-room">{{ roomLabel(s.room) }}</span>
                <span class="climate-signal">{{ s.label }}</span>
              </li>
            </ul>
          </section>
        </div>
      </details>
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
import { ref, computed, nextTick, onMounted, onUnmounted, watch } from 'vue'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'
import { useLayerSwitch } from '../composables/useLayerSwitch'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import {
  useReadingInsights, useReadingSpeed, useReading, useReadingHall, useReadingInbox,
  useReadingExport, EXCERPT_MARK_COLORS, excerptMarkColor, BOOK_ACCEPT,
  migrateLargeInlineBookContents,
} from '../modules/reading'
import type { BookChapter } from '../modules/reading/book-structure'
import { useRoomResonance } from '../modules/room-resonance'
import { useReadingText } from '../modules/reading/use-reading-text'
import { useReadingExcerpts } from '../modules/reading/use-reading-excerpts'
import { useReadingStats } from '../modules/reading/use-reading-stats'
import { useReadingSignal } from '../modules/reading/use-reading-signal'
import { buildReading3DHref } from '../modules/canvas/reading-3d-entry'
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
import StackDeck from '../components/StackDeck.vue'
import type { IStackCardMeta } from '../modules/ui/card-stack'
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
interface ReadingTab { key: string; label: string; group: 'read' | 'keep' | 'review' }
const tabs: readonly ReadingTab[] = [
  // DOM 顺序沿用历史契约（ReadingHall.test.ts 按索引断言），分类展示由 CSS order 排序
  { key: 'today', label: '今日', group: 'read' },
  { key: 'book', label: '书卷', group: 'read' },
  { key: 'compose', label: '著书', group: 'read' },
  { key: 'excerpts', label: '摘录集', group: 'keep' },
  { key: 'review', label: '回顾', group: 'review' },
  { key: 'inbox', label: '待读箱', group: 'read' },
  { key: 'lifebook', label: '人生之书', group: 'read' },
  { key: 'shelf', label: '书架', group: 'read' },
  { key: 'library', label: '藏书阁', group: 'read' },
  { key: 'alchemy', label: '知识炼化', group: 'keep' },
  { key: 'calendar', label: '日历', group: 'review' },
  { key: 'quote', label: '金句', group: 'keep' },
  { key: 'report', label: '报告', group: 'review' },
  { key: 'narrative', label: '叙事', group: 'review' },
  { key: 'flipbook', label: '成书', group: 'review' },
  { key: 'memo', label: '读书便签', group: 'keep' },
  { key: 'speed', label: '速度·洞察', group: 'review' },
]
const TAB_GROUPS = [
  { key: 'read', label: '阅读' },
  { key: 'keep', label: '沉淀' },
  { key: 'review', label: '回顾' },
] as const
const GROUP_ORDER: Record<string, readonly string[]> = {
  read: ['today', 'book', 'compose', 'inbox', 'shelf', 'library', 'lifebook'],
  keep: ['excerpts', 'memo', 'quote', 'alchemy'],
  review: ['review', 'calendar', 'report', 'narrative', 'flipbook', 'speed'],
}
function tabsInGroup(key: string): readonly ReadingTab[] {
  return (GROUP_ORDER[key] || []).map(k => tabs.find(t => t.key === k)).filter((t): t is ReadingTab => !!t)
}
function tabOrder(t: ReadingTab): number {
  return GROUP_ORDER[t.group]?.indexOf(t.key) ?? 0
}
const activeTab = ref<string>('book')
const lastTabByGroup: Record<string, string> = { read: 'book', keep: 'excerpts', review: 'review' }
const activeGroup = computed(() => tabs.find(t => t.key === activeTab.value)?.group ?? 'read')
const trackRef = ref<HTMLElement | null>(null)
function selectTab(key: string): void {
  activeTab.value = key
}
function enterReading3D(): void {
  window.location.href = buildReading3DHref('reading-3d.html', { plain: false })
}
function enterReadingPlain(): void {
  window.location.href = buildReading3DHref('reading-3d.html', { plain: true })
}
function openGroup(key: string): void {
  if (activeGroup.value === key) return
  activeTab.value = lastTabByGroup[key] || tabs.find(t => t.group === key)?.key || 'today'
}
function centerActiveTab(smooth = true): void {
  nextTick(() => {
    const track = trackRef.value
    const btn = track?.querySelector<HTMLElement>('.rh-tab.active')
    if (!track || !btn) return
    const left = btn.offsetLeft - (track.clientWidth - btn.offsetWidth) / 2
    const target = Math.max(0, left)
    if (smooth) track.scrollTo({ left: target, behavior: 'smooth' })
    else track.scrollLeft = target
  })
}
watch(activeTab, key => {
  const g = tabs.find(t => t.key === key)?.group
  if (g) lastTabByGroup[g] = key
  centerActiveTab()
})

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
/** 当前书的真实目录（旧书无结构数据时由 useReadingText 从正文派生兜底） */
const activeChapters = ref<BookChapter[]>([])
/** 听书浮层（默认收起，不挤占书页） */
const readingAudioOpen = ref(false)
/** 听书叠堆：当前最前卡片（0 = 听书·跟读，1 = 朗读音色） */
const audioCardIndex = ref(0)
const audioCards: IStackCardMeta[] = [
  { key: 'listen', title: '听书 · 跟读', hint: '朗读控制与节律评分' },
  { key: 'voice', title: '朗读音色', hint: '13 款本地音色' },
]
// 三重叠加治理：听书浮层与全局「空间切换」面板互斥——开一个就收起另一个，
// 书页 / 听书浮层 / 空间切换三层面板不再同时压在屏幕上。
const layerSwitch = useLayerSwitch()
watch(layerSwitch.isOpen, (open) => {
  if (open) readingAudioOpen.value = false
})
watch(readingAudioOpen, (open) => {
  if (open && layerSwitch.isOpen.value) layerSwitch.close()
})
// 全屏书页打开时给 body 打标记：解除外层 main-content 的层叠上下文（否则全局侧边把手压住书页顶栏）
watch(readingText, (t) => {
  document.body.classList.toggle('hf-reader-open', !!t)
}, { immediate: true })
onUnmounted(() => document.body.classList.remove('hf-reader-open'))

// ---- 逻辑簇 ----
const text = useReadingText({ hall, reading, activeTab, readingText, activeBookId, activeBookTitle, activeChapters, pendingText })
const ex = useReadingExcerpts({ reading, readingExport, activeBookTitle, readingText, pendingText, excerpts })
const stats = useReadingStats({ readingInsights, readingSpeed })
const signal = useReadingSignal({ hall, inbox, reading, readingText, activeTab, activeBookId, activeBookTitle, crossRoomFeed, emitRoomSignal })

const {
  pastedText, resumeParagraph, resumeChunkOffset, resumeChunkRatio, resumeToken,
  ttsFollow, onReaderProgress: saveReaderProgress,
  onTtsProgress, openBookForReading, loadPastedText, handleFileUpload,
} = text
const {
  showDialog, excerptNote, showAskBook, excerptColor, markFilter, flowedHint,
  excerptSearch, excerptSource, excerptSources, todayExcerpt, nextDailyExcerpt, clearExcerptFilters,
  paragraphs, annotationLayer, paragraphMark, filteredExcerpts, markStats,
  flowHighlight, onExportAnnotations, setExcerptMark, onParagraphClick, onTextSelect,
  openExcerptDialog, openAskBook, closeDialog, confirmExcerpt, deleteExcerpt, formatTime,
} = ex
// 外部导入（Android 打开方式/分享）请求直达某本书：无论阅读页是否已挂载都能接管
function consumeAndOpenPendingBook(): boolean {
  const pendingId = reading.consumePendingOpenBook()
  if (!pendingId) return false
  if (!hall.books.value.some(b => b.id === pendingId)) return false
  openBookForReading(pendingId)
  return true
}
watch(reading.pendingOpenBookToken, () => { consumeAndOpenPendingBook() })

// 摘录对话框 / 问书面板打开期间锁住背景滚动（Esc 关闭分别由 use-reading-excerpts / AskBookPanel 负责）
useBodyScrollLock(computed(() => showDialog.value || (showAskBook.value && !!pendingText.value)))
const { sessions, totalFocusMinutes, crystalCount, noteCount, emotionCount, readingAnalytics, speedStats } = stats
// 手机端把三个 0 值卡降为一行引导；桌面仍显示原始统计，不改变数据口径
const hasAnyStats = computed(() =>
  (sessions.value?.length ?? 0) > 0 || Number(totalFocusMinutes.value) > 0 || Number(crystalCount.value) > 0,
)
const { externalFeed, openInboxItem, roomLabel, emitReadingSignal } = signal

/** 完成一个阅读番茄：按当前书落一条阅读会话，不改变当前页码（只在已打开书时记） */
function onPomodoroComplete(minutes: number): void {
  const id = activeBookId.value
  if (!id || !Number.isFinite(minutes) || minutes <= 0) return
  const book = hall.books.value.find(b => b.id === id)
  if (!book) return
  hall.recordSession(id, book.currentPage, book.currentPage, minutes, '番茄阅读')
}

// ---- 普通阅读自动记账：只算在前台真正停留的阅读时间，满 1 分钟记 1 分钟 ----
const AUTO_READING_COMMIT_MS = 60_000
const AUTO_READING_TICK_MS = 10_000
const readerParagraphIndex = ref(0)
const readerProgressSeen = ref(false)
let readingActiveMs = 0
let readingClockAnchor = 0
let readingSessionStartPage = 0
let readingSessionTimer: number | undefined

function readerOpenNow(): boolean {
  return !!readingText.value && !!activeBookId.value
}
function readerVisibleNow(): boolean {
  return typeof document === 'undefined' || document.visibilityState !== 'hidden'
}
function baselineReaderPage(): number {
  const book = activeBookId.value ? hall.books.value.find(b => b.id === activeBookId.value) : undefined
  return Math.max(0, Math.floor(Number(book?.lastPosition ?? 0)))
}
function resetReadingClock(): void {
  readingActiveMs = 0
  readerProgressSeen.value = false
  readingSessionStartPage = baselineReaderPage()
  readerParagraphIndex.value = readingSessionStartPage
  readingClockAnchor = readerOpenNow() && readerVisibleNow() ? Date.now() : 0
}
function pauseReadingClock(): void {
  if (readingClockAnchor > 0) {
    readingActiveMs += Math.max(0, Date.now() - readingClockAnchor)
    readingClockAnchor = 0
  }
}
function commitAutoReadingSession(): void {
  const id = activeBookId.value
  const minutes = Math.floor(readingActiveMs / 60_000)
  if (!id || minutes < 1) return
  const book = hall.books.value.find(b => b.id === id)
  const endPage = readerProgressSeen.value
    ? Math.max(0, Math.floor(readerParagraphIndex.value))
    : Math.max(0, Math.floor(Number(book?.lastPosition ?? readingSessionStartPage)))
  hall.recordSession(id, readingSessionStartPage, endPage, minutes, '沉浸阅读')
  readingSessionStartPage = endPage
  readerParagraphIndex.value = endPage
  // 只扣已落账的整分钟，余下秒数留给下一次累计，不四舍五入抬高时长
  readingActiveMs = Math.max(0, readingActiveMs - minutes * 60_000)
}
function tickReadingClock(): void {
  if (!readerOpenNow() || !readerVisibleNow()) {
    readingClockAnchor = 0
    return
  }
  const now = Date.now()
  if (readingClockAnchor > 0) readingActiveMs += Math.max(0, now - readingClockAnchor)
  readingClockAnchor = now
  if (readingActiveMs >= AUTO_READING_COMMIT_MS) commitAutoReadingSession()
}
function onReadingVisibilityChange(): void {
  if (readerVisibleNow()) {
    if (readerOpenNow() && readingClockAnchor === 0) readingClockAnchor = Date.now()
  } else {
    pauseReadingClock()
    if (readingActiveMs >= AUTO_READING_COMMIT_MS) commitAutoReadingSession()
    readingClockAnchor = 0
  }
}
function onReaderProgress(idx: number): void {
  const n = Math.max(0, Math.floor(Number(idx) || 0))
  readerProgressSeen.value = true
  readerParagraphIndex.value = n
  saveReaderProgress(idx)
}
watch([readingText, activeBookId], () => {
  resetReadingClock()
}, { immediate: true })
onMounted(() => {
  readingSessionTimer = window.setInterval(tickReadingClock, AUTO_READING_TICK_MS)
  document.addEventListener('visibilitychange', onReadingVisibilityChange)
  if (readerOpenNow() && readingClockAnchor === 0) readingClockAnchor = Date.now()
})
onUnmounted(() => {
  pauseReadingClock()
  if (readingActiveMs >= AUTO_READING_COMMIT_MS) commitAutoReadingSession()
  if (readingSessionTimer !== undefined) window.clearInterval(readingSessionTimer)
  readingSessionTimer = undefined
  document.removeEventListener('visibilitychange', onReadingVisibilityChange)
})

/** 退出全屏书页：不删除已存书/正文，只清当前阅读态并回到书架 */
function exitReader(): void {
  pauseReadingClock()
  if (readingActiveMs >= AUTO_READING_COMMIT_MS) commitAutoReadingSession()
  readingActiveMs = 0
  readingClockAnchor = 0
  readingAudioOpen.value = false
  pendingText.value = ''
  showAskBook.value = false
  activeBookId.value = ''
  activeBookTitle.value = ''
  activeChapters.value = []
  readingText.value = ''
  reading.saveText()
  activeTab.value = hall.books.value.length ? 'shelf' : 'book'
}

// ---- 初始化 ----
onMounted(() => {
  reading.load()
  // 后台把旧版内联在整库 JSON 里的超大书迁到分块文件，避免整库反复序列化
  void migrateLargeInlineBookContents().catch(err => console.warn('[ReadingHall] 旧大书迁移失败', err))
  const openedPending = consumeAndOpenPendingBook()
  if (!openedPending) {
    if (readingText.value) {
      text.restoreActiveBookForText(readingText.value)
    } else {
      void text.restoreLastActiveBook()
    }
  }
  emitReadingSignal()
  centerActiveTab(false)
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
.rh-3d-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 10px; }
.rh-3d-entry { margin-top: 0; }
@media (max-width: 480px) {
  .rh-3d-actions { gap: 6px; }
  .rh-3d-actions .rh-3d-entry { min-height: 40px; }
}
/* 全屏书页打开时：逐层解除祖先层叠上下文和对 fixed 的 transform 劫持，
   让 fixed 书页(9500)真正盖住全局侧边把手(90)；toast 下移避开书页顶栏 */
.rh--reading :deep(.room-layout) {
  z-index: auto !important;
  transform: none !important;
  opacity: 1 !important;
  transition: none !important;
}
.rh--reading :deep(.rh-book-panel) { z-index: auto !important; }
:global(body.hf-reader-open .main-content) { z-index: auto !important; }
:global(body.hf-reader-open .toast-container) { --toast-offset-top: 68px; }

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

/* ---- 选项卡：分类胶囊 + 横向滑动小卡片 ---- */
.rh-tab-deck {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  align-items: center;
  gap: 10px;
  background: var(--card-bg);
  border-radius: 20px;
  padding: 8px 10px;
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  margin-bottom: var(--hf-s-lg);
}

.rh-tab-groups {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
}

.rh-tab-group {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 34px;
  min-height: 34px !important;
  min-width: 0 !important;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.rh-tab-group::after {
  content: '';
  position: absolute;
  inset: -5px -2px;
}

.rh-tab-group em {
  font-style: normal;
  font-size: 10px;
  line-height: 1;
  opacity: 0.62;
}

.rh-tab-group:hover {
  color: var(--text-high);
}

.rh-tab-group.active {
  background: rgba(var(--accent-rgb), 0.16);
  border-color: rgba(var(--accent-rgb), 0.3);
  color: var(--accent-text);
}

.rh-tab-tracks {
  flex: 1 1 auto;
  min-width: 0;
}

.rh-tab-track {
  display: none;
  align-items: center;
  gap: 6px;
  padding: 2px;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scroll-snap-type: x proximity;
  scrollbar-width: none;
}

.rh-tab-track.active {
  display: flex;
}

.rh-tab-track::-webkit-scrollbar {
  display: none;
}

.rh-tab {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 34px;
  min-height: 34px !important;
  min-width: 0 !important;
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  background: rgba(var(--bg-card-rgb), 0.42);
  color: var(--text-secondary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  white-space: nowrap;
  cursor: pointer;
  scroll-snap-align: center;
  transition: all var(--hf-motion-md);
  letter-spacing: 0.2px;
}

.rh-tab:hover {
  color: var(--text-high);
  border-color: rgba(var(--accent-rgb), 0.22);
}

.rh-tab.active {
  background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.24), rgba(var(--accent-rgb), 0.1));
  border-color: rgba(var(--accent-rgb), 0.45);
  color: var(--accent-text);
  box-shadow: 0 2px 12px rgba(var(--accent-rgb), 0.14);
}

/* ---- 更多工具：默认收起的堆叠卡片 ---- */
.rh-extra-deck {
  position: relative;
  z-index: var(--hf-z-raised);
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: var(--hf-s-lg);
}

.rh-extra-deck__head {
  grid-column: 1 / -1;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  padding: 0 2px 2px;
}

.rh-extra-deck__title {
  font-size: var(--hf-f-sm);
  font-weight: 600;
  color: var(--text-high);
  letter-spacing: 0.4px;
}

.rh-extra-deck__hint {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}

.rh-extra-card {
  border-radius: 16px;
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: var(--card-bg);
  overflow: hidden;
  transition: border-color var(--hf-motion-md);
}

.rh-extra-card[open] {
  grid-column: 1 / -1;
  border-color: rgba(var(--accent-rgb), 0.24);
}

.rh-extra-card summary {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 56px;
  padding: 10px 12px;
  cursor: pointer;
  list-style: none;
  user-select: none;
}

.rh-extra-card summary::-webkit-details-marker {
  display: none;
}

.rh-extra-card summary:focus-visible {
  outline: 2px solid rgba(var(--accent-rgb), 0.55);
  outline-offset: -2px;
  border-radius: 14px;
}

.rh-extra-card__icon {
  flex: 0 0 auto;
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border-radius: 12px;
  background: rgba(var(--accent-rgb), 0.08);
  font-size: 16px;
}

.rh-extra-card__text {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.rh-extra-card__text strong {
  font-size: var(--hf-f-sm);
  font-weight: 600;
  color: var(--text-high);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rh-extra-card__text small {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rh-extra-card__chev {
  flex: 0 0 auto;
  width: 44px;
  height: 26px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.08);
}

.rh-extra-card__chev::before {
  content: '';
  width: 0;
  height: 0;
  border-left: 5px solid transparent;
  border-right: 5px solid transparent;
  border-top: 6px solid var(--accent-text);
  transition: transform var(--hf-motion-md);
}

.rh-extra-card[open] .rh-extra-card__chev::before {
  transform: rotate(180deg);
}

.rh-extra-card__body {
  padding: 0 12px 14px;
  border-top: 1px solid rgba(var(--accent-rgb), 0.08);
}

.rh-extra-card__body > :not(.cross-room-climate) {
  margin-top: 12px;
}

.rh-extra-card__body .cross-room-climate {
  margin-top: 12px;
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

/* ---- 书卷：全屏书页阅读区（从书架/书卷打开后占满视口，不再挤在卡片里） ---- */
.reading-area {
  position: fixed;
  inset: 0;
  z-index: 9500;
  width: 100vw;
  height: 100dvh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: #f7f5ef;
  color: #2f2a24;
}
.reading-area > :deep(.ird-panel) {
  flex: 1 1 auto;
  width: 100%;
  height: 100%;
  min-height: 0;
}

/* 听书浮层：纸白叠堆抽屉（默认收起，点书页顶栏「听书」展开；TtsControlPanel 保持挂载）
   配色对齐书页纸白主题（#f7f5ef / #2f2a24 / 暖赭 #c46a5a），不再用深底冷紫。 */
.reading-audio-sheet {
  position: absolute;
  left: 50%;
  bottom: 12px;
  transform: translateX(-50%);
  z-index: 42;
  width: min(520px, calc(100vw - 16px));
  max-height: min(66dvh, 540px);
  overflow-y: auto;
  box-sizing: border-box;
  padding: 8px 10px 8px;
  border-radius: 24px;
  background: rgba(250, 247, 240, 0.97);
  color: #2f2a24;
  border: 1px solid rgba(47, 42, 36, 0.1);
  box-shadow: 0 18px 46px rgba(47, 42, 36, 0.22), 0 1px 0 rgba(255, 255, 255, 0.8) inset;
  backdrop-filter: blur(14px) saturate(1.08);
  -webkit-backdrop-filter: blur(14px) saturate(1.08);
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
  overscroll-behavior: contain;
}
.reading-audio-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 6px 8px;
  font-size: 12px;
  color: rgba(47, 42, 36, 0.62);
}
.reading-audio-title {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: #2f2a24;
}
.reading-audio-sub {
  font-size: 11px;
  letter-spacing: 0.02em;
  color: rgba(47, 42, 36, 0.48);
}
.reading-audio-close {
  margin-left: auto;
  border: 1px solid rgba(47, 42, 36, 0.14);
  background: transparent;
  color: #5c5248;
  font: inherit;
  font-size: 12px;
  padding: 4px 12px;
  border-radius: 999px;
  cursor: pointer;
}
.reading-audio-close:hover { color: #2f2a24; background: rgba(47, 42, 36, 0.06); }

/* 叠堆卡内直接承载听书/音色面板：去掉面板自身的卡片外壳与重复标题 */
.reading-audio-sheet :deep(.ttp-panel),
.reading-audio-sheet :deep(.vlp-panel) {
  margin-top: 0;
  padding: 0;
  border: none;
  border-radius: 0;
  background: transparent;
}
.reading-audio-sheet :deep(.ttp-title),
.reading-audio-sheet :deep(.vlp-head) { display: none; }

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

/* 摘录浮条（在全屏书页中浮于底栏之上；纸白配色与书页同族） */
.reading-area .excerpt-float-bar {
  position: absolute;
  left: 50%;
  bottom: 52px;
  transform: translateX(-50%);
  z-index: 46;
  width: auto;
  max-width: min(520px, calc(100vw - 28px));
  box-sizing: border-box;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 18px;
  margin-top: 0;
  background: rgba(250, 247, 240, 0.97);
  color: #2f2a24;
  border: 1px solid rgba(47, 42, 36, 0.12);
  box-shadow: 0 12px 28px rgba(47, 42, 36, 0.18);
  backdrop-filter: blur(10px);
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
}
.reading-area .excerpt-float-bar .float-preview {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 168px;
  font-size: 12px;
  line-height: 1.4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: rgba(47, 42, 36, 0.6);
}
.reading-area .excerpt-float-bar .excerpt-btn {
  flex: 0 0 auto;
  padding: 4px 10px;
  min-height: 0;
  font-size: 12px;
  line-height: 1.5;
  border-radius: 999px;
}
.reading-area .excerpt-float-bar .flow-hint { color: #8a5a00; }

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
  min-width: 0;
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


/* ---- 今日回看 + 摘录检索（Readwise / 微信读书 借鉴） ---- */
.rh-daily-review {
  position: relative;
  margin-bottom: var(--hf-s-md);
  padding: 18px 20px 16px;
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.16);
  background:
    radial-gradient(560px 160px at 0% 0%, rgba(var(--accent-rgb), 0.13), transparent 68%),
    rgba(var(--bg-card-rgb), 0.55);
  overflow: hidden;
}
.rh-daily-review::before {
  content: '';
  position: absolute;
  left: 0;
  top: 16px;
  bottom: 16px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: linear-gradient(180deg, rgba(var(--accent-rgb), 0.85), rgba(var(--accent-rgb), 0.2));
}
.rh-daily-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.rh-daily-kicker {
  font-size: var(--hf-f-xs);
  letter-spacing: 0.18em;
  color: var(--accent-text);
  font-weight: var(--hf-fw-medium);
}
.rh-daily-sub {
  flex: 1;
  min-width: 120px;
  font-size: var(--hf-f-micro);
  color: rgba(var(--text-primary-rgb), 0.36);
}
.rh-daily-next {
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: transparent;
  color: var(--accent-text);
  font-size: var(--hf-f-micro);
  font-family: inherit;
  padding: 4px 10px;
  border-radius: 999px;
  cursor: pointer;
  transition: background var(--hf-motion-md), border-color var(--hf-motion-md);
}
.rh-daily-next:hover { background: rgba(var(--accent-rgb), 0.12); border-color: rgba(var(--accent-rgb), 0.7); }
.rh-daily-text {
  font-family: var(--hf-font-serif, Georgia, 'Songti SC', serif);
  font-size: var(--hf-f-md);
  line-height: 1.75;
  color: var(--text-bright);
  margin-bottom: 10px;
  word-break: break-word;
}
.rh-daily-note {
  font-size: var(--hf-f-xs);
  line-height: 1.55;
  color: rgba(var(--accent-text-rgb), 0.86);
  padding: 8px 10px;
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.06);
  margin-bottom: 10px;
}
.rh-daily-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: var(--hf-f-micro);
  color: rgba(var(--text-primary-rgb), 0.4);
}
.rh-daily-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }

.rh-excerpt-filter {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  margin-bottom: var(--hf-s-md);
}
.rh-excerpt-search {
  flex: 1 1 220px;
  min-width: 0;
  padding: 9px 12px;
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.16);
  background: rgba(var(--bg-card-rgb), 0.5);
  color: var(--text-high);
  font-family: inherit;
  font-size: var(--hf-f-xs);
  box-sizing: border-box;
}
.rh-excerpt-search::placeholder { color: rgba(var(--text-primary-rgb), 0.3); }
.rh-excerpt-search:focus { outline: none; border-color: rgba(var(--accent-rgb), 0.65); }
.rh-source-chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  min-width: 0;
}
.rh-source-chip {
  border: 1px solid rgba(var(--accent-rgb), 0.14);
  background: transparent;
  color: rgba(var(--text-primary-rgb), 0.52);
  font-family: inherit;
  font-size: var(--hf-f-micro);
  padding: 5px 10px;
  border-radius: 999px;
  cursor: pointer;
  max-width: 190px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: all var(--hf-motion-md);
}
.rh-source-chip:hover { background: rgba(var(--accent-rgb), 0.07); color: var(--text-high); }
.rh-source-chip.active {
  border-color: rgba(var(--accent-rgb), 0.7);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
}
.rh-excerpts-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 28px 16px;
  border-radius: var(--hf-r-md);
  border: 1px dashed rgba(var(--accent-rgb), 0.18);
  color: rgba(var(--text-primary-rgb), 0.42);
  font-size: var(--hf-f-xs);
}
.rh-excerpts-empty .text-btn { color: var(--accent-text); }

@media (max-width: 480px) {
  .rh-daily-review { padding: 16px 14px 14px 16px; }
  .rh-daily-text { font-size: var(--hf-f-sm); }
  .rh-source-chips { flex-wrap: nowrap; overflow-x: auto; width: 100%; padding-bottom: 2px; }
  .rh-source-chip { flex-shrink: 0; }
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
  color: rgba(var(--danger-rgb), .4);
}

.delete-btn:hover {
  color: rgba(var(--danger-rgb), .7);
  background: rgba(var(--danger-rgb), .06);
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

  .rh-tab-deck {
    flex-wrap: wrap;
    gap: 6px;
    padding: 8px;
    border-radius: 18px;
    margin-bottom: var(--hf-s-md);
  }

  .rh-tab-groups {
    width: 100%;
    gap: 6px;
  }

  .rh-tab-group {
    flex: 1 1 0;
    height: 30px;
    min-height: 30px !important;
    padding: 0 8px;
  }

  .rh-tab-group::after {
    inset: -7px -2px;
  }

  .rh-tab-tracks {
    flex: 1 1 100%;
    width: 100%;
  }

  .rh-tab-track {
    gap: 6px;
  }

  .rh-tab {
    height: 44px !important;
    min-height: 44px !important;
    min-width: 0 !important;
    padding: 0 14px;
    font-size: var(--hf-f-xs);
  }

  .rh-extra-deck {
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
    margin-top: var(--hf-s-md);
  }

  .rh-extra-card summary {
    min-height: 52px;
    padding: 8px 10px;
  }

  .rh-extra-card__icon {
    width: 30px;
    height: 30px;
    border-radius: 10px;
    font-size: 15px;
  }

  .rh-extra-card__text small {
    font-size: 11px;
  }

  .rh-extra-card__body {
    padding: 0 8px 10px;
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
    min-height: var(--hf-card-min-h, 56px);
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
    padding: 0 14px;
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