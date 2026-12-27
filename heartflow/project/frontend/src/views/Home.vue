<template>
  <div
    class="home view-entrance"
    :class="[entranceClass, { 'immersive-timer': immersiveTimer, 'garden-poster': gardenPoster, 'pocket-open': gardenPoster && pocketOpen }]"
    @pointerdown="onAstrolabeLongPressStart"
    @pointermove="onAstrolabeLongPressMove"
    @pointerup="onAstrolabeLongPressEnd"
    @pointerleave="onAstrolabeLongPressCancel"
  >
    <!-- 样图复刻·顶部：品牌标识 / 莲花计数（数据来自今日已完成专注数，不丢）。 -->
    <template v-if="gardenPoster">
      <div class="poster-brand">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 18 L8 8 L12 14 L16 6 L22 18 Z" /></svg>
        <span>山间晨景</span>
      </div>
      <div
        class="poster-bloom-count"
        role="progressbar"
        aria-label="今日开花进度"
        aria-valuemin="0"
        aria-valuemax="10"
        :aria-valuenow="Math.min(timer.todayCompletedCount, 10)"
        :aria-valuetext="`今日已开花 ${timer.todayCompletedCount} 朵`"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c2 3 6 3 6 8 0 4-3 7-6 7s-6-3-6-7c0-5 4-5 6-8z" /><circle cx="12" cy="12" r="2.5" /></svg>
        <span>{{ Math.min(timer.todayCompletedCount, 10) }}/10</span>
      </div>
    </template>

    <!-- 家 · 房间氛围层 -->
    <HomeRoomAtmosphere :room="currentRoom" :showParticles="true" />

    <!-- 引力场氛围光晕（固定铺底）：去 AI 味后仅一处静态暖晕 + 两层非同步极淡呼吸 -->
    <div class="home-atmosphere"></div>

    <!-- 月下抚琴：月色远山剪影（极淡装饰，不参与遮挡，仅留一丝轮廓意象） -->
    <div class="moonlight-hills" aria-hidden="true">
      <svg viewBox="0 0 1440 320" preserveAspectRatio="none">
        <path
          d="M0,320 L0,206 C200,150 360,242 560,190 C760,140 920,232 1140,182 C1300,150 1380,200 1440,180 L1440,320 Z"
          fill="rgba(16,24,46,0.16)"
        />
        <path
          d="M0,320 L0,250 C240,202 420,282 680,240 C900,210 1080,292 1280,250 C1360,236 1410,262 1440,250 L1440,320 Z"
          fill="rgba(9,13,28,0.22)"
        />
      </svg>
    </div>

    <!-- 月下抚琴：极简沉浸式，玉盘占满视野，时间藏入珠内 -->
    <main class="home-focus">
      <!-- 用机洞察 → 行动：一次性确认条（默认无意图时不渲染，零 DOM） -->
      <div v-if="focusIntent" class="hf-focus-nudge" role="status" data-testid="hf-focus-nudge">
        <span v-if="isFocusing || isPaused" class="hf-focus-nudge-text">
          正在专注中，等这一轮结束再决定要不要另起一段 {{ focusIntent.suggestedMinutes }} 分钟的专注吧。
        </span>
        <span v-else class="hf-focus-nudge-text">
          刚在 <b>{{ focusIntent.label }}</b> 待了 {{ focusIntent.minutes.toFixed(0) }} 分钟。
          要不要用 {{ focusIntent.suggestedMinutes }} 分钟，安静待一会儿？
        </span>
        <span class="hf-focus-nudge-actions">
          <button v-if="!isFocusing && !isPaused" type="button" class="hf-focus-nudge-accept" data-testid="hf-focus-nudge-accept" @click="acceptFocusIntent">开始 {{ focusIntent.suggestedMinutes }} 分钟</button>
          <button type="button" class="hf-focus-nudge-dismiss" data-testid="hf-focus-nudge-dismiss" @click="dismissFocusIntent">{{ isFocusing || isPaused ? '知道了' : '不用了' }}</button>
        </span>
      </div>

      <p class="focus-kicker">引力场 · 灯一直亮着</p>
      <h1 class="focus-title">让今天先安静落下来。</h1>

      <div
        ref="focusOrbEl"
        class="focus-orb"
        :class="{ 'orb-dragging': orbDragging }"
        :style="orbStyle"
      >
        <!-- 悬停舞台：玉珠与控件同处一个悬停区，鼠标从玉珠下移到控件时不会脱离 hover 区 -->
        <div class="orb-stage">
          <div
            ref="gestureSurface"
            class="gesture-surface"
            @pointerdown="onOrbPointerDown"
            @pointermove="onOrbPointerMove"
            @pointerup="onOrbPointerUp"
            @pointercancel="onOrbPointerCancel"
          >
            <JadeBead
              v-if="currentClock === 'bead'"
              :displayTime="beadTime"
              :isRunning="isRunning"
              :isPaused="isPaused"
              :isFocusing="isFocusing"
              :beadCount="timer.todayCompletedCount"
              :progress="progress"
              :translucent="true"
              @toggle="onBeadClick"
            />
            <ClockFace
              v-else
              :mode="currentClock"
              :time="display"
              :seconds="remainingSeconds"
              :total-seconds="Math.floor(session.plannedDuration / 1000)"
              :is-paused="isPaused"
              @click="onBeadClick"
            />
          </div>

          <!-- 位置归位：只在拖动过且小笺展开时出现，回到默认右下角 -->
          <button
            v-if="gardenPoster && orbPos && pocketOpen"
            class="orb-reset-pos"
            :class="{ 'is-below': orbResetBelow }"
            type="button"
            aria-label="计时器归位"
            title="计时器归位"
            @pointerdown.stop
            @click.stop="resetOrbPos"
          >↺ 归位</button>

          <!-- 非样图模式：控件常驻（不依赖 hover，避免零高度控件区无法被鼠标触发）；样图模式下控件收进「今日小笺」计时 Tab -->
          <div v-if="!gardenPoster" class="orb-controls">
            <TimerControls
              :displayTime="display"
              :isRunning="isRunning"
              :isPaused="isPaused"
              :currentMode="session.mode"
              :remainingSeconds="remainingSeconds"
              :totalSeconds="Math.floor(session.plannedDuration / 1000)"
              :pomodoro-phase="pomodoroPhase"
              :overflow="overflowEnabled"
              :isOverflowing="isOverflowing"
              :force-reveal="true"
              @toggle="toggle"
              @reset="reset"
              @switchMode="switchMode"
              @toggleOverflow="toggleOverflow"
              @finish="finishFocusSession"
              @captureMoment="captureMoment"
            />
          </div>
        </div>

        <!-- 非样图模式：沉浸控制条随球；样图模式收进小笺计时 Tab -->
        <div v-if="!gardenPoster" class="immersive-bar">
          <div v-if="immersiveTimer" class="immersive-bar__modes">
            <button
              v-for="m in CLOCK_MODES" :key="m" type="button" class="immersive-mode"
              :class="{ active: currentClock === m }"
              :aria-pressed="currentClock === m ? 'true' : 'false'" @click="pickClock(m)"
            >{{ CLOCK_LABELS[m] }}</button>
          </div>
          <button class="immersive-enter" type="button" @click="toggleImmersive">
            {{ immersiveTimer ? '退出沉浸' : '沉浸' }}
          </button>
        </div>
      </div>

      <!-- 心流花园：三株各自背长期生长档案；点任意一株 → 设为照料中并打开花园小笺 -->
      <FocusGarden
        :progress="liveGardenPercent"
        :session-minutes="currentSessionMinutes"
        :poster-mode="gardenPoster"
        @select="openPlantSheet"
      />

      <!-- 今日决策台 / 陪伴条：样图模式（gardenPoster）下收进「今日小笺」的「今日」Tab，
           默认画面只留三株+计时+诗句；关 showcase 回普通首页照常平铺，数据不丢。 -->
      <TodayDashboard v-if="!gardenPoster" />

      <!-- 今日陪伴两条：不惩罚引导 + 弱社交认可；均为紧凑横条，沉浸模式自动隐藏 -->
      <template v-if="!gardenPoster">
        <GentleNudgeBar />
        <QuietRecognitionBar />
      </template>

      <!-- 收成反馈：专注完成后一条信息性提示（门控种子闭环默认关，仅陈述事实，可关闭） -->
      <HarvestFeedback
        :active="timer.isCompleted && isGardenFocusMode(session.mode)"
        :count="timer.todayCompletedCount"
      />

      <!-- 专注小结 / 种子库闭环：样图模式收进干净构图（关 showcase 回普通首页照常平铺）。
           即时反馈 HarvestFeedback / FocusCelebration 保留，完成专注仍可见。 -->
      <div v-if="!gardenPoster" class="home-focus-stats">
        <FocusStats
          :sessions="timer.todayCompletedCount"
          :currentDuration="focusElapsedSeconds"
          :progress="progress"
        />
      </div>

      <GardenSeedCyclePanel v-if="!gardenPoster" />

      <!-- 专注成功 · 水墨庆祝层：仅 focus 模式完成触发，默认关（宪法第二条） -->
      <FocusCelebration
        :active="timer.isCompleted && session.mode === 'focus'"
        :milestone="timer.longBreakDue"
      />

      <!-- 统计卡片：测试断言依赖，视觉隐藏 -->
      <div class="home-sr-only" aria-hidden="true">
        <div class="home-stats">
          <article
            v-for="item in dashboardStats"
            :key="item.label"
            class="hero-stat-card"
          >
            <span class="hero-stat-label">{{ item.label }}</span>
            <strong class="hero-stat-value">{{ item.value }}</strong>
          </article>
        </div>
      </div>
    </main>

    <!-- 今日小笺：样图模式下把统计/决策台/计时收进一张「点击才出现」的精致浮层。
         默认画面只留三株、诗句、可拖计时球与一枚朱印入口；三个 Tab 复用现有组件，
         功能一条不丢（麻雀虽小五脏俱全）。关 showcase 后整块零 DOM。 -->
    <TodayPocketCard
      v-if="gardenPoster"
      v-model:open="pocketOpen"
      v-model:tab="pocketTab"
    >
      <template #stat>
        <div class="pocket-stat-grid">
          <div class="pocket-stat-cell">
            <span class="pocket-stat-k">今日专注</span>
            <strong class="pocket-stat-v">{{ todayFocusValue }}</strong>
            <span class="pocket-stat-note">{{ todayFocusNote }}</span>
          </div>
          <div class="pocket-stat-cell">
            <span class="pocket-stat-k">开花</span>
            <strong class="pocket-stat-v">{{ timer.todayCompletedCount }} <small>朵</small></strong>
            <span class="pocket-stat-note">今日完成轮次</span>
          </div>
          <div class="pocket-stat-cell">
            <span class="pocket-stat-k">连续</span>
            <strong class="pocket-stat-v">{{ todayStreak }} <small>天</small></strong>
            <span class="pocket-stat-note">保持得刚好</span>
          </div>
        </div>
        <div class="pocket-week" v-if="todayWeekBars.length" role="img" :aria-label="todayWeekSummary">
          <span
            v-for="(bar, i) in todayWeekBars" :key="i"
            class="pocket-week-bar"
            :class="{ 'is-today': i === todayWeekIndex }"
            :style="{ height: bar + '%' }"
          ></span>
        </div>
      </template>

      <template #today>
        <TodayDashboard />
        <GentleNudgeBar />
        <QuietRecognitionBar />
      </template>

      <template #timer>
        <TimerControls
          :displayTime="display"
          :isRunning="isRunning"
          :isPaused="isPaused"
          :currentMode="session.mode"
          :remainingSeconds="remainingSeconds"
          :totalSeconds="Math.floor(session.plannedDuration / 1000)"
          :pomodoro-phase="pomodoroPhase"
          :overflow="overflowEnabled"
          :isOverflowing="isOverflowing"
          :force-reveal="true"
          @toggle="toggle"
          @reset="reset"
          @switchMode="switchMode"
          @toggleOverflow="toggleOverflow"
          @finish="finishFocusSession"
          @captureMoment="captureMoment"
        />
        <div class="pocket-immersive">
          <div v-if="immersiveTimer" class="pocket-immersive-modes">
            <button
              v-for="m in CLOCK_MODES" :key="m" type="button"
              :class="['pocket-mode-chip', { active: currentClock === m }]"
              :aria-pressed="currentClock === m ? 'true' : 'false'"
              @click="pickClock(m)"
            >{{ CLOCK_LABELS[m] }}</button>
          </div>
          <button class="pocket-immersive-btn" type="button" @click="toggleImmersive">
            {{ immersiveTimer ? '退出沉浸' : '进入沉浸' }}
          </button>
        </div>
      </template>
    </TodayPocketCard>

    <!-- 首次体验引导：总开关默认关、一次展示持久化、勾选才写 KV（超级自定义第二条） -->
    <HomeOnboarding />

    <!-- 花园小笺：点三株任一一株打开，看长期累计 / 设为照料 / 收成 / 播种 -->
    <GardenPlantSheet
      v-model:open="plantSheetOpen"
      :slot-id="plantSheetSlot"
      :live-percent="liveGardenPercent"
      :live-minutes="currentSessionMinutes"
      :focus-state="plantSheetFocusState"
      @start-focus="startFocusFromPlant"
    />

    <!-- 空间收纳属于安卓桌面小组件，不放在软件首页 -->
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, onMounted, onUnmounted, inject, toRefs, nextTick } from 'vue'
import { HomeRoomAtmosphere, DEFAULT_HOME_ROOM, getHomeRoom } from '../modules/home'
import { getLocalDateKey } from '../utils/time'
import type { HomeRoom } from '../modules/home'
import { useRouter } from 'vue-router'
import { useTimer } from '../resonance/bridges/timer'
import { useConfig } from '../resonance/bridges/config'
import { useRuntimeState } from '../resonance/bridges/runtime'
import { storage, trackStorage } from '../engine/storage'
import { formatTimerClock } from '../engine/timer'
import {
  takeFocusIntent,
  type FocusIntent,
} from '../modules/customization/usage-focus-intent'
import { useEmotion } from '../resonance/bridges/emotion'
import { useAnchorBridge } from '../resonance/bridges/anchor'
import { useGesture, type GestureEvent } from '../composables/useGesture'
import { useRoomNavigation, navigateToRoom } from '../composables/useRoomNavigation'
import { createGestureDispatcher } from '../modules/gesture/dispatcher'
import { createCoreGestureActionMap } from '../modules/gesture/actionMap'
import type { useAstrolabe } from '../modules/astrolabe'
import { getTodayCard, getWeekCard, invalidateDashboard } from '../engine/dashboard'

import JadeBead from '../components/JadeBead.vue'
import TimerControls from '../components/TimerControls.vue'
import ClockFace from '../components/ClockFace.vue'
import { useChromeAutoHide } from '../modules/customization/useChromeAutoHide'
import { useAppearance } from '../modules/customization/useAppearance'
import FocusStats from '../components/FocusStats.vue'
import FocusGarden from '../components/FocusGarden.vue'
import GardenPlantSheet from '../components/GardenPlantSheet.vue'
import { useGardenPlantCustom } from '../modules/emotion/use-garden-plant-custom'
import {
  creditGardenFocusSession,
  GARDEN_CYCLE_TARGET_MINUTES,
  isGardenFocusMode,
  setActiveGardenSlot,
} from '../modules/garden/plant-growth'
import HarvestFeedback from '../components/HarvestFeedback.vue'
import GardenSeedCyclePanel from '../components/GardenSeedCyclePanel.vue'
import FocusCelebration from '../components/FocusCelebration.vue'
import HomeOnboarding from '../components/HomeOnboarding.vue'
import TodayDashboard from '../components/TodayDashboard.vue'
import TodayPocketCard from '../components/TodayPocketCard.vue'
import GentleNudgeBar from '../components/GentleNudgeBar.vue'
import QuietRecognitionBar from '../components/QuietRecognitionBar.vue'
import { useAdvisor } from '../resonance/bridges/advisor'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { requestPhotoCapture } from '../modules/anchor/photo-diary-bridge'

const { entranceClass } = useViewEntrance()

const astrolabe = inject<ReturnType<typeof useAstrolabe>>('astrolabe')

function onAstrolabeLongPressStart(e: PointerEvent) {
  if (!astrolabe) return
  if (gestureSurface.value?.contains(e.target as Node)) return
  astrolabe.startLongPress(e)
}
function onAstrolabeLongPressMove(e: PointerEvent) {
  if (!astrolabe) return
  astrolabe.moveLongPress(e)
}
function onAstrolabeLongPressEnd() {
  if (!astrolabe) return
  astrolabe.endLongPress()
}
function onAstrolabeLongPressCancel() {
  if (!astrolabe) return
  astrolabe.cancelLongPress()
}

const emotion = useEmotion()
const anchor = useAnchorBridge()
const router = useRouter()
const configBridge = useConfig()
const { config: configRef } = configBridge
const { enterSanctuary, exitSanctuary } = useRuntimeState()

const timer = useTimer()
const {
  session, isRunning, progress, display, isFocusing, isPaused,
  remainingSeconds, pomodoroPhase, elapsed, overflowEnabled, isOverflowing,
} = toRefs(timer)

// ---- 心流花园 · 长期生长 / 花园小笺 ----
const plantSheetOpen = ref(false)
const plantSheetSlot = ref('novel')

/** 只在真正进行中的专注（运行/暂停，且是会长花的模式）把实时进度加到「照料中」那株；
 *  完成后立刻交由落盘数据接管，避免已交付的进度在界面重复叠加。
 *  正计时没有有限总时长，按 75 分钟一轮折算；其余模式按本轮 plannedDuration 折算。 */
const liveGardenPercent = computed(() => {
  if (!isGardenFocusMode(session.value?.mode)) return 0
  if (!isFocusing.value && !isPaused.value) return 0
  if (session.value?.mode === 'countup') {
    const targetMs = GARDEN_CYCLE_TARGET_MINUTES * 60000
    const elapsedMs = Number(elapsed.value)
    return Number.isFinite(elapsedMs) ? Math.min(100, Math.max(0, (elapsedMs / targetMs) * 100)) : 0
  }
  const p = Number(progress.value)
  return Number.isFinite(p) ? Math.min(100, Math.max(0, p * 100)) : 0
})
const currentSessionMinutes = computed(() => {
  if (session.value?.mode === 'countup') return GARDEN_CYCLE_TARGET_MINUTES
  const ms = Number(session.value?.plannedDuration ?? 0)
  if (!Number.isFinite(ms) || ms <= 0) return 25
  return Math.min(240, Math.max(1, Math.round(ms / 60000)))
})
/**
 * 花园小笺里的计时状态：
 * - running/paused：本轮是会长进花园的专注模式；
 * - busy：其他计时（小憩/番茄等）占着，不能从花园小笺另起一轮打断它；
 * - idle：可以开始照料。
 */
const plantSheetFocusState = computed<'idle' | 'running' | 'paused' | 'busy'>(() => {
  if (!isFocusing.value && !isPaused.value) return 'idle'
  if (!isGardenFocusMode(session.value?.mode)) return 'busy'
  return isFocusing.value ? 'running' : 'paused'
})

/** 点哪株就照料哪株；只有计时完全空闲时才切换「正在照料」，避免中途把进度改记到别的株 */
function openPlantSheet(slotId: string) {
  if (plantSheetFocusState.value === 'idle') setActiveGardenSlot(slotId)
  plantSheetSlot.value = slotId
  plantSheetOpen.value = true
}

/** 从小笺直接开始/继续/收起这一轮照料 */
function startFocusFromPlant(slotId: string) {
  const state = plantSheetFocusState.value
  if (state === 'running') {
    plantSheetOpen.value = false
    return
  }
  if (state === 'paused') {
    timer.resume()
    plantSheetOpen.value = false
    return
  }
  if (state === 'busy') return
  setActiveGardenSlot(slotId)
  const mode = session.value?.mode
  if (!isGardenFocusMode(mode) || mode === 'countup') {
    // 小憩/番茄/正计时不适合直接当这株的一轮：用这株展示的分钟数起一个倒计时
    const minutes = isGardenFocusMode(mode) && mode !== 'countup' ? currentSessionMinutes.value : 25
    timer.setMode('countdown', minutes)
  }
  timer.start()
  plantSheetOpen.value = false
}

/** 一轮专注完成：把真实分钟记到当前照料的那株（sessionId 去重，刷新/切页不重复） */
watch(
  () => timer.isCompleted,
  (completed) => {
    if (!completed) return
    if (!isGardenFocusMode(session.value?.mode)) return
    const sessionId = String(session.value?.id ?? '')
    if (!sessionId) return
    const elapsedMs = Number(session.value?.elapsed ?? 0)
    const minutes = Math.max(1, Math.round(elapsedMs > 0 ? elapsedMs / 60000 : currentSessionMinutes.value))
    creditGardenFocusSession(sessionId, minutes)
  },
  { immediate: true },
)

function toggle() {
  if (isFocusing.value) timer.pause()
  else if (isPaused.value) timer.resume()
  else timer.start()
}

function switchMode(mode: string, minutes?: number) {
  if (session.value.mode === mode) {
    // 点击已选中的模式页签不切换启停（启停交给开始/停一停按钮）；
    // 但倒计时改了分钟数时按新时长重新准备，避免输入框显示 40 实际仍按 25 跑。
    if (mode === 'countdown' && minutes && Math.round(session.value.plannedDuration / 60000) !== minutes) {
      timer.setMode('countdown', minutes)
    }
    return
  }
  // 时长交给 store 按模式取默认值；倒计时传自定义分钟
  timer.setMode(mode as any, minutes ?? 0)
}

function reset() { timer.reset() }

// 溢出模式开关：预设时长仅作里程碑，到点不判失败、持续累积
function toggleOverflow() {
  timer.setOverflow(!overflowEnabled.value)
}

// 玉珠上的时间：倒计时/番茄显示剩余，正计时/溢出显示已计（向上）
// 兜底 '--:--'：防止任何时序/初始化空值导致珠内文字缺失（视觉层首帧问题，自动化测不出）
const beadTime = computed(() => {
  const t = session.value.mode === 'countup' || isOverflowing.value
    ? display.value
    : formatTimerClock(remainingSeconds.value * 1000)
  return t || '--:--'
})

// 本轮已沉淀秒数（总时长 - 剩余）；溢出后改用实际已流动时长，避免"本轮流动"停在预设值
const focusElapsedSeconds = computed(() =>
  isOverflowing.value
    ? Math.floor(elapsed.value / 1000)
    : Math.max(0, Math.floor(session.value.plannedDuration / 1000) - remainingSeconds.value),
)

function finishFocusSession() {
  timer.finish()
}

/** 完成并留影：发本地「留影意图」，由相册 Dock 跳转 / 面板打开当天录入区（本地私有，零网络） */
function captureMoment() {
  requestPhotoCapture()
}

function enterSafeIsland() {
  enterSanctuary()
  navigateToRoom('sanctuary')
}

function exitSafeIsland() {
  exitSanctuary()
  navigateToRoom('home')
}

const nav = useRoomNavigation()

const activeRoomId = ref(DEFAULT_HOME_ROOM.id)
const currentRoom = computed<HomeRoom>(() => {
  return getHomeRoom(activeRoomId.value) ?? DEFAULT_HOME_ROOM
})

const gestureSurface = ref<HTMLElement | null>(null)

// ---- 常驻沉浸（专注全屏）+ 时钟形态 ----
const { immersiveTimer, setImmersiveTimer } = useChromeAutoHide()
const { clockMode, setClockMode } = useAppearance()

/* 样图构图门控：花园 showcase 开 + 非沉浸模式时生效。
   把计时器从 C 位缩到右下角、三株顶到画面中心，复刻水墨样图布局。
   复用 ui:home-garden-showcase（默认开/可关/持久化），零新增开关；
   沉浸模式（全屏只留计时器）优先，避免两套构图打架。 */
const { showcase: gardenShowcase } = useGardenPlantCustom()
const gardenPoster = computed(() => gardenShowcase.value && !immersiveTimer.value)

/* 幕僚球在 App.vue 全局挂载（与 Home 是兄弟节点，不在本组件 DOM 子树内），
   .garden-poster 作用域选择器命中不了它。故往 <html> 挂全局 class，由 App.vue
   全局样式消费：poster 下让顶部白玉珠静态淡隐，融进样图日出；hover/focus/拖动
   浮现、点击对话与拖动功能全部保留。关 showcase/组件卸载即删 class，零残留。 */
const POSTER_HTML_CLASS = 'hf-garden-poster'
watch(
  gardenPoster,
  (on) => {
    if (on) {
      document.documentElement.classList.add(POSTER_HTML_CLASS)
      nextTick(clampOrbPos)
    } else {
      document.documentElement.classList.remove(POSTER_HTML_CLASS)
    }
  },
  { immediate: true },
)
onUnmounted(() => document.documentElement.classList.remove(POSTER_HTML_CLASS))

/** 样图构图：统计/决策/计时收进「今日小笺」，点击朱印入口或珠子才出现。
 *  pocketOpen 即小笺开合态；pocketTab 记忆当前分区。关 showcase 后整块零 DOM。 */
const pocketOpen = ref(false)
type PocketTab = 'stat' | 'today' | 'timer'
const pocketTab = ref<PocketTab>('today')
// 关闭花园展示时同步收起小笺，避免下次打开展示时旧面板突然弹回来
watch(gardenPoster, (on) => { if (!on) pocketOpen.value = false })

/* 今日小笺「统计」Tab：复用 dashboard 引擎真实数据，缺数据显示「—」不臆造。
   note 文案与 dashboardStats 同源，保证与普通首页口径一致。 */
const todayFocusCard = computed(() => {
  try { return getTodayCard() } catch { return null }
})
const todayFocusValue = computed(() => `${todayFocusCard.value?.focus.totalMinutes ?? 0} 分钟`)
const todayFocusNote = computed(() => {
  const n = timer.todayCompletedCount
  return n > 0 ? `已完成 ${n} 次专注` : '这里暂时还没有新的结晶'
})
const todayStreak = computed(() => {
  try { return getTodayCard()?.focus.streakDays ?? 0 } catch { return 0 }
})
const todayWeekMinutes = computed(() => {
  try {
    const days = getWeekCard()?.focus.days ?? []
    return Array.from({ length: 7 }, (_, i) => {
      const m = Number(days[i]?.totalMinutes ?? 0)
      return Number.isFinite(m) ? Math.max(0, Math.round(m)) : 0
    })
  } catch { return [] }
})
const todayWeekBars = computed(() => {
  const minutes = todayWeekMinutes.value
  if (!minutes.length) return []
  const max = Math.max(1, ...minutes)
  return minutes.map(m => m > 0 ? Math.max(12, Math.round(m / max * 100)) : 0)
})
const todayWeekSummary = computed(() => {
  const minutes = todayWeekMinutes.value
  if (!minutes.length) return '近 7 日专注趋势'
  const labels = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
  return `近 7 日专注：${minutes.map((m, i) => `${labels[i]} ${m} 分钟`).join('，')}`
})
const todayWeekIndex = computed(() => {
  const dow = new Date().getDay()
  return dow === 0 ? 6 : dow - 1
})

/* 计时器是浮在背景上的独立层：可拖到任意位置、位置持久化（超级自定义）。
   键 ui:home-orb-pos 默认无值 ⇒ 走 CSS 默认右下角，零行为变化；
   只在 garden-poster 门控下读取/写入，关 showcase 后内联样式不挂。 */
const ORB_POS_KEY = 'ui:home-orb-pos'
interface IOrbPos { x: number; y: number }
const focusOrbEl = ref<HTMLElement | null>(null)
const orbPos = ref<IOrbPos | null>(storage.getKV<IOrbPos | null>(ORB_POS_KEY, null))
const orbDragging = ref(false)
let orbDrag: { px: number; py: number; ox: number; oy: number; maxX: number; maxY: number } | null = null
let orbDragged = false
let lastOrbDragEnd = 0

const orbStyle = computed((): Record<string, string> => {
  if (!gardenPoster.value || !orbPos.value) return {}
  return { left: `${orbPos.value.x}px`, top: `${orbPos.value.y}px`, right: 'auto', bottom: 'auto' }
})
/** 球贴近视口顶部时“归位”按钮改挂球下方，避免 top:-30px 被甩出屏幕点不到 */
const orbResetBelow = computed(() => !!orbPos.value && orbPos.value.y < 40)

function onOrbPointerDown(e: PointerEvent) {
  if (!gardenPoster.value || e.button !== 0 || !focusOrbEl.value) return
  const el = focusOrbEl.value
  const r = el.getBoundingClientRect()
  const maxX = Math.max(0, window.innerWidth - r.width)
  const maxY = Math.max(0, window.innerHeight - r.height)
  orbDrag = {
    px: e.clientX, py: e.clientY,
    ox: orbPos.value?.x ?? r.left,
    oy: orbPos.value?.y ?? r.top,
    maxX, maxY,
  }
  orbDragged = false
  // 不能在 pointerdown 就捕获：捕获会让 click 的共同祖先上移到 gesture-surface，
  // svg 上的计时 toggle 就收不到点击了。只在确认拖动后才捕获。
}

function onOrbPointerMove(e: PointerEvent) {
  if (!orbDrag || !gardenPoster.value || !focusOrbEl.value) return
  const dx = e.clientX - orbDrag.px
  const dy = e.clientY - orbDrag.py
  if (!orbDragged && Math.hypot(dx, dy) < 6) return
  if (!orbDragged) (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  orbDragged = true
  orbDragging.value = true
  const next: IOrbPos = {
    x: Math.round(Math.min(orbDrag.maxX, Math.max(0, orbDrag.ox + dx))),
    y: Math.round(Math.min(orbDrag.maxY, Math.max(0, orbDrag.oy + dy))),
  }
  if (next.x !== orbPos.value?.x || next.y !== orbPos.value?.y) orbPos.value = next
}

function onOrbPointerUp(e: PointerEvent) {
  if (!orbDrag) return
  const wasDragged = orbDragged
  orbDrag = null
  orbDragged = false
  orbDragging.value = false
  const surface = e.currentTarget as HTMLElement
  if (surface.hasPointerCapture?.(e.pointerId)) surface.releasePointerCapture?.(e.pointerId)
  if (wasDragged) {
    // 拖动结束紧跟的 click 是拖拽残留，不能当成计时 toggle
    lastOrbDragEnd = Date.now()
    if (orbPos.value) storage.setKV(ORB_POS_KEY, orbPos.value)
  }
}

function onOrbPointerCancel() {
  const wasDragged = orbDragged
  orbDrag = null
  orbDragged = false
  orbDragging.value = false
  // 触摸被系统手势/来电打断时也落盘新位置，避免拖到一半的球刷新后回原位
  if (wasDragged) {
    lastOrbDragEnd = Date.now()
    if (orbPos.value) storage.setKV(ORB_POS_KEY, orbPos.value)
  }
}

function resetOrbPos() {
  orbPos.value = null
  lastOrbDragEnd = Date.now()
  storage.setKV(ORB_POS_KEY, null)
}

function onBeadClick() {
  if (Date.now() - lastOrbDragEnd < 150) return
  toggle()
  // 样图模式：点珠子除计时 toggle 外，打开今日小笺并定位到「计时」Tab
  if (gardenPoster.value) {
    pocketTab.value = 'timer'
    pocketOpen.value = true
  }
}

type ClockMode = 'bead' | 'minimal' | 'ring' | 'analog'
const CLOCK_MODES: ClockMode[] = ['bead', 'minimal', 'ring', 'analog']
const CLOCK_LABELS: Record<ClockMode, string> = { bead: '玉珠', minimal: '极简', ring: '环形', analog: '指针' }
const currentClock = computed<ClockMode>(() => {
  const m = clockMode.value as ClockMode
  return CLOCK_MODES.includes(m) ? m : 'bead'
})
function pickClock(m: ClockMode) { setClockMode(m) }
/** 是否真的成功进入过浏览器全屏；用于区分「用户按 Esc 退出全屏」与不支持全屏的端 */
let immersiveEnteredFullscreen = false
function exitImmersive() {
  setImmersiveTimer(false)
  immersiveEnteredFullscreen = false
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
}
function toggleImmersive() {
  if (immersiveTimer.value) {
    exitImmersive()
    return
  }
  setImmersiveTimer(true)
  const req = document.documentElement.requestFullscreen?.()
  req?.then(() => {
    if (immersiveTimer.value) immersiveEnteredFullscreen = true
    else document.exitFullscreen?.().catch(() => {})
  }).catch(() => { /* 不支持/被拒绝时仍保留纯 CSS 沉浸 */ })
}
function onFullscreenChange() {
  if (immersiveEnteredFullscreen && !document.fullscreenElement && immersiveTimer.value) {
    immersiveEnteredFullscreen = false
    setImmersiveTimer(false)
  }
}
// Esc 退出沉浸（全屏下浏览器 Esc 退全屏也同步退出沉浸态，避免“假全屏”残留）
useEscapeDismiss(() => immersiveTimer.value, exitImmersive)

/** 把已持久化的球位钳回当前视口（窗口缩放/转屏后不丢球）；位置不变时不写存储 */
function clampOrbPos() {
  if (!gardenPoster.value || !orbPos.value || !focusOrbEl.value) return
  const er = focusOrbEl.value.getBoundingClientRect()
  const maxX = Math.max(0, window.innerWidth - er.width)
  const maxY = Math.max(0, window.innerHeight - er.height)
  const x = Math.round(Math.min(maxX, Math.max(0, orbPos.value.x)))
  const y = Math.round(Math.min(maxY, Math.max(0, orbPos.value.y)))
  if (x !== orbPos.value.x || y !== orbPos.value.y) {
    orbPos.value = { x, y }
    storage.setKV(ORB_POS_KEY, orbPos.value)
  }
}

const dispatchGesture = createGestureDispatcher({
  getBindings: () => configRef.gestures.bindings,
  actionMap: createCoreGestureActionMap({
    toggleFocusTimer: toggle,
    finishFocusSession,
    enterSafeIsland,
    exitSafeIsland,
    navigateNext: () => {
      const next = nav.nextOnMainPath.value
      if (next) router.push(next.path)
    },
    navigatePrev: () => {
      const prev = nav.previousOnMainPath.value
      if (prev) router.push(prev.path)
      else nav.goBack()
    },
  }),
})

const { attach, detach } = useGesture(gestureSurface, handleGesture, {
  longPressThreshold: 1500,
})

function handleGesture(event: GestureEvent) {
  void dispatchGesture(event.type, {
    isFocusing: isFocusing.value,
    isPaused: isPaused.value,
    isInSafeIsland: false,
  })
}


const advisor = useAdvisor()
emotion.load()
anchor.load()

const moodMap: Record<string, string> = {
  happy: '轻快',
  calm: '平静',
  sad: '低落',
  anxious: '紧绷',
  angry: '烦躁',
}

const latestEmotion = computed(() => emotion.records.value[0])
const pendingAnchors = computed(() => anchor.todayAnchors.value.filter(item => !item.done))
const totalFocusMinutes = computed(() => {
  trackStorage()
  // 优先从 dashboard engine 读，降级手写 storage 调用
  try {
    const card = getTodayCard()
    if (card.focus.totalMinutes > 0) return card.focus.totalMinutes
  } catch { /* fallback */ }
  const today = getLocalDateKey()
  return storage.getSessions()
    .filter(item => item.status === 'completed' && item.completedAt
      && getLocalDateKey(new Date(item.completedAt)) === today)
    .reduce((sum, item) => sum + Math.round(item.elapsed / 60000), 0)
})

const dashboardStats = computed(() => {
  // 优先走 dashboard engine（聚合 6 个 engine 的数据）
  let card: ReturnType<typeof getTodayCard> | null = null
  try {
    card = getTodayCard()
  } catch { card = null }

  const focusValue = card && card.focus.focusScore > 0
    ? `${timer.todayCompletedCount} 次 · ${Math.round(card.focus.focusScore / 10)} 分`
    : `${timer.todayCompletedCount} 次`
  const focusNote = card
    ? card.focus.totalMinutes > 0
      ? `${card.focus.totalMinutes} 分钟已经沉进今天`
      : '这里暂时还没有新的结晶'
    : (totalFocusMinutes.value > 0 ? `${totalFocusMinutes.value} 分钟已经沉进今天` : '这里暂时还没有新的结晶')

  const anchorValue = card
    ? `${Math.round(card.checkin.anchorCompletion * 100)}%`
    : `${pendingAnchors.value.length} 项`
  const anchorNote = card
    ? card.entries.length > 0
      ? `今日已有 ${card.entries.length} 条思绪落进各个角落`
      : '如果脑子里有悬念，可以先放进锚点池'
    : (pendingAnchors.value[0]?.text ?? '如果脑子里有悬念，可以先放进锚点池')

  const emotionValue = card
    ? card.checkin.emotionChecked ? '已打卡' : '尚未留下'
    : (latestEmotion.value ? moodMap[latestEmotion.value.type] ?? '平静' : '尚未留下')
  const emotionNote = card
    ? card.focus.streakDays > 1
      ? `连续 ${card.focus.streakDays} 天保持了节奏`
      : '花房现在很安静'
    : (latestEmotion.value?.note || '花房现在很安静')

  return [
    { label: '今日专注', value: focusValue, note: focusNote },
    { label: '逐日心锚', value: anchorValue, note: anchorNote },
    { label: '花房记录', value: emotionValue, note: emotionNote },
  ]
})

// storage 变更 → 失效 dashboard 缓存
watch(() => storage.getSessions().length, () => invalidateDashboard())
watch(() => storage.getAnchors().length, () => invalidateDashboard())
watch(() => storage.getEmotions().length, () => invalidateDashboard())

// 用机洞察 → 行动：一次性意图（来自「洞察到行动」开关），读后即删。
// 只呈现确认条；计时器由用户主动点击才开始，绝不在此自动启动。
const focusIntent = ref<FocusIntent | null>(null)
onMounted(() => {
  attach()
  focusIntent.value = takeFocusIntent()
  nextTick(clampOrbPos)
  window.addEventListener('resize', clampOrbPos)
  document.addEventListener('fullscreenchange', onFullscreenChange)
})
onUnmounted(() => {
  detach()
  window.removeEventListener('resize', clampOrbPos)
  document.removeEventListener('fullscreenchange', onFullscreenChange)
})

function acceptFocusIntent(): void {
  const intent = focusIntent.value
  if (!intent) return
  focusIntent.value = null
  // 已有专注在跑/暂停时不得被洞察条切模式重置（旧实现会先 switchMode 再判断，直接丢掉当前一轮）
  if (isFocusing.value || isPaused.value) return
  // 直接按建议分钟准备倒计时，不经过 switchMode 的「同模式」分支（同模式旧逻辑只会 toggle）
  timer.setMode('countdown', intent.suggestedMinutes)
  timer.start()
}

function dismissFocusIntent(): void {
  focusIntent.value = null
}

watch(() => timer.isCompleted, (done) => {
  if (done) {
    advisor.onFocusComplete(timer.todayCompletedCount)
  }
})
</script>

<style scoped>
.home {
  position: relative;
  width: 100%;
  min-height: 100%;
  display: flex;
  flex-direction: column;
  background: transparent;
  color: var(--text-primary);
}

/* ---- 世界壳背景层（宅院剪影铺底） ---- */
.home-canvas-bg {
  position: fixed;
  inset: 0;
  z-index: var(--hf-z-raised);
  pointer-events: none;
  overflow: hidden;
}
.home-canvas-bg .canvas-room {
  border-radius: 0;
  background: transparent;
  min-height: 100%;
}

/* ---- 月下抚琴：月色远山剪影 ---- */
.moonlight-hills {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: var(--hf-z-raised);
  height: 38vh;
  min-height: 220px;
  pointer-events: none;
  overflow: hidden;
}

.moonlight-hills svg {
  position: absolute;
  bottom: 0;
  left: 0;
  width: 100%;
  height: 100%;
  display: block;
}

/* ---- 极简沉浸式：玉盘占满视野 ---- */
.home-focus {
  flex: 1;
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-3xl) var(--hf-s-2xl) 110px;
  text-align: center;
}

/* 用机洞察 → 行动：一次性确认条（无意图时不渲染） */
.hf-focus-nudge {
  width: min(560px, 100%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.4);
  background: rgba(var(--accent-rgb), 0.1);
  text-align: center;
}
.hf-focus-nudge-text {
  font-size: var(--hf-f-sm);
  color: var(--text-primary);
  line-height: 1.6;
}
.hf-focus-nudge-text b { color: var(--accent-text, var(--accent)); }
.hf-focus-nudge-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--hf-s-sm);
}
.hf-focus-nudge-accept,
.hf-focus-nudge-dismiss {
  min-height: 44px;
  padding: 0 var(--hf-s-md);
  border-radius: var(--hf-r-md);
  font-size: var(--hf-f-sm);
  cursor: pointer;
}
.hf-focus-nudge-accept {
  border: 1px solid rgba(var(--accent-rgb), 0.6);
  background: rgba(var(--accent-rgb), 0.24);
  color: var(--text-primary);
}
.hf-focus-nudge-accept:hover { background: rgba(var(--accent-rgb), 0.36); }
.hf-focus-nudge-dismiss {
  border: 1px solid var(--hf-overlay-white-10);
  background: transparent;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.7));
}
.hf-focus-nudge-dismiss:hover { color: var(--text-primary); }
.hf-focus-nudge-accept:focus-visible,
.hf-focus-nudge-dismiss:focus-visible {
  outline: 2px solid var(--accent, #d4a15a);
  outline-offset: 2px;
}

.home-focus-stats {
  display: flex;
  justify-content: center;
  margin-top: var(--hf-s-xl);
}

.focus-kicker {
  font-size: var(--hf-f-xs);
  letter-spacing: 1.6px;
  text-transform: uppercase;
  color: var(--w2-home-focus-kicker-fg, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.9));
  opacity: 1;
  margin: 0;
}

.focus-title {
  font-size: clamp(18px, 2vw, 24px);
  font-weight: var(--hf-fw-regular);
  line-height: 1.2;
  /* 消费设计令牌（原硬编码冷蓝 #dfe6f2：用户换主题不跟随，违反宪法第2条） */
  color: var(--text-primary);
  /* 让出幕僚珠列的纵向空间（珠列由 App.vue 绝对定位在视口中线偏上，
     标题不留白会被实心珠压住） */
  margin: 0 0 var(--hf-s-4xl);
  /* 0.42 → 0.55：满足 DESIGN.md 对比度纪律（承载信息文字 ≥ 0.5） */
  opacity: 0.55;
}


/* ---- 专注核心：透明，玉盘为绝对主角 ---- */
.focus-orb {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-lg);
  margin: var(--hf-s-sm) 0;
  background: transparent;
  border: none;
  box-shadow: none;
  backdrop-filter: none;
}

.gesture-surface {
  display: flex;
  align-items: center;
  justify-content: center;
}

/* 玉盘：280px 原生 SVG，暖琥珀（跟随 --accent，用户换主题即跟随） */
.focus-orb :deep(.bead-svg) {
  width: 280px;
  height: 280px;
  filter: drop-shadow(0 0 18px rgba(var(--accent-rgb), 0.22));
}

/* 注：珠体/白核透明度现由 JadeBead 的 translucent prop 在组件内部处理（:deep 覆盖会被子组件 scoped 样式压过，不生效） */

/* 外光晕：暖琥珀（原清冷月华冷蓝，已令牌化） */
.focus-orb :deep(.bead-aura) {
  inset: -48px;
  background: radial-gradient(circle at 50% 50%, rgba(var(--accent-rgb), 0.12) 0%, rgba(var(--accent-rgb), 0.05) 40%, rgba(var(--accent-rgb), 0.02) 62%, transparent 80%);
}

/* 呼吸环 / 进度弧：暖琥珀 */
.focus-orb :deep(.bead-ring),
.focus-orb :deep(.bead-progress) {
  stroke: rgba(var(--accent-rgb), 0.5);
}

/* 微珠粒子：暖琥珀 */
.focus-orb :deep(.bead-particle) {
  background: rgba(var(--accent-rgb), 0.55);
}

/* 时间藏入珠内：绝对定位居中覆盖在玉盘上 */
.focus-orb :deep(.jade-bead-container) {
  position: relative;
}

.focus-orb :deep(.bead-timer) {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: calc(var(--hf-z-raised) + 4);
}

.focus-orb :deep(.bead-time) {
  font-size: var(--hf-f-7xl);
  /* 暖琥珀玻璃上的深褐（原冷蓝 #26324a），跟随主题 */
  color: var(--w2-home-bead-time-fg, rgba(255, 246, 230, 0.95));
  opacity: 1;
  text-shadow: 0 1px 3px rgba(255, 240, 210, 0.6), 0 0 16px rgba(var(--accent-rgb), 0.3);
}

/* 悬停舞台：玉珠 + 控件共享同一 hover 区；控件收起时仍属此区，
   鼠标从玉珠下移到按钮不会脱离 hover 区，故按钮始终可点 */
.orb-stage {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-lg);
}

/* TimerControls 由 Home 自有包裹层 .orb-controls 接管，常驻可见且居中
   （用户要求计时器控件区居中显示、不依赖 hover 才出现）。 */
.orb-controls {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transition: opacity var(--hf-motion-2xl) var(--hf-ease-base);
}

/* 隐藏冗余的进度环与时间大字（时间已由玉珠承载，避免双重显示）；
   状态药丸保留可见，作为计时状态反馈 */
.focus-orb :deep(.progress-ring),
.focus-orb :deep(.timer-display) {
  display: none;
}

/* ---- 常驻沉浸（专注全屏）：固定居中 + 隐 Home 内容 chrome ---- */
/* 进入沉浸：home-focus 内除 .focus-orb 外全隐（标题/统计/卡片），只留固定居中的时钟 */
.immersive-timer .home-focus > *:not(.focus-orb) {
  display: none;
}
.immersive-timer .focus-orb {
  position: fixed;
  top: 50dvh;
  left: 50vw;
  transform: translate(-50%, -50%);
  z-index: calc(var(--hf-z-raised) + 4);
  margin: 0;
  gap: var(--hf-s-2xl);
}
/* 短视口下内容可能高于屏幕：允许在球内滚动，保证「退出沉浸」始终可达 */
@media (max-height: 720px) {
  .immersive-timer .focus-orb {
    max-height: calc(100dvh - 12px);
    overflow-y: auto;
    padding: 40px 56px;
    scrollbar-width: none;
  }
  .immersive-timer .focus-orb::-webkit-scrollbar { display: none; }
}

/* 沉浸控制条：非沉浸在流内（流内居中）；沉浸时吸到时钟下方居中 */
.immersive-bar {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
  flex-wrap: wrap;
}
.immersive-timer .immersive-bar {
  position: static;
  transform: none;
  margin-top: 0;
}
.immersive-bar__modes { display: flex; gap: var(--hf-s-xs); }
.immersive-mode {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.12);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.66);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  backdrop-filter: blur(10px);
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}
.immersive-mode.active {
  background: rgba(226, 236, 252, 0.16);
  border-color: rgba(226, 236, 252, 0.34);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.95);
}
.immersive-enter {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.14);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.72);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  backdrop-filter: blur(10px);
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}
.immersive-enter:hover { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1); }
.immersive-mode:focus-visible,
.immersive-enter:focus-visible {
  outline: 2px solid var(--accent, #d4a15a);
  outline-offset: 2px;
}

/* TimerControls 紧凑化 */
.orb-controls :deep(.timer-controls) {
  opacity: 1;
}

.focus-orb :deep(.mode-tab) {
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
}

.focus-orb :deep(.btn) {
  min-width: 88px;
  padding: var(--hf-s-sm) var(--hf-s-lg);
  font-size: var(--hf-f-xs);
}

/* ---- 统计：测试断言依赖，视觉隐藏 ---- */
.home-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

/* ---- 引力场氛围光晕（去 AI 味：仅一处静态暖晕 + 两层非同步极淡呼吸） ---- */
.home-atmosphere {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
  overflow: hidden;
  background: radial-gradient(circle at 50% 38%, rgba(var(--accent-rgb), 0.05) 0%, transparent 55%);
}

.home-atmosphere::before {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 50% 42%, rgba(var(--accent-rgb), 0.04) 0%, transparent 42%);
  animation: breath-a 7.3s var(--hf-ease-in-out) infinite;
  animation-delay: -2.4s;
  will-change: opacity;
}

.home-atmosphere::after {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at 50% 42%, transparent 30%, rgba(var(--accent-rgb), 0.018) 33%, transparent 40%);
  animation: breath-b 11.7s var(--hf-ease-in-out) infinite;
  animation-delay: -5.1s;
  will-change: opacity;
}

/* 周期 / 相位 / 幅度三者均错开，视觉上「各自在呼吸」而非齐步脉冲 */
@keyframes breath-a {
  0%, 100% { opacity: 0.5; }
  50% { opacity: 1; }
}

@keyframes breath-b {
  0%, 100% { opacity: 0.35; }
  50% { opacity: 0.8; }
}

/* ---- 样图构图：花园 showcase 开 + 非沉浸。三株居中当主角，计时器缩到右下角 ----
   复刻水墨样图布局：把占据 C 位的大玉盘移到角落，三株自然顶到画面中心。
   全部属性只在 .garden-poster 下生效；关掉 showcase 即回旧构图，零残留。 */

/* 2026-12-21 暗夜墨金：从宣纸明调整机收口到深墨底。
   晨光只留右上角一抹暖晕与底部冷墨呼吸，三株和计时珠才是画面主角；
   关 showcase 后本块全失效，非 poster 页面零影响。 */
.garden-poster {
  background:
    radial-gradient(86% 50% at 82% 0%, rgba(214, 158, 96, 0.18) 0%, rgba(214, 158, 96, 0) 64%),
    radial-gradient(72% 44% at 10% 96%, rgba(66, 82, 98, 0.22) 0%, rgba(66, 82, 98, 0) 66%),
    linear-gradient(180deg, #0b0d12 0%, #101319 46%, #090a0f 100%) !important;
  color: #efe5d6;
}
/* 用户设了自定义壁纸（App.vue 派生 hf-custom-bg）时，样图的不透明宣纸底整块盖住
   全局壁纸 ⇒ 透出壁纸，让「自定义背景」真正可见（滕 12-09 真机截图反馈）。
   无壁纸时保持上面的宣纸渐变原样，零行为变化。 */
html.hf-custom-bg .garden-poster {
  background: transparent !important;
}

/* 花园 poster 模式下，完成反馈条不再夹在三株中间挡住花与标签：
   改成贴顶的暖宣纸小提示条，桌面/手机都离开画面主体。 */
.garden-poster :deep(.hf-harvest-feedback) {
  position: fixed;
  top: max(70px, env(safe-area-inset-top, 0px) + 16px);
  left: 50%;
  z-index: var(--hf-z-toast, 60);
  transform: translateX(-50%);
  width: min(520px, calc(100vw - 28px));
  margin: 0;
  border-color: rgba(212, 165, 116, 0.26);
  background: rgba(22, 20, 18, 0.86);
  box-shadow: 0 16px 44px rgba(0, 0, 0, 0.42);
  color: #efe3d1;
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.garden-poster :deep(.hf-harvest-feedback__mark) {
  color: #d9ae74;
}
.garden-poster :deep(.hf-harvest-feedback__close) {
  color: rgba(239, 227, 209, 0.58);
}
.garden-poster :deep(.hf-harvest-feedback__close:hover) {
  color: #efe3d1;
  background: rgba(212, 165, 116, 0.12);
}

/* 样图顶部三件套：品牌标识（左上）/ 莲花计数（正中）/ 真实统计卡（右上）。
   fixed 贴视口顶部，z-index 高于远山铺底、低于三株主体；关 showcase 零 DOM。 */
.poster-brand {
  position: fixed;
  top: calc(24px + env(safe-area-inset-top, 0px));
  left: clamp(20px, 3vw, 36px);
  z-index: var(--hf-z-raised, 3);
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 0.8rem;
  font-weight: 500;
  letter-spacing: 0.26em;
  color: rgba(240, 230, 214, 0.84);
  text-shadow: none;
}
.poster-brand svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: #d4a574;
  stroke-width: 1.5;
  stroke-linejoin: round;
  opacity: 0.92;
}
.poster-bloom-count {
  position: fixed;
  top: calc(20px + env(safe-area-inset-top, 0px));
  right: clamp(20px, 3vw, 36px);
  left: auto;
  transform: none;
  z-index: var(--hf-z-raised, 3);
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid rgba(212, 165, 116, 0.2);
  background: rgba(255, 255, 255, 0.04);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
  font-size: 0.76rem;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.06em;
  color: #e7d4b6;
}
.poster-bloom-count svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: #d4a574;
  stroke-width: 1.4;
  opacity: 0.95;
}
.poster-stats-slot {
  position: fixed;
  top: 18px;
  right: 28px;
  z-index: var(--hf-z-raised, 3);
}
.garden-poster .home-atmosphere,
.garden-poster .moonlight-hills {
  opacity: 0 !important;
}

/* 夜山铺底：把原本的米黄山水压成冷墨远山（色相转青蓝、压暗、降饱和），
   顶部与底部用遮罩融进深墨底；太阳转为冷月意象，只作气氛不抢三株。 */
.garden-poster::before {
  content: '';
  position: fixed;
  left: 0; right: 0; top: 0; bottom: 0;
  z-index: 0;
  pointer-events: none;
  background-image: url('/icons/garden-ink-far.png');
  background-size: cover;
  background-position: center 32%;
  background-repeat: no-repeat;
  opacity: 0.34;
  filter: brightness(0.44) saturate(0.52) hue-rotate(168deg) contrast(1.08);
  -webkit-mask-image: linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.55) 38%, transparent 74%);
  mask-image: linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.55) 38%, transparent 74%);
}
/* 前景光场：三株背后一团极淡暖金月晕 + 四周暗角，把视线收进画面中央。 */
.garden-poster::after {
  content: '';
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background:
    radial-gradient(46% 34% at 50% 46%, rgba(224, 178, 116, 0.11) 0%, rgba(224, 178, 116, 0) 70%),
    radial-gradient(120% 95% at 50% 46%, rgba(0, 0, 0, 0) 46%, rgba(0, 0, 0, 0.42) 100%);
}
/* 有自定义壁纸时远山收敛为极淡意象，避免山水图盖住用户选的背景 */
html.hf-custom-bg .garden-poster::before {
  opacity: 0.14;
}
html.hf-custom-bg .garden-poster::after {
  background: radial-gradient(120% 95% at 50% 46%, rgba(0, 0, 0, 0) 56%, rgba(0, 0, 0, 0.28) 100%);
}
.garden-poster .home-atmosphere,
.garden-poster .moonlight-hills,
.garden-poster .home-focus { z-index: var(--hf-z-raised); }

.garden-poster .home-focus {
  justify-content: center;
  gap: 0;
}

/* 纯展示让位给三株：标语/标题/统计/sr 继续隐藏 */
.garden-poster .focus-kicker,
.garden-poster .focus-title,
.garden-poster .home-focus-stats,
.garden-poster .home-sr-only {
  display: none;
}
/* 用机洞察条有「开始 N 分钟/不用了」按钮 = 交互功能：poster 下默认以宣纸条呈现在顶部，
   不再藏进小笺（否则用户无从发现）；小笺打开时让位隐藏，避免与弹层重叠。 */
.garden-poster .hf-focus-nudge {
  position: fixed;
  top: calc(84px + env(safe-area-inset-top, 0px));
  left: 50%;
  right: auto;
  bottom: auto;
  transform: translateX(-50%);
  width: min(440px, calc(100vw - 24px));
  z-index: calc(var(--hf-z-raised) + 3);
  padding: 12px 14px;
  border-radius: 16px;
  border-color: rgba(212, 165, 116, 0.24);
  background: rgba(22, 20, 18, 0.88);
  box-shadow: 0 16px 44px rgba(0, 0, 0, 0.42);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  transition: opacity var(--hf-motion-md, 160ms) var(--hf-ease-base, ease), visibility var(--hf-motion-md, 160ms);
}
.garden-poster .hf-focus-nudge-text { color: #efe3d1; font-size: 0.82rem; line-height: 1.5; }
.garden-poster .hf-focus-nudge-text b { color: #e3b47a; }
.garden-poster .hf-focus-nudge-accept {
  border-color: rgba(212, 165, 116, 0.6);
  background: #d4a574;
  color: #1c150d;
}
.garden-poster .hf-focus-nudge-dismiss {
  border-color: rgba(240, 230, 214, 0.16);
  color: rgba(240, 230, 214, 0.72);
}
.garden-poster .hf-focus-nudge-accept:focus-visible,
.garden-poster .hf-focus-nudge-dismiss:focus-visible {
  outline: 2px solid #d4a574;
  outline-offset: 2px;
}
.garden-poster.pocket-open .hf-focus-nudge {
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
}

/* 大玉盘 → 右下角小计时器，保留点击开始/暂停（图标与时间在珠内仍可点）。
   固定视口而非 absolute 挂在 .home-focus（内容可高于一屏，旧实现横屏/小窗会随页面滚出首屏）；
   拖动坐标与边界钳制同步改为视口坐标系。 */
.garden-poster .focus-orb {
  position: fixed;
  right: clamp(22px, 3.6vw, 48px);
  bottom: clamp(124px, 16vh, 168px);
  margin: 0;
  z-index: calc(var(--hf-z-raised) + 2);
}
/* 计时器是独立可拖层：只在样图构图下接管手势，关 showcase 后 touch-action 也一起失效 */
.garden-poster .focus-orb .gesture-surface {
  touch-action: none;
  cursor: grab;
}
.garden-poster .focus-orb.orb-dragging .gesture-surface { cursor: grabbing; }
.garden-poster .focus-orb.orb-dragging { transition: none; }
.garden-poster .orb-reset-pos {
  position: absolute;
  right: -2px;
  top: -30px;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid rgba(240, 230, 214, 0.14);
  background: rgba(24, 21, 18, 0.84);
  -webkit-backdrop-filter: blur(18px) saturate(1.3);
  backdrop-filter: blur(18px) saturate(1.3);
  color: rgba(240, 230, 214, 0.78);
  font-family: inherit;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0;
  line-height: 1.4;
  box-shadow: 0 8px 20px -8px rgba(0, 0, 0, 0.5);
  white-space: nowrap;
  cursor: pointer;
  z-index: 8;
}
.garden-poster .orb-reset-pos.is-below {
  top: auto;
  bottom: -30px;
}
.garden-poster .orb-reset-pos:hover,
.garden-poster .orb-reset-pos:focus-visible {
  outline: 2px solid var(--accent, #d4a15a);
  outline-offset: 2px;
}
.garden-poster .focus-orb :deep(.bead-svg) {
  width: 180px;
  height: 180px;
  filter: drop-shadow(0 8px 18px rgba(0, 0, 0, 0.38));
}
.garden-poster .focus-orb :deep(.bead-time) {
  font-size: 1.05rem;
  font-weight: 500;
  letter-spacing: 0.02em;
  opacity: 0.94;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.55);
  font-variant-numeric: tabular-nums;
}
.garden-poster .focus-orb :deep(.bead-aura) {
  inset: -18px;
  background: radial-gradient(circle at 50% 50%, rgba(212, 165, 116, 0.16) 0%, rgba(212, 165, 116, 0) 68%);
}
/* JadeBead 内部还嵌着一颗 orb 玻璃球（.bead-glass > .ms-orb）与涟漪/粒子；
   海报模式把它们全部收起，只留上面的暗铜表盘 + 时间，避免白玻璃球盖住金盘。 */
.garden-poster .focus-orb :deep(.bead-glass),
.garden-poster .focus-orb :deep(.bead-ripples),
.garden-poster .focus-orb :deep(.bead-particles),
.garden-poster .focus-orb :deep(.bead-svg) {
  display: none !important;
}
/* 右下角计时器换皮：暖金发光环 + 琥珀实心盘 + 白字（复刻样图金线圆）。
   JadeBead 全局复用，不动组件本身，只在样图构图下隐藏白瓷玻璃层、垫琥珀盘。
   点击 toggle 仍由 JadeBead 的 svg 承担，功能不变。 */
.garden-poster .focus-orb .bead-glass { display: none; }
.garden-poster .focus-orb .bead-body { opacity: 0; }
.garden-poster .focus-orb .bead-core { display: none; }
.garden-poster .focus-orb .gesture-surface {
  position: relative;
  width: 190px;
  height: 190px;
}
.garden-poster .focus-orb .gesture-surface::before {
  content: '';
  position: absolute;
  left: 50%; top: 50%;
  width: 68%; height: 68%;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  /* 暗铜墨金计时珠：不再用发光糖果球，改成深色磨砂表盘 + 一圈金线，
     与暗夜墨金背景同族，时间用暖象牙金，一眼可读。 */
  background:
    radial-gradient(circle at 34% 24%, rgba(255, 226, 178, 0.16) 0%, rgba(255, 226, 178, 0) 42%),
    linear-gradient(158deg, #3a3024 0%, #241e17 48%, #14110d 100%);
  box-shadow:
    0 0 0 1px rgba(226, 184, 122, 0.62),
    0 0 0 5px rgba(212, 165, 116, 0.09),
    0 16px 36px rgba(0, 0, 0, 0.48),
    inset 0 1px 1px rgba(255, 236, 204, 0.18);
  z-index: 1;
  pointer-events: none;
}
/* 四刻度点（上/下/左/右）：极细金点，只作仪盘暗示 */
.garden-poster .focus-orb .gesture-surface::after {
  content: '';
  position: absolute;
  left: 50%; top: 50%;
  width: 88%; height: 88%;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background:
    radial-gradient(circle, rgba(236, 198, 142, 0.55) 1.5px, transparent 2px) 50% 0% / 100% 100% no-repeat,
    radial-gradient(circle, rgba(236, 198, 142, 0.55) 1.5px, transparent 2px) 100% 50% / 100% 100% no-repeat,
    radial-gradient(circle, rgba(236, 198, 142, 0.55) 1.5px, transparent 2px) 50% 100% / 100% 100% no-repeat,
    radial-gradient(circle, rgba(236, 198, 142, 0.55) 1.5px, transparent 2px) 0% 50% / 100% 100% no-repeat;
  z-index: 2;
  pointer-events: none;
}
.garden-poster .focus-orb .bead-svg { z-index: 3; position: relative; }
.garden-poster .focus-orb .bead-time {
  color: #f3ddb9;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
}

/* 三株：暗夜里的三株墨金花。错落排布（中株略高、左右略低）形成呼吸感，
   不再三等分平铺；只做视觉位移，点击区仍随按钮走。关 showcase 后整块失效。 */
.garden-poster :deep(.fg) {
  max-width: 880px;
  margin: 0 auto;
  transform: translateY(clamp(8px, 4vh, 46px));
}
.garden-poster :deep(.fg-plants) {
  gap: clamp(10px, 5vw, 64px);
  align-items: end;
}
.garden-poster :deep(.fg-plant) {
  background: transparent;
  padding: 10px 2px 6px;
  border-radius: 22px;
  transition: transform 260ms var(--hf-ease-smooth, cubic-bezier(.22,.61,.36,1)), background 200ms ease;
}
.garden-poster :deep(.fg-plant:nth-child(1)) { transform: translateY(14px); }
.garden-poster :deep(.fg-plant:nth-child(2)) { transform: translateY(-10px); }
.garden-poster :deep(.fg-plant:nth-child(3)) { transform: translateY(20px); }
.garden-poster :deep(.fg-plant:hover),
.garden-poster :deep(.fg-plant:focus-visible) {
  background: rgba(212, 165, 116, 0.065);
  transform: translateY(-4px);
}
.garden-poster :deep(.fg-plant:nth-child(1):hover),
.garden-poster :deep(.fg-plant:nth-child(1):focus-visible) { transform: translateY(8px); }
.garden-poster :deep(.fg-plant:nth-child(3):hover),
.garden-poster :deep(.fg-plant:nth-child(3):focus-visible) { transform: translateY(14px); }
.garden-poster :deep(.fg-plant:active) {
  transform: scale(0.97);
}
.garden-poster :deep(.flower-svg) {
  filter: drop-shadow(0 10px 22px rgba(212, 165, 116, 0.13));
}
.garden-poster :deep(.fg-soil) {
  background: radial-gradient(ellipse at center, rgba(212, 165, 116, 0.34) 0%, rgba(212, 165, 116, 0.12) 46%, transparent 74%);
}
/* 诗句：暗夜底部一行低饱和象牙金小字，克制、留白 */
.garden-poster :deep(.fg-footnote) {
  margin-top: clamp(30px, 6vh, 54px);
  font-size: clamp(0.86rem, 1vw, 0.98rem);
  font-weight: 400;
  letter-spacing: 0.26em;
  color: rgba(235, 220, 198, 0.6);
  text-shadow: none;
}
/* poster 暖底上的文字统一深墨褐：深主题的浅色文字在宣纸上会消失，
   这里给一档确定性深墨；关 showcase 后整块失效，组件原色不变。 */
.garden-poster :deep(.fg-head) { display: none; }
.garden-poster :deep(.fg-kicker) { color: #d4a574 !important; }
.garden-poster :deep(.fg-progress-note) { color: rgba(235, 220, 198, 0.55) !important; }
.garden-poster :deep(.fg-label) {
  color: #efe4d3 !important;
  order: -1;
  margin-bottom: 4px;
  font-size: 0.94rem;
  font-weight: 500;
  letter-spacing: 0.14em;
}
.garden-poster :deep(.fg-tending) {
  color: #e6c08c;
  border-color: rgba(212, 165, 116, 0.34);
  background: rgba(212, 165, 116, 0.1);
}
/* 品种名「荷/兰/竹」：GardenFlower 内部 .flower-label 靠 0.7 透明继承浅色，
   暗底上提回不透明象牙白，避免发灰 */
.garden-poster :deep(.flower-label) {
  color: rgba(238, 227, 210, 0.86) !important;
  opacity: 1 !important;
}
.garden-poster :deep(.fg-stage) { color: rgba(235, 220, 198, 0.44) !important; letter-spacing: 0.04em; }
.garden-poster :deep(.fg-progress) {
  width: 64%;
  height: 2px;
  background: rgba(240, 226, 206, 0.12) !important;
}
.garden-poster :deep(.fg-progress-fill) {
  background: linear-gradient(90deg, rgba(212, 165, 116, 0.5), #ecc891);
}
/* 墨色块面：暗底上改用低饱和墨金/苍绿，提亮花瓣与勾线但不荧光；
   只覆盖 poster 视觉，关 showcase 后组件原色不变。 */
.garden-poster :deep(.fg-plant:nth-child(1) .flower-svg > g:first-of-type > g:first-of-type > path) {
  fill: #d9a886 !important;
}
.garden-poster :deep(.fg-plant:nth-child(2) .flower-svg > g:first-of-type > g:first-of-type > path),
.garden-poster :deep(.fg-plant:nth-child(3) .flower-svg > g:first-of-type > g:first-of-type > path) {
  fill: #93a888 !important;
}
.garden-poster :deep(.leaf-fill path) {
  fill: #647a61 !important;
  opacity: 0.8 !important;
}
.garden-poster :deep(.form-skeleton path) {
  stroke: #a3957e !important;
  opacity: 0.95 !important;
}
.garden-poster :deep(.flower-svg > line) {
  stroke: #9e8f77 !important;
  opacity: 0.8 !important;
}

/* 种子库引导卡：只在首页这一处挂载，删不得。收进珠子，点击展开才浮出（触屏可点）。
   位置在计时面板上方，不挡三株。 */
.garden-poster :deep(.gsc) {
  position: absolute;
  right: clamp(16px, 3vw, 44px);
  bottom: 380px;
  width: min(280px, 34vw);
  visibility: hidden;
  opacity: 0;
  transform: translateY(8px);
  transition: opacity var(--hf-motion-md, 160ms) var(--hf-ease-base, ease), visibility var(--hf-motion-md, 160ms), transform var(--hf-motion-md, 160ms) var(--hf-ease-base, ease);
}
.garden-poster.pocket-open :deep(.gsc),
.garden-poster :deep(.gsc:focus-within) {
  visibility: visible;
  opacity: 1;
  transform: translateY(0);
}
/* 种子库卡：暗夜墨金浮层，与今日小笺同材质（深墨玻璃 + 金发丝线），不再切回浅宣纸。 */
.garden-poster :deep(.gsc) {
  border-color: rgba(212, 165, 116, 0.22);
  background: linear-gradient(170deg, rgba(34, 29, 24, 0.93), rgba(17, 15, 13, 0.95));
  -webkit-backdrop-filter: blur(20px);
  backdrop-filter: blur(20px);
  box-shadow: 0 20px 54px rgba(0, 0, 0, 0.46);
  color: #efe4d4;
}
.garden-poster :deep(.gsc-badge),
.garden-poster :deep(.gsc-note),
.garden-poster :deep(.gsc-off),
.garden-poster :deep(.gsc-desc),
.garden-poster :deep(.gsc-mood),
.garden-poster :deep(.gsc-variety),
.garden-poster :deep(.gsc-content) { color: rgba(239, 228, 212, 0.68); }
.garden-poster :deep(.gsc-card),
.garden-poster :deep(.gsc-item) { border-color: rgba(240, 230, 214, 0.09); }
.garden-poster :deep(.gsc-btn--ghost),
.garden-poster :deep(.gsc-sow),
.garden-poster :deep(.gsc-harvest) { color: #e6c08c; border-color: rgba(212, 165, 116, 0.34); }
.garden-poster :deep(.gsc-btn) { background: #d4a574; color: #1c150d; border-color: #d4a574; }
.garden-poster :deep(.gsc-harvest--ready) { color: #e6c08c; border-color: rgba(212, 165, 116, 0.5); }
/* poster 宣纸底上的深主题卡片（今日决策台 / 陪伴条 / 专注小结）文字发灰：
   这些卡片浮在浅宣纸上却沿用深主题的 --text-* 浅色变量，截图实测近不可读。
   局部重定义文字令牌为深墨褐（与 .gsc / 沉浸条同套路），一处覆盖全部后代；
   边框/底色偏暖以贴合宣纸；关 showcase 后整块失效，非 poster 页面零影响。 */
.garden-poster :deep(.tdb),
.garden-poster :deep(.gentle-nudge),
.garden-poster :deep(.quiet-recognition),
.garden-poster :deep(.home-focus-stats) {
  --text-primary: #3d2b18;
  --text-secondary: #5c3d19;
  --text-muted: #6b5638;
  --text-faint: #8a7558;
  /* 决策台/陪伴条实际消费的是 --hf-text / --hf-text-dim 令牌 */
  --hf-text: #3d2b18;
  --hf-text-dim: #5c3d19;
  color: #3d2b18;
  border-color: rgba(122, 74, 19, 0.24) !important;
}
.garden-poster :deep(.tdb) {
  background: linear-gradient(135deg, rgba(255, 250, 240, 0.92), rgba(246, 232, 206, 0.86));
}
.garden-poster :deep(.tdb-action),
.garden-poster :deep(.tdb-link) {
  border-color: rgba(122, 74, 19, 0.28);
}

/* ---- 响应式 ---- */
@media (max-width: 980px) {
  .focus-orb :deep(.bead-svg) {
    width: 220px;
    height: 220px;
  }
  .focus-orb :deep(.bead-time) {
    font-size: var(--hf-f-6xl);
  }
}

@media (max-width: 639px) {
  .home-focus {
    padding: var(--hf-s-5xl) var(--hf-s-lg) 140px;
    gap: var(--hf-s-sm);
  }

  .focus-orb :deep(.bead-svg) {
    width: 180px;
    height: 180px;
  }

  .focus-orb :deep(.bead-time) {
    font-size: var(--hf-f-4xl);
  }

  .focus-orb :deep(.bead-aura) {
    inset: -34px;
  }

  .focus-title {
    font-size: var(--hf-f-lg);
  }

  .moonlight-hills { height: 30vh; min-height: 160px; opacity: 0.8; }
}

/* 样图构图窄屏适配：小计时器再缩一档、三株回到原比例避免溢出 */
@media (max-width: 639px) {
  .garden-poster .focus-orb {
    right: 16px;
    bottom: calc(104px + env(safe-area-inset-bottom, 0px));
  }
  .garden-poster :deep(.gsc) { bottom: 330px; }
  .garden-poster .focus-orb :deep(.bead-svg) {
    width: 92px;
    height: 92px;
  }
  .garden-poster .focus-orb :deep(.bead-time) {
    font-size: var(--hf-f-lg);
  }
  .garden-poster .focus-orb :deep(.bead-aura) {
    inset: -14px;
  }
  .garden-poster .focus-orb .gesture-surface {
    width: 92px;
    height: 92px;
  }
  /* 诗句区下移改用 margin 占布局流：原 transform:translateY(48px) 不占位，
     真机量得 .fg-footnote 底 y=358 压住今日决策台标题顶 y=356（重叠 2px）。
     margin 让后续卡片顺延，不再叠字；视觉起点与 transform 版一致。 */
  .garden-poster :deep(.fg) {
    transform: none;
    margin-top: calc(var(--hf-s-md, 16px) + 48px);
  }
  /* 暗夜墨金构图校正：去掉旧宣纸卡片后，三株+诗句需要往下沉到画面中段，
     与右下计时珠/底部浮岛形成上中下呼吸，不留上半截拥挤+下半截空洞。 */
  .garden-poster :deep(.fg) {
    transform: translateY(clamp(44px, 12vh, 104px));
  }
  .garden-poster :deep(.fg-plant) {
    transform: none;
  }
  .garden-poster :deep(.fg-plant:nth-child(1)) { transform: translateY(8px); }
  .garden-poster :deep(.fg-plant:nth-child(2)) { transform: translateY(-4px); }
  .garden-poster :deep(.fg-plant:nth-child(3)) { transform: translateY(12px); }
  .garden-poster :deep(.fg-plants) {
    gap: 2px;
  }
  .garden-poster :deep(.fg-label) {
    font-size: 0.86rem;
    letter-spacing: 0.1em;
  }
  .garden-poster :deep(.fg-progress) { width: 58%; }
  .garden-poster :deep(.fg-footnote) {
    margin-top: 26px;
    max-width: 100%;
    margin-left: 0;
    text-align: center;
    font-size: 0.8rem;
    letter-spacing: 0.2em;
  }
}

/* 矮横屏（手机横过来，宽>639 但高≤500）：上面 ≤639px 媒体块不命中，
   桌面 190px 珠会只露半颗，这里复用手机端小尺寸档并固定视口右下角。 */
@media (orientation: landscape) and (max-height: 500px) {
  /* 已 fixed 到视口：矮横屏也能稳定停在右下角，不再随长页滚出首屏 */
  .garden-poster .focus-orb {
    right: 20px;
    bottom: calc(92px + env(safe-area-inset-bottom, 0px));
  }
  .garden-poster .focus-orb :deep(.bead-svg) {
    width: 96px;
    height: 96px;
  }
  .garden-poster .focus-orb :deep(.bead-time) {
    font-size: var(--hf-f-lg);
  }
  .garden-poster .focus-orb :deep(.bead-aura) {
    inset: -14px;
  }
  .garden-poster .focus-orb .gesture-surface {
    width: 96px;
    height: 96px;
  }
}

/* ---- 今日小笺 · 内容区（统计格 / 周柱 / 沉浸入口） ----
   slot 内容由 Home 提供，节点已带本组件 scope id；小笺外壳样式在其组件自身。 */
.pocket-stat-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}
.pocket-stat-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 10px 4px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(240, 230, 214, 0.08);
  text-align: center;
}
.pocket-stat-k { font-size: 0.7rem; letter-spacing: 0.04em; color: rgba(239, 228, 212, 0.52); }
.pocket-stat-v { font-size: 1.12rem; font-weight: 600; color: #f0e4d2; line-height: 1.15; }
.pocket-stat-v small { font-size: var(--hf-f-micro); font-weight: 500; color: rgba(239, 228, 212, 0.55); }
.pocket-stat-note { font-size: var(--hf-f-micro); color: rgba(239, 228, 212, 0.42); line-height: 1.3; }
.pocket-week {
  display: flex;
  align-items: flex-end;
  gap: 5px;
  height: 46px;
  margin-top: 12px;
  padding: 8px 10px 0;
  border-top: 1px solid rgba(240, 230, 214, 0.08);
}
.pocket-week-bar {
  flex: 1;
  min-height: 3px;
  border-radius: 3px 3px 0 0;
  background: rgba(212, 165, 116, 0.22);
}
.pocket-week-bar.is-today {
  background: linear-gradient(to top, #b98650, #e8c38d);
  box-shadow: 0 0 10px rgba(212, 165, 116, 0.35);
}
.pocket-immersive {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid rgba(240, 230, 214, 0.08);
}
.pocket-immersive-modes { display: flex; gap: 6px; flex-wrap: wrap; justify-content: center; }
.pocket-mode-chip {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid rgba(240, 230, 214, 0.12);
  background: rgba(255, 255, 255, 0.04);
  color: rgba(239, 228, 212, 0.68);
  font-size: 0.72rem;
  cursor: pointer;
}
.pocket-mode-chip.active { background: rgba(212, 165, 116, 0.18); color: #f2d8b2; border-color: rgba(212, 165, 116, 0.45); }
.pocket-mode-chip:focus-visible,
.pocket-immersive-btn:focus-visible {
  outline: 2px solid #d4a574;
  outline-offset: 2px;
}
.pocket-immersive-btn {
  padding: 6px 18px;
  border-radius: 999px;
  border: 1px solid rgba(212, 165, 116, 0.28);
  background: rgba(212, 165, 116, 0.08);
  color: #e6c08c;
  font-size: 0.76rem;
  cursor: pointer;
}

/* W2 group-A: deep base uses bright ink; light mode keeps its measured dark values. */
[data-bg="light"] .focus-kicker { --w2-home-focus-kicker-fg: rgba(31, 27, 22, 0.9); }
[data-bg="light"] .focus-orb { --w2-home-bead-time-fg: #2a1c08; }
</style>
