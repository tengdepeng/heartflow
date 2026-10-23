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

    <!-- 阅读面 -->
    <div
      ref="scrollerRef"
      class="ird-surface"
      :class="surfaceClass"
      :style="surfaceStyle"
      :lang="prefs.textLang"
      tabindex="0"
      @mouseup="onSurfaceMouseUp"
      @scroll="onScroll"
      @wheel.passive="onWheel"
      @touchstart.passive="onTouchStart"
      @touchend.passive="onTouchEnd"
    >
      <!-- 翻页动画容器：翻页模式下按页重建以触发方向动画 -->
      <div class="ird-page" :class="turnClass" :key="pageKey">
        <div v-for="item in visibleParagraphs" :key="item.idx" class="ird-para-block">
          <p
            class="ird-paragraph"
            :class="{ highlighted: marks.has(item.idx) }"
            :style="marks.has(item.idx) ? { '--ird-mark': marks.get(item.idx) } : undefined"
            @click="onParagraphClick(item.idx, item.text)"
          >{{ item.text }}</p>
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
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount, type CSSProperties } from 'vue'
import {
  useImmersiveReader,
  READER_THEMES,
  READER_LAYOUTS,
  READER_VERTICAL_DIRS,
  READER_GESTURE_SLOTS,
  READER_GESTURE_ACTIONS,
  clampAutoScrollSpeed,
  clampAutoFlipInterval,
  READER_TEXT_LANGS,
  READER_TOOLBAR_ITEMS,
  type ReaderToolbarItemId,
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
import ReaderWordPopup from './ReaderWordPopup.vue'
import type {
  ReaderMode,
  ReaderLayout,
  ReaderVerticalDir,
  ReaderGestureSlot,
  ReaderGestureAction,
} from '../modules/reading/immersive-reader'
import type { ParagraphAnnotation } from '../modules/reading/annotation-layer'
import type { Excerpt } from '../modules/reading/reading-content'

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
    title?: string
  }>(),
  {
    marks: () => new Map<number, string>(),
    annotations: () => new Map<number, ParagraphAnnotation>(),
    resumeIndex: 0,
    resumeToken: 0,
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

// ---- 欧路① 工具条可勾选项 + 欧路② 选中查词弹层 ----
const wordPopup = ref<{ query: string; x: number; y: number } | null>(null)
const dictInputOpen = ref(false)
const dictInputText = ref('')
const dictBtnRef = ref<HTMLButtonElement | null>(null)
const dictInputRef = ref<HTMLInputElement | null>(null)

// ---- 排版方向 · 自动滚动 · 手势自定义（静读天下式） ----
const autoScrollPlaying = ref(false)
const gestureOpen = ref(false)
const autoScrollRaf = ref<number | undefined>(undefined)
const autoScrollLast = ref(0)
const touchStartX = ref(0)
const touchStartY = ref(0)

// ---- 自动翻页（番茄式：paged 模式 hands-free 定时翻页） ----
const autoFlipPlaying = ref(false)
const autoFlipTimer = ref<number | undefined>(undefined)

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
const verticalDirEntries = computed(() =>
  (Object.keys(READER_VERTICAL_DIRS) as ReaderVerticalDir[]).map((id) => ({
    id,
    label: READER_VERTICAL_DIRS[id].label,
    hint: READER_VERTICAL_DIRS[id].hint,
  })),
)

// 翻页方向（驱动仿真翻页动画）
const turnDir = ref<'next' | 'prev'>('next')

// 展开的段落批注（段落下标；null 表示未展开）
const openAnnot = ref<number | null>(null)

// ---- 常驻时间 / 电量（沉浸态状态栏，电量 API 缺失则静默降级） ----
interface BatteryLike {
  level: number
  charging: boolean
  addEventListener?: (type: string, listener: () => void) => void
}
interface NavigatorWithBattery extends Navigator {
  getBattery?: () => Promise<BatteryLike>
}

const nowTick = ref(Date.now())
let clockTimer: number | undefined
const batteryLevel = ref<number | null>(null)
const batteryCharging = ref(false)

const themeVars = computed(() => ({
  '--ird-bg': theme.value.bg,
  '--ird-text': theme.value.text,
  '--ird-muted': theme.value.muted,
  '--ird-accent': theme.value.accent,
}))

const charsPerPage = computed(() => charsPerPageFor(prefs.value.fontSize))
const pages = computed(() => paginateParagraphs(props.paragraphs, charsPerPage.value))
const totalPages = computed(() => pages.value.length)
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

// ---- 段落批注（划线 / 想法聚合，INCR-523）----
const annotations = computed(() => props.annotations ?? new Map<number, ParagraphAnnotation>())
const hasAnnotations = computed(() => annotations.value.size > 0)

function annotFor(idx: number): ParagraphAnnotation | undefined {
  return annotations.value.get(idx)
}
function hasThoughts(idx: number): boolean {
  return (annotFor(idx)?.thoughts.length ?? 0) > 0
}
function badgeLabel(idx: number): string {
  const ann = annotFor(idx)
  if (!ann) return ''
  const parts: string[] = []
  if (ann.highlights.length) parts.push(`${ann.highlights.length} 条划线`)
  if (ann.thoughts.length) parts.push(`${ann.thoughts.length} 条想法`)
  return parts.join(' · ')
}
function badgeTitle(idx: number): string {
  return `${badgeLabel(idx)}（点击查看）`
}
function bubbleText(idx: number): string {
  const ann = annotFor(idx)
  if (!ann || !ann.thoughts.length) return ''
  return (ann.thoughts[0].note || '').trim()
}
function annotHighlights(idx: number): Excerpt[] {
  return annotFor(idx)?.highlights ?? []
}
function toggleAnnot(idx: number): void {
  openAnnot.value = openAnnot.value === idx ? null : idx
}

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

const clockLabel = computed(() => {
  const d = new Date(nowTick.value)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
})
const batteryLabel = computed(() => {
  if (batteryLevel.value === null) return ''
  const pct = Math.round(batteryLevel.value * 100)
  return batteryCharging.value ? `充电 ${pct}%` : `${pct}%`
})

function loadBattery(): void {
  const nav = navigator as NavigatorWithBattery
  if (typeof nav.getBattery !== 'function') return
  nav
    .getBattery()
    .then((b) => {
      batteryLevel.value = typeof b.level === 'number' ? b.level : null
      batteryCharging.value = !!b.charging
      b.addEventListener?.('levelchange', () => {
        batteryLevel.value = typeof b.level === 'number' ? b.level : null
      })
      b.addEventListener?.('chargingchange', () => {
        batteryCharging.value = !!b.charging
      })
    })
    .catch(() => {
      /* 电量 API 不可用：静默降级，不显示电量 */
    })
}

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
  emit('progress', pageInfo.value?.paraStart ?? 0)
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
  emit('progress', idx)
}

// ---- 排版方向（横板 / 竖板） ----

function setLayout(layout: ReaderLayout): void {
  if (layout === prefs.value.layout) return
  setPref('layout', layout)
}

function bumpAutoScroll(delta: number): void {
  setPref('autoScrollSpeed', clampAutoScrollSpeed(prefs.value.autoScrollSpeed + delta))
}

function setGesture(slot: ReaderGestureSlot, action: ReaderGestureAction): void {
  setPref('gestures', { ...prefs.value.gestures, [slot]: action })
}

function hotzoneDisabled(slot: ReaderGestureSlot): boolean {
  const action = prefs.value.gestures[slot]
  if (action === 'prev') return currentPage.value <= 0
  if (action === 'next') return currentPage.value >= totalPages.value - 1
  return false
}

// ---- 自动滚动（免手持阅读，仅滚动模式） ----

function toggleAutoScroll(): void {
  if (prefs.value.mode !== 'scroll') return
  if (autoScrollPlaying.value) stopAutoScroll()
  else startAutoScroll()
}

function startAutoScroll(): void {
  if (autoScrollPlaying.value) return
  autoScrollPlaying.value = true
  autoScrollLast.value = performance.now()
  autoScrollRaf.value = requestAnimationFrame(autoScrollLoop)
}

function stopAutoScroll(): void {
  autoScrollPlaying.value = false
  if (autoScrollRaf.value !== undefined) {
    cancelAnimationFrame(autoScrollRaf.value)
    autoScrollRaf.value = undefined
  }
}

function autoScrollLoop(ts: number): void {
  if (!autoScrollPlaying.value) return
  const scroller = scrollerRef.value
  const dt = ts - autoScrollLast.value
  autoScrollLast.value = ts
  if (scroller && dt > 0) {
    const step = (prefs.value.autoScrollSpeed * dt) / 1000
    const isVertical = prefs.value.layout === 'vertical'
    if (isVertical) scroller.scrollLeft += step
    else scroller.scrollTop += step
    const atEnd = isVertical
      ? scroller.scrollLeft >= scroller.scrollWidth - scroller.clientWidth - 1
      : scroller.scrollTop >= scroller.scrollHeight - scroller.clientHeight - 1
    if (atEnd) {
      stopAutoScroll()
      return
    }
  }
  autoScrollRaf.value = requestAnimationFrame(autoScrollLoop)
}

// ---- 自动翻页（番茄式：paged 模式定时翻页，免手持） ----

function toggleAutoFlip(): void {
  if (prefs.value.mode !== 'paged') return
  if (autoFlipPlaying.value) stopAutoFlip()
  else startAutoFlip()
}

function startAutoFlip(): void {
  if (autoFlipPlaying.value || prefs.value.mode !== 'paged') return
  if (currentPage.value >= totalPages.value - 1) return
  autoFlipPlaying.value = true
  const tick = (): void => {
    if (!autoFlipPlaying.value) return
    if (currentPage.value >= totalPages.value - 1) {
      stopAutoFlip()
      return
    }
    goPage(1, true)
  }
  autoFlipTimer.value = window.setInterval(tick, Math.max(1000, prefs.value.autoFlipIntervalSec * 1000))
}

function stopAutoFlip(): void {
  autoFlipPlaying.value = false
  if (autoFlipTimer.value !== undefined) {
    clearInterval(autoFlipTimer.value)
    autoFlipTimer.value = undefined
  }
}

function bumpAutoFlip(delta: number): void {
  setPref('autoFlipIntervalSec', clampAutoFlipInterval(prefs.value.autoFlipIntervalSec + delta))
}

// 翻页间隔在播放中调整 → 重启定时器
watch(
  () => prefs.value.autoFlipIntervalSec,
  () => {
    if (autoFlipPlaying.value) {
      stopAutoFlip()
      startAutoFlip()
    }
  },
)

// ---- 手势动作分发 ----

function pageOrScrollViewport(dir: number): void {
  if (prefs.value.mode === 'paged') {
    goPage(dir)
    return
  }
  const scroller = scrollerRef.value
  if (!scroller) return
  const isVertical = prefs.value.layout === 'vertical'
  const viewport = isVertical ? scroller.clientWidth : scroller.clientHeight
  const delta = dir * Math.max(40, viewport * 0.9)
  if (isVertical) scroller.scrollLeft = Math.max(0, Math.min(scroller.scrollWidth - scroller.clientWidth, scroller.scrollLeft + delta))
  else scroller.scrollTop = Math.max(0, Math.min(scroller.scrollHeight - scroller.clientHeight, scroller.scrollTop + delta))
}

function handleGesture(slot: ReaderGestureSlot): void {
  const action = prefs.value.gestures[slot]
  if (action === 'none') return
  if (action === 'fullscreen') {
    fullscreen.value = !fullscreen.value
    return
  }
  if (action === 'autoscroll') {
    toggleAutoScroll()
    return
  }
  if (action === 'prev') pageOrScrollViewport(-1)
  else if (action === 'next') pageOrScrollViewport(1)
}

function onWheel(): void {
  if (autoScrollPlaying.value) stopAutoScroll()
  if (autoFlipPlaying.value) stopAutoFlip()
}

function onTouchStart(e: TouchEvent): void {
  const t = e.changedTouches[0]
  if (t) {
    touchStartX.value = t.clientX
    touchStartY.value = t.clientY
  }
  if (autoScrollPlaying.value) stopAutoScroll()
  if (autoFlipPlaying.value) stopAutoFlip()
}

function onTouchEnd(e: TouchEvent): void {
  const t = e.changedTouches[0]
  if (!t) return
  const dx = t.clientX - touchStartX.value
  const dy = t.clientY - touchStartY.value
  if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 30) {
    handleGesture(dy < 0 ? 'swipeUp' : 'swipeDown')
  }
}

function doReset(): void {
  stopAutoScroll()
  stopAutoFlip()
  reset()
}

// ---- 欧路① 工具条可勾选项设置 ----
function setToolbarItem(id: ReaderToolbarItemId, val: boolean): void {
  const next = { ...prefs.value.toolbarItems }
  next[id] = val
  setPref('toolbarItems', next)
}

// ---- 欧路② 选中查词弹层（本地谷子典） ----
function onSurfaceMouseUp(): void {
  emit('text-select')
  captureSelection()
}

function captureSelection(): void {
  const sel = window.getSelection?.()
  const text = sel?.toString().trim() ?? ''
  if (!text || text.length > 30) return
  const rect = sel && sel.rangeCount > 0 ? sel.getRangeAt(0).getBoundingClientRect() : null
  if (!rect || (rect.width === 0 && rect.height === 0)) return
  showWordPopup(text, rect.left, rect.bottom + 8)
}

function showWordPopup(query: string, x: number, y: number): void {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const px = Math.min(Math.max(8, x), vw - 272)
  const py = Math.min(Math.max(8, y), vh - 40)
  wordPopup.value = { query, x: px, y: py }
}

function closeWordPopup(): void {
  wordPopup.value = null
}

function openDictFromToolbar(): void {
  if (dictInputText.value.trim()) {
    const r = dictBtnRef.value?.getBoundingClientRect()
    showWordPopup(dictInputText.value.trim(), r?.left ?? 80, (r?.top ?? 80) - 8)
    dictInputText.value = ''
    dictInputOpen.value = false
  } else {
    dictInputOpen.value = !dictInputOpen.value
    if (dictInputOpen.value) nextTick(() => dictInputRef.value?.focus())
  }
}

function onDictInputBlur(): void {
  dictInputOpen.value = false
}

// 点击弹层以外的区域关闭查词弹层
function onDocMouseDown(e: MouseEvent): void {
  if (!wordPopup.value) return
  const el = e.target as HTMLElement | null
  if (el && el.closest('.rwp')) return
  closeWordPopup()
}

function onParagraphClick(idx: number, text: string): void {
  emit('paragraph-click', idx, text)
}

function applyResume(): void {
  const idx = props.resumeIndex
  if (!idx || idx <= 0) return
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
  clockTimer = window.setInterval(() => {
    nowTick.value = Date.now()
  }, 30_000)
  loadBattery()
  window.addEventListener('mousedown', onDocMouseDown)
})
onBeforeUnmount(() => {
  if (clockTimer !== undefined) window.clearInterval(clockTimer)
  stopAutoScroll()
  stopAutoFlip()
  window.removeEventListener('mousedown', onDocMouseDown)
})
</script>

<style scoped>
.ird-panel {
  display: flex;
  flex-direction: column;
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--ird-bg, #f7f5ef);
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
  background: var(--ird-bg, #f7f5ef);
  color: var(--ird-accent, #c46a5a);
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
  border-color: var(--ird-accent, #c46a5a);
  color: var(--ird-accent, #c46a5a);
}

.ird-export-btn {
  border-color: color-mix(in srgb, var(--ird-accent, #c46a5a) 40%, transparent);
  color: var(--ird-accent, #c46a5a);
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
  border-color: var(--ird-accent, #c46a5a);
  color: var(--ird-accent, #c46a5a);
}

.ird-step-on {
  border-color: var(--ird-accent, #c46a5a);
  color: var(--ird-accent, #c46a5a);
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
  color: var(--ird-accent, #c46a5a);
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

.ird-surface:focus {
  outline: none;
}

.ird-surface:focus-visible {
  outline: 2px solid var(--ird-accent, #c46a5a);
  outline-offset: -2px;
}

/* ---- 仿真翻页动画（方向感知 slide + 轻微翻卷） ---- */
.ird-page {
  animation-duration: calc(var(--hf-motion-xl) + 20ms);
  animation-timing-function: cubic-bezier(0.22, 0.61, 0.36, 1);
  animation-fill-mode: both;
}

.ird-page.ird-turn-next {
  animation-name: ird-turn-next;
}

.ird-page.ird-turn-prev {
  animation-name: ird-turn-prev;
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
  color: var(--ird-accent, #c46a5a);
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
  border-color: var(--ird-accent, #c46a5a);
  color: var(--ird-accent, #c46a5a);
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
  color: var(--ird-accent, #c46a5a);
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
  border-color: var(--ird-accent, #c46a5a);
  color: var(--ird-accent, #c46a5a);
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
  accent-color: var(--ird-accent, #c46a5a);
  cursor: pointer;
}

/* ---- 欧路① 底部查词按钮 + 手动输入 ---- */
.ird-dict-btn {
  border-color: color-mix(in srgb, var(--ird-accent, #c46a5a) 40%, transparent);
  color: var(--ird-accent, #c46a5a);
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
  border-color: var(--ird-accent, #c46a5a);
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
