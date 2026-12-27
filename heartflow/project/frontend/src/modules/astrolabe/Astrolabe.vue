<template>
  <Teleport to="body">
    <Transition name="astrolabe-fade">
      <div v-if="astrolabe.visibility.value.visible" :class="['astrolabe-overlay', 'theme-' + astrolabeTheme.scheme]" role="dialog" aria-modal="true" aria-label="天星盘" @click.self="onBackdropClick">
        <!-- 星辰背景 -->
        <div class="star-field" aria-hidden="true">
          <div v-for="n in 80" :key="'star-' + n" class="star" :style="astrolabe.starStyle(n)" />
        </div>

        <!-- 顶部统一 HUD：搜索 / 标题 / 关闭（2D 仅作 WebGL 不可用时的自动降级，不再单独放切换键） -->
        <div v-if="astrolabe.searchCollapsed.value" class="astro-hud-title" aria-hidden="true">
          <span class="hud-ornament">✦</span>
          <span class="hud-title-text">天星盘</span>
          <span class="hud-ornament">✦</span>
        </div>

        <!-- 真 3D 星球：房间分布在球面上，拖拽转动，点节点转到正面放大 -->
        <div v-if="!webglFailed" ref="scene3dRef" class="astrolabe-scene-3d" aria-label="三维房间星球">
          <div class="a3d-tip"><span class="tip-star" aria-hidden="true">✦</span>拖动旋转 · 点选聚焦 · 再点进入</div>
        </div>

        <!-- 2D 罗盘：仅 WebGL 不可用时自动降级显示 -->
        <div
          v-show="webglFailed"
          class="astrolabe-stage"
          :class="{ compact: astrolabe.compact.value, focusing: !!focusedRoomId }"
          :style="{
            '--stage-scale': astrolabe.stageScale.value,
            '--world-node-scale': astrolabe.worldNodeScale.value,
            '--orbit-angle': orbitAngle + 'deg',
          }"
        >
          <!-- 星盘罗盘环（随舞台等比缩放） -->
          <div class="astrolabe-bg" aria-hidden="true">
            <!-- 缓慢自转的星盘刻度环（天体运行纵深感）；方位十字与 N/S/E/W 保持静止 -->
            <div class="rings-layer">
              <!-- 外环刻度 -->
              <div class="ring ring-degrees">
                <div v-for="n in 72" :key="'deg-' + n" class="deg-tick" :style="astrolabe.degStyle(n, 72)" />
              </div>
              <!-- 主环 -->
              <div class="ring ring-outer" />
              <div class="ring ring-mid" />
              <div class="ring ring-inner" />
            </div>
            <!-- 方位十字线 -->
            <div class="compass-axis axis-h" />
            <div class="compass-axis axis-v" />
            <!-- 象限标记 -->
            <span class="compass-mark mark-n">N</span>
            <span class="compass-mark mark-s">S</span>
            <span class="compass-mark mark-e">E</span>
            <span class="compass-mark mark-w">W</span>
          </div>

          <!-- 连接线：主链路到中心 + 分支拓扑（父→子） -->
          <svg class="connection-lines" viewBox="0 0 500 500" aria-hidden="true">
            <circle cx="250" cy="250" r="3" fill="#d4a574" opacity="0.6" />
            <line
              v-for="(_, i) in astrolabe.mainPathRooms.value"
              :key="'line-main-' + i"
              :x1="250"
              :y1="250"
              :x2="astrolabe.mainPathCoord(i).x"
              :y2="astrolabe.mainPathCoord(i).y"
              stroke="rgba(var(--accent-rgb), 0.16)"
              stroke-width="0.5"
              stroke-dasharray="4 4"
            />
            <!-- 分支连线：每个世界房间从其 branchFrom 父节点连出，呈现「主链路→分支」星座结构。
                 默认极淡（0.07 / 0.35），悬停到相连节点时升亮（0.55 / 0.7）以凸显拓扑，保持整体克制。 -->
            <line
              v-for="bl in astrolabe.branchLines.value"
              :key="bl.key"
              :x1="bl.x1"
              :y1="bl.y1"
              :x2="bl.x2"
              :y2="bl.y2"
              :stroke-opacity="bl.active ? 0.55 : 0.07"
              :stroke-width="bl.active ? 0.7 : 0.35"
              stroke="rgba(var(--accent-rgb), 1)"
              stroke-dasharray="3 3"
            />
          </svg>

          <!-- 中心：心流（核心） -->
          <div
            class="astrolabe-center"
            role="button"
            tabindex="0"
            :aria-label="'返回心流首页'"
            @click="astrolabe.goTo('home')"
            @keydown.enter.prevent="astrolabe.goTo('home')"
            @keydown.space.prevent="astrolabe.goTo('home')"
          >
            <div class="center-core">
              <span class="center-icon">⊙</span>
            </div>
            <div class="center-ring-pulse" />
            <div class="center-ring-pulse ring-2" />
            <span class="center-label">心流</span>
            <p class="astrolabe-caption">✦ {{ astrolabe.mainPathRooms.value.length }} 主链路 · 1 家 · {{ astrolabe.worldRooms.value.length }} 世界房间 · 悬停看名</p>
          </div>

          <!-- 天体运行：主链路 + 世界房间整体缓慢公转；节点内容反向自转保持文字正立 -->
          <div class="orbit-group">
            <!-- 主链路房间：内环（星座链） -->
            <div
              v-for="(room, i) in astrolabe.mainPathRooms.value"
              :key="room.id"
              class="astrolabe-node node-main"
              :class="{ 'node-active': astrolabe.activeRoomId.value === room.id }"
              :style="astrolabe.mainPathStyle(i)"
              role="button"
              tabindex="0"
              :aria-label="'前往 ' + room.name"
              @click="astrolabe.goTo(room.id)"
              @keydown.enter.prevent="astrolabe.goTo(room.id)"
              @keydown.space.prevent="astrolabe.goTo(room.id)"
              @mouseenter="astrolabe.setHoveredRoom(room.id)"
              @mouseleave="astrolabe.clearHovered()"
            >
              <span class="node-glow" />
              <div class="node-content">
                <RoomGlyph class="node-icon" :room-id="room.id" :fallback="room.icon" size="1em" />
                <span class="node-label">{{ room.name }}</span>
              </div>
            </div>

            <!-- 世界房间：外环星座 -->
            <div
              v-for="(room, i) in astrolabe.worldRooms.value"
              :key="room.id"
              class="astrolabe-node node-world"
              :class="{ 'node-active': astrolabe.activeRoomId.value === room.id, 'node-sanctuary': room.id === 'sanctuary', 'node-focused': focusedRoomId === room.id }"
              :style="astrolabe.worldStyle(i)"
              role="button"
              tabindex="0"
              :aria-label="focusedRoomId === room.id ? '进入 ' + room.name : '聚焦 ' + room.name"
              @click="onWorldNodeClick(room, i)"
              @keydown.enter.prevent="onWorldNodeClick(room, i)"
              @keydown.space.prevent="onWorldNodeClick(room, i)"
              @mouseenter="astrolabe.setHoveredRoom(room.id)"
              @mouseleave="astrolabe.clearHovered()"
            >
              <span class="node-glow" />
              <div class="node-content">
                <RoomGlyph class="node-icon" :room-id="room.id" :fallback="room.icon" size="1em" />
                <span class="node-label">{{ room.name }}</span>
              </div>
            </div>

            <!-- 家（蓝图第二层）：贴近中心的独立节点，接入星图 -->
            <div
              v-if="astrolabe.homeSpaceRoom.value"
              class="astrolabe-node node-home-space"
              :class="{ 'node-active': astrolabe.activeRoomId.value === 'home-space' }"
              :style="astrolabe.homeSpaceStyle()"
              role="button"
              tabindex="0"
              :aria-label="'前往 ' + astrolabe.homeSpaceRoom.value.name"
              @click="astrolabe.goTo('home-space')"
              @keydown.enter.prevent="astrolabe.goTo('home-space')"
              @keydown.space.prevent="astrolabe.goTo('home-space')"
              @mouseenter="astrolabe.setHoveredRoom('home-space')"
              @mouseleave="astrolabe.clearHovered()"
            >
              <span class="node-glow" />
              <div class="node-content">
                <RoomGlyph class="node-icon" room-id="home-space" :fallback="astrolabe.homeSpaceRoom.value.icon" size="1em" />
                <span class="node-label">{{ astrolabe.homeSpaceRoom.value.name }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- 搜索过滤（覆盖层控件，不参与舞台缩放） -->
        <div class="search-launch-btn-wrap">
          <!-- 收起态：仅一个 🔍 启动按钮，不遮挡星盘节点 -->
          <button
            v-if="astrolabe.searchCollapsed.value"
            class="search-launch-btn"
            type="button"
            @click="astrolabe.expandSearch()"
            aria-label="搜索房间"
          >
            <span class="launch-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="10.8" cy="10.8" r="6.2" />
                <path d="M15.4 15.4 20 20" />
              </svg>
            </span>
          </button>
          <!-- 展开态：搜索框 + 收起按钮 -->
          <div v-else :class="['astrolabe-search', 'search-' + astrolabeTheme.search]">
            <div class="search-row">
              <input
                ref="searchInputRef"
                v-model="astrolabe.search.value.query"
                class="search-input astrolabe-search-input"
                type="text"
                placeholder="搜索房间... (↑↓ 选择, Enter 跳转)"
                @click.stop
                @keydown="astrolabe.onSearchKeydown($event)"
              />
              <button class="search-collapse-btn" type="button" @click="astrolabe.collapseSearch()" aria-label="收起搜索">
                <span class="collapse-cross">✕</span>
              </button>
            </div>
            <!-- 搜索结果下拉 -->
            <div class="search-results" v-if="astrolabe.search.value.query.trim().length > 0">
              <div
                v-for="(room, i) in astrolabe.searchResults.value"
                :key="room.id"
                :class="['search-result-item', { active: i === astrolabe.search.value.selectedIndex }]"
                @click="astrolabe.goTo(room.id)"
                @mouseenter="astrolabe.search.value.selectedIndex = i"
              >
                <RoomGlyph class="search-result-icon" :room-id="room.id" :fallback="room.icon" />
                <span class="search-result-name" v-html="astrolabe.highlightMatch(room.name)"></span>
                <span class="search-result-badge">{{ room.group === 'main-path' ? '核心' : '分支' }}</span>
              </div>
              <!-- B2 · 加密索引内容命中（纯增量；不进键盘导航，不改原房间搜索） -->
              <template v-if="encryptedHits.length > 0">
                <div class="search-group-title">记忆中的内容命中</div>
                <div
                  v-for="hit in encryptedHits"
                  :key="hit.docKey"
                  class="search-result-item search-hit-item"
                  :class="{ 'search-hit-jump': !!hit.roomId }"
                  @click="onHitClick(hit)"
                >
                  <span class="search-hit-label">{{ hit.label }}</span>
                  <span class="search-hit-snippet">{{ hit.snippet || '（相关痕迹）' }}</span>
                </div>
              </template>
              <div v-if="astrolabe.searchResults.value.length === 0 && encryptedHits.length === 0" class="search-no-results">
                <span class="search-no-icon">◇</span>
                <span>未找到匹配的房间</span>
              </div>
            </div>
            <!-- 最近访问（默认收起，点击展开；避免遮挡星盘符号） -->
            <div class="recent-section" v-else-if="astrolabe.recentRooms.value.length > 0">
              <button class="recent-header" type="button" @click="toggleRecent" :aria-expanded="!recentCollapsed">
                <span class="recent-title">最近访问</span>
                <span class="recent-caret" :class="{ collapsed: recentCollapsed }" aria-hidden="true">▾</span>
              </button>
              <div class="recent-list" v-show="!recentCollapsed">
                <div
                  v-for="room in astrolabe.recentRooms.value"
                  :key="room.id"
                  class="recent-item"
                  role="button"
                  tabindex="0"
                  :aria-label="'前往 ' + room.name"
                  @click="astrolabe.goTo(room.id)"
                  @keydown.enter.prevent="astrolabe.goTo(room.id)"
                  @keydown.space.prevent="astrolabe.goTo(room.id)"
                >
                  <RoomGlyph class="recent-icon" :room-id="room.id" :fallback="room.icon" />
                  <span class="recent-name">{{ room.name }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 聚焦卡：点世界节点后转到面前的大图标 + 房间名；再点一次或按按钮才进房间 -->
        <div v-if="focusedRoom" class="astrolabe-focus-card" role="dialog" aria-label="房间焦点">
          <button class="afc-close" @click="clearFocus" aria-label="返回星盘"><UiIcon name="close" /></button>
          <div class="afc-glyph">
            <RoomGlyph :room-id="focusedRoom.id" :fallback="focusedRoom.icon" size="2.6rem" />
          </div>
          <div class="afc-name">{{ focusedRoom.name }}</div>
          <div class="afc-hint">这是你点开的房间 · 再点一次图标进入</div>
          <button class="afc-enter" @click="enterFocused">进入房间 →</button>
        </div>

        <!-- 关闭按钮（覆盖层控件） -->
        <button class="astrolabe-close" @click="astrolabe.close()" aria-label="关闭星盘">
          <span class="close-cross" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </span>
        </button>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import UiIcon from '../../components/ui/UiIcon.vue'
import { ref, computed, watch, inject, onMounted, onUnmounted } from 'vue'
import { useAstrolabe } from './useAstrolabe'
import { useAstrolabeTheme } from './useAstrolabeTheme'
import { useEscapeDismiss } from '../../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../../composables/useBodyScrollLock'
import { queryEncryptedHits, type EncryptedHit } from '../encrypted-search/encrypted-search'
import RoomGlyph from '../../components/RoomGlyph.vue'
import { useAstrolabe3D, type Astrolabe3DNode } from './use-astrolabe-3d'

defineProps<{
  visible: boolean
}>()

const emit = defineEmits<{
  close: []
  navigate: [roomId: string]
}>()

// 优先注入父级共享的实例，兜底创建独立实例
const astrolabe = inject<ReturnType<typeof useAstrolabe>>('astrolabe') ?? useAstrolabe()
// 星图主题（背景星图 × 搜索栏造型），本地持久化、设置页可切换
const { theme: astrolabeTheme } = useAstrolabeTheme()
const searchInputRef = ref<HTMLInputElement | null>(null)

// ---- B2 · 加密索引内容命中（纯增量，失败静默回退到原房间搜索）----
// 查询走共享消费层 encrypted-search.ts；命令不可用 / 明文态 / 解密失败 / 无命中
// 一律返回空数组，此时下方分组整块不渲染，原房间搜索与键盘导航逐字不变。
const encryptedHits = ref<EncryptedHit[]>([])
let hitSeq = 0

watch(
  () => astrolabe.search.value.query,
  async (q) => {
    const seq = ++hitSeq
    const term = q.trim()
    if (!term) {
      encryptedHits.value = []
      return
    }
    const hits = await queryEncryptedHits(term)
    if (seq !== hitSeq) return // 过期响应丢弃（连续输入 / 关闭后到达）
    encryptedHits.value = hits
  },
)

/** 内容命中点击：有房间映射则跳转，否则仅保留结果（不制造假交互）。 */
function onHitClick(hit: EncryptedHit) {
  if (hit.roomId) astrolabe.goTo(hit.roomId)
}

// 卸载后不再写回状态，避免闭面板后异步结果造成悬挂更新
onUnmounted(() => { hitSeq++ })

// ============================================================
// 天体运行 · 可交互公转
// 整组角度由 JS 驱动：未被聚焦时匀速公转；点击世界节点后把该节点
// 平滑转到焦点角并暂停公转，再次点击才进入房间。
// 图标层用 --orbit-angle 反向自转补偿，放大后依然正立。
// ============================================================
const orbitAngle = ref(0)
const focusedRoomId = ref<string | null>(null)

// ---- 真 3D 星球：房间球面分布；WebGL 不可用自动降级 2D ----
const scene3dRef = ref<HTMLDivElement | undefined>(undefined)
const webglFailed = ref(false)
const nodes3d = computed<Astrolabe3DNode[]>(() => [
  { id: 'home-space', name: astrolabe.homeSpaceRoom.value?.name ?? '家', icon: astrolabe.homeSpaceRoom.value?.icon ?? '⌂', group: 'home' },
  ...astrolabe.mainPathRooms.value.map(r => ({ id: r.id, name: r.name, icon: r.icon ?? '◇', group: 'main' as const })),
  ...astrolabe.worldRooms.value.map(r => ({ id: r.id, name: r.name, icon: r.icon ?? '◇', group: 'world' as const })),
])

// 聚焦卡数据源：优先真实房间（带 icon），再退回 3D 节点
const focusedRoom = computed(() =>
  [...astrolabe.worldRooms.value, ...astrolabe.mainPathRooms.value, ...(astrolabe.homeSpaceRoom.value ? [astrolabe.homeSpaceRoom.value] : [])]
    .find(r => r.id === focusedRoomId.value) ?? null,
)

useAstrolabe3D({
  containerRef: scene3dRef,
  nodes: () => nodes3d.value,
  focusedId: focusedRoomId,
  webglFailed,
  onFocus: (id) => {
    focusedRoomId.value = id
    if (id) astrolabe.setHoveredRoom(id)
    else astrolabe.clearHovered()
  },
  onEnter: (id) => { focusedRoomId.value = null; astrolabe.goTo(id) },
})

const FOCUS_ANGLE = 90 // 焦点位：正下方，不遮中心文案与家节点
const ORBIT_PERIOD_MS = 160000 // 与旧 CSS 160s 公转同速
const reduceMotion = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

let rafId = 0
let lastFrame = 0
let tween: { from: number; to: number; start: number } | null = null

function shortestDelta(from: number, to: number): number {
  let d = (to - from) % 360
  if (d > 180) d -= 360
  if (d < -180) d += 360
  return d
}

function tick(ts: number) {
  if (!lastFrame) lastFrame = ts
  const dt = Math.min(64, ts - lastFrame)
  lastFrame = ts
  if (tween) {
    const p = Math.min(1, (ts - tween.start) / 620)
    const eased = 1 - Math.pow(1 - p, 3)
    orbitAngle.value = tween.from + (tween.to - tween.from) * eased
    if (p >= 1) tween = null
  } else if (!focusedRoomId.value && !reduceMotion) {
    orbitAngle.value = (orbitAngle.value + (dt * 360) / ORBIT_PERIOD_MS) % 360
  }
  rafId = requestAnimationFrame(tick)
}

onMounted(() => { rafId = requestAnimationFrame(tick) })
onUnmounted(() => {
  if (rafId) cancelAnimationFrame(rafId)
  rafId = 0
})

function focusWorldRoom(roomId: string, index: number) {
  const total = astrolabe.worldRooms.value.length
  if (!total) return
  // worldCoord 的真实极角 = index/total*360 + 270
  const nodeAngle = (index / total) * 360 + 270
  const from = orbitAngle.value
  const to = from + shortestDelta(from, FOCUS_ANGLE - nodeAngle)
  tween = { from, to, start: performance.now() }
  focusedRoomId.value = roomId
  astrolabe.setHoveredRoom(roomId)
}

function clearFocus() {
  tween = null
  focusedRoomId.value = null
  astrolabe.clearHovered()
}

function enterFocused() {
  const id = focusedRoomId.value
  if (!id) return
  clearFocus()
  astrolabe.goTo(id)
}

function onWorldNodeClick(room: { id: string }, index: number) {
  if (focusedRoomId.value === room.id) enterFocused()
  else focusWorldRoom(room.id, index)
}

function onBackdropClick() {
  if (focusedRoomId.value) clearFocus()
  else astrolabe.close()
}

// 关闭星盘时一并清掉聚焦态，下次打开回到自由公转
watch(() => astrolabe.visibility.value.visible, (visible) => { if (!visible) clearFocus() })

// ---- 最近访问：默认收起，避免遮挡星盘符号（用户反馈「不管大小屏都会挡住图标」） ----
// 罗盘环 / 节点 / 连线的整体缩放由 useAstrolabe 的 stageScale（统一居中正方形舞台）负责，连续自适应。
// 默认收起（所有屏宽一致），展开为按需下拉 —— 与搜索结果同理，不默认压住节点区。
const recentCollapsed = ref(true)
function toggleRecent() {
  recentCollapsed.value = !recentCollapsed.value
}

// 监听内部关闭，通知父组件
watch(() => astrolabe.visibility.value.visible, (visible) => {
  if (!visible) {
    hitSeq++
    encryptedHits.value = []
    emit('close')
  }
})

// Esc 关闭契约：星盘全屏浮层（与遮罩点击同一出口 astrolabe.close()）
useEscapeDismiss(() => astrolabe.visibility.value.visible, () => astrolabe.close())
useBodyScrollLock(() => astrolabe.visibility.value.visible)
</script>

<style scoped>
/* ============================================================
   天星盘 — 古代星图导航仪
   ============================================================ */

.astrolabe-overlay {
  position: fixed;
  inset: 0;
  z-index: calc(var(--hf-z-toast) - 1);
  background:
    radial-gradient(ellipse 72% 62% at 50% 46%, rgba(34, 28, 24, 0.42) 0%, transparent 68%),
    linear-gradient(180deg, #08080d 0%, #06060a 55%, #09080c 100%);
  background-color: #06060a;
  -webkit-backdrop-filter: blur(24px) saturate(1.1);
  backdrop-filter: blur(24px) saturate(1.1);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  overflow: hidden;

  /* ===== 暗金古星图 主题令牌（固定套用） =====
     集中定义，使星盘稳定为暗金外观、不受全局主题影响。
     宪法第2条「超级自定义」：此令牌即换肤入口，后续接入设置换肤器时
     只需替换这一组变量即可让用户自选星图配色/搜索栏造型。 */
  --accent: #d4af74;
  --accent-rgb: 212, 175, 116;
  /* 文本强调令牌必须在覆盖层内闭环，否则会继承全局主题导致标题/按钮变紫 */
  --accent-text: #f2e0bf;
  --accent-text-rgb: 242, 224, 191;
  --bg-card-rgb: 22, 17, 11;
  --hf-bg-elevated-rgb: 24, 19, 13;
  --text-primary: #ece0c6;
  --text-secondary: #9c8d70;
  --text-dim: #8a7d63;
  --text-bright: #f3e8cf;
  --font-heading-en: "Songti SC", "STSong", Georgia, serif;
}

/* ===== 星图主题换肤：各方案的令牌覆盖（设置页可切换，暗金为默认已内置） =====
   仅覆盖颜色/背景令牌，节点、连线、辉光等一律引用这些变量，故换肤即全图联动。 */
.astrolabe-overlay.theme-aurora {
  --accent: #7fe3d4;
  --accent-rgb: 127, 227, 212;
  --accent-text: #dcf8f3;
  --accent-text-rgb: 220, 248, 243;
  --bg-card-rgb: 12, 24, 28;
  --text-primary: #d6f3ee;
  --text-secondary: #7fa8a4;
  --text-dim: #6a908d;
  --text-bright: #e6fbff;
  background: radial-gradient(ellipse at center, rgba(6, 16, 20, 0.92) 0%, rgba(3, 8, 12, 0.96) 100%);
}

.astrolabe-overlay.theme-cyber {
  --accent: #ff4fd8;
  --accent-rgb: 255, 79, 216;
  --accent-text: #ffd9f7;
  --accent-text-rgb: 255, 217, 247;
  --bg-card-rgb: 26, 12, 28;
  --text-primary: #f6d6f0;
  --text-secondary: #c06fb0;
  --text-dim: #a85a9a;
  --text-bright: #ffe6fb;
  --font-heading-en: "Courier New", "Consolas", monospace;
  background: radial-gradient(ellipse at center, rgba(16, 6, 18, 0.92) 0%, rgba(8, 3, 10, 0.96) 100%);
}

.astrolabe-overlay.theme-ink {
  --accent: #8faec8;
  --accent-rgb: 143, 174, 200;
  --accent-text: #dbe6ef;
  --accent-text-rgb: 219, 230, 239;
  --bg-card-rgb: 18, 22, 26;
  --text-primary: #cdd6dd;
  --text-secondary: #7d8c98;
  --text-dim: #6a7884;
  --text-bright: #e2e9ee;
  --font-heading-en: "STKaiti", "KaiTi", "Songti SC", serif;
  background: radial-gradient(ellipse at center, rgba(10, 14, 18, 0.92) 0%, rgba(5, 8, 11, 0.96) 100%);
}

.astrolabe-overlay.theme-nordic {
  --accent: #88c0d0;
  --accent-rgb: 136, 192, 208;
  --accent-text: #e3f1f6;
  --accent-text-rgb: 227, 241, 246;
  --bg-card-rgb: 20, 26, 30;
  --text-primary: #dbe9ef;
  --text-secondary: #8aa3ad;
  --text-dim: #769099;
  --text-bright: #eef6f9;
  background: radial-gradient(ellipse at center, rgba(10, 16, 20, 0.92) 0%, rgba(5, 9, 12, 0.96) 100%);
}

.astrolabe-overlay.theme-rose {
  --accent: #e8a060;
  --accent-rgb: 232, 160, 96;
  --accent-text: #ffe5cc;
  --accent-text-rgb: 255, 229, 204;
  --bg-card-rgb: 28, 18, 14;
  --text-primary: #f4ddc8;
  --text-secondary: #b38a6a;
  --text-dim: #9c7858;
  --text-bright: #ffe9d4;
  background: radial-gradient(ellipse at center, rgba(20, 12, 8, 0.97) 0%, rgba(10, 6, 4, 0.99) 100%);
}

/* 主题径向渐变之下再垫一层实底，彻底阻隔背后设置页透出造成视觉杂乱 */
.astrolabe-overlay.theme-aurora,
.astrolabe-overlay.theme-cyber,
.astrolabe-overlay.theme-ink,
.astrolabe-overlay.theme-nordic,
.astrolabe-overlay.theme-rose {
  background-color: #08080b;
}

/* 深空层次：左上暖金/右下冷蓝的极淡星云 + 四角暗角，避免平涂黑底 */
.astrolabe-overlay::before {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
  background:
    radial-gradient(ellipse 46% 40% at 22% 26%, rgba(var(--accent-rgb), 0.14) 0%, transparent 66%),
    radial-gradient(ellipse 44% 38% at 80% 62%, rgba(92, 126, 186, 0.13) 0%, transparent 68%),
    radial-gradient(ellipse 30% 26% at 68% 18%, rgba(160, 130, 210, 0.07) 0%, transparent 70%);
}

.astrolabe-overlay::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
  background: radial-gradient(ellipse 74% 70% at 50% 48%, transparent 42%, rgba(0, 0, 0, 0.5) 100%);
}

/* 统一顶部 HUD：居中标题，与搜索/关闭按钮同排 */
.astro-hud-title {
  position: absolute;
  top: calc(18px + env(safe-area-inset-top, 0px));
  left: 50%;
  transform: translateX(-50%);
  height: 40px;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 0 19px;
  border-radius: 999px;
  font-family: var(--font-heading-en);
  font-size: 14px;
  font-weight: 500;
  letter-spacing: 0.32em;
  text-indent: 0.32em;
  color: rgba(var(--accent-text-rgb), 0.94);
  background: rgba(12, 11, 15, 0.58);
  border: 0.5px solid rgba(var(--accent-rgb), 0.34);
  box-shadow: 0 10px 34px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.07);
  -webkit-backdrop-filter: blur(18px) saturate(1.2);
  backdrop-filter: blur(18px) saturate(1.2);
  pointer-events: none;
  z-index: calc(var(--hf-z-local) + 2);
}

.hud-ornament {
  font-size: 8px;
  letter-spacing: 0;
  text-indent: 0;
  color: rgba(var(--accent-rgb), 0.78);
  text-shadow: 0 0 10px rgba(var(--accent-rgb), 0.55);
}

.hud-title-text {
  text-shadow: 0 0 18px rgba(var(--accent-rgb), 0.3);
}

/* ---- 星辰背景 ---- */
.star-field {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
}

.star {
  position: absolute;
  border-radius: 50%;
  background: var(--accent);
  animation: star-twinkle var(--hf-ease-in-out) infinite alternate;
}

@keyframes star-twinkle {
  0% { opacity: 0.15; transform: scale(0.8); }
  100% { opacity: 1; transform: scale(1.2); }
}

/* ---- 星盘舞台：统一居中正方形，整体等比缩放（连续自适应，非三档死跳） ---- */
.astrolabe-stage {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 560px;
  height: 560px;
  transform: translate(-50%, -50%) scale(var(--stage-scale, 1));
  transform-origin: center center;
  z-index: calc(var(--hf-z-local) - 8);
  /* 舞台本身不拦截点击：空白处点击穿透到遮罩关闭，只有节点/中心可点，杜绝「点不到后面」 */
  pointer-events: none;
  will-change: transform;
  /* 尺寸连续缩放时轻微缓动，快速拖拽窗口更顺滑（避免突兀跳变） */
  transition: transform calc(var(--hf-motion-sm) - 30ms) var(--hf-ease-out);
  /* 反缩放：舞台缩小时，文字/图标保持恒定可读（封顶 1.9 避免小屏元素过大） */
  --inv-scale: clamp(1, calc(1 / var(--stage-scale, 1)), 1.9);
  /* 光晕反向放大封顶更低(1.2)，避免小屏世界节点光晕相撞 */
  --glow-inv-scale: clamp(1, calc(1 / var(--stage-scale, 1)), 1.2);
}

/* 舞台背后的柔和星云辉光，强化古星图的沉浸氛围 */
.astrolabe-stage::before {
  content: '';
  position: absolute;
  inset: -10%;
  border-radius: 50%;
  background: radial-gradient(circle at center, rgba(var(--accent-rgb), 0.12), transparent 60%);
  filter: blur(14px);
  pointer-events: none;
}

/* ---- 星盘罗盘环（舞台内 100%，随舞台缩放） ---- */
.astrolabe-bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

/* 星盘刻度环层：缓慢自转，营造天体运行的纵深感（N/S/E/W 与十字线保持静止，见下方） */
.rings-layer {
  position: absolute;
  inset: 0;
  transform-origin: center center;
  animation: orbit 220s var(--hf-ease-linear) infinite;
  will-change: transform;
}

.ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 1px solid rgba(var(--accent-rgb), 0.16);
}

.ring-outer {
  border-color: rgba(var(--accent-rgb), 0.14);
  box-shadow:
    0 0 42px rgba(var(--accent-rgb), 0.09) inset,
    0 0 26px rgba(var(--accent-rgb), 0.07);
}

.ring-mid {
  inset: 80px;
  border-color: rgba(var(--accent-rgb), 0.10);
  border-style: dashed;
}

.ring-inner {
  inset: 160px;
  border-color: rgba(var(--accent-rgb), 0.08);
  box-shadow: 0 0 20px rgba(var(--accent-rgb), 0.07) inset;
}

.ring-degrees {
  position: absolute;
  inset: 0;
  border: none;
  pointer-events: none;
}

.deg-tick {
  position: absolute;
  left: 50%;
  top: 0;
  width: 1px;
  background: var(--accent);
  transform-origin: 0 280px;
}

/* ---- 方位十字线 ---- */
.compass-axis {
  position: absolute;
  background: rgba(var(--accent-rgb), 0.06);
}

.axis-h {
  top: 50%;
  left: 5%;
  width: 90%;
  height: 1px;
}

.axis-v {
  left: 50%;
  top: 5%;
  width: 1px;
  height: 90%;
}

.compass-mark {
  position: absolute;
  font-family: var(--font-heading-en);
  font-size: calc(11px * var(--inv-scale, 1));
  color: rgba(var(--accent-text-rgb), 0.25);
  letter-spacing: 2px;
}

.mark-n { top: var(--hf-s-md); left: 50%; transform: translateX(-50%); }
.mark-s { bottom: var(--hf-s-md); left: 50%; transform: translateX(-50%); }
.mark-e { right: var(--hf-s-md); top: 50%; transform: translateY(-50%); }
.mark-w { left: var(--hf-s-md); top: 50%; transform: translateY(-50%); }

/* ---- 搜索框 ---- */
.search-launch-btn-wrap {
  position: absolute;
  top: calc(16px + env(safe-area-inset-top, 0px));
  left: 16px;
  z-index: calc(var(--hf-z-local) + 3);
  display: flex;
  justify-content: flex-start;
}

.astrolabe-search {
  position: relative;
  width: min(360px, 82vw);
  animation: search-rise calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-out) backwards;
  animation-delay: calc(var(--hf-motion-sm) - 30ms);
}

/* 收起态启动按钮：仅一个 🔍，不遮挡星盘节点 */
.search-launch-btn {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 0.5px solid rgba(var(--accent-rgb), 0.3);
  background: rgba(14, 13, 18, 0.6);
  color: rgba(var(--accent-text-rgb), 0.92);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  backdrop-filter: blur(18px) saturate(1.3);
  -webkit-backdrop-filter: blur(18px) saturate(1.3);
  box-shadow: 0 8px 24px -10px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  transition: all 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
  animation: fade-in var(--hf-motion-2xl) var(--hf-ease-out) backwards;
}

.search-launch-btn:hover {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.72);
  background: rgba(var(--accent-rgb), 0.12);
  box-shadow: 0 0 24px rgba(var(--accent-rgb), 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.1);
  transform: scale(1.06);
}

.launch-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
}

/* 搜索框 + 收起按钮 横向排列 */
.search-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.search-input {
  flex: 1;
  width: auto;
  padding: var(--hf-s-md) var(--hf-s-lg);
  /* 玻璃搜索栏造型：磨砂半透明 + 细白边 + 圆角，悬浮有景深 */
  background: var(--hf-overlay-white-5);
  backdrop-filter: blur(14px) saturate(120%);
  -webkit-backdrop-filter: blur(14px) saturate(120%);
  border: 1px solid rgba(var(--hf-white-rgb), 0.18);
  border-radius: var(--hf-r-lg);
  color: var(--text-primary);
  font-size: var(--hf-f-base);
  font-family: inherit;
  outline: none;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
  transition: border-color var(--hf-motion-xl) var(--hf-ease-base), box-shadow var(--hf-motion-xl) var(--hf-ease-base), background var(--hf-motion-xl) var(--hf-ease-base);
}

.search-input:focus {
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--hf-white-rgb), 0.11);
  box-shadow: 0 0 22px rgba(var(--accent-rgb), 0.18), 0 8px 24px rgba(0, 0, 0, 0.35);
}

.search-input::placeholder {
  color: var(--text-secondary);
}

/* ===== 搜索栏造型修饰（设置页切换，作用于 .astrolabe-search 容器） =====
   玻璃为默认（即上方 .search-input 基础样式），此处仅覆盖差异项。 */
/* 胶囊：全圆角药丸 */
.astrolabe-search.search-capsule .search-input {
  border-radius: var(--hf-r-pill);
  padding-left: var(--hf-s-xl);
  padding-right: var(--hf-s-xl);
}

/* 霓虹：发光描边，强化赛博/极光等主题的氛围 */
.astrolabe-search.search-neon .search-input {
  background: rgba(var(--accent-rgb), 0.06);
  border-color: rgba(var(--accent-rgb), 0.85);
  border-radius: var(--hf-r-md);
  color: var(--text-bright);
  box-shadow: 0 0 18px rgba(var(--accent-rgb), 0.32), inset 0 0 2px rgba(var(--accent-rgb), 0.5);
}
.astrolabe-search.search-neon .search-input:focus {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.1);
  box-shadow: 0 0 26px rgba(var(--accent-rgb), 0.5), 0 8px 24px rgba(0, 0, 0, 0.35);
}

/* 下划线：去边框/去底，仅留底部细线，极简 */
.astrolabe-search.search-underline .search-input {
  background: transparent;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  border: none;
  border-bottom: 1.5px solid rgba(var(--accent-rgb), 0.4);
  border-radius: 0;
  box-shadow: none;
  padding-left: var(--hf-s-xs);
  padding-right: var(--hf-s-xs);
}
.astrolabe-search.search-underline .search-input:focus {
  background: transparent;
  border-bottom-color: var(--accent);
  box-shadow: 0 4px 10px -8px rgba(var(--accent-rgb), 0.7);
}

/* 像素：硬边、实心、等宽字，复古游戏感 */
.astrolabe-search.search-pixel .search-input {
  background: var(--hf-overlay-black-13);
  border: 2px solid rgba(var(--accent-rgb), 0.55);
  border-radius: 0;
  box-shadow: 3px 3px 0 rgba(var(--accent-rgb), 0.35);
  font-family: "Courier New", "Consolas", monospace;
  letter-spacing: 1px;
}
.astrolabe-search.search-pixel .search-input:focus {
  border-color: var(--accent);
  background: rgba(var(--hf-black-rgb), 0.72);
  box-shadow: 4px 4px 0 rgba(var(--accent-rgb), 0.5);
}

/* 收起按钮（展开态右侧） */
.search-collapse-btn {
  flex: 0 0 auto;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--bg-card-rgb), 0.6);
  color: rgba(var(--accent-text-rgb), 0.85);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--hf-motion-xl) var(--hf-ease-base);
}

.search-collapse-btn:hover {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.1);
}

.collapse-cross {
  font-size: var(--hf-f-base);
  line-height: 1;
}

.search-results,
.recent-section {
  margin-top: var(--hf-s-sm);
  background: rgba(30, 26, 22, 0.95);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-sm);
  max-height: 320px;
  overflow-y: auto;
}

.search-result-item,
.recent-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  cursor: pointer;
  transition: background var(--hf-motion-md) var(--hf-ease-base);
}

.search-result-item:hover,
.search-result-item.active,
.recent-item:hover {
  background: rgba(var(--accent-rgb), 0.1);
}

.recent-item:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
  background: rgba(var(--accent-rgb), 0.1);
}

.search-result-icon,
.recent-icon {
  width: 24px;
  text-align: center;
  font-size: var(--hf-f-md);
  opacity: 0.7;
}

.search-result-name {
  flex: 1;
  font-size: var(--hf-f-sm);
  color: var(--text-primary);
}

.search-result-name :deep(mark) {
  background: rgba(var(--accent-rgb), 0.25);
  color: var(--accent-text);
  border-radius: var(--hf-r-hair);
  padding: 0 var(--hf-s-xxs);
}

.search-result-badge {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.1);
  color: rgba(var(--accent-text-rgb), 0.85);
}

/* B2 · 记忆中的内容命中（纯文本渲染；深/浅底一致的可读通道） */
.search-group-title {
  padding: var(--hf-s-sm) var(--hf-s-md);
  font-size: var(--hf-f-xs);
  color: var(--accent-text, var(--accent));
  letter-spacing: 1px;
  border-top: 1px solid rgba(var(--accent-rgb), 0.12);
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.08);
  background: rgba(var(--accent-rgb), 0.05);
}

.search-hit-item {
  align-items: flex-start;
  gap: var(--hf-s-xs);
  cursor: default;
}

.search-hit-jump {
  cursor: pointer;
}

.search-hit-label {
  font-size: var(--hf-f-sm);
  color: var(--accent-text, var(--accent));
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  border-radius: var(--hf-r-pill);
  padding: 0 var(--hf-s-xs);
  flex-shrink: 0;
  line-height: 1.6;
}

.search-hit-snippet {
  flex: 1;
  min-width: 0;
  font-size: var(--hf-f-sm);
  color: var(--text-primary);
  line-height: 1.6;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.search-no-results {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xl) var(--hf-s-md);
  color: var(--text-dim);
  font-size: var(--hf-f-sm);
  justify-content: center;
}

.search-no-icon {
  font-size: var(--hf-f-lg);
  opacity: 0.5;
}

.recent-title {
  padding: var(--hf-s-sm) var(--hf-s-md) var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  text-transform: uppercase;
  letter-spacing: 1px;
  color: rgba(var(--accent-text-rgb), 0.85);
}

/* 最近访问可折叠头部 */
.recent-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: var(--hf-s-sm) var(--hf-s-md) var(--hf-s-xs);
  background: transparent;
  border: none;
  cursor: pointer;
  color: inherit;
  font: inherit;
}

.recent-caret {
  font-size: var(--hf-f-micro);
  opacity: 0.5;
  transition: transform var(--hf-motion-md) var(--hf-ease-base);
}

.recent-caret.collapsed {
  transform: rotate(-90deg);
}

.recent-icon {
  opacity: 0.5;
}

.recent-name {
  font-size: var(--hf-f-sm);
  color: var(--text-bright);
}

/* ---- 3D 星球容器：避开顶部 HUD 与底部提示条，整屏居中 ---- */
.astrolabe-scene-3d {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(58px + env(safe-area-inset-top, 0px));
  bottom: 46px;
  z-index: calc(var(--hf-z-local) - 7);
  cursor: grab;
  touch-action: none;
}
.astrolabe-scene-3d:active { cursor: grabbing; }
.astrolabe-scene-3d canvas { display: block; width: 100% !important; height: 100% !important; }
.a3d-tip {
  position: absolute;
  bottom: 10px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 7px;
  white-space: nowrap;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.04em;
  color: rgba(var(--accent-text-rgb), 0.62);
  padding: 6px 15px;
  border-radius: 999px;
  background: rgba(11, 10, 14, 0.62);
  border: 0.5px solid rgba(var(--accent-rgb), 0.2);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.05);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
  pointer-events: none;
  z-index: calc(var(--hf-z-local) + 6);
}

.tip-star {
  font-size: 8px;
  color: rgba(var(--accent-rgb), 0.88);
}

/* 聚焦卡：点开房间后的大图标 + 名称 + 明确的进入动作 */
.astrolabe-focus-card {
  position: absolute;
  right: 32px;
  bottom: 32px;
  width: 218px;
  padding: var(--hf-s-lg) var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.32);
  background: rgba(var(--hf-bg-elevated-rgb, 24, 20, 16), 0.92);
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.55);
  text-align: center;
  z-index: calc(var(--hf-z-local) + 8);
  animation: afc-in var(--hf-motion-md) var(--hf-ease-out) both;
}
@keyframes afc-in {
  from { opacity: 0; transform: translateY(10px) scale(0.96); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
.afc-close {
  position: absolute;
  top: 6px;
  right: 8px;
  border: 0;
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.7);
  font-size: 13px;
  cursor: pointer;
}
.afc-glyph {
  width: 64px;
  height: 64px;
  margin: 0 auto 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 1px solid rgba(var(--accent-rgb), 0.28);
  background: radial-gradient(circle at 32% 28%, rgba(var(--hf-white-rgb), 0.14), rgba(var(--accent-rgb), 0.06) 70%);
}
.afc-name { font-size: 15px; font-weight: 600; color: var(--accent-text); }
.afc-hint { margin-top: 4px; font-size: 11px; color: rgba(var(--accent-text-rgb), 0.6); line-height: 1.5; }
.afc-enter {
  margin-top: 12px;
  width: 100%;
  padding: 8px 0;
  border-radius: 10px;
  border: 1px solid rgba(var(--accent-rgb), 0.5);
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-text);
  font-size: 13px;
  cursor: pointer;
}
.afc-enter:hover { background: rgba(var(--accent-rgb), 0.28); }

/* 搜索 / 关闭与标题同高（44px 命中区） */
.astrolabe-close,
.search-launch-btn { width: 44px; height: 44px; }

.astrolabe-close {
  position: absolute;
  top: calc(16px + env(safe-area-inset-top, 0px));
  right: 16px;
  z-index: calc(var(--hf-z-local) + 3);
  border: 0.5px solid rgba(var(--accent-rgb), 0.3);
  border-radius: 50%;
  background: rgba(14, 13, 18, 0.6);
  color: rgba(var(--accent-text-rgb), 0.92);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  -webkit-backdrop-filter: blur(18px) saturate(1.3);
  backdrop-filter: blur(18px) saturate(1.3);
  box-shadow: 0 8px 24px -10px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  transition: all 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
  animation: fade-in var(--hf-motion-2xl) var(--hf-ease-out) backwards;
  animation-delay: calc(var(--hf-motion-md) - 20ms);
}

.astrolabe-close:hover {
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.72);
  box-shadow: 0 0 24px rgba(var(--accent-rgb), 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

.close-cross {
  display: flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
}

/* ---- 中心：心流 ---- */
.astrolabe-center {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: calc(var(--hf-z-local) - 5);
  pointer-events: auto;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform var(--hf-motion-xl) var(--hf-ease-base);
  animation: fade-in calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-out) backwards;
  animation-delay: calc(var(--hf-motion-xs) - 50ms);
}

.astrolabe-center:hover {
  transform: translate(-50%, -50%) scale(1.08);
}

.astrolabe-center:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 6px;
  border-radius: var(--hf-r-lg);
  transform: translate(-50%, -50%) scale(1.08);
}

.center-core {
  width: 60px;
  height: 60px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 35%, rgba(var(--accent-rgb), 0.3), rgba(var(--accent-rgb), 0.05));
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
  /* 中心搏动：让核心更有生命力 */
  animation: core-breathe 3.6s var(--hf-ease-in-out) infinite;
}

@keyframes core-breathe {
  0%, 100% { opacity: 0.7; }
  50% { opacity: 1; }
}

.center-icon {
  font-size: calc(24px * var(--inv-scale, 1));
  color: var(--accent-text);
  filter: drop-shadow(0 0 8px rgba(var(--accent-rgb), 0.3));
}

.center-ring-pulse {
  position: absolute;
  width: 80px;
  height: 80px;
  border-radius: 50%;
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  animation: ring-pulse 3s var(--hf-ease-out) infinite;
  top: -10px;
  left: -10px;
}

.center-ring-pulse.ring-2 {
  animation-delay: 1.5s;
  width: 100px;
  height: 100px;
  top: -20px;
  left: -20px;
}

@keyframes ring-pulse {
  0% { transform: scale(0.8); opacity: 0.5; }
  100% { transform: scale(1.3); opacity: 0; }
}

.center-label {
  position: absolute;
  top: calc(100% + 8px);
  left: 50%;
  transform: translateX(-50%);
  white-space: nowrap;
  font-size: calc(11px * var(--inv-scale, 1));
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 2px;
  text-transform: uppercase;
  font-family: var(--font-heading-en);
}

.astrolabe-caption {
  position: absolute;
  top: calc(100% + 22px);
  left: 50%;
  transform: translateX(-50%);
  /* 绝对定位元素 shrink-to-fit 会被 63px 的中心盒压成竖排，必须给显式宽度 */
  width: max-content;
  max-width: min(78vw, 320px);
  white-space: nowrap;
  font-size: calc(10px * var(--inv-scale, 1));
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 0.5px;
  font-family: var(--font-body, inherit);
}

/* 公转组：角度由 JS 的 --orbit-angle 驱动（可暂停/可聚焦），不再用不可控的 CSS 动画 */
.orbit-group {
  position: absolute;
  inset: 0;
  transform-origin: center center;
  transform: rotate(var(--orbit-angle, 0deg));
  pointer-events: none;
  will-change: transform;
  z-index: calc(var(--hf-z-local) - 7);
}

/* ---- 星盘节点 ---- */
.astrolabe-node {
  position: absolute;
  transform: translate(-50%, -50%);
  z-index: calc(var(--hf-z-local) - 7);
  pointer-events: auto;
  cursor: pointer;
  transition: transform var(--hf-motion-xl) var(--hf-ease-base), opacity var(--hf-motion-xl) var(--hf-ease-base);
  animation: node-appear calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-out) backwards;
  animation-delay: var(--node-delay, 0s);
}

/* 透明命中层：按缩放反向补偿，保证降级 2D 下每个节点至少 ~46px 好点 */
.astrolabe-node::before {
  content: '';
  position: absolute;
  left: 50%;
  top: 50%;
  width: calc(46px * var(--stage-scale, 1));
  height: calc(46px * var(--stage-scale, 1));
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: transparent;
}

/* 节点内容层：反向自转抵消父层公转，保持图标与文字始终正立 */
.node-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  /* 图标必须压在玉珠拟态 ::after 之上，否则整圈只剩小球 */
  position: relative;
  z-index: 1;
  /* 反向自转补偿公转，图标/文字始终正立；聚焦放大后同样不歪 */
  transform: rotate(calc(-1 * var(--orbit-angle, 0deg)));
  will-change: transform;
}

/* 悬停/选中：放大 3 倍，缩小屏也能一眼看清图标与标签 */
.astrolabe-node:hover {
  transform: translate(-50%, -50%) scale(3);
  z-index: calc(var(--hf-z-local) - 4);
}

/* 键盘焦点：可见轮廓提示（与悬停放大同视觉语言） */
.astrolabe-node:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 4px;
  border-radius: var(--hf-r-md);
  transform: translate(-50%, -50%) scale(3);
  z-index: calc(var(--hf-z-local) - 4);
}

.node-glow {
  position: absolute;
  top: 50%;
  left: 50%;
  width: calc(36px * var(--glow-inv-scale, 1) * var(--world-node-scale, 1));
  height: calc(36px * var(--glow-inv-scale, 1) * var(--world-node-scale, 1));
  border-radius: 50%;
  background: radial-gradient(circle, rgba(var(--accent-rgb), 0.18), transparent 70%);
  opacity: 0.45;
  transform: translate(-50%, -50%);
  /* 错峰呼吸光晕，让星盘在静止时也有生命力 */
  animation: node-breathe 4.2s var(--hf-ease-in-out) infinite;
  animation-delay: var(--node-delay, 0s);
  transition: opacity var(--hf-motion-xl) var(--hf-ease-base);
}

@keyframes node-breathe {
  0%, 100% { transform: translate(-50%, -50%) scale(0.82); opacity: 0.3; }
  50% { transform: translate(-50%, -50%) scale(1.12); opacity: 0.62; }
}

.astrolabe-node:hover .node-glow,
.node-active .node-glow {
  opacity: 1;
  animation: none;
  transform: translate(-50%, -50%) scale(1.22);
  background: radial-gradient(circle, rgba(var(--accent-rgb), 0.32), transparent 70%);
}

.node-icon {
  font-size: calc(18px * var(--inv-scale, 1));
  filter: drop-shadow(0 0 4px rgba(var(--accent-rgb), 0.15));
  opacity: 0.7;
  transition: opacity var(--hf-motion-xl) var(--hf-ease-base), filter var(--hf-motion-xl) var(--hf-ease-base);
}

.astrolabe-node:hover .node-icon {
  opacity: 1;
  filter: drop-shadow(0 0 8px rgba(var(--accent-rgb), 0.3));
}

.node-active .node-icon {
  opacity: 1;
  filter: drop-shadow(0 0 12px rgba(var(--accent-rgb), 0.4));
}

.node-label {
  font-size: calc(10px * var(--inv-scale, 1));
  color: rgba(var(--accent-text-rgb), 0.85);
  white-space: nowrap;
  letter-spacing: 0.5px;
  text-shadow: 0 1px 4px rgba(var(--hf-black-rgb), 0.85);
  transition: color var(--hf-motion-xl) var(--hf-ease-base);
}

.astrolabe-node:hover .node-label {
  color: rgba(var(--accent-text-rgb), 0.85);
}

.node-active .node-label {
  color: var(--accent-text);
}

/* 紧凑模式（小屏）：隐藏节点标签，消除宽标签互相压住的遮挡；图标仍反向放大可辨，hover 放大 3 倍可查看 */
.astrolabe-stage.compact .node-label {
  display: none;
}

/* 主链路节点 */
.node-main {
  --node-angle: 0deg;
  --node-delay: 0s;
}

/* 世界房间节点 */
.node-world {
  --node-angle: 0deg;
  --node-delay: 0s;
}

.node-world .node-icon {
  /* 图标是信息主体：比玉珠底座更亮更大，避免整圈看起来像一模一样的黑球 */
  font-size: calc(26px * var(--inv-scale, 1) * var(--world-node-scale, 1));
  opacity: 1;
  filter: drop-shadow(0 1px 3px rgba(0, 0, 0, 1)) drop-shadow(0 0 7px rgba(var(--accent-rgb), 0.55));
}

/* 世界节点光晕收敛，避免 65 颗球连成一串把图标吃掉 */
.node-world .node-glow {
  width: calc(24px * var(--glow-inv-scale, 1) * var(--world-node-scale, 1));
  height: calc(24px * var(--glow-inv-scale, 1) * var(--world-node-scale, 1));
  opacity: 0.18;
}

/* 世界节点标签默认隐藏，悬停/选中时浮现——约 65 个房间不再挤成一团，星图呈干净星座 */
.node-world .node-label {
  font-size: calc(8px * var(--inv-scale, 1));
  opacity: 0;
  transition: opacity var(--hf-motion-lg) var(--hf-ease-base);
}

.astrolabe-node:hover .node-label,
.node-active .node-label {
  opacity: 0.88;
}

/* 家节点：贴近中心，区别于主链路三节点 */
.node-home-space .node-icon {
  font-size: calc(16px * var(--inv-scale, 1));
  opacity: 0.85;
}

.node-home-space .node-label {
  font-size: calc(10px * var(--inv-scale, 1));
  opacity: 0.7;
}

/* 安全岛节点（system 组，蓝图「全局庇护层」）：区别于普通世界星点，用蓝调辉光 + 柔光环呈现「庇护所」 */
/* 世界节点缩放 + 玉珠拟态（缩放系数见 useAstrolabe.worldNodeScale）
   - hover 放大降级(2.2×系数)，避免 65 节点时单点盖住邻点
   - 紧凑模式再缩一档；加玉珠底座提升精致度（用户审美偏好玉珠拟态） */
.node-world:hover {
  transform: translate(-50%, -50%) scale(calc(2.2 * var(--world-node-scale, 1)));
  z-index: calc(var(--hf-z-local) - 4);
}

.astrolabe-stage.compact .node-world .node-icon {
  font-size: calc(22px * var(--inv-scale, 1) * var(--world-node-scale, 1));
}

/* 聚焦态：目标节点转到焦点位后放大，其余节点弱化；名称交给聚焦卡，不在放大节点上撑爆 */
.astrolabe-stage.focusing .astrolabe-node:not(.node-focused) { opacity: 0.28; }
.node-world.node-focused {
  transform: translate(-50%, -50%) scale(3.4);
  z-index: calc(var(--hf-z-local) + 5);
}
.node-world.node-focused .node-glow { opacity: 0.8; animation: none; }
.node-world.node-focused .node-label { display: none; }

.node-world:not(.node-sanctuary)::after {
  content: '';
  position: absolute;
  top: 50%;
  left: 50%;
  width: calc(28px * var(--inv-scale, 1) * var(--world-node-scale, 1));
  height: calc(28px * var(--inv-scale, 1) * var(--world-node-scale, 1));
  border-radius: 50%;
  /* 玉珠只做衬底：压低高光，别把 17px 图标糊成同一颗球 */
  background: radial-gradient(circle at 32% 28%, rgba(var(--hf-white-rgb), 0.16), rgba(var(--accent-rgb), 0.07) 42%, rgba(var(--accent-rgb), 0.02) 72%);
  border: 1px solid rgba(var(--accent-rgb), 0.16);
  transform: translate(-50%, -50%);
  pointer-events: none;
  z-index: calc(var(--hf-z-base) - 1);
  box-shadow: inset 0 1px 2px rgba(255, 255, 255, 0.3), 0 2px 6px rgba(0, 0, 0, 0.4);
}

.astrolabe-node:hover .node-world:not(.node-sanctuary)::after {
  background: radial-gradient(circle at 32% 28%, rgba(var(--hf-white-rgb), 0.5), rgba(var(--accent-rgb), 0.22) 42%, rgba(var(--accent-rgb), 0.04) 72%);
  border-color: rgba(var(--accent-rgb), 0.85);
}

.node-sanctuary .node-glow {
  background: radial-gradient(circle, rgba(107, 159, 196, 0.24), transparent 70%);
}

.node-sanctuary .node-icon {
  opacity: 0.85;
  filter: drop-shadow(0 0 6px rgba(107, 159, 196, 0.4));
}

.node-sanctuary::after {
  content: '';
  position: absolute;
  top: 50%;
  left: 50%;
  width: calc(30px * var(--inv-scale, 1));
  height: calc(30px * var(--inv-scale, 1));
  border-radius: 50%;
  border: 1px solid rgba(107, 159, 196, 0.32);
  transform: translate(-50%, -50%);
  pointer-events: none;
}

/* ---- 连接线 ---- */
.connection-lines {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: calc(var(--hf-z-local) - 8);
  transform-origin: center center;
  /* 连线随节点一起公转，始终指向各房间节点 */
  animation: orbit 160s var(--hf-ease-linear) infinite;
  will-change: transform;
}

/* 连线流光：虚线沿主链路向外流动，增强星图的「能量流动」感 */
.connection-lines line {
  animation: line-flow 1.6s var(--hf-ease-linear) infinite;
}

@keyframes line-flow {
  to { stroke-dashoffset: -16; }
}

/* 天体公转 / 自转：节点组正向公转，节点内容反向自转以保持文字正立 */
@keyframes orbit {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@keyframes orbit-rev {
  from { transform: rotate(0deg); }
  to { transform: rotate(-360deg); }
}

/* ---- 过渡动画 ---- */
.astrolabe-fade-enter-active,
.astrolabe-fade-leave-active {
  transition: opacity var(--hf-motion-xl) var(--hf-ease-base), backdrop-filter var(--hf-motion-xl) var(--hf-ease-base);
}

.astrolabe-fade-enter-from,
.astrolabe-fade-leave-to {
  opacity: 0;
  backdrop-filter: blur(2px);
}

@keyframes node-appear {
  0% {
    opacity: 0;
    transform: translate(-50%, -50%) scale(0.3) rotate(calc(var(--node-angle, 0deg) - 30deg));
  }
  100% {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1) rotate(0deg);
  }
}

@keyframes fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

/* 搜索框入场：保留 translateX(-50%) 居中，避免覆盖导致的位移 */
@keyframes search-rise {
  0% {
    opacity: 0;
    transform: translateX(-50%) translateY(12px) scale(0.96);
  }
  100% {
    opacity: 1;
    transform: translateX(-50%) translateY(0) scale(1);
  }
}

/* ---- 响应式：极小屏让中心说明文字换行，避免长时间单行溢出 ---- */
/* 注：罗盘环 / 节点 / 连线尺寸已由 .astrolabe-stage 的 --stage-scale 连续自适应，
   无需再按断点收缩节点字号，避免小屏标签过小难以辨认。 */
@media (max-width: 520px) {
  .astrolabe-caption {
    display: none;
  }
  .astrolabe-focus-card {
    left: 16px;
    right: 16px;
    bottom: 16px;
    width: auto;
  }
  .astrolabe-search {
    width: calc(100vw - 88px);
  }
  .astro-hud-title {
    font-size: 12px;
    letter-spacing: 0.2em;
    text-indent: 0.2em;
  }
}

/* 聚焦卡出现时隐藏底部操作提示，避免相互遮挡 */
.astrolabe-overlay:has(.astrolabe-focus-card) .a3d-tip { display: none; }

/* 尊重「减少动态效果」系统偏好：关闭公转/呼吸等持续动画，避免眩晕并省电 */
@media (prefers-reduced-motion: reduce) {
  .rings-layer,
  .orbit-group,
  .connection-lines,
  .node-content,
  .node-glow,
  .center-core,
  .connection-lines line,
  .center-ring-pulse {
    animation: none !important;
  }
}
</style>