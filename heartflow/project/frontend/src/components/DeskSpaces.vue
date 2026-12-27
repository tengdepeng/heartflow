<template>
  <div class="desk-spaces">
    <!-- 桌面条：一排收纳空间图标（安卓桌面文件夹式：四宫格缩略 + 名称） -->
    <div class="ds-rail">
      <button v-for="s in spaces" :key="s.id" class="ds-folder"
        :style="{ '--ds-accent': s.accent }" :title="`打开「${s.name}」`"
        @click="open(s.id)">
        <span class="ds-folder-grid">
          <span v-for="it in previewOf(s)" :key="it.id" class="ds-cell">
            <RoomGlyph v-if="it.kind === 'room'" :room-id="it.id" :custom="it.customIcon" :fallback="it.icon" />
            <template v-else>{{ it.icon }}</template>
          </span>
          <span v-for="i in Math.max(0, 4 - previewOf(s).length)" :key="`e${i}`" class="ds-cell ds-cell-empty" />
        </span>
        <span class="ds-folder-name">{{ s.name }}</span>
        <span class="ds-folder-count">{{ s.roomIds.length + (s.appIds?.length ?? 0) }}</span>
      </button>

      <button class="ds-new" title="新建收纳空间" aria-label="新建收纳空间" @click="create">
        <span class="ds-new-plus">＋</span>
        <span class="ds-new-text">空间</span>
      </button>
    </div>

    <!-- 删除撤销：8 秒窗口，误删可原样找回（含原位置与桌面快捷方式） -->
    <div v-if="undoState" class="ds-undo" role="status">
      <span>已删除「{{ undoState.space.name }}」</span>
      <button type="button" class="ds-undo-btn" @click="undoDelete">撤销</button>
      <button type="button" class="ds-undo-close" aria-label="关闭撤销提示" @click="clearUndo"><UiIcon name="close" /></button>
    </div>

    <!-- 打开的空间：气泡面板 / 全屏空间（游戏空间式） -->
    <div v-if="current" class="ds-mask" :class="{ 'ds-mask-full': full }" @click.self="close">
      <section :key="animKey" class="ds-panel"
        :class="[{ 'ds-panel-full': full, 'ds-enter': deskEnter && !reducedMotion }, `ds-layout-${current.look?.layout ?? 'grid'}`]"
        :style="{ '--ds-accent': current.accent, ...(current.look?.wallpaper ? { backgroundImage: current.look.wallpaper } : {}) }">
        <span v-if="deskEnter && !reducedMotion" class="ds-halo" aria-hidden="true" />
        <header class="hf-panel-head ds-head">
          <span class="ds-head-icon">{{ current.icon }}</span>
          <input v-model="name" class="ds-name" aria-label="空间名称"
            @change="commitName" @keydown.enter="commitName" />
          <span class="ds-count">{{ items.length }} 项</span>
          <button
            v-if="canPin"
            class="hf-btn"
            :title="pinned ? '移除本空间的桌面快捷方式' : '在 Windows 桌面创建本空间的快捷方式'"
            :aria-label="pinned ? '移除本空间的桌面快捷方式' : '创建本空间的桌面快捷方式'"
            @click="togglePin"
          >
            {{ pinned ? '★' : '☆' }}
          </button>
          <button class="hf-btn" :title="full ? '退出全屏' : '全屏进入'"
            :aria-label="full ? '退出全屏' : '全屏进入'" @click="full = !full">
            {{ full ? '⤡' : '⛶' }}
          </button>
          <button class="hf-btn hf-btn--danger" title="删除空间" aria-label="删除空间" @click="askDelete">🗑</button>
          <button class="hf-btn" title="关闭" aria-label="关闭空间" @click="close"><UiIcon name="close" /></button>
        </header>

        <!-- 删除二次确认：删除是不可逆操作，且会连带移除桌面快捷方式 -->
        <div v-if="confirmDel" class="ds-del-confirm" role="alertdialog" aria-label="确认删除空间">
          <span>确定删除「{{ current.name }}」？空间内的收纳与装扮会一并移除。</span>
          <button type="button" class="ds-seg ds-del-no" @click="cancelDelete">取消</button>
          <button type="button" class="ds-seg ds-del-yes" @click="confirmDelete">确认删除</button>
        </div>

        <div class="ds-grid">
          <div v-for="it in items" :key="it.id" class="ds-cell-wrap"
            :class="{ 'is-pinned': it.config?.pinned }">
            <button class="ds-item" :title="it.name" @click="go(it)">
              <span class="ds-item-icon" :style="{ '--c': it.config?.color || it.color }">
                <RoomGlyph v-if="it.kind === 'room'" :room-id="it.id" :custom="it.customIcon" :fallback="it.icon" />
                <template v-else>{{ it.icon }}</template>
              </span>
              <span class="ds-item-name">{{ it.name }}</span>
              <span v-if="it.config?.note" class="ds-item-note">{{ it.config.note }}</span>
              <span v-if="it.config?.pinned" class="ds-item-pin" aria-hidden="true">★</span>
            </button>
            <button class="ds-item-cfg" :title="`配置「${it.name}」：置顶 / 备注 / 颜色`"
              :aria-label="`配置「${it.name}」`" @click="openItemConfig(it)">⚙</button>
            <button class="ds-item-out" :title="`移出「${it.name}」`"
              :aria-label="`移出「${it.name}」`" @click="takeOut(it)">✕</button>
          </div>
          <p v-if="!items.length" class="ds-empty">
            这个空间还空着，点下面「收纳」，把常用的房间或电脑/手机里已装的 App 收进来。
            这里是应用内的收纳空间，不会移动或隐藏手机系统桌面的图标。
          </p>
          <p v-if="pinHint" class="ds-pinhint">{{ pinHint }}</p>
        </div>

        <footer class="ds-foot">
          <button class="ds-foot-btn" :class="{ 'is-on': showPicker }" @click="showPicker = !showPicker">
            {{ showPicker ? '收起' : '＋ 收纳' }}
          </button>
          <button class="ds-foot-btn" :class="{ 'is-on': showStyle }" @click="showStyle = !showStyle">
            {{ showStyle ? '收起' : '🎨 空间样式' }}
          </button>
        </footer>

        <!-- 候选：房间图全量，勾选式收纳（不复制数据，只存 ID 引用） -->
        <div v-if="showPicker" class="ds-picker">
          <div class="ds-picker-head">
            <div class="ds-search-wrap">
              <input v-model="q" class="ds-search" aria-label="搜索房间或应用" placeholder="搜索房间 / 应用…" />
              <button v-if="q" type="button" class="ds-search-clear" aria-label="清空搜索" title="清空搜索"
                @click="q = ''">✕</button>
            </div>
            <button class="ds-foot-btn ds-quick-btn" title="按最近访问把常去房间批量收进来（最多 8 个，可再手动微调）"
              aria-label="一键收纳常用房间" @click="quickCollect">⚡ 常用</button>
            <span class="ds-pick-count">{{ candidates.length }} 项可收纳</span>
          </div>
          <p v-if="quickHint" class="ds-style-hint">{{ quickHint }}</p>
          <div class="ds-pick-grid">
            <button v-for="c in visiblePicks" :key="c.id" class="ds-pick"
              :class="{ 'is-in': has(c) }" @click="toggle(c)" :title="c.kind === 'app' ? `启动 ${c.name}` : c.name">
              <span class="ds-pick-icon">
                <RoomGlyph v-if="c.kind === 'room'" :room-id="c.id" :custom="c.customIcon" :fallback="c.icon" />
                <template v-else>{{ c.icon }}</template>
              </span>
              <span class="ds-pick-name">{{ c.name }}</span>
              <span v-if="c.kind === 'app'" class="ds-pick-tag">App</span>
              <span v-if="has(c)" class="ds-pick-flag">✓</span>
            </button>
          </div>
          <button v-if="!q && filtered.length > pickCap && !showAll" class="ds-pick-more"
            @click="showAll = true">展开全部 {{ filtered.length }} 项</button>
        </div>

        <div v-if="showStyle" class="ds-style">
          <div class="ds-style-row">
            <span class="ds-style-label">图标</span>
            <button v-for="e in DESK_ICON_PRESETS" :key="e" class="ds-emoji"
              :class="{ 'is-on': current.icon === e }" @click="setIcon(e)">{{ e }}</button>
          </div>
          <div class="ds-style-row">
            <span class="ds-style-label">主色</span>
            <button v-for="c in DESK_ACCENT_PRESETS" :key="c" class="ds-swatch"
              :class="{ 'is-on': current.accent === c }" :style="{ background: c }"
              :title="c" @click="setAccent(c)" />
          </div>
          <div class="ds-style-row">
            <span class="ds-style-label">壁纸</span>
            <button v-for="w in DESK_WALLPAPER_PRESETS" :key="w.id" class="ds-wallpaper"
              :class="{ 'is-on': (current.look?.wallpaper ?? '') === w.value }"
              :style="w.value ? { backgroundImage: w.value } : {}"
              :title="w.label" @click="setLook({ wallpaper: w.value })">{{ w.label }}</button>
          </div>
          <div class="ds-style-row">
            <span class="ds-style-label">布局</span>
            <button v-for="l in DESK_LAYOUTS" :key="l.id" class="ds-seg"
              :class="{ 'is-on': (current.look?.layout ?? 'grid') === l.id }"
              @click="setLook({ layout: l.id })">{{ l.label }}</button>
          </div>
          <div class="ds-style-row ds-share-row">
            <span class="ds-style-label">分享</span>
            <button class="ds-seg" title="把本空间的装扮导出为本地 JSON 文件（不联网）" @click="shareOut">⬆ 导出</button>
            <button class="ds-seg" title="从本地 JSON 文件导入一个空间（不联网）" @click="shareIn">⬇ 导入</button>
            <button class="ds-seg" title="复制主题 JSON 到剪贴板（手机端免文件选择器）" @click="copyShare">⧉ 复制</button>
            <button class="ds-seg" title="从剪贴板粘贴主题 JSON 导入" @click="pasteShare">📋 粘贴</button>
            <input ref="fileInput" class="ds-file-input" type="file" accept=".json,application/json"
              aria-label="选择空间主题 JSON 文件" @change="onShareFile" />
          </div>
          <p v-if="shareHint" class="ds-style-hint">{{ shareHint }}</p>
          <p class="ds-style-hint">装扮只作用于应用内空间，不改动手机系统桌面；分享仅走本地文件/剪贴板。</p>
        </div>

        <!-- 单项配置：置顶 / 备注 / 专属色（游戏空间「常用置顶 + 单独调校」） -->
        <div v-if="configItem" class="ds-config">
          <div class="ds-config-head">
            <strong>配置「{{ configItem.name }}」</strong>
            <button class="hf-btn" title="关闭" @click="configItem = null"><UiIcon name="close" /></button>
          </div>
          <div class="ds-config-row">
            <span class="ds-style-label">置顶</span>
            <button class="ds-seg" :class="{ 'is-on': !!itemCfg.pinned }"
              @click="setItemCfg({ pinned: !itemCfg.pinned })">
              {{ itemCfg.pinned ? '已置顶 ★' : '取消置顶 ☆' }}
            </button>
          </div>
          <div class="ds-config-row">
            <label class="ds-style-label" for="ds-item-note">备注</label>
            <input id="ds-item-note" v-model="noteDraft" class="ds-note-input"
              maxlength="40" placeholder="仅本空间可见（最多 40 字）"
              @change="commitNote" @keydown.enter="commitNote" />
          </div>
          <div class="ds-config-row">
            <span class="ds-style-label">专属色</span>
            <button v-for="c in DESK_ACCENT_PRESETS" :key="c" class="ds-swatch"
              :class="{ 'is-on': itemCfg.color === c }" :style="{ background: c }"
              :title="c" @click="setItemCfg({ color: c })" />
            <button class="ds-seg" @click="setItemCfg({ color: '' })">还原</button>
          </div>
          <button class="ds-seg ds-config-clear" @click="clearCfg">清除本项全部配置</button>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
// ============================================================
// 桌面收纳空间（DeskSpaces）
// 安卓桌面文件夹 / 「游戏空间」式：桌面一排收纳图标，点开是只装着
// 指定房间的独立空间；可全屏进入（带空间主色氛围）。
// 数据只存房间 ID 引用，房间改名换图标后空间内自动跟随。
// ============================================================
import { computed, ref, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import RoomGlyph from './RoomGlyph.vue'
import {
  useDeskSpaces, DESK_ICON_PRESETS, DESK_ACCENT_PRESETS,
  DESK_WALLPAPER_PRESETS, DESK_LAYOUTS,
} from '../modules/desk'
import type { DeskItem, DeskSpace, DeskSpaceLook } from '../modules/desk'
import { launchExec } from '../modules/launcher/open'
import { refreshShortcutList } from '../modules/desktop-shortcut'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'
import { useAppearance } from '../modules/customization'
import { useDeskShortcut } from '../modules/desk/use-desk-shortcut'
import { useDeskShare } from '../modules/desk/use-desk-share'
import { useDeskUndo } from '../modules/desk/use-desk-undo'
import { useDeskItemConfig } from '../modules/desk/use-desk-item-config'

const {
  spaces, candidates, itemsOf, createSpace, renameSpace,
  setSpaceIcon, setSpaceAccent, setSpaceLook, setItemConfig, clearItemConfig,
  removeSpace, restoreSpace, toggleItem, hasItem, removeItem,
  collectFrequentRooms, importSpaceShare, getSpace,
} = useDeskSpaces()

const router = useRouter()
const route = useRoute()

const openId = ref<string | null>(null)
const full = ref(false)
const showPicker = ref(false)
const showStyle = ref(false)
const showAll = ref(false)
const q = ref('')
const name = ref('')
const configItem = ref<DeskItem | null>(null)
const quickHint = ref('')

const current = computed(() => (openId.value ? getSpace(openId.value) : undefined))
const items = computed<DeskItem[]>(() => (current.value ? itemsOf(current.value) : []))

// 进入动效：默认关闭（useAppearance 持久化）；用 key 触发每次打开重播；尊重系统减少动态偏好。
const { deskEnterAnim } = useAppearance()
const deskEnter = computed(() => deskEnterAnim.value === true)
const reducedMotion = ref(false)
const animKey = ref(0)
let motionQuery: MediaQueryList | null = null
function onMotionChange(ev: MediaQueryListEvent | MediaQueryList) { reducedMotion.value = ev.matches }

function open(id: string) {
  animKey.value += 1
  openId.value = id
  name.value = getSpace(id)?.name ?? ''
  full.value = false
  showPicker.value = false
  showStyle.value = false
  showAll.value = false
  configItem.value = null
  confirmDel.value = false
  q.value = ''
  quickHint.value = ''
}
function close() {
  openId.value = null
  full.value = false
  configItem.value = null
  confirmDel.value = false
}

// ---- 逻辑簇（注入共享状态，useDeskSpaces 仅此一处实例化） ----
const shortcut = useDeskShortcut({ current })
const { canPin, pinned, pinHint, spaceRoute, togglePin } = shortcut
const itemConfig = useDeskItemConfig({ openId, configItem, items, setItemConfig, clearItemConfig, toggleItem, hasItem, removeItem })
const { noteDraft, itemCfg, openItemConfig, setItemCfg, commitNote, clearCfg, toggle, has, takeOut } = itemConfig
const share = useDeskShare({ current, open, showStyle, importSpaceShare })
const { shareHint, fileInput, shareOut, shareIn, onShareFile, copyShare, pasteShare } = share
const undo = useDeskUndo({ current, spaces, canPin, pinned, spaceRoute, close, removeSpace, restoreSpace })
const { confirmDel, undoState, clearUndo, askDelete, cancelDelete, confirmDelete, undoDelete } = undo

// Esc 关闭契约：删除确认 → 单项配置 → 全屏空间 / 气泡面板，逐层退出
useEscapeDismiss(() => !!current.value, () => {
  if (confirmDel.value) { confirmDel.value = false; return }
  if (configItem.value) { configItem.value = null; return }
  close()
})
useBodyScrollLock(() => !!current.value)

const filtered = computed<DeskItem[]>(() => {
  const k = q.value.trim().toLowerCase()
  if (!k) return candidates.value
  return candidates.value.filter(c => c.name.toLowerCase().includes(k))
})
const pickCap = 150
const visiblePicks = computed<DeskItem[]>(() => {
  const list = filtered.value
  if (!q.value.trim() && !showAll.value && list.length > pickCap) return list.slice(0, pickCap)
  return list
})
function previewOf(s: DeskSpace): DeskItem[] { return itemsOf(s).slice(0, 4) }

function create() {
  const s = createSpace()
  open(s.id)
  showPicker.value = true
}
function commitName() {
  if (openId.value) renameSpace(openId.value, name.value)
}
function quickCollect() {
  if (!openId.value) return
  const n = collectFrequentRooms(openId.value)
  quickHint.value = n > 0 ? `已收纳 ${n} 个常去房间，可继续手动增减` : '暂无可新增的常去房间'
}
function setIcon(icon: string) { if (openId.value) setSpaceIcon(openId.value, icon) }
function setAccent(accent: string) { if (openId.value) setSpaceAccent(openId.value, accent) }
function setLook(patch: Partial<DeskSpaceLook>) { if (openId.value) setSpaceLook(openId.value, patch) }
function go(it: DeskItem) {
  close()
  if (it.kind === 'app' && it.launch) { void launchExec(it.launch); return }
  if (it.path) void router.push(it.path)
}

let stopShortcutWatch: (() => void) | null = null
onMounted(async () => {
  if (typeof window !== 'undefined' && window.matchMedia) {
    motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    onMotionChange(motionQuery)
    motionQuery.addEventListener?.('change', onMotionChange)
  }
  if (canPin) await refreshShortcutList()
  const fromRoute = route.query.desk
  if (typeof fromRoute === 'string' && getSpace(fromRoute)) open(fromRoute)
  const { watchOpenRoom } = await import('../modules/desktop-shortcut')
  stopShortcutWatch = await watchOpenRoom((room) => {
    try {
      const url = new URL(room, 'http://local')
      if (url.pathname === '/home-space') {
        const id = url.searchParams.get('desk')
        if (id && getSpace(id)) open(id)
      } else {
        void router.push(room)
      }
    } catch { /* 非法目标路由：忽略 */ }
  })
})
onUnmounted(() => {
  motionQuery?.removeEventListener?.('change', onMotionChange)
  motionQuery = null
  stopShortcutWatch?.()
  stopShortcutWatch = null
  clearUndo()
})
watch(() => route.query.desk, (id) => {
  if (typeof id === 'string' && id && getSpace(id)) open(id)
})
</script>


<style scoped>
.desk-spaces { width: 100%; }

/* ---- 桌面条 ---- */
.ds-rail {
  display: flex; align-items: flex-end; gap: var(--hf-s-md); flex-wrap: wrap;
  padding: var(--hf-s-xs) var(--hf-s-xxs) var(--hf-s-sm);
}
.ds-folder {
  position: relative; width: 74px; padding: var(--hf-s-sm) var(--hf-s-xs) var(--hf-s-xs); border-radius: var(--hf-r-lg);
  border: 1px solid rgba(150, 170, 210, .16);
  background: rgba(24, 30, 48, .6);
  backdrop-filter: blur(10px);
  color: inherit; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xs);
  transition: transform calc(var(--hf-motion-sm) - 10ms) var(--hf-ease-base), border-color calc(var(--hf-motion-sm) - 10ms) var(--hf-ease-base), background calc(var(--hf-motion-sm) - 10ms) var(--hf-ease-base);
}
.ds-folder:hover {
  transform: translateY(-2px);
  border-color: var(--ds-accent, #c49a6a);
  background: rgba(38, 46, 68, .72);
}
.ds-folder-grid {
  display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--hf-s-xxs);
  width: 46px; height: 46px; padding: var(--hf-s-xs); border-radius: var(--hf-r-md);
  background: rgba(var(--hf-black-rgb), .22);
}
.ds-cell { display: grid; place-items: center; font-size: var(--hf-f-base); }
.ds-cell-empty { opacity: .18; }
.ds-folder-name {
  font-size: var(--hf-f-xs); max-width: 100%; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; opacity: .85;
}
.ds-folder-count {
  position: absolute; top: var(--hf-s-xs); right: 5px; font-size: var(--hf-f-micro);
  padding: 0 var(--hf-s-xs); border-radius: var(--hf-r-sm); background: var(--hf-overlay-black-9); opacity: .6;
}
.ds-new {
  width: 74px; padding: var(--hf-s-sm) var(--hf-s-xs); border-radius: var(--hf-r-lg);
  border: 1px dashed rgba(150, 170, 210, .3); background: transparent;
  color: rgb(var(--hf-ink-warm-138-148-173-rgb)); cursor: pointer; display: flex; flex-direction: column;
  align-items: center; gap: var(--hf-s-xxs);
}
.ds-new:hover { border-color: var(--accent, #c49a6a); color: #dbe3f7; }
.ds-new-plus { font-size: var(--hf-f-lg); line-height: 1; }
.ds-new-text { font-size: var(--hf-f-xs); }

/* ---- 打开的空间 ---- */
.ds-mask {
  position: fixed; inset: 0; z-index: calc(var(--hf-z-panel) + 20); display: grid; place-items: center;
  background: rgba(8, 10, 18, .55); backdrop-filter: blur(2px);
}
.ds-panel {
  width: min(560px, 92vw); max-height: 82vh; overflow-y: auto;
  border-radius: var(--hf-r-lg); padding: var(--hf-s-md) var(--hf-s-lg) var(--hf-s-lg);
  background: #1b2132;
  border: 1px solid color-mix(in srgb, var(--ds-accent, #c49a6a) 38%, transparent);
  box-shadow: 0 24px 60px rgba(0, 0, 0, .5);
  color: var(--text-primary, #e8edf5);
  display: flex; flex-direction: column; gap: var(--hf-s-md);
}
/* 全屏：空间主色氛围（游戏空间式） */
.ds-mask-full { background: rgba(6, 8, 14, .8); }
.ds-panel-full {
  width: min(920px, 96vw); height: 92vh; max-height: none;
  background:
    radial-gradient(120% 80% at 50% 0%, color-mix(in srgb, var(--ds-accent, #c49a6a) 16%, transparent) 0%, transparent 60%),
    #1b2132;
}

.ds-head { display: flex; align-items: center; gap: var(--hf-s-sm); flex: none; }
.ds-head-icon { font-size: var(--hf-icon-md); }
.ds-name {
  flex: 1; min-width: 0; padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm); font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold);
  background: var(--hf-overlay-white-3); border: 1px solid transparent; color: inherit;
}
.ds-name:hover, .ds-name:focus { border-color: color-mix(in srgb, var(--ds-accent, #c49a6a) 45%, transparent); outline: none; }
.ds-count { font-size: var(--hf-f-xs); opacity: .55; }
.ds-btn {
  width: 28px; height: 28px; border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), .18);
  background: var(--hf-overlay-white-2); color: var(--accent-text); font-size: var(--hf-f-sm); cursor: pointer; line-height: 1;
}
.ds-btn:hover { background: rgba(var(--accent-rgb), .18); color: var(--hf-white); }
.ds-btn-danger:hover { background: rgba(var(--danger-rgb), .22); color: var(--danger); }

/* 删除二次确认 + 撤销条（键盘可达：按钮均有可见焦点） */
.ds-del-confirm {
  display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap;
  padding: var(--hf-s-sm); border-radius: var(--hf-r-md);
  border: 1px solid rgba(220, 90, 90, .45); background: rgba(220, 90, 90, .1);
  font-size: var(--hf-f-xs); line-height: 1.5;
}
.ds-del-confirm > span { flex: 1; min-width: 160px; }
.ds-del-yes { border-color: rgba(220, 90, 90, .6); color: #ff9f9f; }
.ds-del-yes:hover { background: rgba(220, 90, 90, .22); }
.ds-undo {
  display: flex; align-items: center; gap: var(--hf-s-sm);
  margin: 0 var(--hf-s-lg) var(--hf-s-sm); padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-md); border: 1px solid rgba(150, 170, 210, .26);
  background: rgba(24, 30, 48, .82);
  font-size: var(--hf-f-xs); color: var(--text-primary, #e8edf5);
}
.ds-undo-btn {
  padding: 1px var(--hf-s-sm); border-radius: var(--hf-r-xs); cursor: pointer;
  border: 1px solid var(--ds-accent, #c49a6a); background: color-mix(in srgb, var(--ds-accent, #c49a6a) 20%, transparent);
  color: inherit; font-size: var(--hf-f-xs);
}
.ds-undo-close {
  margin-left: auto; width: 20px; height: 20px; border-radius: var(--hf-r-xs); cursor: pointer;
  border: 1px solid transparent; background: transparent; color: inherit; font-size: var(--hf-f-micro);
}
.ds-undo-close:hover { background: var(--hf-overlay-white-5); }

.ds-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(88px, 1fr)); gap: var(--hf-s-sm);
}
.ds-cell-wrap { position: relative; }
.ds-item {
  position: relative; width: 100%; padding: var(--hf-s-md) var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-lg);
  border: 1px solid rgba(150, 170, 210, .14); background: rgba(var(--hf-white-rgb), .035);
  color: inherit; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xs);
  transition: transform calc(var(--hf-motion-sm) - 30ms) var(--hf-ease-base), border-color calc(var(--hf-motion-sm) - 30ms) var(--hf-ease-base), background calc(var(--hf-motion-sm) - 30ms) var(--hf-ease-base);
}
.ds-item:hover {
  transform: translateY(-2px);
  border-color: var(--c, #c49a6a); background: var(--hf-overlay-white-5);
}
.ds-item-icon {
  width: 38px; height: 38px; border-radius: var(--hf-r-md); display: grid; place-items: center; font-size: var(--hf-icon-md);
  background: color-mix(in srgb, var(--c, #c49a6a) 18%, transparent);
}
.ds-item-name {
  font-size: var(--hf-f-xs); max-width: 100%; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; opacity: .8;
}
.ds-item-out {
  position: absolute; top: 3px; right: var(--hf-s-xs); width: 18px; height: 18px; border-radius: var(--hf-r-xs);
  display: grid; place-items: center; font-size: var(--hf-f-micro); color: rgb(var(--hf-ink-warm-138-148-173-rgb)); opacity: 0;
}
.ds-cell-wrap:hover .ds-item-out, .ds-item-out:focus-visible { opacity: 1; }
.ds-item-out:hover { background: rgba(220, 90, 90, .25); color: #ff9f9f; }

/* 单项配置：置顶标记 / 备注 / 配置入口（触屏常显，桌面 hover 增强） */
.ds-cell-wrap.is-pinned .ds-item {
  border-color: color-mix(in srgb, var(--ds-accent, #c49a6a) 55%, transparent);
}
.ds-item-pin {
  position: absolute; top: 3px; left: var(--hf-s-xs); font-size: var(--hf-f-micro);
  color: var(--ds-accent, #c49a6a);
}
.ds-item-note {
  max-width: 100%; font-size: var(--hf-f-micro); opacity: .58;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.ds-item-cfg {
  position: absolute; top: 3px; left: 50%; transform: translateX(-50%);
  width: 18px; height: 18px; border-radius: var(--hf-r-xs); display: grid; place-items: center;
  font-size: var(--hf-f-micro); color: #b6c0d8; opacity: .45;
}
.ds-cell-wrap:hover .ds-item-cfg, .ds-item-cfg:focus-visible { opacity: 1; }
.ds-item-cfg:hover { background: rgba(120, 140, 200, .22); }
/* 触屏设备（hover:none）：移出✕/配置⚙ 原本 hover 才显，手机上点不到。
   触屏常显并放大点击区（24px），桌面端仍走上面的 hover 增强，零行为变化。 */
@media (hover: none) {
  .ds-item-out, .ds-item-cfg {
    opacity: 1; width: 24px; height: 24px;
    background: rgba(10, 12, 20, .55);
  }
}

/* 布局：列表 / 紧凑（默认宫格零变化） */
.ds-layout-list .ds-grid { grid-template-columns: 1fr; }
.ds-layout-list .ds-item { flex-direction: row; justify-content: flex-start; padding: var(--hf-s-xs) var(--hf-s-sm); }
.ds-layout-list .ds-item-name { flex: 1; }
.ds-layout-compact .ds-grid { grid-template-columns: repeat(auto-fill, minmax(64px, 1fr)); gap: var(--hf-s-xs); }
.ds-layout-compact .ds-item { padding: var(--hf-s-xs); gap: 2px; }
.ds-layout-compact .ds-item-icon { width: 30px; height: 30px; font-size: var(--hf-f-base); }

.ds-empty { grid-column: 1 / -1; margin: var(--hf-s-md) 0; font-size: var(--hf-f-sm); opacity: .6; text-align: center; }
/* 快捷方式创建失败的行内提示（不弹 toast，贴在面板里更易对照） */
.ds-pinhint {
  grid-column: 1 / -1; margin: var(--hf-s-sm) 0 0; font-size: var(--hf-f-xs); line-height: 1.5;
  color: #d8a0a0; opacity: .85;
}

.ds-foot { display: flex; gap: var(--hf-s-sm); flex: none; }
.ds-foot-btn {
  padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-pill); border: 1px solid rgba(var(--accent-rgb), .2);
  background: var(--hf-overlay-white-2); color: var(--accent-text); font-size: var(--hf-f-xs); cursor: pointer;
}
.ds-foot-btn:hover, .ds-foot-btn.is-on { background: color-mix(in srgb, var(--ds-accent, #c49a6a) 22%, transparent); border-color: var(--ds-accent, #c49a6a); color: var(--hf-white); }

.ds-picker, .ds-style {
  border-top: 1px solid rgba(150, 170, 210, .12); padding-top: var(--hf-s-md);
  display: flex; flex-direction: column; gap: var(--hf-s-sm);
}
.ds-picker-head { display: flex; align-items: center; gap: var(--hf-s-sm); }
.ds-search-wrap { position: relative; flex: 1; min-width: 0; }
.ds-search {
  width: 100%; padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); font-size: var(--hf-f-sm);
  background: var(--hf-overlay-white-3); border: 1px solid var(--hf-overlay-white-7); color: inherit;
}
/* 搜索清空：输入框有值时出现，键盘可达 */
.ds-search-clear {
  position: absolute; top: 50%; right: var(--hf-s-xs); transform: translateY(-50%);
  width: 20px; height: 20px; border-radius: 50%; cursor: pointer;
  border: 1px solid transparent; background: var(--hf-overlay-white-10, rgba(255,255,255,.12));
  color: inherit; font-size: var(--hf-f-micro); line-height: 1;
}
.ds-search-clear:hover, .ds-search-clear:focus-visible { background: rgba(120, 140, 200, .3); }
.ds-pick-count { font-size: var(--hf-f-xs); opacity: .55; white-space: nowrap; }
.ds-quick-btn { white-space: nowrap; flex: none; }
.ds-pick-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: var(--hf-s-xs); max-height: 300px; overflow-y: auto; }
.ds-pick {
  display: flex; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm);
  border: 1px solid rgba(150, 170, 210, .14); background: var(--bg-surface);
  color: #b6c0d8; font-size: var(--hf-f-xs); cursor: pointer; text-align: left;
  /* 长列表（200+ 项）滚动性能：离屏项跳过布局/绘制 */
  content-visibility: auto; contain-intrinsic-size: auto 32px;
}
.ds-pick:hover { background: rgba(120, 140, 200, .14); color: var(--hf-white); }
.ds-pick.is-in { border-color: var(--ds-accent, #c49a6a); background: color-mix(in srgb, var(--ds-accent, #c49a6a) 16%, transparent); color: var(--hf-white); }
.ds-pick-icon { font-size: var(--hf-icon-micro); }
.ds-pick-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ds-pick-tag { font-size: var(--hf-f-micro); padding: 0 var(--hf-s-xs); border-radius: var(--hf-r-xs); background: rgba(124, 141, 181, .3); color: #cdd6ec; opacity: .8; }
.ds-pick-flag { font-size: var(--hf-f-xs); opacity: .8; }
.ds-pick-more {
  margin: var(--hf-s-xxs) auto 0; padding: var(--hf-s-xs) var(--hf-s-lg); border-radius: var(--hf-r-pill);
  border: 1px solid rgba(150, 170, 210, .2); background: var(--hf-overlay-white-2);
  color: #c6d0e8; font-size: var(--hf-f-xs); cursor: pointer;
}
.ds-pick-more:hover { background: color-mix(in srgb, var(--ds-accent, #c49a6a) 22%, transparent); border-color: var(--ds-accent, #c49a6a); color: var(--hf-white); }

.ds-style-row { display: flex; align-items: center; gap: var(--hf-s-xs); flex-wrap: wrap; }
.ds-style-label { font-size: var(--hf-f-xs); opacity: .6; width: 34px; flex: none; }
.ds-emoji {
  width: 30px; height: 30px; border-radius: var(--hf-r-sm); border: 1px solid rgba(150, 170, 210, .14);
  background: var(--bg-surface); font-size: var(--hf-icon-micro); cursor: pointer; line-height: 1;
}
.ds-emoji.is-on { border-color: var(--ds-accent, #c49a6a); background: color-mix(in srgb, var(--ds-accent, #c49a6a) 22%, transparent); }
.ds-swatch {
  width: 24px; height: 24px; border-radius: 50%; border: 2px solid transparent; cursor: pointer;
}
.ds-swatch.is-on { border-color: var(--hf-white); }

/* 外观装扮：壁纸 / 布局分段按钮 */
.ds-wallpaper {
  width: 44px; height: 26px; border-radius: var(--hf-r-xs); cursor: pointer;
  border: 1px solid rgba(150, 170, 210, .22); background-size: cover; background-position: center;
  font-size: var(--hf-f-micro); color: #e8edf5; text-shadow: 0 1px 2px rgba(0, 0, 0, .6);
}
.ds-wallpaper.is-on { border-color: var(--ds-accent, #c49a6a); box-shadow: 0 0 0 1px var(--ds-accent, #c49a6a); }
.ds-seg {
  padding: 2px var(--hf-s-sm); border-radius: var(--hf-r-xs); cursor: pointer;
  border: 1px solid rgba(150, 170, 210, .18); background: var(--hf-overlay-white-2);
  color: #b6c0d8; font-size: var(--hf-f-xs);
}
.ds-seg:hover { background: rgba(120, 140, 200, .16); }
.ds-seg.is-on {
  border-color: var(--ds-accent, #c49a6a); color: var(--hf-white);
  background: color-mix(in srgb, var(--ds-accent, #c49a6a) 22%, transparent);
}
.ds-style-hint { margin: 0; font-size: var(--hf-f-micro); opacity: .52; }
.ds-share-row { margin-top: var(--hf-s-xxs); }
.ds-file-input { display: none; }

/* 进入动效（默认关闭；开关打开且系统未减动时才生效） */
.ds-panel { position: relative; overflow: hidden; }
.ds-halo {
  position: absolute; inset: -20% 10% auto; height: 60%; pointer-events: none; z-index: 0;
  background: radial-gradient(60% 100% at 50% 0%, color-mix(in srgb, var(--ds-accent, #c49a6a) 45%, transparent), transparent 70%);
  animation: ds-halo-spread 900ms var(--hf-ease-base) both;
}
.ds-enter > *:not(.ds-halo) { position: relative; z-index: 1; }
.ds-enter .ds-cell-wrap {
  animation: ds-item-rise 420ms var(--hf-ease-base) both;
  animation-delay: calc(var(--i, 0) * 45ms);
}
.ds-enter .ds-cell-wrap:nth-child(1) { --i: 0; }
.ds-enter .ds-cell-wrap:nth-child(2) { --i: 1; }
.ds-enter .ds-cell-wrap:nth-child(3) { --i: 2; }
.ds-enter .ds-cell-wrap:nth-child(4) { --i: 3; }
.ds-enter .ds-cell-wrap:nth-child(5) { --i: 4; }
.ds-enter .ds-cell-wrap:nth-child(6) { --i: 5; }
.ds-enter .ds-cell-wrap:nth-child(n+7) { --i: 6; }
@media (prefers-reduced-motion: reduce) {
  .ds-halo, .ds-enter .ds-cell-wrap { animation: none !important; }
}

/* 单项配置面板 */
.ds-config {
  display: flex; flex-direction: column; gap: var(--hf-s-xs);
  padding: var(--hf-s-sm); border-radius: var(--hf-r-md);
  background: rgba(120, 140, 200, .08); border: 1px solid rgba(150, 170, 210, .14);
}
.ds-config-head { display: flex; align-items: center; justify-content: space-between; font-size: var(--hf-f-sm); }
.ds-config-row { display: flex; align-items: center; gap: var(--hf-s-xs); flex-wrap: wrap; }
.ds-note-input {
  flex: 1; min-width: 140px; padding: 2px var(--hf-s-xs); border-radius: var(--hf-r-xs);
  border: 1px solid rgba(150, 170, 210, .18); background: var(--hf-overlay-white-2);
  color: inherit; font-size: var(--hf-f-xs);
}
.ds-config-clear { align-self: flex-start; }

@media (max-width: 639px) {
  .ds-folder, .ds-new { width: 64px; }
  .ds-folder-grid { width: 40px; height: 40px; }
  .ds-grid { grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); }
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .ds-new-plus { color: #4a5a8c; }
[data-bg="light"] .ds-new-text { color: #4a5a8c; }
</style>
