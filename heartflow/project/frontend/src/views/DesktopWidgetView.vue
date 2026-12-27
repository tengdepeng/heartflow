<template>
  <div class="dw-shell">
    <!-- 标题栏：整块为窗口拖动区（data-tauri-drag-region），右侧关闭 -->
    <header class="dw-head" data-tauri-drag-region>
      <span class="dw-brand" data-tauri-drag-region>✦ 心流小组件</span>
      <span v-if="stamp" class="dw-stamp" data-tauri-drag-region>{{ stamp }}</span>
      <div class="dw-actions">
        <button class="dw-act" :class="{ 'is-on': showAdd }" data-tauri-drag-region="false"
          title="添加小组件" aria-label="添加小组件" @click="showAdd = !showAdd">＋</button>
        <button class="dw-act" :class="{ 'is-spin': refreshing }" data-tauri-drag-region="false"
          title="立即刷新（同步到手机桌面小组件）" aria-label="刷新小组件" @click="refresh">↻</button>
        <button class="dw-close" data-tauri-drag-region="false" title="隐藏小组件" aria-label="隐藏小组件" @click="dismiss"><UiIcon name="close" /></button>
      </div>
    </header>

    <!-- 常驻状态条：默认关；开启后三行（专注/心锚/情绪）与 Android 悬浮球同源 -->
    <div v-if="hud" class="dw-hud" data-tauri-drag-region>
      <span class="dw-hud-line" data-tauri-drag-region>{{ hud.focus }}</span>
      <span class="dw-hud-line" data-tauri-drag-region>{{ hud.anchor }}</span>
      <span class="dw-hud-line" data-tauri-drag-region>{{ hud.emotion }}</span>
      <span v-if="hud.verdict" class="dw-hud-line dw-hud-verdict" data-tauri-drag-region>{{ hud.verdict }}</span>
    </div>

    <!-- 添加面板：七类与首页画布同源（WidgetCard 唯一实现） -->
    <div v-if="showAdd" class="dw-add">
      <span class="dw-add-label">添加</span>
      <button v-for="t in widgetTypes" :key="t" class="dw-chip"
        :title="`添加${WIDGET_META[t].label}`" @click="add(t)">
        <span class="dw-chip-icon">{{ WIDGET_META[t].icon }}</span>{{ WIDGET_META[t].label }}
      </button>
    </div>

    <main class="dw-body">
      <p v-if="!enabledWidgets.length" class="dw-empty">
        还没有启用的小组件，<br />点标题栏的 ＋ 直接在这里添加一个。
      </p>

      <!-- 卡片内容：与首页画布同源（WidgetCard 紧凑态） -->
      <section v-for="w in enabledWidgets" :key="w.id" class="dw-card" :style="themeVars(w)">
        <header class="dw-card-head">
          <span class="dw-card-icon">{{ WIDGET_META[w.type].icon }}</span>
          <span class="dw-card-title">{{ WIDGET_META[w.type].label }}</span>
          <div class="dw-card-actions">
            <button class="dw-card-btn" title="隐藏（回主窗可恢复）" aria-label="隐藏小组件" @click="hide(w.id)"><UiIcon name="eye" /></button>
            <button class="dw-card-btn dw-card-btn-danger" title="移除" aria-label="移除小组件" @click="remove(w.id)"><UiIcon name="close" /></button>
          </div>
        </header>
        <WidgetCard :instance="w" compact />
        <WidgetThemeControls :instance="w" compact />
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useWidgetManager, WIDGET_META, widgetThemeVars } from '../modules/touchpoints'
import type { WidgetType, WidgetInstance } from '../modules/touchpoints'
import { useDesktopWidget } from '../modules/desktop-widget'
import { composeHud } from '../modules/desktop-widget/snapshot'
import { useAppearance } from '../modules/customization/useAppearance'
import { useWishAnchor } from '../modules/wish-anchor'
import { useHappyBox } from '../modules/emotion/happy-box'
import { useTimerStore } from '../stores'
import WidgetCard from '../components/WidgetCard.vue'
import WidgetThemeControls from '../components/WidgetThemeControls.vue'
import { pushWidgetSnapshotNow } from '../modules/desktop-widget/sync'
import { readHealthTimeline } from '../modules/body/health-timeline'
import { decideFromTimeline } from '../modules/body/today-decision'
import { verdictForHud } from '../modules/body/today-dashboard'

const manager = useWidgetManager()
const { dismissWindow } = useDesktopWidget()
const appearance = useAppearance()

const enabledWidgets = computed(() => manager.enabledWidgets.value)

/** 常驻状态条三行：与 Android 快照同源（composeHud），默认关时不渲染。 */
const hud = computed(() => {
  if (!appearance.persistentHudOn.value) return null
  const timer = useTimerStore()
  const anchors = useWishAnchor().views.value.filter(a => !a.done)
  const emotion = { todayCount: useHappyBox().todayCount.value, lastMood: '' }
  const status = timer.isRunning
    ? '⏳ 专注进行中'
    : timer.session?.status === 'completed'
      ? '✅ 本轮已完成'
      : timer.session?.status === 'interrupted'
        ? '⏸ 已中断'
        : '🔒 等待开始'
  const elapsed = timer.elapsed ?? timer.session?.elapsed ?? 0
  const totalSec = Math.floor(Math.max(0, elapsed) / 1000)
  const clock = `${String(Math.floor(totalSec / 60)).padStart(2, '0')}:${String(totalSec % 60).padStart(2, '0')}`
  return composeHud({
    timer: { status, clock, running: timer.isRunning },
    anchors: anchors.map(a => ({ title: a.title, daysLeft: a.daysLeft })),
    emotion,
    verdict: verdictForHud(decideFromTimeline(readHealthTimeline())),
  })
})

/** 亮度阈值：自定义浅色背景下自动切换深色文字，避免标题/按钮白字白底 */
function inkForBg(bg?: string): { ink: string; muted: string } | null {
  if (!bg || !/^#[0-9a-fA-F]{6}$/.test(bg)) return null
  const r = parseInt(bg.slice(1, 3), 16)
  const g = parseInt(bg.slice(3, 5), 16)
  const b = parseInt(bg.slice(5, 7), 16)
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return lum > 0.62
    ? { ink: '#2f2a24', muted: 'rgba(47, 42, 36, 0.64)' }
    : { ink: '#dbe3f7', muted: '#9fb0d4' }
}

/** 把实例主题展开为卡片外壳 CSS 变量（accent/radius/alpha/bg 同源生效） */
function themeVars(w: WidgetInstance) {
  const vars = widgetThemeVars(w.theme)
  const ink = inkForBg(w.theme?.bg)
  if (ink) {
    vars['--ww-ink'] = ink.ink
    vars['--ww-muted'] = ink.muted
  }
  return vars
}

/** 小窗内可直接添加的十五类（与首页画布 widgetTypes 同源） */
const widgetTypes: WidgetType[] = [
  'pomodoro', 'daily-anchor', 'emotion-check', 'quick-note', 'weather', 'quote', 'quadrant', 'calendar', 'calendar-heatmap',
  'flip-clock', 'life-scale', 'aquarium', 'water-drink', 'ferris-wheel', 'crystal-ball',
]

const showAdd = ref(false)
const refreshing = ref(false)
const stamp = ref('')

function dismiss() { dismissWindow() }

/** 添加：落库后立即推一次快照（用户操作，不走 5s 节流） */
function add(type: WidgetType) {
  manager.addWidget(type, manager.suggestLayout())
  showAdd.value = false
  pushWidgetSnapshotNow()
  markRefreshed()
}

/** 移除 / 隐藏：同样即时同步，避免系统小组件残留旧卡 */
function remove(id: string) {
  manager.removeWidget(id)
  pushWidgetSnapshotNow()
  markRefreshed()
}
function hide(id: string) {
  manager.setWidgetEnabled(id, false)
  pushWidgetSnapshotNow()
  markRefreshed()
}

/** 手动刷新：重建快照 + 触发 Android 原生 widget 即时刷新 */
function refresh() {
  refreshing.value = true
  pushWidgetSnapshotNow()
  markRefreshed()
  window.setTimeout(() => (refreshing.value = false), 600)
}

function markRefreshed() {
  const d = new Date()
  stamp.value = [d.getHours(), d.getMinutes(), d.getSeconds()]
    .map(n => String(n).padStart(2, '0'))
    .join(':')
}

// ---- 自动刷新兜底：每分钟重推一次，保证小窗久置后数据仍新鲜 ----
let timer: number | undefined
onMounted(() => {
  timer = window.setInterval(() => pushWidgetSnapshotNow(true), 60_000)
})
onUnmounted(() => {
  if (timer) window.clearInterval(timer)
})

// ---- 系统小组件快照同步已提升为全局启动（见 App.vue onMounted） ----
</script>

<style scoped>
.dw-shell {
  display: flex; flex-direction: column; height: 100dvh;
  color: var(--text-primary, #e8edf5);
  font-family: inherit;
  user-select: none;
}
.dw-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: var(--hf-s-sm) var(--hf-s-md) var(--hf-s-xs); cursor: move; flex: none;
}
.dw-brand { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); letter-spacing: 1px; opacity: .75; }
.dw-stamp { font-size: var(--hf-f-micro); color: #6f7a94; margin-left: var(--hf-s-xs); opacity: .9; }
.dw-actions { margin-left: auto; display: flex; align-items: center; gap: var(--hf-s-xs); }
.dw-act {
  width: 22px; height: 22px; border-radius: var(--hf-r-xs); border: 1px solid rgba(150, 170, 210, .2);
  background: rgba(30, 38, 58, .6); color: #9fb0d4; font-size: var(--hf-f-xs); cursor: pointer; line-height: 1;
}
.dw-act:hover { background: rgba(120, 140, 200, .22); color: #dbe3f7; }
.dw-act.is-on { background: rgba(90, 120, 220, .3); border-color: #6b86d8; color: var(--hf-white); }
.dw-act.is-spin { animation: dw-spin var(--hf-motion-3xl) var(--hf-ease-linear); }
@keyframes dw-spin { to { transform: rotate(360deg); } }

.dw-hud {
  display: flex; flex-direction: column; gap: var(--hf-s-xxs); flex: none;
  margin: 0 var(--hf-s-sm) var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid rgba(150, 170, 210, .16);
  border-radius: var(--hf-r-sm);
  background: rgba(20, 26, 42, .62);
  backdrop-filter: blur(8px);
  cursor: move;
}
.dw-hud-line {
  font-size: var(--hf-f-xs);
  color: var(--text-primary, #e8edf5);
  line-height: 1.5;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dw-hud-line:first-child { color: var(--accent, #d8a866); font-weight: var(--hf-fw-semibold); }
/* 第四行「今日态」：弱化一档，作为结论补充而非主要状态 */
.dw-hud-verdict {
  padding-top: var(--hf-s-xxs);
  border-top: 1px solid rgba(150, 170, 210, .12);
  color: var(--accent, #d8a866);
  opacity: .82;
}

.dw-add {
  display: flex; align-items: center; gap: var(--hf-s-xs); flex-wrap: wrap;
  padding: var(--hf-s-xs) var(--hf-s-md) var(--hf-s-sm); flex: none;
}
.dw-add-label { font-size: var(--hf-f-xs); color: #7c86a0; }
.dw-chip {
  display: inline-flex; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill);
  border: 1px solid rgba(140, 160, 200, .2); background: rgba(120, 140, 200, .08);
  color: #c6d0e8; font-size: var(--hf-f-xs); cursor: pointer;
}
.dw-chip:hover { background: rgba(90, 120, 220, .22); border-color: #6b86d8; color: var(--hf-white); }
.dw-chip-icon { font-size: var(--hf-icon-micro); }
.dw-close {
  width: 22px; height: 22px; border-radius: var(--hf-r-xs); border: 1px solid rgba(150, 170, 210, .2);
  background: rgba(30, 38, 58, .6); color: #9fb0d4; font-size: var(--hf-f-xs); cursor: pointer; line-height: 1;
}
.dw-close:hover { background: rgba(220, 90, 90, .25); color: #ff9f9f; }

.dw-body {
  flex: 1; overflow-y: auto; padding: var(--hf-s-xs) var(--hf-s-sm) var(--hf-s-md);
  display: flex; flex-direction: column; gap: var(--hf-s-sm);
}
.dw-empty { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-138-148-173-rgb)); text-align: center; line-height: 1.8; margin: var(--hf-s-2xl) 0; }

.dw-card {
  background: var(--ww-bg, rgba(24, 30, 48, var(--ww-alpha, 0.82)));
  border: 1px solid rgba(var(--accent-rgb), .16);
  border-radius: var(--ww-radius, 12px); padding: var(--hf-s-sm) var(--hf-s-md);
  box-shadow: 0 6px 18px rgba(0, 0, 0, .3), inset 2px 0 0 var(--ww-accent, transparent);
  display: flex; flex-direction: column; gap: var(--hf-s-xs);
  backdrop-filter: blur(10px);
}
/* 卡片内容样式由 WidgetCard（wcard-compact）承担，此处只留窗口外壳样式 */
.dw-card-head { display: flex; align-items: center; gap: var(--hf-s-xs); }
.dw-card-icon { font-size: var(--hf-icon-micro); color: var(--ww-accent, inherit); }
.dw-card-title { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: var(--ww-ink, #dbe3f7); }
.dw-card-actions { margin-left: auto; display: flex; gap: var(--hf-s-xs); opacity: 0; transition: opacity var(--hf-motion-sm); }
.dw-card:hover .dw-card-actions,
.dw-card:focus-within .dw-card-actions { opacity: 1; }
@media (hover: none) {
  .dw-card-actions { opacity: 1; }
}
.dw-card-btn {
  width: 20px; height: 20px; border-radius: var(--hf-r-xs); border: 1px solid rgba(var(--accent-rgb), .16);
  background: rgba(30, 38, 58, .5); color: var(--ww-muted, #9fb0d4); font-size: var(--hf-f-micro); cursor: pointer; line-height: 1;
}
.dw-card-btn:hover { background: rgba(var(--accent-rgb), .2); color: var(--ww-ink, #dbe3f7); }
.dw-card-btn:focus-visible,
.dw-act:focus-visible,
.dw-close:focus-visible,
.dw-chip:focus-visible {
  outline: 2px solid var(--ww-accent, var(--accent, #6b86d8));
  outline-offset: 2px;
}
.dw-card-btn-danger:hover { background: rgba(var(--danger-rgb), .25); color: var(--danger); }
</style>
