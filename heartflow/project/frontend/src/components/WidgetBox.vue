<template>
  <div class="widget-box">
    <header class="hf-panel-head wb-head">
      <span class="hf-panel-title wb-title">🧩 桌面小组件</span>
      <span class="hf-panel-sub wb-sub">轻量信息盒子 · 拖动标题可移动 · 本地记忆</span>
      <div class="wb-head-actions">
        <button v-if="isTauri && !isAndroid" class="hf-btn" :class="{ 'wb-btn-active': pinned }"
          :title="pinned ? '取消固定系统桌面小组件' : '把小组件固定到系统桌面（置顶浮窗）'"
          @click="togglePin">{{ pinned ? '📌 已固定' : '📌 固定到桌面' }}</button>
        <button class="hf-btn" @click="toggleAll(true)" title="显示所有小组件">全部显示</button>
        <button class="hf-btn" @click="toggleAll(false)" title="隐藏所有小组件">全部隐藏</button>
        <button class="hf-btn" @click="resetLayout" title="重置默认布局">重置</button>
      </div>
    </header>

    <!-- 安卓原生桌面卡片：不走系统「全部小部件」列表，直接向桌面请求固定 -->
    <div v-if="isAndroid" class="wb-android-pin">
      <div class="wb-android-pin-head">
        <span class="wb-android-pin-title">📲 添加到手机桌面</span>
        <span class="wb-android-pin-sub">部分桌面支持一键添加；小米/红米请走：桌面长按 → 小部件 → 全部应用 → 安卓小部件 → Heartflow</span>
      </div>
      <div class="wb-android-pin-grid">
        <button v-for="w in ANDROID_WIDGETS" :key="w.key" class="wb-android-pin-chip"
          :title="`把「心流 · ${w.label}」添加到手机桌面`" @click="pinAndroidWidget(w.key, w.label)">
          {{ w.label }}
        </button>
      </div>
      <p v-if="pinHint" class="wb-android-pin-hint">{{ pinHint }}</p>
    </div>

    <!-- 添加栏 -->
    <div class="wb-add">
      <span class="wb-add-label">添加小组件</span>
      <button v-for="w in widgetTypes" :key="w"
        class="wb-add-chip" :title="`添加${WIDGET_META[w].label}`"
        @click="manager.addWidget(w, manager.suggestLayout())">
        <span class="wb-add-chip-icon">{{ WIDGET_META[w].icon }}</span>
        {{ WIDGET_META[w].label }}
        <span v-if="isNativeType(w)" class="wb-native-dot" title="支持 Android 系统桌面原生小组件">📱</span>
      </button>
    </div>

    <!-- 主题包工具条：一键套用全部 / 存为自定义包（对标 Color Widgets） -->
    <div class="wb-themepack">
      <button class="hf-btn" @click="showThemePacks = !showThemePacks">
        {{ showThemePacks ? '▾' : '▸' }} 主题包
      </button>
      <span class="wb-themepack-hint">一键套用全部小组件外观</span>
      <div v-if="showThemePacks" class="wb-themepack-panel">
        <div class="wb-themepack-row">
          <button v-for="p in allThemePacks" :key="p.id"
            class="wb-pack-chip" :title="`套用「${p.name}」到全部小组件`"
            @click="applyPack(p)">
            <span class="wb-pack-dot" :style="{ background: p.theme.accent }"></span>
            {{ p.name }}
          </button>
        </div>
        <div class="wb-themepack-row">
          <input v-model="packName" class="wb-pack-input" maxlength="40" placeholder="给当前外观起个名字…" />
          <button class="hf-btn" :disabled="!packName.trim()" @click="savePack">存为我的主题</button>
          <button v-for="p in manager.customThemePacks.value" :key="p.id"
            class="wb-icon-btn wb-icon-danger" :title="`删除「${p.name}」`" @click="manager.removeThemePack(p.id)">✕{{ p.name }}</button>
        </div>
        <p v-if="packHint" class="wb-themepack-hint">{{ packHint }}</p>
      </div>
    </div>

    <!-- 画布 -->
    <div ref="canvasRef" class="wb-canvas" :class="{ 'wb-canvas-empty': !enabledWidgets.length }" @click.self="deselectAll">
      <p v-if="!enabledWidgets.length" class="wb-empty">桌面还没有小组件，从上方添加一个吧。</p>

      <article v-for="w in enabledWidgets" :key="w.id"
        class="wb-item"
        :class="['wb-size-' + w.size, { 'wb-selected': selectedId === w.id }]"
        :style="{ left: w.x + '%', top: w.y + '%', ...themeVars(w) }"
        @pointerdown.stop="dragStart($event, w)"
        @pointerup="maybeSelect(w.id)">
        <header class="wb-item-head">
          <span class="wb-item-icon">{{ WIDGET_META[w.type].icon }}</span>
          <span class="wb-item-title">{{ WIDGET_META[w.type].label }}</span>
          <span v-if="isNativeType(w.type)" class="wb-native-badge" title="有 Android 系统桌面原生小组件">📱 原生</span>
          <span class="wb-item-drag">⠿</span>
        </header>

        <!-- 卡片内容：与系统桌面小窗 / Android 小组件同源（WidgetCard） -->
        <div class="wb-item-body">
          <WidgetCard :instance="w" />
        </div>

        <footer class="wb-item-foot" @click.stop>
          <div class="wb-size-pick">
            <button v-for="s in SIZES" :key="s.value"
              :class="['wb-size-btn', { active: w.size === s.value }]"
              @click="setSize(w, s.value)">{{ s.label }}</button>
          </div>
          <div class="wb-item-actions">
            <button class="wb-icon-btn" :disabled="!selectedId" title="上移到画布更上方"
              @click="bringTop(w)">⬆︎</button>
            <button class="wb-icon-btn" :title="w.enabled ? '隐藏' : '显示'"
              @click="manager.setWidgetEnabled(w.id, !w.enabled)">{{ w.enabled ? '👁' : '🚫' }}</button>
            <button class="wb-icon-btn wb-icon-danger" title="移除" @click="manager.removeWidget(w.id)"><UiIcon name="close" /></button>
          </div>
          <WidgetThemeControls :instance="w" />
        </footer>
      </article>
    </div>
  </div>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { ref, computed, onUnmounted } from 'vue'
import { useWidgetManager, WIDGET_META, widgetThemeVars, BUILTIN_WIDGET_THEME_PACKS, NATIVE_WIDGET_TYPES } from '../modules/touchpoints'
import type { WidgetType, WidgetSize, WidgetInstance, WidgetThemePack } from '../modules/touchpoints'
import { pushWidgetSnapshotNow } from '../modules/desktop-widget/sync'
import WidgetCard from './WidgetCard.vue'
import WidgetThemeControls from './WidgetThemeControls.vue'
import { useDesktopWidget } from '../modules/desktop-widget'
import { getTauriInvoke } from '../engine/tauri-invoke'

const manager = useWidgetManager()

// ---- 系统桌面小组件（Tauri 置顶透明浮窗） ----
const { pinned, togglePinned } = useDesktopWidget()
const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)
function togglePin() { togglePinned() }

/** 安卓 11 张原生桌面卡片（key 与 Kotlin requestPinWidget 映射一一对应） */
const ANDROID_WIDGETS = [
  { key: 'heartflow', label: '一言' },
  { key: 'anchors', label: '心锚' },
  { key: 'overview', label: '今日总览' },
  { key: 'shelf', label: '书架' },
  { key: 'quadrant', label: '四象限' },
  { key: 'countdown', label: '倒数日' },
  { key: 'focus', label: '专注' },
  { key: 'calendar', label: '月历' },
  { key: 'emotion', label: '情绪' },
  { key: 'note', label: '便签' },
  { key: 'heatmap', label: '热力图' },
] as const
const pinHint = ref('')
async function pinAndroidWidget(key: string, label: string) {
  const invoke = await getTauriInvoke()
  if (!invoke) { pinHint.value = '当前环境不支持添加到手机桌面'; return }
  try {
    const res = await invoke<{ ok?: boolean; message?: string }>('plugin:heartflowWidgets|requestPinWidget', { key })
    pinHint.value = res?.ok
      ? `已请求添加「心流 · ${label}」。若桌面没反应（小米/红米常见），请长按桌面空白 → 小部件 → 全部应用 → 安卓小部件 → Heartflow 里选这张卡`
      : (res?.message || '系统没有接受添加请求，请稍后重试')
  } catch (e) {
    pinHint.value = `添加失败：${e instanceof Error ? e.message : String(e)}`
  }
}

const widgetTypes: WidgetType[] = ['pomodoro', 'daily-anchor', 'emotion-check', 'quick-note', 'weather', 'quote', 'quadrant', 'calendar', 'calendar-heatmap', 'flip-clock', 'life-scale', 'aquarium', 'water-drink', 'ferris-wheel', 'crystal-ball']
const SIZES: { value: WidgetSize; label: string }[] = [
  { value: 'small', label: 'S' },
  { value: 'medium', label: 'M' },
  { value: 'large', label: 'L' },
]

const enabledWidgets = computed(() => manager.enabledWidgets.value)
const selectedId = ref<string | null>(null)

function deselectAll() { selectedId.value = null }
function maybeSelect(id: string) { selectedId.value = id }
function bringTop(w: WidgetInstance) {
  manager.updatePosition(w.id, w.x, Math.max(0, w.y - 15))
  selectedId.value = w.id
}
function setSize(w: WidgetInstance, size: WidgetSize) { manager.updateSize(w.id, size) }
function resetLayout() { manager.resetToDefault() }
function isNativeType(t: WidgetType) { return NATIVE_WIDGET_TYPES.has(t) }
function toggleAll(enabled: boolean) { manager.setAllEnabled(enabled) }

// ---- 主题包：一键套用全部 / 存为自定义包（纯本地） ----
const showThemePacks = ref(false)
const packName = ref('')
const packHint = ref('')
const allThemePacks = computed<WidgetThemePack[]>(() => [
  ...BUILTIN_WIDGET_THEME_PACKS,
  ...manager.customThemePacks.value,
])
function applyPack(p: WidgetThemePack) {
  const n = manager.applyThemePackToAll(p.theme)
  packHint.value = `已把「${p.name}」套用到 ${n} 个小组件`
  // 应用内 Web 卡即时刷新；原生 widget 主题走三级级联（全局→部件→独立），部件级改色即时下发
  pushWidgetSnapshotNow()
}
function savePack() {
  const created = manager.saveCurrentAsThemePack(packName.value)
  packHint.value = created ? `已存为「${created.name}」` : '请输入主题包名称'
  if (created) packName.value = ''
}

/** 把实例主题展开为卡片外壳 CSS 变量（accent/radius/alpha/bg 同源生效） */
function themeVars(w: WidgetInstance) { return widgetThemeVars(w.theme) }

// ---- 拖拽移动 ----
const canvasRef = ref<HTMLElement | null>(null)
let dragging: { id: string; dx: number; dy: number } | null = null

function dragStart(e: PointerEvent, w: WidgetInstance) {
  dragging = { id: w.id, dx: e.clientX, dy: e.clientY }
  selectedId.value = w.id
  window.addEventListener('pointermove', onDragMove)
  window.addEventListener('pointerup', onDragEnd)
}
function onDragMove(e: PointerEvent) {
  if (!dragging || !canvasRef.value) return
  const rect = canvasRef.value.getBoundingClientRect()
  const widget = manager.getWidget(dragging.id)
  if (!widget) return
  const nx = ((e.clientX - rect.left + (e.clientX - dragging.dx)) / rect.width) * 100
  const ny = ((e.clientY - rect.top + (e.clientY - dragging.dy)) / rect.height) * 100
  manager.updatePosition(dragging.id, clamp(nx, -5, 95), clamp(ny, -5, 90))
}
function onDragEnd() {
  dragging = null
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', onDragEnd)
}
function clamp(v: number, min: number, max: number) { return Math.max(min, Math.min(max, v)) }
onUnmounted(() => {
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', onDragEnd)
})

// ---- 系统小组件快照同步已提升为全局启动（见 App.vue onMounted），
//      此处不再挂载，保证离开首页/管理页时安卓与 Tauri 浮窗仍实时刷新 ----
</script>

<style scoped>
.widget-box { display: flex; flex-direction: column; gap: var(--hf-s-md); }
.wb-head { display: flex; align-items: center; gap: var(--hf-s-md); flex-wrap: wrap; }
.wb-title { font-size: var(--hf-f-md); font-weight: var(--hf-fw-bold); color: #e8edf5; letter-spacing: 1px; }
.wb-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-138-148-173-rgb)); }
.wb-head-actions { margin-left: auto; }
.wb-btn { padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-pill); border: 1px solid rgba(var(--accent-rgb), .2); background: transparent; color: var(--accent-text); font-size: var(--hf-f-xs); cursor: pointer; }
.wb-btn:hover { background: rgba(var(--accent-rgb), .12); }
.wb-btn-active { background: rgba(var(--accent-rgb), .22); border-color: var(--accent); color: var(--hf-white); }

.wb-add { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; padding: var(--hf-s-sm) var(--hf-s-md); background: rgba(20, 26, 40, 0.5); border: 1px dashed rgba(140, 160, 200, 0.2); border-radius: var(--hf-r-md); }
.wb-add-label { font-size: var(--hf-f-xs); color: #7c86a0; margin-right: var(--hf-s-xs); }
.wb-add-chip { display: inline-flex; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-pill); border: 1px solid rgba(140, 160, 200, 0.2); background: rgba(120, 140, 200, 0.08); color: #c6d0e8; font-size: var(--hf-f-xs); cursor: pointer; transition: all var(--hf-motion-sm); }
.wb-add-chip:hover { background: rgba(90, 120, 220, 0.22); border-color: #6b86d8; color: var(--hf-white); }
.wb-add-chip-icon { font-size: var(--hf-icon-micro); }

.wb-canvas { position: relative; min-height: 420px; background: rgba(16, 22, 36, 0.35); border: 1px solid rgba(140, 160, 200, 0.12); border-radius: var(--hf-r-lg); padding: 0; }
.wb-canvas-empty { display: flex; align-items: center; justify-content: center; }
.wb-empty { color: #7c86a0; font-size: var(--hf-f-sm); text-align: center; }

.wb-item { position: absolute; width: 240px; min-height: 120px; background: var(--ww-bg, rgba(30, 38, 58, var(--ww-alpha, 0.92))); border: 1px solid rgba(150, 170, 210, 0.16); border-radius: var(--ww-radius, 12px); box-shadow: 0 8px 24px rgba(0, 0, 0, 0.32); cursor: grab; transition: box-shadow var(--hf-motion-sm), border-color var(--hf-motion-sm); display: flex; flex-direction: column; touch-action: none; }
/* 卡片同列堆叠会互相覆盖：hover/选中的卡片置顶，保证其 footer 尺寸/显隐/移除按钮可点 */
.wb-item:hover { border-color: rgba(130, 160, 235, 0.45); z-index: 3; }
.wb-item.wb-selected { border-color: #6b86d8; box-shadow: 0 0 0 2px rgba(107, 134, 216, 0.35), 0 10px 28px rgba(0, 0, 0, 0.4); z-index: 4; }
.wb-size-large { width: min(300px, 78vw); min-height: 200px; }
.wb-size-medium { width: 260px; min-height: 150px; }

.wb-item-head { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-md); border-bottom: 1px solid rgba(150, 170, 210, 0.1); user-select: none; }
.wb-item-icon { font-size: var(--hf-icon-micro); }
.wb-item-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: #dbe3f7; }
.wb-item-drag { margin-left: auto; color: #5f6b85; font-size: var(--hf-f-base); }

.wb-item-body { flex: 1; padding: var(--hf-s-md); display: flex; flex-direction: column; gap: var(--hf-s-sm); overflow: hidden; }
.wb-item-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-sm); border-top: 1px solid rgba(150, 170, 210, 0.1); }
.wb-size-pick { display: flex; gap: var(--hf-s-xs); }
.wb-size-btn { padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-xs); border: 1px solid rgba(var(--accent-rgb), .18); background: transparent; color: rgb(var(--hf-ink-warm-138-148-173-rgb)); font-size: var(--hf-f-xs); cursor: pointer; }
.wb-size-btn.active { background: var(--accent); border-color: var(--accent); color: var(--hf-white); }
.wb-item-actions { display: flex; gap: var(--hf-s-xs); }
.wb-icon-btn { width: 24px; height: 24px; border-radius: var(--hf-r-xs); border: 1px solid rgba(var(--accent-rgb), .18); background: transparent; color: var(--accent-text); font-size: var(--hf-icon-micro); cursor: pointer; line-height: 1; }
.wb-icon-btn:hover { background: rgba(var(--accent-rgb), .14); }
.wb-icon-danger:hover { background: rgba(220, 90, 90, 0.2); color: #ff9f9f; border-color: rgba(220, 90, 90, 0.4); }

/* 卡片内容样式统一由 WidgetCard 承担（首页画布 / 系统小窗同源），此处只留画布外壳样式 */
.wb-note-empty { margin: 0; font-size: var(--hf-f-xs); color: #7c86a0; }

/* 第67批 A4：本组件原为深蓝硬编码主题、无浅底覆写 ⇒ 深底值泄漏到浅底。
   A 类（.wb-title/.wb-sub/.wb-btn 坐在浅底页面上）：翻深墨通道。
   B 类（.wb-add/.wb-canvas 半透明深卡在浅底叠成中灰）：整卡翻浅面，
   卡上文字（.wb-add-label/.wb-add-chip/.wb-empty，含 emoji 字形）同步翻深墨。
   卡内 .wb-item 自带恒深背景，文字不受波及，深底 base 规则保持不动。 */
[data-bg="light"] .wb-title { color: rgb(var(--hf-ink-azure-240-242-255-rgb)); }
[data-bg="light"] .wb-sub { color: rgb(var(--hf-ink-azure-138-151-173-rgb)); }
[data-bg="light"] .wb-btn { color: rgb(var(--hf-ink-azure-220-228-240-rgb)); }
[data-bg="light"] .wb-btn-active { color: rgb(var(--hf-ink-azure-240-242-255-rgb)); }

[data-bg="light"] .wb-add,
[data-bg="light"] .wb-canvas { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.88); }
[data-bg="light"] .wb-add-label,
[data-bg="light"] .wb-empty { color: rgb(var(--hf-ink-azure-122-135-156-rgb)); }
[data-bg="light"] .wb-add-chip { color: rgb(var(--hf-ink-azure-220-228-240-rgb)); }
[data-bg="light"] .wb-add-chip:hover { color: rgb(var(--hf-ink-azure-240-242-255-rgb)); }

/* ---- 原生 widget 标识 ---- */
.wb-native-badge { margin-left: auto; margin-right: var(--hf-s-sm); font-size: var(--hf-f-micro); opacity: .7; white-space: nowrap; }
.wb-native-dot { font-size: var(--hf-f-micro); }
[data-bg="light"] .wb-native-badge { color: rgb(var(--hf-ink-azure-122-135-156-rgb)); }

/* ---- 主题包工具条 ---- */
.wb-themepack { margin-top: var(--hf-s-sm); font-size: var(--hf-f-xs); }
.wb-themepack-hint { opacity: .6; margin-left: var(--hf-s-sm); }
.wb-themepack-panel { margin-top: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-md); background: var(--hf-overlay-white-3); border: 1px solid var(--hf-overlay-white-7); border-radius: var(--hf-r-md); }
.wb-themepack-row { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; margin-bottom: var(--hf-s-xs); }
.wb-pack-chip { display: inline-flex; align-items: center; gap: 6px; padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-pill); border: 1px solid var(--hf-overlay-white-7); background: var(--hf-overlay-white-3); color: inherit; font-size: var(--hf-f-xs); cursor: pointer; }
.wb-pack-chip:hover { border-color: var(--accent); }
.wb-pack-dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
.wb-pack-input { flex: 1; min-width: 140px; padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm); border: 1px solid var(--hf-overlay-white-7); background: transparent; color: inherit; font-size: var(--hf-f-xs); }
[data-bg="light"] .wb-themepack-hint { color: rgb(var(--hf-ink-azure-138-151-173-rgb)); }
[data-bg="light"] .wb-pack-chip,
[data-bg="light"] .wb-pack-input { color: rgb(var(--hf-ink-azure-220-228-240-rgb)); }

/* ---- 安卓原生桌面卡片固定 ---- */
.wb-android-pin { padding: var(--hf-s-sm) var(--hf-s-md); background: var(--hf-overlay-white-3); border: 1px solid rgba(var(--accent-rgb), .22); border-radius: var(--hf-r-md); }
.wb-android-pin-head { display: flex; align-items: baseline; gap: var(--hf-s-sm); flex-wrap: wrap; margin-bottom: var(--hf-s-sm); }
.wb-android-pin-title { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: var(--accent-text); }
.wb-android-pin-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-warm-138-148-173-rgb)); }
.wb-android-pin-grid { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.wb-android-pin-chip { padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-pill); border: 1px solid rgba(var(--accent-rgb), .28); background: rgba(var(--accent-rgb), .10); color: var(--accent-text); font-size: var(--hf-f-xs); cursor: pointer; }
.wb-android-pin-chip:hover { background: rgba(var(--accent-rgb), .22); color: var(--hf-white); }
.wb-android-pin-hint { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs); color: var(--accent-text); }
[data-bg="light"] .wb-android-pin-sub { color: rgb(var(--hf-ink-azure-138-151-173-rgb)); }
</style>