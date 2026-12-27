<template>
  <div class="room-layout" :class="[`room-layout--${effSize}`, { 'room-layout--bare': bare, 'room-layout--focus': effFocus, 'room-layout--content-first': contentFirst }]">
    <!-- 统一房间头：专注模式下不渲染，只保留内容区 -->
    <RoomHeader
      v-if="!effFocus && !headless"
      :title="title"
      :kicker="effKicker"
      :subtitle="effSubtitle"
      :breadcrumb="breadcrumb"
      :ornament="effOrnament"
      :align="effAlign"
      @navigate="(b) => $emit('navigate', b)"
    >
      <template v-if="$slots.breadcrumb" #breadcrumb><slot name="breadcrumb" /></template>
      <template v-if="$slots.ornament" #ornament><slot name="ornament" /></template>
      <template v-if="$slots.kicker" #kicker><slot name="kicker" /></template>
      <template v-if="$slots.title" #title><slot name="title" /></template>
      <template v-if="$slots.subtitle" #subtitle><slot name="subtitle" /></template>
      <template #actions>
        <!-- 邻接快捷跳转：主链前后 + 分支邻接，各房间零改动 -->
        <div class="adj-nav">
          <router-link
            v-if="nav.previousOnMainPath.value"
            :to="nav.previousOnMainPath.value.path"
            class="adj-btn adj-btn--prev"
            :title="`回到 ${nav.previousOnMainPath.value.name}`"
          >‹ {{ nav.previousOnMainPath.value.name }}</router-link>
          <router-link
            v-for="room in nav.adjacentRooms.value"
            :key="room.id"
            :to="room.path"
            class="adj-btn adj-btn--adj"
            :title="room.description"
          ><RoomGlyph :room-id="room.id" :fallback="room.icon" /></router-link>
          <router-link
            v-if="nav.nextOnMainPath.value"
            :to="nav.nextOnMainPath.value.path"
            class="adj-btn adj-btn--next"
            :title="`前往 ${nav.nextOnMainPath.value.name}`"
          >{{ nav.nextOnMainPath.value.name }} ›</router-link>
          <!-- 模板推荐邻接房：room-template.adjacentHints，去重后追加 -->
          <router-link
            v-for="room in effAdjacentHints"
            :key="'hint-' + room.id"
            :to="room.path"
            class="adj-btn adj-btn--hint"
            :title="`模板推荐：前往 ${room.name}`"
          ><RoomGlyph :room-id="room.id" :fallback="room.icon" /></router-link>
          <button
            class="adj-btn adj-btn--focus"
            title="进入专注模式"
            aria-label="进入专注模式"
            @click="toggleFocus"
          >◯</button>
          <slot name="actions" />
        </div>
      </template>
      <template #meta>
        <template v-if="ritualBadge">
          <div class="ritual-badge" role="status" :aria-label="ritualBadge.label">
            <span class="ritual-badge-emoji" aria-hidden="true">{{ ritualBadge.emoji }}</span>
            <span class="ritual-badge-label">{{ ritualBadge.label }}</span>
          </div>
        </template>
        <!-- 氛围关键词 chips：模板引擎自动注入，各房间零改动 -->
        <div v-if="effMoodKeywords.length > 0" class="mood-chips">
          <span
            v-for="kw in effMoodKeywords"
            :key="kw"
            class="mood-chip"
          >{{ kw }}</span>
        </div>
        <!-- 推荐目标 chips：模板引擎自动注入 suggestedGoals，点击给引导提示 -->
        <div v-if="effSuggestedGoals.length > 0" class="goal-chips">
          <span
            v-for="g in effSuggestedGoals"
            :key="g"
            class="goal-chip"
            role="button"
            tabindex="0"
            @click="handleSuggestedGoal(g)"
            @keydown.enter.prevent="handleSuggestedGoal(g)"
            @keydown.space.prevent="handleSuggestedGoal(g)"
          >🎯 {{ g }}</span>
        </div>
        <!-- 房间状态汇总：visitCount / streak / 累计停留，给用户量化感知 -->
        <div v-if="roomStats" class="room-stats" role="status">
          <span>{{ roomStats.label }}</span>
        </div>
        <!-- 主链路位置徽章：room-graph 消费，显示主链路位置或分支来源 -->
        <div v-if="pathPosition" class="path-badge" :class="`path-badge--${pathPosition.type}`" title="当前房在殿堂图谱中的位置">
          <span class="path-emoji">{{ pathPosition.emoji }}</span>
          <span class="path-label">{{ pathPosition.label }}</span>
        </div>
        <!-- 访问维度三 tab 切换：dashboard 全消费（recent/active/timeSpent），排除当前房 -->
        <div v-if="rvVisibleRooms.length > 0" class="recent-visited-bar">
          <!-- Tab 按钮：用户可切「最近 / 常去 / 最久」三个维度 -->
          <div class="rv-tabs" role="tablist">
            <button
              v-for="t in _RV_TABS"
              :key="t.id"
              role="tab"
              :aria-selected="rvTab === t.id"
              :class="['rv-tab', { 'rv-tab--active': rvTab === t.id }]"
              @click="rvTab = t.id"
            >{{ t.label }}</button>
          </div>
          <router-link
            v-for="r in rvVisibleRooms"
            :key="r.roomId"
            :to="roomRoute(r.roomId)"
            class="rv-pill"
            :title="`${r.roomName} · 来 ${r.visitCount} 次 · 连 ${r.consecutiveDaysStreak} 天`"
          >
            <span class="rv-icon">{{ r.roomIcon }}</span>
            <span class="rv-name">{{ r.roomName }}</span>
          </router-link>
        </div>
        <slot name="meta" />
      </template>
    </RoomHeader>

    <!-- 统一内容区：单一标准内边距，与壳层 .main-content 滚动契约一致 -->
    <div class="room-layout__body">
      <!-- QuickStart Checklist：首次进入某房间时弹出，打勾即标记完成不再弹 -->
      <Transition name="qs-fade">
        <div
          v-if="showQuickStart"
          class="quickstart-card"
          role="dialog"
          aria-label="开始之前"
        >
          <div class="qs-header">
            <span class="qs-title">开始之前 · 快速仪式</span>
            <button
              type="button"
              class="qs-close"
              aria-label="跳过本次"
              title="跳过本次"
              @click="dismissQuickStart"
            >✕</button>
          </div>
          <ul class="qs-list">
            <li
              v-for="(step, i) in quickStartSteps"
              :key="i"
              class="qs-item"
              :class="{ 'qs-item--done': qsDone.has(i) }"
              role="checkbox"
              :aria-checked="qsDone.has(i)"
              tabindex="0"
              @click="toggleQuickStart(i)"
              @keydown.enter.prevent="toggleQuickStart(i)"
              @keydown.space.prevent="toggleQuickStart(i)"
            >
              <span class="qs-check" aria-hidden="true">
                {{ qsDone.has(i) ? '✓' : '' }}
              </span>
              <span class="qs-text">{{ step }}</span>
            </li>
          </ul>
          <div class="qs-footer">
            <span class="qs-progress" aria-live="polite">
              {{ qsDone.size }} / {{ quickStartSteps.length }}
            </span>
            <button
              class="qs-complete"
              :disabled="!canComplete"
              @click="completeQuickStart"
            >{{ canComplete ? '好，开始了' : '打完勾就不再打扰你' }}</button>
          </div>
        </div>
      </Transition>
      <!-- 房间级最近笔记 feed：该房最近写的笔记（前 5 条），给用户「这个房里我在做什么」的即时感知 -->
      <div v-if="recentRoomNotes.length > 0" class="recent-notes">
        <div class="rn-header">
          <span class="rn-title">📝 最近在这个房间</span>
          <span class="rn-count" aria-label="共 {{ recentRoomNotes.length }} 条">{{ recentRoomNotes.length }}</span>
        </div>
        <ul class="rn-list">
          <li
            v-for="n in recentRoomNotes"
            :key="n.id"
            class="rn-item"
            role="button"
            tabindex="0"
            @click="noteEditor.openEdit(n)"
            @keydown.enter.prevent="noteEditor.openEdit(n)"
            @keydown.space.prevent="noteEditor.openEdit(n)"
            title="点击打开笔记"
          >
            <span class="rn-item-title">{{ n.title }}</span>
            <span class="rn-item-time">{{ timeAgo(n.updatedAt) }}</span>
          </li>
        </ul>
      </div>
      <!-- 专注模式退出悬浮按钮：header 隐藏时唯一出口 -->
      <button
        v-if="effFocus"
        class="focus-exit-fab"
        aria-label="退出专注模式"
        title="退出专注模式"
        @click="toggleFocus"
      >✕ 退出专注</button>
      <!-- 空状态引导卡：首次进入（visitCount≤1）且没有任何笔记、且快速仪式未在展示时出现 -->
      <div
        v-if="showEmptyState"
        class="empty-state-card"
      >
        <div class="es-head">
          <div class="es-title">🌟 欢迎来到 {{ getRoomTemplate(nav.currentRoomId.value)?.displayName ?? '这个房间' }}</div>
          <button
            type="button"
            class="es-close"
            aria-label="关闭欢迎引导"
            title="关闭"
            @click="dismissEmptyState"
          >✕</button>
        </div>
        <div v-if="quickStartSteps.length > 0" class="es-cta">
          <span class="es-cta-label">试试这 {{ quickStartSteps.length }} 步：</span>
          <button class="es-cta-btn" @click="dismissEmptyAndShowQuickStart">
            开始快速仪式 →
          </button>
        </div>
      </div>
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import RoomHeader, { type BreadcrumbItem } from './RoomHeader.vue'
import RoomGlyph from './RoomGlyph.vue'
import { useRoomShellAppearance } from '../modules/customization/useRoomShellAppearance'
import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { useRoomNavigation } from '../composables/useRoomNavigation'
import { roomStates, getRitualBadge, enrichGreeting, shouldShowQuickStart, markQuickStartDone } from '../engine/room-state'
import { getRoomTemplate } from '../engine/room-template'
import { getRoom } from '../engine/room-graph'
import { getRoomActivityCard } from '../engine/dashboard'
import { notes } from '../engine/storage/notes-state'
import { showToast } from '../modules/toast'
import { getLocalDateKey } from '../utils/time'
import { useNoteEditor } from '../modules/note/useNoteEditor'

const router = useRouter()
const noteEditor = useNoteEditor()

const props = withDefaults(
  defineProps<{
    /** 房间标题（传 title 或 #title 插槽） */
    title?: string
    /** 眉标（大写小字，如「向内 · 身体」） */
    kicker?: string
    /** 副标题 / 一句话描述 */
    subtitle?: string
    /** 面包屑 */
    breadcrumb?: BreadcrumbItem[]
    /** 是否显示装饰菱形（默认跟随全局；显式传即覆盖全局） */
    ornament?: boolean
    /** 标题尺寸：hero 用于房间首屏大标题，替代各视图 bespoke :deep(.rh-title) 字号覆写（默认跟随全局） */
    size?: 'default' | 'hero'
    /** 标题组对齐：left / center（默认跟随全局） */
    align?: 'left' | 'center'
    /** 极简模式：去掉内容区额外留白（如嵌入浮层时） */
    bare?: boolean
    /** 专注模式：隐藏 header/chrome，只保留内容区 */
    focus?: boolean
    /** 无头模式：不渲染房间头（嵌入父房间时由父级提供头部），默认 false */
    headless?: boolean
    /** 手机端把房间正文提到首次引导卡之前（默认 false，零行为变化） */
    contentFirst?: boolean
  }>(),
  {
    title: '',
    kicker: undefined,
    subtitle: '',
    breadcrumb: undefined,
    ornament: undefined,
    size: undefined,
    align: undefined,
    bare: false,
    focus: false,
    headless: false,
    contentFirst: false,
  },
)

defineEmits<{
  (e: 'navigate', item: BreadcrumbItem): void
  (e: 'update:focus', val: boolean): void
}>()

// ---- 专注模式：props.focus 可被内部 toggle 按钮覆盖
const _internalFocus = ref(false)
const effFocus = computed(() => props.focus || _internalFocus.value)

function toggleFocus() {
  _internalFocus.value = !_internalFocus.value
}

/** 推荐目标 chips 点击 → 跳转到留光阁 (/goals) 并提示关联动作 */
function handleSuggestedGoal(g: string) {
  router.push('/goals')
  showToast(`🎯 已前往留光阁，去关联「${g}」目标`)
}

// ---- 专注模式全局 Esc 快捷键：退出专注态 ----
function _onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && _internalFocus.value) {
    _internalFocus.value = false
  }
}
onMounted(() => document.addEventListener('keydown', _onKeydown))
onBeforeUnmount(() => document.removeEventListener('keydown', _onKeydown))

// ---- 统一房间壳层外观（宪法第二条 · 超级自定义）----
// 全局默认（useRoomShellAppearance）+ 单房间可覆盖（房间显式传 prop 即覆盖全局）。
// 房间未传时回落到全局默认，使「全局外观编辑器」一处改动、所有房间即时生效。
const shell = useRoomShellAppearance()
const effOrnament = computed(() => props.ornament ?? shell.ornament.value)
const effKicker = computed(() =>
  props.kicker !== undefined ? props.kicker : shell.showKicker.value ? '' : undefined,
)
const effSize = computed(() => props.size ?? shell.titleScale.value)
const effAlign = computed(() => props.align ?? shell.headerAlign.value)

// ---- 仪式 badge：房间状态引擎自动注入 ----
// 只在 visitCount >= 2 时显示，避免首次进入过多噪音
const nav = useRoomNavigation()
const ritualBadge = computed(() => {
  const roomId = nav.currentRoomId.value
  const state = roomStates.value[roomId] ?? null
  return getRitualBadge(state)
})

// subtitle：优先用模板引擎的 roomRitual.greeting（各房间 view 零改动），
// 再注入房间状态上下文（streak / visitCount / 累计停留）。
// 首次进入 (visitCount <= 1) 时原样返回模板 greeting，不打扰新用户。
const effSubtitle = computed(() => {
  const roomId = nav.currentRoomId.value
  // 优先级：props.subtitle 手动传 > 模板引擎自动抓 > 空
  const base = props.subtitle?.trim()
    ? props.subtitle
    : (getRoomTemplate(roomId)?.roomRitual?.greeting ?? '')
  if (!base) return ''
  const state = roomStates.value[roomId] ?? null
  return enrichGreeting(base, state)
})

// ---- 氛围关键词 chips：从模板引擎自动抓 moodKeywords，各房间零改动 ----
const effMoodKeywords = computed<string[]>(() => {
  const roomId = nav.currentRoomId.value
  return getRoomTemplate(roomId)?.moodKeywords ?? []
})

// ---- 推荐目标 chips：从模板引擎自动抓 suggestedGoals，点击给引导提示 ----
const effSuggestedGoals = computed<string[]>(() => {
  const roomId = nav.currentRoomId.value
  return getRoomTemplate(roomId)?.suggestedGoals ?? []
})

// ---- 模板推荐邻接房：room-template.adjacentHints 超越 room-graph 静态邻接，
//      给用户更多"下一步去哪"的引导。去重：排除 room-graph 已有的相邻房 ----
const effAdjacentHints = computed(() => {
  const roomId = nav.currentRoomId.value
  if (!roomId) return []
  const hints = getRoomTemplate(roomId)?.adjacentHints ?? []
  const existingIds = new Set([
    nav.previousOnMainPath.value?.id,
    nav.nextOnMainPath.value?.id,
    ...nav.adjacentRooms.value.map((r) => r.id),
  ].filter(Boolean))
  return hints
    .filter((id) => !existingIds.has(id) && id !== roomId)
    .map((id) => getRoom(id))
    .filter(Boolean) as NonNullable<ReturnType<typeof getRoom>>[]
})

// ---- 房间状态汇总条：visitCount / streak / 累计停留 ----
const roomStats = computed(() => {
  const roomId = nav.currentRoomId.value
  const s = roomStates.value[roomId]
  if (!s) return null
  const mins = Math.floor(s.cumulativeSeconds / 60)
  return {
    visitCount: s.visitCount,
    streak: s.consecutiveDaysStreak,
    minutes: mins,
    label: `来 ${s.visitCount} 次 · 连 ${s.consecutiveDaysStreak} 天 · 累计 ${mins} 分钟`,
  }
})

// ---- 房间级最近笔记 feed：该房间最近写的笔记，按更新时间排，取前 5 条 ----
const recentRoomNotes = computed(() => {
  const roomId = nav.currentRoomId.value
  if (!roomId) return []
  return notes.value
    .filter((n) => n.roomId === roomId && !n.archived && !n.deletedAt)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 5)
})

// ---- 空状态引导：定义随 showQuickStart 之后（二者互斥：快速仪式在场时不再叠一张欢迎卡）

// ---- 访问维度三 tab 切换（dashboard 三维度全消费）
const _RV_TABS = [
  { id: 'recent' as const, label: '最近' },
  { id: 'active' as const, label: '常去' },
  { id: 'timeSpent' as const, label: '最久' },
]
const rvTab = ref<'recent' | 'active' | 'timeSpent'>('recent')

/** 房间 id → 规范路由路径（home 的路径是 '/' 而非 '/home'） */
function roomRoute(roomId: string): string {
  return getRoom(roomId)?.path ?? `/${roomId}`
}

function _filterExcludeCurrent<T extends { roomId: string }>(list: T[]): T[] {
  const currentRoomId = nav.currentRoomId.value
  return list.filter((r) => r.roomId !== currentRoomId).slice(0, 4)
}
// 单次 dashboard 计算源：三个维度共用同一份 RoomActivityCard，避免每个 tab computed 各调一次 getRoomActivityCard
const _rvCard = computed(() => getRoomActivityCard(4))
const _rvRecent = computed(() => _filterExcludeCurrent(_rvCard.value.recent))
const _rvActive = computed(() => _filterExcludeCurrent(_rvCard.value.active))
const _rvTimeSpent = computed(() => _filterExcludeCurrent(_rvCard.value.timeSpent))

// 统一出口：根据 rvTab 显示对应维度
const rvVisibleRooms = computed(() => {
  if (rvTab.value === 'active') return _rvActive.value
  if (rvTab.value === 'timeSpent') return _rvTimeSpent.value
  return _rvRecent.value
})

// ---- 主链路位置徽章：在 meta slot 显示当前房在 room-graph 主链路的位置
const pathPosition = computed(() => {
  const currentRoomId = nav.currentRoomId.value
  if (!currentRoomId) return null
  const room = getRoom(currentRoomId)
  if (!room) return null
  if (room.isMainPath) {
    const total = nav.mainPath.value.length
    const currentIdx = nav.mainPath.value.findIndex((r) => r.id === currentRoomId)
    return {
      type: 'main' as const,
      label: `主链路 ${currentIdx + 1}/${total}`,
      emoji: '🏛️',
    }
  }
  if (room.branchFrom) {
    const from = getRoom(room.branchFrom)
    return {
      type: 'branch' as const,
      label: from ? `从「${from.name}」岔出` : '分支房',
      emoji: '🌿',
    }
  }
  return null
})

/** 相对时间格式化：刚刚 / 5分钟前 / 2小时前 / 昨天 / YYYY-MM-DD */
function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return '刚刚'
  if (mins < 60) return `${mins}分钟前`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}小时前`
  const days = Math.floor(hrs / 24)
  if (days < 2) return '昨天'
  if (days < 7) return `${days}天前`
  return getLocalDateKey(new Date(iso))
}

// ============================================================
// QuickStart Checklist 交互
// ============================================================

const quickStartSteps = computed<string[]>(() => {
  const tpl = getRoomTemplate(nav.currentRoomId.value)
  return tpl?.roomRitual?.quickStart ?? []
})

// 组件级关闭标记：允许用户点 ✕ 临时隐藏（不标记完成），
// 但切到同房间路由时仍可能再次弹出（因为 shouldShowQuickStart 看 KV）
const qsDismissed = ref(false)

const showQuickStart = computed(() => {
  const roomId = nav.currentRoomId.value
  if (!roomId) return false
  if (qsDismissed.value) return false
  const steps = quickStartSteps.value
  return shouldShowQuickStart(roomId, steps)
})

// ---- 空状态引导：首次进入（visitCount ≤ 1）且没有任何笔记、且快速仪式卡没在展示时显示
// 组件级关闭标记：用户点 ✕ 关掉欢迎卡后本次会话不再出现（不写 KV）
const emptyDismissed = ref(false)

const showEmptyState = computed(() => {
  if (effFocus.value) return false
  if (emptyDismissed.value) return false
  // 与快速仪式互斥：清单已经在屏幕上了，不再叠一张指向它的欢迎卡
  if (showQuickStart.value) return false
  if (recentRoomNotes.value.length > 0) return false
  const roomId = nav.currentRoomId.value
  if (!roomId) return false
  const s = roomStates.value[roomId]
  // 没有状态记录（第一次进）或状态显示 visitCount ≤ 1
  if (!s) return true
  return s.visitCount <= 1
})

function dismissEmptyState() {
  emptyDismissed.value = true
}

// 空状态 CTA：关掉欢迎卡并让 QuickStart 处于可见态（若之前被 ✕ 临时隐了则恢复）
function dismissEmptyAndShowQuickStart() {
  emptyDismissed.value = true
  qsDismissed.value = false
}

// 路由变化 → 重置 dismissed 标记，让新房间有机会弹
watch(
  () => nav.currentRoomId.value,
  () => {
    qsDismissed.value = false
    emptyDismissed.value = false
  },
)

// 选中状态（Set<index>，逐间独立）
const qsDone = ref<Set<number>>(new Set())

// 路由变化时清空当前勾选（或保留？保留更友好）
watch(
  () => nav.currentRoomId.value,
  () => { qsDone.value = new Set() },
)

const canComplete = computed(() => qsDone.value.size >= Math.max(1, quickStartSteps.value.length))

function toggleQuickStart(i: number) {
  const next = new Set(qsDone.value)
  if (next.has(i)) next.delete(i)
  else next.add(i)
  qsDone.value = next
}

function dismissQuickStart() {
  qsDismissed.value = true
}

function completeQuickStart() {
  const roomId = nav.currentRoomId.value
  if (roomId) markQuickStartDone(roomId)
  qsDismissed.value = true
  // QuickStart 完成后自动吸取该房模板的 presetNotes（让模板骨架立即生效）
  if (roomId) {
    import('../modules/customization/use-mw-room-templates').then(({ useMwRoomTemplates }) => {
      const { absorbTemplate } = useMwRoomTemplates()
      const result = absorbTemplate(roomId)
      if (result.ok) showToast(`✨ ${result.message}`)
    })
  }
}
</script>

<style scoped>
.room-layout {
  display: flex;
  flex-direction: column;
  /* 视图根高用 min-height:100%（禁 HARD height:100vh），滚动交给壳层 .main-content */
  min-height: 100%;
  /* 移动端关键：允许整房在交叉轴收缩到视口宽，避免被子项 min-content 撑爆（修 .room-layout__body 整房溢出） */
  min-width: 0;
}

.room-layout__body {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xl);
  /* 统一内容内边距：所有房间一致。可用 --room-content-pad 在主题层整体覆盖 */
  padding: var(--room-content-pad, 24px);
  /* 移动端关键：允许内容区在交叉轴收缩到视口宽，避免整房被子项 min-content 撑爆（修 .room-layout__body 溢出） */
  min-width: 0;
}

/* 2026-12-14：房间卡片去「黑补丁」——全站统一为融入壁纸的半透明层。
   根因：深底 --bg-surface 是近黑实底（#141218），压在用户浅色房间壁纸上像一块补丁。
   281 处面板 via var(--bg-surface) 取色，逐点改风险高；改在房间容器一处令牌即覆盖全站。
   取色源用同源 --bg-secondary（deriveVars 深底 = colors.bgSecondary = 原 --bg-surface），
   不用自引用 var(--bg-surface)（会触发循环变量被浏览器丢弃）。
   半透明 scrim 保留面板可辨识边界与密集文字对比；浅底主题 [data-bg="light"] 门控排除，零行为变化。
   App.vue 全局浮层等非 .room-layout 作用域不受影响。 */
html:not([data-bg="light"]) .room-layout {
  --bg-surface: color-mix(in srgb, var(--bg-secondary) 55%, transparent);
}

.room-layout--bare .room-layout__body {
  padding: 0;
}

/* hero：首屏大标题，集中管理字号/字距，取代各视图 :deep(.rh-title) 发散覆写 */
.room-layout--hero :deep(.rh-title) {
  font-size: clamp(28px, 4vw, 40px);
  letter-spacing: 4px;
}

/* 仪式 badge：房间状态引擎自动注入的装饰性徽章 */
.ritual-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(var(--accent-rgb, 184, 160, 128), 0.08);
  border: 1px solid rgba(var(--accent-rgb, 184, 160, 128), 0.2);
  color: var(--accent-text, #b8a080);
  font-size: 11px;
  line-height: 1;
  letter-spacing: 0.5px;
  margin-top: 8px;
  margin-bottom: 4px;
  transition: opacity 0.3s var(--hf-ease-base);
}

.ritual-badge-emoji {
  font-size: 12px;
  line-height: 1;
}

.ritual-badge-label {
  opacity: 0.85;
}

/* ---- QuickStart Checklist ---- */
.quickstart-card {
  margin-bottom: var(--hf-s-lg);
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  /* 2026-12-14 统一：深底走 --bg-surface 半透明 scrim（随房间令牌覆写），
     浅底回落原 rgba(--bg-primary-rgb,0.85) 保持零行为变化 */
  background: rgba(var(--bg-primary-rgb, 20, 16, 12), 0.85);
  border: 1px solid rgba(var(--accent-rgb, 184, 160, 128), 0.2);
}
html:not([data-bg="light"]) .quickstart-card {
  background: var(--bg-surface);
}

.qs-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-md);
}

.qs-title {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text, #b8a080);
  letter-spacing: 1px;
}

.qs-close {
  border: none;
  background: transparent;
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  padding: 2px 6px;
  border-radius: var(--hf-r-sm);
  line-height: 1;
  transition: color var(--hf-motion-sm), background var(--hf-motion-sm);
}

.qs-close:hover {
  color: var(--text-primary);
  background: rgba(var(--accent-rgb, 184, 160, 128), 0.08);
}

.qs-list {
  list-style: none;
  padding: 0;
  margin: 0 0 var(--hf-s-md);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.qs-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  cursor: pointer;
  transition: background var(--hf-motion-sm), color var(--hf-motion-sm);
}

.qs-item:hover {
  background: rgba(var(--accent-rgb, 184, 160, 128), 0.06);
}

.qs-check {
  width: 16px;
  height: 16px;
  border: 1px solid rgba(var(--accent-rgb, 184, 160, 128), 0.4);
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-micro);
  color: var(--accent-text, #b8a080);
  flex-shrink: 0;
  transition: background var(--hf-motion-sm), border-color var(--hf-motion-sm);
}

.qs-item--done .qs-check {
  background: rgba(var(--accent-rgb, 184, 160, 128), 0.15);
  border-color: var(--accent-text, #b8a080);
}

.qs-text {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.66));
  letter-spacing: 0.5px;
  transition: color var(--hf-motion-sm);
}

.qs-item--done .qs-text {
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.36));
  text-decoration: line-through;
}

.qs-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: var(--hf-s-sm);
  border-top: 1px solid rgba(var(--accent-rgb, 184, 160, 128), 0.08);
}

/* 宽屏右下有固定的幕僚立绘（108×162 @ right32/bottom80），仪式卡尾部按钮必须让位，
   否则「打完勾就不再打扰你 / 好，开始了」会被立绘压掉右半截（桌面实测）。 */
@media (min-width: 1024px) {
  .quickstart-card .qs-footer {
    padding-right: 140px;
  }
}

.qs-progress {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.4));
  letter-spacing: 1px;
}

.qs-complete {
  border: 1px solid rgba(var(--accent-rgb, 184, 160, 128), 0.3);
  background: transparent;
  color: var(--accent-text, #b8a080);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  letter-spacing: 1px;
  padding: var(--hf-s-xxs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  cursor: pointer;
  transition: all var(--hf-motion-sm);
}

.qs-complete:hover:not(:disabled) {
  background: rgba(var(--accent-rgb, 184, 160, 128), 0.1);
  border-color: var(--accent-text, #b8a080);
}

.qs-complete:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.qs-fade-enter-active, .qs-fade-leave-active {
  transition: opacity var(--hf-motion-md), transform var(--hf-motion-md);
}

.qs-fade-enter-from, .qs-fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

/* ---- 邻接快捷导航 ---- */
.adj-nav {
  display: flex;
  align-items: center;
  gap: 4px;
}

.adj-btn {
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  letter-spacing: 0.5px;
  text-decoration: none;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  background: rgba(var(--bg-surface-rgb, 30, 24, 18), 0.4);
  border: 1px solid rgba(var(--accent-rgb, 184, 160, 128), 0.12);
  transition: all var(--hf-motion-sm);
  cursor: pointer;
}

.adj-btn:hover {
  color: var(--accent-text, #b8a080);
  border-color: rgba(var(--accent-rgb, 184, 160, 128), 0.3);
  background: rgba(var(--accent-rgb, 184, 160, 128), 0.06);
}

.adj-btn--prev,
.adj-btn--next {
  font-size: var(--hf-f-xs);
  padding: 5px 12px;
}

.adj-btn--adj {
  width: 28px;
  height: 28px;
  justify-content: center;
  font-size: var(--hf-f-sm);
  padding: 0;
}

.adj-btn--hint {
  width: 26px;
  height: 26px;
  justify-content: center;
  font-size: var(--hf-f-xs);
  padding: 0;
  border-style: dashed;
  opacity: 0.7;
}

.adj-btn--hint:hover {
  opacity: 1;
}

/* ---- 房间级最近笔记 feed ---- */
.recent-notes {
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-surface-rgb, 30, 24, 18), 0.35);
  border: 1px solid rgba(var(--accent-rgb, 184, 160, 128), 0.1);
}

.rn-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-xs);
}

.rn-title {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  letter-spacing: 0.5px;
}

.rn-count {
  font-size: var(--hf-f-micro);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.4));
  background: rgba(var(--accent-rgb, 184, 160, 128), 0.08);
  padding: 1px 7px;
  border-radius: 999px;
}

.rn-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.rn-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  cursor: pointer;
  transition: background var(--hf-motion-sm);
}

.rn-item:hover {
  background: rgba(var(--accent-rgb, 184, 160, 128), 0.06);
}

.rn-item-title {
  font-size: var(--hf-f-xs);
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1 1 auto;
  min-width: 0;
}

.rn-item-time {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.4));
  flex-shrink: 0;
}

/* ---- 氛围关键词 chips（meta slot 追加）---- */
.mood-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 6px;
}

.mood-chip {
  font-size: var(--hf-f-xs);
  letter-spacing: 0.5px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(var(--accent-rgb, 184, 160, 128), 0.06);
  border: 1px solid rgba(var(--accent-rgb, 184, 160, 128), 0.15);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

/* ---- 推荐目标 chips（meta slot 追加，可点击）---- */
.goal-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
}

.goal-chip {
  font-size: var(--hf-f-xs);
  letter-spacing: 0.3px;
  padding: 3px 10px;
  border-radius: 999px;
  background: rgba(var(--accent-rgb, 184, 160, 128), 0.1);
  border: 1px solid rgba(var(--accent-rgb, 184, 160, 128), 0.25);
  color: var(--accent-text, #b8a080);
  cursor: pointer;
  transition: all var(--hf-motion-sm);
}

.goal-chip:hover {
  background: rgba(var(--accent-rgb, 184, 160, 128), 0.18);
  border-color: var(--accent-text, #b8a080);
}

/* ---- 房间状态汇总条（meta slot 追加）---- */
.room-stats {
  margin-top: 6px;
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.4));
  letter-spacing: 0.3px;
}

/* ---- 主链路位置徽章（meta slot 追加，消费 room-graph）---- */
.path-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: 4px;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: var(--hf-f-xs);
  letter-spacing: 0.3px;
  background: rgba(var(--bg-surface-rgb, 30, 24, 18), 0.5);
  border: 1px solid rgba(var(--accent-rgb, 184, 160, 128), 0.18);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

.path-badge--main {
  border-color: rgba(var(--accent-rgb, 184, 160, 128), 0.35);
  color: var(--accent-text, #b8a080);
  background: rgba(var(--accent-rgb, 184, 160, 128), 0.08);
}

.path-badge--branch {
  border-color: rgba(var(--text-secondary-rgb, 128, 128, 128), 0.2);
}

.path-emoji {
  font-size: var(--hf-f-micro);
  line-height: 1;
}

.path-label {
  white-space: nowrap;
}
.recent-visited-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  flex-wrap: wrap;
}

.rv-tabs {
  display: inline-flex;
  gap: 2px;
  padding: 1px;
  border-radius: 999px;
  background: rgba(var(--bg-surface-rgb, 30, 24, 18), 0.4);
  border: 1px solid rgba(var(--accent-rgb, 184, 160, 128), 0.12);
  flex-shrink: 0;
}

.rv-tab {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: var(--hf-f-micro);
  letter-spacing: 0.5px;
  border: none;
  background: transparent;
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.4));
  cursor: pointer;
  transition: all var(--hf-motion-sm);
  white-space: nowrap;
}

.rv-tab--active {
  background: rgba(var(--accent-rgb, 184, 160, 128), 0.15);
  color: var(--accent-text, #b8a080);
}

.rv-tab:hover:not(.rv-tab--active) {
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.6));
}

.rv-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border-radius: 999px;
  background: rgba(var(--bg-surface-rgb, 30, 24, 18), 0.5);
  border: 1px solid rgba(var(--accent-rgb, 184, 160, 128), 0.15);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.6));
  font-size: var(--hf-f-xs);
  text-decoration: none;
  transition: all var(--hf-motion-sm);
  cursor: pointer;
}

.rv-pill:hover {
  color: var(--accent-text, #b8a080);
  border-color: rgba(var(--accent-rgb, 184, 160, 128), 0.35);
  background: rgba(var(--accent-rgb, 184, 160, 128), 0.08);
}

.rv-icon {
  font-size: var(--hf-f-micro);
  line-height: 1;
}

.rv-name {
  white-space: nowrap;
  max-width: 60px;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ---- 专注模式：header 隐藏 + 内容区铺满 ---- */
.room-layout--focus .room-layout__body {
  padding: var(--hf-s-lg, 16px);
  gap: var(--hf-s-md);
}

/* ---- 专注模式 toggle 按钮（header actions 区域）---- */
.adj-btn--focus {
  width: 26px;
  height: 26px;
  justify-content: center;
  font-size: var(--hf-f-sm);
  padding: 0;
  border-radius: 999px;
  background: rgba(var(--bg-surface-rgb, 30, 24, 18), 0.5);
  border: 1px solid rgba(var(--accent-rgb, 184, 160, 128), 0.2);
  cursor: pointer;
}

.adj-btn--focus:hover {
  color: var(--accent-text, #b8a080);
  border-color: var(--accent-text, #b8a080);
}

/* ---- 专注模式退出悬浮按钮（focus 模式时可见）---- */
.focus-exit-fab {
  position: fixed;
  top: 16px;
  right: 16px;
  z-index: 999;
  padding: 8px 16px;
  border-radius: 999px;
  font-size: var(--hf-f-xs);
  letter-spacing: 0.5px;
  background: rgba(var(--bg-surface-rgb, 30, 24, 18), 0.85);
  border: 1px solid rgba(var(--accent-rgb, 184, 160, 128), 0.3);
  color: var(--accent-text, #b8a080);
  cursor: pointer;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  transition: all var(--hf-motion-sm);
}

.focus-exit-fab:hover {
  background: rgba(var(--accent-rgb, 184, 160, 128), 0.15);
  border-color: var(--accent-text, #b8a080);
}

/* ---- 空状态引导卡 ---- */
.empty-state-card {
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(135deg, rgba(var(--accent-rgb, 184, 160, 128), 0.08), rgba(var(--bg-surface-rgb, 30, 24, 18), 0.6));
  border: 1px solid rgba(var(--accent-rgb, 184, 160, 128), 0.2);
}

.es-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.es-close {
  flex-shrink: 0;
  border: none;
  background: transparent;
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  padding: 2px 6px;
  border-radius: var(--hf-r-sm);
  line-height: 1;
  transition: color var(--hf-motion-sm), background var(--hf-motion-sm);
}

.es-close:hover {
  color: var(--text-primary);
  background: rgba(var(--accent-rgb, 184, 160, 128), 0.08);
}

.es-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  margin-bottom: var(--hf-s-sm);
}

.es-cta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
}

.es-cta-label {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.5));
}

.es-cta-btn {
  padding: var(--hf-s-xxs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  letter-spacing: 0.5px;
  background: rgba(var(--accent-rgb, 184, 160, 128), 0.15);
  border: 1px solid rgba(var(--accent-rgb, 184, 160, 128), 0.4);
  color: var(--accent-text, #b8a080);
  cursor: pointer;
  transition: all var(--hf-motion-sm);
}

.es-cta-btn:hover {
  background: rgba(var(--accent-rgb, 184, 160, 128), 0.25);
  border-color: var(--accent-text, #b8a080);
}

@media (max-width: 639px) {
  .room-layout__body {
    padding: var(--hf-s-lg);
    gap: var(--hf-s-lg);
  }

  /* 邻接导航换行在 RoomHeader.vue ≤720px 的 .rh-actions .adj-nav 处理
     （更高特异性，此处写 .adj-nav 会被覆盖，勿在此重复）。 */

  /* 内容优先房间：正文槽位 order 默认 0，首次引导卡后置，避免手机首屏被引导占满 */
  .room-layout--content-first .quickstart-card,
  .room-layout--content-first .recent-notes,
  .room-layout--content-first .empty-state-card {
    order: 2;
  }
}
</style>
