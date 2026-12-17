<template>
  <section
    class="ird-panel"
    :class="{ 'is-fullscreen': fullscreen }"
    :style="themeVars"
    aria-label="沉浸阅读器"
    @keydown="onKeydown"
  >
    <!-- 顶部控制条：常驻时钟 + 书名/剩余 + 电量/模式/沉浸 -->
    <div class="ird-bar">
      <div class="ird-bar-title">
        <span class="ird-clock" title="当前时间">{{ clockLabel }}</span>
        <span class="ird-title">{{ title }}</span>
        <span class="ird-remain">{{ remainingLabel }}</span>
      </div>
      <div class="ird-bar-tools">
        <span v-if="batteryLabel" class="ird-battery" title="设备电量">{{ batteryLabel }}</span>
        <div class="ird-modes" role="group" aria-label="阅读模式">
          <button
            class="ird-mode"
            :class="{ active: prefs.mode === 'paged' }"
            @click="setMode('paged')"
          >翻页</button>
          <button
            class="ird-mode"
            :class="{ active: prefs.mode === 'scroll' }"
            @click="setMode('scroll')"
          >滚动</button>
        </div>
        <button
          v-if="hasAnnotations"
          class="ird-icon-btn ird-export-btn"
          title="导出划线 / 想法（本地 Markdown）"
          @click="emit('export-annotations')"
        >导出</button>
        <button
          class="ird-icon-btn"
          :title="fullscreen ? '退出沉浸' : '沉浸全屏'"
          @click="fullscreen = !fullscreen"
        >{{ fullscreen ? '退出' : '沉浸' }}</button>
        <button
          v-if="prefs.mode === 'scroll'"
          class="ird-icon-btn"
          :class="{ active: autoScrollPlaying }"
          :title="autoScrollPlaying ? '暂停自动滚动' : '自动滚动（免手持阅读）'"
          @click="toggleAutoScroll"
        >{{ autoScrollPlaying ? '暂停' : '自动' }}</button>
        <button
          v-if="prefs.mode === 'paged'"
          class="ird-icon-btn"
          :class="{ active: autoFlipPlaying }"
          :title="autoFlipPlaying ? '暂停自动翻页' : '自动翻页（免手持）'"
          @click="toggleAutoFlip"
        >{{ autoFlipPlaying ? '暂停翻' : '自动翻' }}</button>
        <button
          class="ird-icon-btn"
          :class="{ active: gestureOpen }"
          title="手势自定义（点按 / 滑动动作可配）"
          @click="gestureOpen = !gestureOpen"
        >手势</button>
        <button
          v-if="bookId"
          class="ird-icon-btn ird-bookmark-btn"
          :class="{ active: bookmarkOpen || currentBookmarked }"
          data-test="bookmark-toggle"
          :title="bookmarkHint"
          @click="toggleBookmarkPanel"
        >书签</button>
      </div>
    </div>

    <!-- 位置书签面板：当前书书签列表 + 回跳 + 删除 + 在当前段加书签 -->
    <div v-if="bookmarkOpen && bookId" class="ird-bookmark-pop" data-test="bookmark-panel">
      <div class="ird-bookmark-pop-title">
        <span>位置书签</span>
        <button class="ird-bm-add" type="button" data-test="bookmark-add" @click="addBookmarkHere">
          {{ currentBookmarked ? '取消当前段' : '+ 当前段' }}
        </button>
      </div>
      <div v-if="!bookmarks.bookmarks.value.length" class="ird-bm-empty" data-test="bookmark-empty">
        还没有书签。读到想记住的地方，点「+ 当前段」。
      </div>
      <div v-else class="ird-bm-list">
        <div v-for="b in bookmarks.bookmarks.value" :key="b.id" class="ird-bm-row" data-test="bookmark-row">
          <button class="ird-bm-jump" type="button" :title="`跳到第 ${b.paragraphIndex + 1} 段`" @click="jumpToBookmark(b.paragraphIndex)">
            <span class="ird-bm-label">{{ b.label }}</span>
            <span class="ird-bm-pos">第 {{ b.paragraphIndex + 1 }} 段</span>
          </button>
          <button class="ird-bm-del" type="button" title="删除书签" :data-test="`bookmark-del-${b.paragraphIndex}`" @click="removeBookmarkById(b.id)"><UiIcon name="close" /></button>
        </div>
      </div>
    </div>

    <!-- 手势自定义面板 -->
    <div v-if="gestureOpen" class="ird-gesture-pop">
      <div class="ird-gesture-pop-title">手势自定义</div>
      <div v-for="s in READER_GESTURE_SLOTS" :key="s.id" class="ird-gesture-row">
        <span class="ird-gesture-label">{{ s.label }}</span>
        <select
          class="ird-gesture-select"
          :value="prefs.gestures[s.id]"
          @change="setGesture(s.id, ($event.target as HTMLSelectElement).value as ReaderGestureAction)"
        >
          <option v-for="a in READER_GESTURE_ACTIONS" :key="a.id" :value="a.id">{{ a.label }}</option>
        </select>
      </div>
    </div>

    <!-- 主题色盘 + 字号 / 行高 -->
    <div class="ird-settings">
      <div class="ird-themes" role="group" aria-label="背景主题">
        <button
          v-for="t in READER_THEMES"
          :key="t.id"
          class="ird-theme-swatch"
          :class="{ active: prefs.themeId === t.id }"
          :style="{ background: t.bg, borderColor: t.accent }"
          :title="t.label"
          @click="setPref('themeId', t.id)"
        ><span class="ird-theme-dot" :style="{ background: t.text }"></span>        </button>
      </div>
      <div class="ird-layouts" role="group" aria-label="排版方向">
        <button
          v-for="l in READER_LAYOUTS"
          :key="l.id"
          class="ird-mode"
          :class="{ active: prefs.layout === l.id }"
          :title="l.hint"
          @click="setLayout(l.id)"
        >{{ l.label }}</button>
        <template v-if="prefs.layout === 'vertical'">
          <button
            v-for="d in verticalDirEntries"
            :key="d.id"
            class="ird-mode ird-sub"
            :class="{ active: prefs.verticalDir === d.id }"
            :title="d.hint"
            @click="setPref('verticalDir', d.id)"
          >{{ d.label }}</button>
        </template>
      </div>
      <div class="ird-steppers">
        <div class="ird-stepper">
          <button class="ird-step" @click="bumpFont(-1)">A−</button>
          <span class="ird-step-val">{{ prefs.fontSize }}px</span>
          <button class="ird-step" @click="bumpFont(1)">A+</button>
        </div>
        <div class="ird-stepper">
          <button class="ird-step" @click="bumpLine(-0.1)">行−</button>
          <span class="ird-step-val">{{ prefs.lineHeight.toFixed(1) }}</span>
          <button class="ird-step" @click="bumpLine(0.1)">行+</button>
        </div>
        <div v-if="prefs.mode === 'scroll'" class="ird-stepper">
          <button class="ird-step" @click="bumpAutoScroll(-10)">慢</button>
          <span class="ird-step-val">{{ prefs.autoScrollSpeed }}</span>
          <button class="ird-step" @click="bumpAutoScroll(10)">快</button>
        </div>
        <div v-if="prefs.mode === 'paged'" class="ird-stepper">
          <button class="ird-step" @click="bumpAutoFlip(-3)">慢</button>
          <span class="ird-step-val">{{ prefs.autoFlipIntervalSec }}s</span>
          <button class="ird-step" @click="bumpAutoFlip(3)">快</button>
        </div>
        <button
          class="ird-step"
          :class="{ 'ird-step-on': prefs.hyphenate }"
          :title="prefs.hyphenate ? '断词：开（连字符 + 长词折行）' : '断词：关'"
          @click="setPref('hyphenate', !prefs.hyphenate)"
        >断词</button>
        <select
          class="ird-gesture-select"
          :value="prefs.textLang"
          :title="'正文语言（断词连字符规则）'"
          @change="setPref('textLang', ($event.target as HTMLSelectElement).value)"
        >
          <option v-for="l in READER_TEXT_LANGS" :key="l.id" :value="l.id">{{ l.label }}</option>
        </select>
        <button class="ird-reset" title="恢复默认" @click="doReset">重置</button>
      </div>
      <!-- 护眼增强：全部默认关，用户主动开才生效 -->
      <div class="ird-eye-config" data-test="ird-eye-config">
        <button
          class="ird-step"
          :class="{ 'ird-step-on': prefs.blueLight > 0 }"
          :title="prefs.blueLight > 0 ? `蓝光过滤 ${prefs.blueLight}% · 点按关闭` : '蓝光过滤：关'"
          data-test="ird-blue-toggle"
          @click="setPref('blueLight', prefs.blueLight > 0 ? 0 : 40)"
        >暖光</button>
        <button
          class="ird-step"
          :class="{ 'ird-step-on': prefs.rulerStyle > 0 }"
          :title="prefs.rulerStyle > 0 ? `阅读尺 ${prefs.rulerStyle} 型 · 点按切换` : '阅读尺：关'"
          data-test="ird-ruler-toggle"
          @click="setPref('rulerStyle', (prefs.rulerStyle + 1) % 7 as 0|1|2|3|4|5|6)"
        >尺{{ prefs.rulerStyle || '' }}</button>
        <select
          class="ird-gesture-select"
          :value="prefs.eyeRestMinutes"
          title="视力保护提醒间隔"
          data-test="ird-rest-select"
          @change="setPref('eyeRestMinutes', Number(($event.target as HTMLSelectElement).value) as 0|20|30|45)"
        >
          <option :value="0">休息提醒：关</option>
          <option :value="20">20 分钟</option>
          <option :value="30">30 分钟</option>
          <option :value="45">45 分钟</option>
        </select>
        <button
          class="ird-step"
          :class="{ 'ird-step-on': prefs.paperTurn }"
          :title="prefs.paperTurn ? '纸张翻页：开' : '纸张翻页：关'"
          data-test="ird-paper-toggle"
          @click="setPref('paperTurn', !prefs.paperTurn)"
        >纸页</button>
      </div>
      <!-- 翻页增强：效果 / 速度 / 音量键（默认 slide/220ms/关，零行为变化） -->
      <div class="ird-turn-config" data-test="ird-turn-config">
        <span class="ird-config-label">翻页</span>
        <select
          class="ird-gesture-select"
          :value="prefs.turnEffect"
          title="翻页效果"
          data-test="ird-effect-select"
          @change="setPref('turnEffect', ($event.target as HTMLSelectElement).value as typeof prefs.turnEffect)"
        >
          <option v-for="e in TURN_EFFECTS" :key="e.id" :value="e.id" :title="e.hint">{{ e.label }}</option>
        </select>
        <select
          class="ird-gesture-select"
          :value="prefs.turnSpeed"
          title="翻页动画速度"
          data-test="ird-speed-select"
          @change="setPref('turnSpeed', Number(($event.target as HTMLSelectElement).value) as typeof prefs.turnSpeed)"
        >
          <option v-for="sp in TURN_SPEEDS" :key="sp" :value="sp">{{ sp === 0 ? '系统默认' : sp + 'ms' }}</option>
        </select>
        <button
          class="ird-step"
          :class="{ 'ird-step-on': prefs.hardwareKeysOn }"
          :title="prefs.hardwareKeysOn
            ? (hardwareKeysActive ? '音量键翻页：已启用 · 点按关闭' : '音量键翻页：已开但未注册成功（环境不支持）· 点按关闭')
            : '音量键翻页：关（桌面 Tauri 可用）'"
          data-test="ird-hardware-toggle"
          @click="setPref('hardwareKeysOn', !prefs.hardwareKeysOn)"
        >音量键</button>
      </div>
      <div class="ird-toolbar-config">
        <span class="ird-config-label">工具条显示</span>
        <label v-for="t in READER_TOOLBAR_ITEMS" :key="t.id" class="ird-config-item" :title="t.hint">
          <input
            type="checkbox"
            class="ird-config-check"
            :checked="prefs.toolbarItems[t.id]"
            @change="setToolbarItem(t.id, ($event.target as HTMLInputElement).checked)"
          />
          <span>{{ t.label }}</span>
        </label>
      </div>
    </div>

    <!-- 视力保护提醒：温和一句，可关掉，不打断阅读 -->
    <div v-if="eyeRestNotice" class="ird-eye-rest" role="status" data-test="ird-eye-rest">
      <span>{{ eyeRestCopyText.title }}</span>
      <button class="ird-step" data-test="ird-eye-rest-ok" @click="eyeRestNotice = false">{{ eyeRestCopyText.action }}</button>
    </div>

    <!-- 阅读面 -->
    <div
      ref="scrollerRef"
      class="ird-surface"
      :class="[surfaceClass, `ird-effect-${prefs.turnEffect}`, { 'ird-turn-noanim': turnNoAnim }]"
      :style="{ ...surfaceStyle, ...turnVars }"
      :lang="prefs.textLang"
      tabindex="0"
      @mouseup="onSurfaceMouseUp"
      @scroll="onScroll"
      @wheel.passive="onWheel"
      @touchstart.passive="onTouchStart"
      @touchend.passive="onTouchEnd"
    >
      <!-- 翻页动画容器：翻页模式下按页重建以触发方向动画 -->
      <div
        v-if="blueOverlay"
        class="ird-blue-overlay"
        :style="{ background: blueOverlay.background, opacity: blueOverlay.opacity }"
        aria-hidden="true"
      />
      <div
        v-if="rulerOverlay"
        class="ird-ruler-overlay"
        :style="rulerOverlay"
        aria-hidden="true"
      />
      <div class="ird-page" :class="turnClass" :key="pageKey" :style="paperTurn || undefined">
        <div v-for="item in visibleParagraphs" :key="item.idx" class="ird-para-block">
          <p
            class="ird-paragraph"
            :class="{ highlighted: marks.has(item.idx) }"
            :style="marks.has(item.idx) ? { '--ird-mark': marks.get(item.idx) } : undefined"
            @click="onParagraphClick(item.idx, item.text)"
          ><template v-for="(seg, si) in paragraphSegments(item.idx, item.text)" :key="si"><mark
              v-if="seg.hit"
              class="ird-search-mark"
              :class="{ 'is-current': seg.hitIndex === searchCursor }"
            >{{ seg.text }}</mark><template v-else>{{ seg.text }}</template></template></p>
          <!-- 段末批注角标 + 边距想法气泡（INCR-523） -->
          <div v-if="annotFor(item.idx)" class="ird-annot">
            <button
              class="ird-annot-badge"
              :class="{ 'has-thoughts': hasThoughts(item.idx) }"
              type="button"
              :title="badgeTitle(item.idx)"
              @click="toggleAnnot(item.idx)"
            >{{ badgeLabel(item.idx) }}</button>
            <button
              v-if="bubbleText(item.idx)"
              class="ird-thought-bubble"
              type="button"
              :title="bubbleText(item.idx)"
              @click="toggleAnnot(item.idx)"
            >{{ bubbleText(item.idx) }}</button>
          </div>
          <div v-if="openAnnot === item.idx" class="ird-annot-pop">
            <div v-for="ex in annotHighlights(item.idx)" :key="ex.id" class="ird-annot-item">
              <div class="ird-annot-quote">{{ ex.text }}</div>
              <div v-if="ex.note" class="ird-annot-note">{{ ex.note }}</div>
            </div>
          </div>
        </div>
        <div v-if="!visibleParagraphs.length" class="ird-empty">暂无正文</div>
      </div>
      <!-- 翻页模式：左右点击热区（受手势自定义驱动；不遮挡中段摘录点击） -->
      <template v-if="prefs.mode === 'paged'">
        <button
          v-if="prefs.gestures.tapLeft !== 'none'"
          class="ird-hotzone ird-hotzone-prev"
          :disabled="hotzoneDisabled('tapLeft')"
          aria-label="左区手势"
          title="左侧点按"
          @click="handleGesture('tapLeft')"
        ><svg class="ird-hotzone-glyph" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
        <button
          v-if="prefs.gestures.tapRight !== 'none'"
          class="ird-hotzone ird-hotzone-next"
          :disabled="hotzoneDisabled('tapRight')"
          aria-label="右区手势"
          title="右侧点按"
          @click="handleGesture('tapRight')"
        ><svg class="ird-hotzone-glyph" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
      </template>
    </div>

    <!-- 底部：进度 + 翻页（欧路①：各项按 toolbarItems 可勾选） -->
    <div class="ird-footer">
      <div
        v-if="prefs.toolbarItems.progress"
        class="ird-progress"
        role="progressbar"
        :aria-valuenow="Math.round(progress * 100)"
        aria-valuemin="0"
        aria-valuemax="100"
      >
        <div class="ird-progress-fill" :style="{ width: progress * 100 + '%' }"></div>
      </div>
      <div class="ird-footer-row">
        <button
          v-if="prefs.toolbarItems.prevNext && prefs.mode === 'paged'"
          class="ird-nav"
          :disabled="currentPage <= 0"
          @click="goPage(-1)"
        >上一页</button>
        <span v-if="prefs.toolbarItems.pageIndicator" class="ird-indicator">{{ pageIndicator }}</span>
        <button
          v-if="prefs.toolbarItems.prevNext && prefs.mode === 'paged'"
          class="ird-nav"
          :disabled="currentPage >= totalPages - 1"
          @click="goPage(1)"
        >下一页</button>
        <button
          v-if="prefs.toolbarItems.dictionary"
          ref="dictBtnRef"
          class="ird-nav ird-dict-btn"
          type="button"
          title="查词（本地谷子典）"
          @click="openDictFromToolbar"
        >查词</button>
        <button
          class="ird-nav ird-search-btn"
          type="button"
          title="书内搜索（段落命中，支持正则）"
          @click="toggleSearch"
        >搜索</button>
        <button
          class="ird-nav ird-zh-btn"
          type="button"
          data-test="zh-variant-btn"
          :title="zhVariantTitle"
          @click="cycleZhVariant"
        >{{ zhVariantLabel }}</button>
      </div>
      <input
        v-if="dictInputOpen && prefs.toolbarItems.dictionary"
        ref="dictInputRef"
        v-model="dictInputText"
        class="ird-dict-input"
        type="text"
        placeholder="输入词 / 字，查本地谷子典"
        @keyup.enter="openDictFromToolbar"
        @blur="onDictInputBlur"
      />
      <!-- 书内搜索行（P0-②）：命中数 + 上一个/下一个 + 正则开关 -->
      <div v-if="searchOpen" class="ird-search-row" data-test="search-row">
        <input
          ref="searchInputRef"
          v-model="searchQuery"
          class="ird-search-input"
          type="text"
          data-test="search-input"
          placeholder="搜索正文…"
          @keyup.enter="searchNext"
          @input="onSearchInput"
        />
        <span class="ird-search-count" data-test="search-count">{{ searchCountLabel }}</span>
        <label class="ird-search-regex" title="按正则匹配">
          <input v-model="searchRegex" type="checkbox" data-test="search-regex" @change="onSearchInput" />正则
        </label>
        <button class="ird-nav" type="button" data-test="search-prev" :disabled="!searchHits.length" @click="searchPrev">上一个</button>
        <button class="ird-nav" type="button" data-test="search-next" :disabled="!searchHits.length" @click="searchNext">下一个</button>
        <button class="ird-nav" type="button" @click="closeSearch">关闭</button>
      </div>
      <p v-if="prefs.toolbarItems.hint && prefs.mode === 'paged'" class="ird-hint">两侧点击或 ← → 翻页 · 空格下一页</p>
    </div>

    <!-- 欧路②：选中查词弹层（本地谷子典） -->
    <ReaderWordPopup
      v-if="wordPopup"
      :query="wordPopup.query"
      :x="wordPopup.x"
      :y="wordPopup.y"
      @close="closeWordPopup"
    />
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount, type CSSProperties } from 'vue'
import {
  useImmersiveReader,
  READER_THEMES,
  READER_LAYOUTS,
  READER_VERTICAL_DIRS,
  READER_GESTURE_SLOTS,
  READER_GESTURE_ACTIONS,
  READER_TEXT_LANGS,
  READER_TOOLBAR_ITEMS,
  charsPerPageFor,
  countChars,
  paginateParagraphs,
  pageForParagraph,
  pageProgress,
  estimateRemainingMinutes,
  formatRemaining,
  clampFontSize,
  clampLineHeight,
} from '../modules/reading/immersive-reader'
import {
  blueLightOverlay, rulerMask, eyeRestCopy, shouldRemindEyeRest, paperTurnStyle,
} from '../modules/reading/reader-eye-care'
import {
  turnEffectVars, turnAnimationDisabled, TURN_EFFECTS, TURN_SPEEDS,
} from '../modules/reading/reader-page-turn'
import { useReaderHardwareKeys } from '../modules/reading/use-reader-hardware-keys'
import ReaderWordPopup from './ReaderWordPopup.vue'
import type {
  ReaderMode,
  ReaderLayout,
  ReaderVerticalDir,
  ReaderGestureAction,
} from '../modules/reading/immersive-reader'
import type { ParagraphAnnotation } from '../modules/reading/annotation-layer'
import { useReaderStatus } from '../modules/reading/use-reader-status'
import { useReaderAnnotations } from '../modules/reading/use-reader-annotations'
import { useReaderDictionary } from '../modules/reading/use-reader-dictionary'
import { useReaderHandsfree } from '../modules/reading/use-reader-handsfree'
import {
  searchInBook,
  segmentParagraph,
  hitParagraphIndices,
  type SearchHit,
} from '../modules/reading/book-search'
import { convertForDisplay, type ZhVariant } from '../modules/reading/zh-convert'
import { useReaderBookmarks } from '../modules/reading/use-reader-bookmarks'

const props = withDefaults(
  defineProps<{
    paragraphs: string[]
    /** 段落下标 → 标记色（已摘录段落高亮） */
    marks?: Map<number, string>
    /** 段落批注层：段落下标 → 划线/想法聚合（INCR-523） */
    annotations?: Map<number, ParagraphAnnotation>
    /** 打开书籍时的续读段落 */
    resumeIndex?: number
    /** 续读触发令牌：每次打开书籍自增，用于强制重新定位（同一书重复打开也生效） */
    resumeToken?: number
    /** 当前书 id（位置书签按书聚合；空则不显示书签入口） */
    bookId?: string
    title?: string
  }>(),
  {
    marks: () => new Map<number, string>(),
    annotations: () => new Map<number, ParagraphAnnotation>(),
    resumeIndex: 0,
    resumeToken: 0,
    bookId: '',
    title: '阅读',
  },
)

const emit = defineEmits<{
  (e: 'paragraph-click', idx: number, text: string): void
  (e: 'text-select'): void
  (e: 'progress', paragraphIndex: number): void
  (e: 'export-annotations'): void
}>()

const { prefs, theme, setPref, reset } = useImmersiveReader()

const fullscreen = ref(false)
const currentPage = ref(0)
const scrollerRef = ref<HTMLElement | null>(null)

const status = useReaderStatus(theme)
const { themeVars, clockLabel, batteryLabel } = status

const surfaceClass = computed(() => [`mode-${prefs.value.mode}`, `layout-${prefs.value.layout}`])
const surfaceStyle = computed<CSSProperties>(() => ({
  fontSize: prefs.value.fontSize + 'px',
  lineHeight: prefs.value.lineHeight,
  writingMode:
    prefs.value.layout === 'vertical'
      ? prefs.value.verticalDir === 'rl'
        ? 'vertical-rl'
        : 'vertical-lr'
      : 'horizontal-tb',
  hyphens: prefs.value.hyphenate ? 'auto' : 'manual',
  overflowWrap: prefs.value.hyphenate ? 'anywhere' : 'normal',
}))
/** 护眼视觉层：全部由纯函数派生，默认关时不渲染任何遮罩 */
const blueOverlay = computed(() => blueLightOverlay(prefs.value.blueLight))
const rulerOverlay = computed(() => rulerMask(prefs.value.rulerStyle))
const paperTurn = computed(() => paperTurnStyle(prefs.value.paperTurn))
/** 翻页增强：效果 + 速度 → CSS 变量（默认 slide/220ms = 现状），none 档零变量 */
const turnVars = computed(() => turnEffectVars(prefs.value.turnEffect, prefs.value.turnSpeed))
const turnNoAnim = computed(() => turnAnimationDisabled(prefs.value.turnEffect))
const eyeRestNotice = ref(false)
const eyeRestCopyText = eyeRestCopy()
let eyeRestMinutesElapsed = 0
let eyeRestTimer: ReturnType<typeof setInterval> | null = null

function tickEyeRest(): void {
  if (prefs.value.eyeRestMinutes <= 0) { eyeRestMinutesElapsed = 0; return }
  eyeRestMinutesElapsed += 0.5 // 每 30 秒一次
  if (shouldRemindEyeRest(eyeRestMinutesElapsed, prefs.value.eyeRestMinutes)) {
    eyeRestNotice.value = true
    eyeRestMinutesElapsed = 0
  }
}

const verticalDirEntries = computed(() =>
  (Object.keys(READER_VERTICAL_DIRS) as ReaderVerticalDir[]).map((id) => ({
    id,
    label: READER_VERTICAL_DIRS[id].label,
    hint: READER_VERTICAL_DIRS[id].hint,
  })),
)

// 翻页方向（驱动仿真翻页动画）
const turnDir = ref<'next' | 'prev'>('next')

const charsPerPage = computed(() => charsPerPageFor(prefs.value.fontSize))
const pages = computed(() => paginateParagraphs(props.paragraphs, charsPerPage.value))
const totalPages = computed(() => pages.value.length)

// ---- 抽出簇接线：段落批注 / 查词弹层 / 免手持（注入式，零隐式依赖） ----
const annotationsComposable = useReaderAnnotations(() => props.annotations)
const {
  hasAnnotations, openAnnot, annotFor, hasThoughts,
  badgeLabel, badgeTitle, bubbleText, annotHighlights, toggleAnnot,
} = annotationsComposable

const dictionary = useReaderDictionary({
  prefs,
  setPref,
  onTextSelect: () => emit('text-select'),
  onParagraphClick: (idx, text) => emit('paragraph-click', idx, text),
})
const {
  wordPopup, dictInputOpen, dictInputText, dictBtnRef, dictInputRef,
  setToolbarItem, onSurfaceMouseUp,
  closeWordPopup, openDictFromToolbar, onDictInputBlur, onDocMouseDown,
  onParagraphClick,
} = dictionary

// handsfree 的 goPage 在下方定义 —— 用闭包函数延迟求值，避免 TDZ
const handsfree = useReaderHandsfree({
  prefs,
  setPref,
  scrollerRef,
  currentPage,
  totalPages,
  fullscreen,
  goPage: (delta, fromAuto) => goPage(delta, fromAuto),
})
const {
  autoScrollPlaying, gestureOpen, autoFlipPlaying,
  toggleAutoScroll, toggleAutoFlip, stopAutoFlip,
  bumpAutoScroll, bumpAutoFlip,
  handleGesture, setGesture, hotzoneDisabled,
  onWheel, onTouchStart, onTouchEnd,
} = handsfree

// 硬件键翻页（默认关；goPage 用闭包延迟求值避免 TDZ）
const hardwareKeys = useReaderHardwareKeys({
  enabled: computed(() => prefs.value.hardwareKeysOn),
  keys: computed(() => prefs.value.hardwareKeys),
  mode: computed(() => prefs.value.mode),
  goPage: (delta) => goPage(delta),
})
const hardwareKeysActive = hardwareKeys.active

// ---- 书内搜索（P0-②：注入式，命中跳页 + 段落高亮，纯函数无 IO） ----
const searchOpen = ref(false)
const searchQuery = ref('')
const searchRegex = ref(false)
const searchInputRef = ref<HTMLInputElement | null>(null)
const searchCursor = ref(0)
const searchHits = computed<SearchHit[]>(() =>
  searchInBook(props.paragraphs, searchQuery.value, { regex: searchRegex.value }),
)
const searchHitParas = computed(() => hitParagraphIndices(searchHits.value))
const searchCountLabel = computed(() => {
  if (!searchQuery.value.trim()) return '输入关键词'
  if (!searchHits.value.length) return '无命中'
  return `${Math.min(searchCursor.value + 1, searchHits.value.length)} / ${searchHits.value.length}`
})

// ---- 位置书签（注入式：bookId 由宿主传入；记住读到第几段，一键回跳） ----
const bookmarks = useReaderBookmarks({
  getBookId: () => props.bookId,
  getParagraphText: (index) => props.paragraphs[index] ?? '',
})
const bookmarkOpen = ref(false)
/** 当前段落下标：滚动模式由 onScroll 更新，翻页模式取当前页首段 */
const currentParaIndex = ref(0)
const currentBookmarked = computed(() => bookmarks.isMarked(currentParaIndex.value))
const bookmarkHint = computed(() =>
  currentBookmarked.value ? '取消此段书签' : '在此段加书签（记住位置）',
)

function toggleBookmarkPanel(): void {
  bookmarkOpen.value = !bookmarkOpen.value
}

function addBookmarkHere(): void {
  const idx = currentParaIndex.value
  if (currentBookmarked.value) {
    const existing = bookmarks.bookmarks.value.find((b) => b.paragraphIndex === idx)
    if (existing) bookmarks.remove(existing.id)
  } else {
    bookmarks.addAt(idx)
  }
}

/** 回跳到书签所在段落，复用搜索命中/续读的定位机制 */
function jumpToBookmark(paragraphIndex: number): void {
  if (prefs.value.mode === 'paged') {
    currentPage.value = pageForParagraph(pages.value, paragraphIndex)
    scrollSurfaceTop()
  } else {
    nextTick(() => scrollToParagraph(paragraphIndex))
  }
  currentParaIndex.value = paragraphIndex
  bookmarkOpen.value = false
}

function removeBookmarkById(id: string): void {
  bookmarks.remove(id)
}

/** 段落显示文本：简繁转换只作用于显示层，原文与命中 index 不变（字数守门保证对齐） */
function displayPara(text: string): string {
  return convertForDisplay(text, prefs.value.zhVariant)
}

/** 简繁按钮：auto → 繁 → 简 → auto 循环，写入 prefs 持久化 */
const zhVariantLabel = computed(() =>
  prefs.value.zhVariant === 'traditional' ? '简' : prefs.value.zhVariant === 'simplified' ? '原' : '繁',
)
const zhVariantTitle = computed(() => ({
  auto: '当前：原文显示。点按切繁体',
  traditional: '当前：繁体显示。点按切简体',
  simplified: '当前：简体显示。点按回原文',
}[prefs.value.zhVariant]))
function cycleZhVariant(): void {
  const next: ZhVariant = { auto: 'traditional', traditional: 'simplified', simplified: 'auto' }[prefs.value.zhVariant] as ZhVariant
  setPref('zhVariant', next)
}

/** 段落文本 → 高亮分段（带全局命中序号，用于 is-current）；无搜索时单段普通文本 */
function paragraphSegments(idx: number, text: string): Array<{ text: string; hit: boolean; hitIndex: number }> {
  const shown = displayPara(text)
  if (!searchHits.value.length || !searchHitParas.value.has(idx)) {
    return [{ text: shown, hit: false, hitIndex: -1 }]
  }
  // 搜索命中基于原文 index；转换守门保证字数一致，segmentParagraph 用显示文本切分区间仍对齐
  const segs = segmentParagraph(shown, searchHits.value, idx)
  // 段内 hit 段按出现顺序对应到全局命中序号
  const globalIdx = searchHits.value
    .map((h, i) => ({ h, i }))
    .filter(x => x.h.paraIndex === idx)
    .map(x => x.i)
  let k = 0
  return segs.map(seg => {
    if (!seg.hit) return { ...seg, hitIndex: -1 }
    return { ...seg, hitIndex: globalIdx[k++] ?? -1 }
  })
}

function onSearchInput(): void {
  searchCursor.value = 0
  revealSearchHit()
}

function toggleSearch(): void {
  searchOpen.value = !searchOpen.value
  if (searchOpen.value) nextTick(() => searchInputRef.value?.focus())
  else {
    searchQuery.value = ''
    searchCursor.value = 0
  }
}

function closeSearch(): void {
  searchOpen.value = false
  searchQuery.value = ''
  searchCursor.value = 0
}

/** 把当前命中段落滚到可视区：翻页模式跳到对应页，滚动模式直接定位段落 */
function revealSearchHit(): void {
  const hit = searchHits.value[searchCursor.value]
  if (!hit) return
  if (prefs.value.mode === 'paged') {
    currentPage.value = pageForParagraph(pages.value, hit.paraIndex)
    scrollSurfaceTop()
  } else {
    nextTick(() => scrollToParagraph(hit.paraIndex))
  }
}

function searchNext(): void {
  if (!searchHits.value.length) return
  searchCursor.value = (searchCursor.value + 1) % searchHits.value.length
  revealSearchHit()
}

function searchPrev(): void {
  if (!searchHits.value.length) return
  searchCursor.value = (searchCursor.value - 1 + searchHits.value.length) % searchHits.value.length
  revealSearchHit()
}

const progress = computed(() => pageProgress(currentPage.value, totalPages.value))
const pageInfo = computed(() => pages.value[currentPage.value] ?? null)

const visibleParagraphs = computed<{ text: string; idx: number }[]>(() => {
  if (prefs.value.mode === 'scroll') {
    return props.paragraphs.map((text, idx) => ({ text, idx }))
  }
  const p = pageInfo.value
  if (!p) return []
  const out: { text: string; idx: number }[] = []
  for (let i = p.paraStart; i < p.paraEnd; i++) out.push({ text: props.paragraphs[i], idx: i })
  return out
})

const totalChars = computed(() => props.paragraphs.reduce((sum, t) => sum + countChars(t), 0))
const charsBefore = computed(() => {
  const p = pageInfo.value
  if (!p) return 0
  let sum = 0
  for (let i = 0; i < p.paraStart; i++) sum += countChars(props.paragraphs[i])
  return sum
})
const remainingMinutes = computed(() =>
  estimateRemainingMinutes(totalChars.value - charsBefore.value, prefs.value.charsPerMinute),
)
const remainingLabel = computed(() => formatRemaining(remainingMinutes.value))
const pageIndicator = computed(() =>
  prefs.value.mode === 'paged'
    ? `${Math.min(currentPage.value + 1, Math.max(totalPages.value, 1))} / ${Math.max(totalPages.value, 1)}`
    : `${Math.round(progress.value * 100)}%`,
)

// 翻页容器 key：翻页模式按「页 + 字号」重建以重放动画；滚动模式保持稳定 key（避免重建丢滚动位置）
const pageKey = computed(() =>
  prefs.value.mode === 'paged'
    ? `paged:${currentPage.value}:${prefs.value.fontSize}`
    : 'scroll',
)
const turnClass = computed(() =>
  prefs.value.mode === 'paged' ? `ird-turn-${turnDir.value}` : '',
)

// 字号变化导致总页数收缩时，夹取当前页，避免落到空白页
watch(totalPages, (n) => {
  if (currentPage.value > n - 1) currentPage.value = Math.max(0, n - 1)
})

function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable
}

function onKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    if (wordPopup.value) {
      closeWordPopup()
      return
    }
    if (fullscreen.value) {
      fullscreen.value = false
      return
    }
  }
  if (isEditableTarget(e.target)) return
  if (e.key === '=' || e.key === '+') {
    e.preventDefault()
    bumpFont(1)
    return
  }
  if (e.key === '-' || e.key === '_') {
    e.preventDefault()
    bumpFont(-1)
    return
  }
  if (e.key === ']') {
    e.preventDefault()
    bumpLine(0.1)
    return
  }
  if (e.key === '[') {
    e.preventDefault()
    bumpLine(-0.1)
    return
  }
  // 翻页键仅在翻页模式接管；滚动模式放行默认滚动
  if (prefs.value.mode !== 'paged') return
  if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
    e.preventDefault()
    goPage(-1)
  } else if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
    e.preventDefault()
    goPage(1)
  }
}

function scrollSurfaceTop(): void {
  const scroller = scrollerRef.value
  if (!scroller) return
  if (prefs.value.layout === 'vertical') scroller.scrollLeft = 0
  else scroller.scrollTop = 0
}

function scrollToParagraph(idx: number): void {
  const scroller = scrollerRef.value
  if (!scroller) return
  const ps = scroller.querySelectorAll('p')
  const target = ps[idx] as HTMLElement | undefined
  if (!target) return
  if (prefs.value.layout === 'vertical') scroller.scrollLeft = target.offsetLeft
  else scroller.scrollTop = target.offsetTop
}

function goPage(delta: number, fromAuto = false): void {
  if (!fromAuto && autoFlipPlaying.value) stopAutoFlip()
  const next = currentPage.value + delta
  if (next < 0 || next >= totalPages.value) return
  turnDir.value = delta >= 0 ? 'next' : 'prev'
  currentPage.value = next
  openAnnot.value = null
  scrollSurfaceTop()
  currentParaIndex.value = pageInfo.value?.paraStart ?? 0
  emit('progress', currentParaIndex.value)
}

function setMode(mode: ReaderMode): void {
  if (mode === prefs.value.mode) return
  stopAutoFlip()
  const anchor = pageInfo.value?.paraStart ?? 0
  turnDir.value = 'next'
  setPref('mode', mode)
  nextTick(() => {
    if (mode === 'paged') {
      currentPage.value = pageForParagraph(pages.value, anchor)
      scrollSurfaceTop()
    } else {
      scrollToParagraph(anchor)
    }
  })
}

function bumpFont(delta: number): void {
  setPref('fontSize', clampFontSize(prefs.value.fontSize + delta))
}

function bumpLine(delta: number): void {
  setPref('lineHeight', clampLineHeight(prefs.value.lineHeight + delta))
}

function onScroll(): void {
  if (wordPopup.value) closeWordPopup()
  if (prefs.value.mode !== 'scroll' || !scrollerRef.value) return
  const scroller = scrollerRef.value
  const ps = scroller.querySelectorAll('p')
  const isVertical = prefs.value.layout === 'vertical'
  let idx = 0
  for (let i = 0; i < ps.length; i++) {
    const off = isVertical
      ? (ps[i] as HTMLElement).offsetLeft - scroller.scrollLeft
      : (ps[i] as HTMLElement).offsetTop - scroller.scrollTop
    if (off <= 4) idx = i
    else break
  }
  currentPage.value = pageForParagraph(pages.value, idx)
  currentParaIndex.value = idx
  emit('progress', idx)
}

// ---- 排版方向（横板 / 竖板） ----

function setLayout(layout: ReaderLayout): void {
  if (layout === prefs.value.layout) return
  setPref('layout', layout)
}

function doReset(): void {
  handsfree.dispose()
  reset()
}

function applyResume(): void {
  const idx = props.resumeIndex
  if (!idx || idx <= 0) return
  currentParaIndex.value = idx
  if (prefs.value.mode === 'paged') {
    currentPage.value = pageForParagraph(pages.value, idx)
    scrollSurfaceTop()
  } else {
    scrollToParagraph(idx)
  }
}

// 正文更换 → 回到首页并尝试续读定位
watch(
  () => props.paragraphs,
  () => {
    currentPage.value = 0
    nextTick(applyResume)
  },
)
watch(() => props.resumeIndex, () => nextTick(applyResume))
watch(() => props.resumeToken, () => nextTick(applyResume))
onMounted(() => {
  applyResume()
  status.startClock()
  status.loadBattery()
  eyeRestTimer = setInterval(tickEyeRest, 30_000)
  window.addEventListener('mousedown', onDocMouseDown)
})
onBeforeUnmount(() => {
  status.stopClock()
  handsfree.dispose()
  if (eyeRestTimer) { clearInterval(eyeRestTimer); eyeRestTimer = null }
  window.removeEventListener('mousedown', onDocMouseDown)
})
</script>

<style scoped>
.ird-panel {
  display: flex;
  flex-direction: column;
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--ird-bg, #f7f4ec);
  color: var(--ird-text, #2f2a24);
  overflow: hidden;
  transition: background var(--hf-motion-lg), color var(--hf-motion-lg);
}

.ird-panel.is-fullscreen {
  position: fixed;
  inset: 0;
  z-index: calc(var(--hf-z-panel) - 10);
  border-radius: 0;
  border: none;
}

/* ---- 顶部控制条 ---- */
.ird-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-bottom: 1px solid color-mix(in srgb, var(--ird-text, #2f2a24) 10%, transparent);
  flex-wrap: nowrap;
}

.ird-bar-title {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  min-width: 0;
  flex: 1 1 auto;
}

.ird-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: var(--ird-text, #2f2a24);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
  flex: 0 1 auto;
}

.ird-clock {
  font-size: var(--hf-f-xs);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.5px;
  color: var(--ird-muted, #8a8375);
  white-space: nowrap;
}

.ird-remain {
  font-size: var(--hf-f-xs);
  color: var(--ird-muted, #8a8375);
  white-space: nowrap;
}

.ird-bar-tools {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex: 0 0 auto;
}

.ird-battery {
  font-size: var(--hf-f-xs);
  font-variant-numeric: tabular-nums;
  color: var(--ird-muted, #8a8375);
  white-space: nowrap;
}

.ird-modes {
  display: flex;
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-xxs);
  background: color-mix(in srgb, var(--ird-text, #2f2a24) 8%, transparent);
}

.ird-mode {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: none;
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: var(--ird-muted, #8a8375);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.ird-mode.active {
  background: var(--ird-bg, #f7f4ec);
  color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
}

.ird-icon-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 1px solid color-mix(in srgb, var(--ird-text, #2f2a24) 16%, transparent);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--ird-text, #2f2a24);
  font-size: var(--hf-icon-micro);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.ird-icon-btn:hover {
  border-color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
  color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
}

.ird-export-btn {
  border-color: color-mix(in srgb, var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb))) 40%, transparent);
  color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
}

/* ---- 设置行 ---- */
.ird-settings {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-bottom: 1px solid color-mix(in srgb, var(--ird-text, #2f2a24) 8%, transparent);
  flex-wrap: wrap;
}

.ird-themes {
  display: flex;
  gap: var(--hf-s-sm);
}

.ird-theme-swatch {
  width: 24px;
  height: 24px;
  padding: 0;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform var(--hf-motion-sm);
}

.ird-theme-swatch:hover {
  transform: scale(1.1);
}

.ird-theme-swatch.active {
  box-shadow: 0 0 0 2px var(--ird-accent, #c46a5a);
}

.ird-theme-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.ird-steppers {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.ird-stepper {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
}

.ird-step {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: 1px solid color-mix(in srgb, var(--ird-text, #2f2a24) 16%, transparent);
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: var(--ird-text, #2f2a24);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.ird-step:hover {
  border-color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
  color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
}

.ird-step-on {
  border-color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
  color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
  background: color-mix(in srgb, var(--ird-accent, #c46a5a) 12%, transparent);
}

.ird-step-val {
  font-size: var(--hf-f-xs);
  color: var(--ird-muted, #8a8375);
  min-width: 34px;
  text-align: center;
}

.ird-reset {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: none;
  background: transparent;
  color: var(--ird-muted, #8a8375);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}

.ird-reset:hover {
  color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
}

/* ---- 阅读面 ---- */
.ird-surface {
  position: relative;
  padding: var(--hf-s-xl) var(--hf-s-xl);
  max-height: 62vh;
  overflow-y: auto;
  user-select: text;
  color: var(--ird-text, #2f2a24);
}

.ird-surface.mode-paged {
  overflow: hidden;
  perspective: 1400px;
}

/* 护眼遮罩：不拦截指针，纯视觉层 */
.ird-blue-overlay,
.ird-ruler-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 2;
}
.ird-ruler-overlay { z-index: 3; }

.ird-turn-config {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xxs, 6px);
  flex-wrap: wrap;
  margin-top: var(--hf-s-xxs, 6px);
}

.ird-eye-config {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xxs, 6px);
  flex-wrap: wrap;
  margin-top: 6px;
}

.ird-eye-rest {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0 0 var(--hf-s-xs, 10px);
  padding: 8px 12px;
  border: 1px solid color-mix(in srgb, var(--ird-accent) 30%, transparent);
  border-radius: 10px;
  font-size: 12px;
  color: var(--ird-text);
  background: color-mix(in srgb, var(--ird-accent) 8%, transparent);
}

/* 竖排：滚动模式改为横向滚动；翻页模式栏高撑满、超出裁切为「一页之宽」 */
.ird-surface.layout-vertical.mode-scroll {
  overflow-x: auto;
  overflow-y: hidden;
}
.ird-surface.layout-vertical.mode-paged .ird-page {
  height: 100%;
}

/* ---- 排版方向切换 ---- */
.ird-layouts {
  display: flex;
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-xxs);
  background: color-mix(in srgb, var(--ird-text, #2f2a24) 8%, transparent);
  flex-wrap: wrap;
}
.ird-mode.ird-sub {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
}

/* ---- 手势自定义面板 ---- */
.ird-gesture-pop {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-bottom: 1px solid color-mix(in srgb, var(--ird-text, #2f2a24) 8%, transparent);
  background: color-mix(in srgb, var(--ird-text, #2f2a24) 4%, transparent);
}
.ird-gesture-pop-title {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--ird-text, #2f2a24);
}
.ird-gesture-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
}
.ird-gesture-label {
  font-size: var(--hf-f-xs);
  color: var(--ird-muted, #8a8375);
}
.ird-gesture-select {
  font-family: inherit;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  border: 1px solid color-mix(in srgb, var(--ird-text, #2f2a24) 16%, transparent);
  background: transparent;
  color: var(--ird-text, #2f2a24);
  cursor: pointer;
}

/* ---- 位置书签面板 ---- */
.ird-bookmark-pop {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-bottom: 1px solid color-mix(in srgb, var(--ird-text, #2f2a24) 8%, transparent);
  background: color-mix(in srgb, var(--ird-accent, #c46a5a) 5%, transparent);
  max-height: 40vh;
  overflow-y: auto;
}
.ird-bookmark-pop-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: var(--ird-text, #2f2a24);
}
.ird-bm-add {
  font-family: inherit;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  border: 1px solid var(--ird-accent, #c46a5a);
  background: transparent;
  color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
  cursor: pointer;
}
.ird-bm-add:hover {
  background: color-mix(in srgb, var(--ird-accent, #c46a5a) 12%, transparent);
}
.ird-bm-empty {
  font-size: var(--hf-f-xs);
  color: var(--ird-muted, #8a8375);
  line-height: 1.6;
}
.ird-bm-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}
.ird-bm-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
}
.ird-bm-jump {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  min-width: 0;
  font-family: inherit;
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border: 1px solid color-mix(in srgb, var(--ird-text, #2f2a24) 12%, transparent);
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: var(--ird-text, #2f2a24);
  cursor: pointer;
  text-align: left;
}
.ird-bm-jump:hover {
  border-color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
}
.ird-bm-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ird-bm-pos {
  flex: none;
  color: var(--ird-muted, #8a8375);
}
.ird-bm-del {
  flex: none;
  font-family: inherit;
  font-size: var(--hf-f-md);
  line-height: 1;
  width: 1.6rem;
  height: 1.6rem;
  border: none;
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: var(--ird-muted, #8a8375);
  cursor: pointer;
}
.ird-bm-del:hover {
  color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
  background: color-mix(in srgb, var(--ird-accent, #c46a5a) 12%, transparent);
}

.ird-surface:focus {
  outline: none;
}

.ird-surface:focus-visible {
  outline: 2px solid var(--ird-accent, #c46a5a);
  outline-offset: -2px;
}

/* ---- 仿真翻页动画（方向感知 slide + 轻微翻卷） ---- */
.ird-page {
  /* 默认沿用现状动效；设置区通过 --ird-turn-duration 覆盖 */
  animation-duration: var(--ird-turn-duration, calc(var(--hf-motion-xl) + 20ms));
  animation-timing-function: cubic-bezier(0.22, 0.61, 0.36, 1);
  animation-fill-mode: both;
}

.ird-page.ird-turn-next {
  animation-name: ird-turn-next;
}

.ird-page.ird-turn-prev {
  animation-name: ird-turn-prev;
}

/* 淡入档：位移归零，只保留透明度 */
.ird-surface.ird-effect-fade .ird-page.ird-turn-next,
.ird-surface.ird-effect-fade .ird-page.ird-turn-prev {
  animation-name: ird-fade-in;
}

/* 仿真档：加大纵深与位移，配合纸页阴影更像翻书 */
.ird-surface.ird-effect-curl .ird-page.ird-turn-next {
  animation-name: ird-curl-next;
}
.ird-surface.ird-effect-curl .ird-page.ird-turn-prev {
  animation-name: ird-curl-prev;
}

/* 无动画档：直接关掉，等价于 prefers-reduced-motion */
.ird-turn-noanim .ird-page {
  animation: none;
}

@keyframes ird-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes ird-curl-next {
  from { opacity: 0; transform: perspective(900px) translateX(42px) rotateY(-14deg); }
  to { opacity: 1; transform: perspective(900px) translateX(0) rotateY(0); }
}

@keyframes ird-curl-prev {
  from { opacity: 0; transform: perspective(900px) translateX(-42px) rotateY(14deg); }
  to { opacity: 1; transform: perspective(900px) translateX(0) rotateY(0); }
}

@keyframes ird-turn-next {
  from {
    opacity: 0;
    transform: translateX(18px) rotateY(-4deg);
  }
  to {
    opacity: 1;
    transform: translateX(0) rotateY(0);
  }
}

@keyframes ird-turn-prev {
  from {
    opacity: 0;
    transform: translateX(-18px) rotateY(4deg);
  }
  to {
    opacity: 1;
    transform: translateX(0) rotateY(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ird-page {
    animation: none;
  }
}

/* ---- 左右点击热区（翻页模式） ---- */
.ird-hotzone {
  position: absolute;
  top: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 11%;
  min-width: 34px;
  max-width: 64px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--ird-muted, #8a8375);
  cursor: pointer;
  opacity: 0;
  transition: opacity var(--hf-motion-md), background var(--hf-motion-md), color var(--hf-motion-md);
}

.ird-hotzone-prev {
  left: 0;
}

.ird-hotzone-next {
  right: 0;
}

.ird-hotzone:hover:not(:disabled) {
  opacity: 1;
  color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
  background: linear-gradient(
    to right,
    color-mix(in srgb, var(--ird-accent, #c46a5a) 12%, transparent),
    transparent
  );
}

.ird-hotzone-next:hover:not(:disabled) {
  background: linear-gradient(
    to left,
    color-mix(in srgb, var(--ird-accent, #c46a5a) 12%, transparent),
    transparent
  );
}

.ird-hotzone:disabled {
  cursor: default;
}

.ird-hotzone-glyph {
  pointer-events: none;
}

.ird-panel.is-fullscreen .ird-surface {
  flex: 1;
  max-height: none;
}

.ird-paragraph {
  margin: 0 0 1.1em 0;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  cursor: pointer;
  transition: background var(--hf-motion-md);
}

.ird-paragraph:hover {
  background: color-mix(in srgb, var(--ird-accent, #c46a5a) 8%, transparent);
}

.ird-paragraph.highlighted {
  background: color-mix(in srgb, var(--ird-mark, #c46a5a) 18%, transparent);
  border-left: 3px solid var(--ird-mark, #c46a5a);
  padding-left: var(--hf-s-xs);
}

/* ---- 段落批注（划线 / 想法，INCR-523） ---- */
.ird-para-block {
  position: relative;
}

.ird-annot {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin: -0.6em 0 1.1em;
  padding-left: var(--hf-s-sm);
  flex-wrap: wrap;
}

.ird-annot-badge {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px dashed color-mix(in srgb, var(--ird-text, #2f2a24) 28%, transparent);
  background: transparent;
  color: var(--ird-muted, #8a8375);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.ird-annot-badge:hover,
.ird-annot-badge.has-thoughts {
  border-style: solid;
  border-color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
  color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
}

/* 边距想法气泡：贴合右侧页边距的第一条想法预览 */
.ird-thought-bubble {
  max-width: 62%;
  padding: var(--hf-s-xxs) var(--hf-s-md);
  border-radius: var(--hf-r-md) var(--hf-r-md) var(--hf-r-md) var(--hf-r-hair);
  border: 1px solid color-mix(in srgb, var(--ird-accent, #c46a5a) 24%, transparent);
  background: color-mix(in srgb, var(--ird-accent, #c46a5a) 10%, transparent);
  color: var(--ird-text, #2f2a24);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  transition: background var(--hf-motion-md);
}

.ird-thought-bubble:hover {
  background: color-mix(in srgb, var(--ird-accent, #c46a5a) 18%, transparent);
}

.ird-annot-pop {
  margin: 0 0 1.2em var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border-left: 2px solid var(--ird-accent, #c46a5a);
  background: color-mix(in srgb, var(--ird-accent, #c46a5a) 6%, transparent);
}

.ird-annot-item + .ird-annot-item {
  margin-top: var(--hf-s-sm);
  padding-top: var(--hf-s-sm);
  border-top: 1px dashed color-mix(in srgb, var(--ird-text, #2f2a24) 14%, transparent);
}

.ird-annot-quote {
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  opacity: 0.82;
}

.ird-annot-note {
  margin-top: var(--hf-s-xxs);
  font-size: var(--hf-f-xs);
  color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
}

.ird-empty {
  padding: var(--hf-s-4xl) 0;
  text-align: center;
  font-size: var(--hf-f-sm);
  color: var(--ird-muted, #8a8375);
}

/* ---- 底部 ---- */
.ird-footer {
  padding: var(--hf-s-sm) var(--hf-s-md) var(--hf-s-md);
  border-top: 1px solid color-mix(in srgb, var(--ird-text, #2f2a24) 10%, transparent);
}

.ird-progress {
  height: 3px;
  border-radius: var(--hf-r-hair);
  background: color-mix(in srgb, var(--ird-text, #2f2a24) 12%, transparent);
  overflow: hidden;
}

.ird-progress-fill {
  height: 100%;
  background: var(--ird-accent, #c46a5a);
  transition: width var(--hf-motion-lg);
}

.ird-footer-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-lg);
  margin-top: var(--hf-s-sm);
}

.ird-nav {
  padding: var(--hf-s-xs) var(--hf-s-lg);
  border: 1px solid color-mix(in srgb, var(--ird-text, #2f2a24) 16%, transparent);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--ird-text, #2f2a24);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.ird-nav:hover:not(:disabled) {
  border-color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
  color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
}

.ird-nav:disabled {
  opacity: 0.32;
  cursor: not-allowed;
}

.ird-indicator {
  font-size: var(--hf-f-xs);
  color: var(--ird-muted, #8a8375);
  min-width: 62px;
  text-align: center;
}

.ird-hint {
  margin: var(--hf-s-sm) 0 0;
  text-align: center;
  font-size: var(--hf-f-micro);
  letter-spacing: 0.3px;
  color: color-mix(in srgb, var(--ird-muted, #8a8375) 78%, transparent);
}

/* ---- 欧路① 工具条显示配置（设置面板内） ---- */
.ird-toolbar-config {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  padding-left: var(--hf-s-xs);
}

.ird-config-label {
  font-size: var(--hf-f-xs);
  color: var(--ird-muted, #8a8375);
}

.ird-config-item {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--ird-text, #2f2a24);
  cursor: pointer;
}

.ird-config-check {
  accent-color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
  cursor: pointer;
}

/* ---- 欧路① 底部查词按钮 + 手动输入 ---- */
.ird-dict-btn {
  border-color: color-mix(in srgb, var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb))) 40%, transparent);
  color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
}

.ird-dict-input {
  margin-top: var(--hf-s-sm);
  width: 100%;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid color-mix(in srgb, var(--ird-text, #2f2a24) 16%, transparent);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--ird-text, #2f2a24);
  font-size: var(--hf-f-xs);
  font-family: inherit;
}

.ird-dict-input::placeholder {
  color: var(--ird-muted, #8a8375);
}

.ird-dict-input:focus {
  outline: none;
  border-color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
}

/* ---- P0-② 书内搜索行 + 命中高亮 ---- */
.ird-search-btn {
  border-color: color-mix(in srgb, var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb))) 40%, transparent);
  color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
}

.ird-zh-btn {
  min-width: 2em;
  border-color: color-mix(in srgb, var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb))) 28%, transparent);
}

.ird-search-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
  padding-top: var(--hf-s-sm);
  border-top: 1px solid color-mix(in srgb, var(--ird-text, #2f2a24) 10%, transparent);
}

.ird-search-input {
  flex: 1 1 140px;
  min-width: 0;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid color-mix(in srgb, var(--ird-text, #2f2a24) 16%, transparent);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--ird-text, #2f2a24);
  font-size: var(--hf-f-xs);
  font-family: inherit;
}

.ird-search-input:focus {
  outline: none;
  border-color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
}

.ird-search-count {
  font-size: var(--hf-f-xs);
  font-variant-numeric: tabular-nums;
  color: var(--ird-muted, #8a8375);
  white-space: nowrap;
}

.ird-search-regex {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: var(--hf-f-xs);
  color: var(--ird-text, #2f2a24);
  cursor: pointer;
}

.ird-search-regex input {
  accent-color: var(--ird-accent, rgb(var(--hf-ink-warm-196-106-90-rgb)));
}

.ird-search-mark {
  background: color-mix(in srgb, var(--ird-accent, #c46a5a) 30%, transparent);
  color: inherit;
  border-radius: 2px;
  padding: 0 1px;
}

.ird-search-mark.is-current {
  background: var(--ird-accent, #c46a5a);
  color: var(--ird-bg, #f7f4ec);
}

@media (max-width: 639px) {
  .ird-surface {
    padding: var(--hf-s-lg) var(--hf-s-md);
    max-height: 56vh;
  }
  .ird-settings {
    gap: var(--hf-s-sm);
  }
  .ird-step-val {
    min-width: 30px;
  }
  .ird-hotzone {
    width: 15%;
  }
}

@media (max-width: 420px) {
  .ird-remain {
    display: none;
  }
  .ird-hint {
    display: none;
  }
}
</style>
