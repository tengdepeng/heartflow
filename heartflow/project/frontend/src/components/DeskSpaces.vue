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

      <button class="ds-new" title="新建收纳空间" @click="create">
        <span class="ds-new-plus">＋</span>
        <span class="ds-new-text">空间</span>
      </button>
    </div>

    <!-- 打开的空间：气泡面板 / 全屏空间（游戏空间式） -->
    <div v-if="current" class="ds-mask" :class="{ 'ds-mask-full': full }" @click.self="close">
      <section class="ds-panel" :class="{ 'ds-panel-full': full }" :style="{ '--ds-accent': current.accent }">
        <header class="ds-head">
          <span class="ds-head-icon">{{ current.icon }}</span>
          <input v-model="name" class="ds-name" aria-label="空间名称"
            @change="commitName" @keydown.enter="commitName" />
          <span class="ds-count">{{ items.length }} 项</span>
          <button
            v-if="canPin"
            class="ds-btn"
            :title="pinned ? '移除本空间的桌面快捷方式' : '在 Windows 桌面创建本空间的快捷方式'"
            @click="togglePin"
          >
            {{ pinned ? '★' : '☆' }}
          </button>
          <button class="ds-btn" :title="full ? '退出全屏' : '全屏进入'" @click="full = !full">
            {{ full ? '⤡' : '⛶' }}
          </button>
          <button class="ds-btn ds-btn-danger" title="删除空间" @click="del">🗑</button>
          <button class="ds-btn" title="关闭" @click="close">✕</button>
        </header>

        <div class="ds-grid">
          <div v-for="it in items" :key="it.id" class="ds-cell-wrap">
            <button class="ds-item" :title="it.name" @click="go(it)">
              <span class="ds-item-icon" :style="{ '--c': it.color }">
                <RoomGlyph v-if="it.kind === 'room'" :room-id="it.id" :custom="it.customIcon" :fallback="it.icon" />
                <template v-else>{{ it.icon }}</template>
              </span>
              <span class="ds-item-name">{{ it.name }}</span>
            </button>
            <button class="ds-item-out" :title="`移出「${it.name}」`" @click="takeOut(it)">✕</button>
          </div>
          <p v-if="!items.length" class="ds-empty">
            这个空间还空着，点下面「收纳」，把常用的房间或电脑/手机里已装的 App 收进来。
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
            <input v-model="q" class="ds-search" placeholder="搜索房间 / 应用…" />
            <span class="ds-pick-count">{{ candidates.length }} 项可收纳</span>
          </div>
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
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
// ============================================================
// 桌面收纳空间（DeskSpaces）
// 安卓桌面文件夹 / 「游戏空间」式：桌面一排收纳图标，点开是只装着
// 指定房间的独立空间；可全屏进入（带空间主色氛围）。
// 数据只存房间 ID 引用，房间改名换图标后空间内自动跟随。
// ============================================================
import { computed, ref, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import RoomGlyph from './RoomGlyph.vue'
import { useDeskSpaces, DESK_ICON_PRESETS, DESK_ACCENT_PRESETS } from '../modules/desk'
import type { DeskItem, DeskSpace } from '../modules/desk'
import { launchExec } from '../modules/launcher/open'
import {
  createShortcutForRoom,
  removeDesktopShortcut,
  isShortcutSupported,
  refreshShortcutList,
  hasShortcutFor,
} from '../modules/desktop-shortcut'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'

const {
  spaces, candidates, itemsOf, createSpace, renameSpace,
  setSpaceIcon, setSpaceAccent, removeSpace, toggleItem, hasItem, removeItem, getSpace,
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

const current = computed(() => (openId.value ? getSpace(openId.value) : undefined))
const items = computed<DeskItem[]>(() => (current.value ? itemsOf(current.value) : []))

/**
 * 候选过滤：房间图 + 系统已装应用可到 200+ 项，不砍条数；
 * 搜索即时收窄。空搜索即全量候选。
 */
const filtered = computed<DeskItem[]>(() => {
  const k = q.value.trim().toLowerCase()
  if (!k) return candidates.value
  return candidates.value.filter(c => c.name.toLowerCase().includes(k))
})

/**
 * 长列表性能折叠：未搜索且候选超过 pickCap 时，先渲染前 pickCap 项，
 * 配合 .ds-pick 的 content-visibility:auto，保证 200+ 项首屏不卡；
 * 点「展开全部」或输入搜索即呈现完整结果。
 */
const pickCap = 150
const visiblePicks = computed<DeskItem[]>(() => {
  const list = filtered.value
  if (!q.value.trim() && !showAll.value && list.length > pickCap) {
    return list.slice(0, pickCap)
  }
  return list
})

/** 文件夹缩略：取前 4 个收纳项 */
function previewOf(s: DeskSpace): DeskItem[] {
  return itemsOf(s).slice(0, 4)
}

function open(id: string) {
  openId.value = id
  name.value = getSpace(id)?.name ?? ''
  full.value = false
  showPicker.value = false
  showStyle.value = false
  showAll.value = false
  q.value = ''
}
function close() {
  openId.value = null
  full.value = false
}

// Esc 关闭契约：全屏空间 / 气泡面板均可用 Esc 退出
useEscapeDismiss(() => !!current.value, close)
function create() {
  const s = createSpace()
  open(s.id)
  showPicker.value = true
}
function commitName() {
  if (openId.value) renameSpace(openId.value, name.value)
}
function del() {
  if (!openId.value) return
  removeSpace(openId.value)
  close()
}
function setIcon(icon: string) {
  if (openId.value) setSpaceIcon(openId.value, icon)
}
function setAccent(accent: string) {
  if (openId.value) setSpaceAccent(openId.value, accent)
}
function toggle(it: DeskItem) {
  if (openId.value) toggleItem(openId.value, it)
}
function has(it: DeskItem): boolean {
  return openId.value ? hasItem(openId.value, it) : false
}
function takeOut(it: DeskItem) {
  if (openId.value) removeItem(openId.value, it)
}
function go(it: DeskItem) {
  close()
  // 系统应用：直接启动（.lnk/.app 路径或安卓包名）
  if (it.kind === 'app' && it.launch) {
    void launchExec(it.launch)
    return
  }
  // 房间：跳转对应路由
  if (it.path) void router.push(it.path)
}

// ---- 桌面快捷方式（仅 Windows 桌面端；其余平台整段隐藏） ----

/** 当前平台是否可创建系统桌面快捷方式 */
const canPin = isShortcutSupported()

/** 当前空间是否已有快捷方式（列表在 onMounted 时刷新一次） */
const pinned = computed(() => {
  const s = current.value
  if (!s || !canPin) return false
  return hasShortcutFor(spaceRoute(s.id))
})

/**
 * 空间的桌面入口寻址：/home-space?desk=<id>。
 * 空间本身不是路由（是房间 ID 集合），故走 query 深链，
 * 与既有 /home-space?room= 同构。
 */
function spaceRoute(id: string): string {
  return `/home-space?desk=${encodeURIComponent(id)}`
}

const pinHint = ref('')

async function togglePin() {
  const s = current.value
  if (!s || !canPin) return
  pinHint.value = ''
  if (pinned.value) {
    const r = await removeDesktopShortcut(s.name, spaceRoute(s.id))
    if (!r.ok) pinHint.value = r.message || '移除失败'
  } else {
    // 图标取空间图标（emoji 字形 → 前端渲染成 ICO），空则用应用默认
    const r = await createShortcutForRoom(s.name, spaceRoute(s.id), s.icon)
    if (!r.ok) pinHint.value = r.message || '创建失败'
  }
  await refreshShortcutList()
}

// 桌面快捷方式二次启动 / 深链打开：?desk=<id> 自动展开对应空间
let stopShortcutWatch: (() => void) | null = null

onMounted(async () => {
  if (canPin) await refreshShortcutList()
  // 冷启动：命令行 --hf-room=/home-space?desk=xxx 直接展开
  const fromRoute = route.query.desk
  if (typeof fromRoute === 'string' && getSpace(fromRoute)) {
    open(fromRoute)
  }
  // 热接续：单实例插件转发的第二次启动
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
    } catch {
      // 非法目标路由：忽略，不打断主流程
    }
  })
})

onUnmounted(() => {
  stopShortcutWatch?.()
  stopShortcutWatch = null
})

// 路由变化时同步（用户手动改了地址栏 query）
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
  color: #8a94ad; cursor: pointer; display: flex; flex-direction: column;
  align-items: center; gap: var(--hf-s-xxs);
}
.ds-new:hover { border-color: var(--accent, #c49a6a); color: #dbe3f7; }
.ds-new-plus { font-size: var(--hf-f-lg); line-height: 1; }
.ds-new-text { font-size: var(--hf-f-xs); }

/* ---- 打开的空间 ---- */
.ds-mask {
  position: fixed; inset: 0; z-index: calc(var(--hf-z-panel) + 20); display: grid; place-items: center;
  background: rgba(8, 10, 18, .55); backdrop-filter: blur(3px);
}
.ds-panel {
  width: min(560px, 92vw); max-height: 82vh; overflow-y: auto;
  border-radius: var(--hf-r-lg); padding: var(--hf-s-md) var(--hf-s-lg) var(--hf-s-lg);
  background: #1b2132;
  border: 1px solid color-mix(in srgb, var(--ds-accent, #c49a6a) 38%, transparent);
  box-shadow: 0 24px 60px rgba(0, 0, 0, .5);
  color: var(--text-primary, #e8ecf6);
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
  width: 28px; height: 28px; border-radius: var(--hf-r-sm); border: 1px solid rgba(150, 170, 210, .18);
  background: var(--hf-overlay-white-2); color: #b6c0d8; font-size: var(--hf-f-sm); cursor: pointer; line-height: 1;
}
.ds-btn:hover { background: rgba(120, 140, 200, .18); color: var(--hf-white); }
.ds-btn-danger:hover { background: rgba(220, 90, 90, .22); color: #ff9f9f; }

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
  display: grid; place-items: center; font-size: var(--hf-f-micro); color: #8a94ad; opacity: 0;
}
.ds-cell-wrap:hover .ds-item-out { opacity: 1; }
.ds-item-out:hover { background: rgba(220, 90, 90, .25); color: #ff9f9f; }
.ds-empty { grid-column: 1 / -1; margin: var(--hf-s-md) 0; font-size: var(--hf-f-sm); opacity: .6; text-align: center; }
/* 快捷方式创建失败的行内提示（不弹 toast，贴在面板里更易对照） */
.ds-pinhint {
  grid-column: 1 / -1; margin: var(--hf-s-sm) 0 0; font-size: var(--hf-f-xs); line-height: 1.5;
  color: #d8a0a0; opacity: .85;
}

.ds-foot { display: flex; gap: var(--hf-s-sm); flex: none; }
.ds-foot-btn {
  padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-pill); border: 1px solid rgba(150, 170, 210, .2);
  background: var(--hf-overlay-white-2); color: #c6d0e8; font-size: var(--hf-f-xs); cursor: pointer;
}
.ds-foot-btn:hover, .ds-foot-btn.is-on { background: color-mix(in srgb, var(--ds-accent, #c49a6a) 22%, transparent); border-color: var(--ds-accent, #c49a6a); color: var(--hf-white); }

.ds-picker, .ds-style {
  border-top: 1px solid rgba(150, 170, 210, .12); padding-top: var(--hf-s-md);
  display: flex; flex-direction: column; gap: var(--hf-s-sm);
}
.ds-picker-head { display: flex; align-items: center; gap: var(--hf-s-sm); }
.ds-search {
  flex: 1; padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); font-size: var(--hf-f-sm);
  background: var(--hf-overlay-white-3); border: 1px solid var(--hf-overlay-white-7); color: inherit;
}
.ds-pick-count { font-size: var(--hf-f-xs); opacity: .55; white-space: nowrap; }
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
