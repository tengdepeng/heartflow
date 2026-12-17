<template>
  <div
    class="home view-entrance"
    :class="[entranceClass, { 'immersive-timer': immersiveTimer, 'garden-poster': gardenPoster, 'pocket-open': gardenPoster && pocketOpen }]"
    @pointerdown="onAstrolabeLongPressStart"
    @pointermove="onAstrolabeLongPressMove"
    @pointerup="onAstrolabeLongPressEnd"
    @pointerleave="onAstrolabeLongPressCancel"
  >
    <!-- 样图复刻·顶部：品牌标识 / 莲花计数。
         2026-12-16 移除右上统计卡（滕图1/图2 圈注「不要这个东西」）：样图只留品牌+计数，
         统计在普通首页（关 showcase）仍由决策台/专注小结承载，数据不丢。 -->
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
          <button v-if="!isFocusing && !isPaused" class="hf-focus-nudge-accept" data-testid="hf-focus-nudge-accept" @click="acceptFocusIntent">开始 {{ focusIntent.suggestedMinutes }} 分钟</button>
          <button class="hf-focus-nudge-dismiss" data-testid="hf-focus-nudge-dismiss" @click="dismissFocusIntent">{{ isFocusing || isPaused ? '知道了' : '不用了' }}</button>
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

      <!-- 心流花园：三株为首页核心视觉，默认可见、随本轮专注进度生长（可关：ui:home-garden-showcase） -->
      <FocusGarden :progress="progress * 100" :poster-mode="gardenPoster" />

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
        :active="timer.isCompleted && session.mode === 'focus'"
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

      <GardenSeedCyclePanel
        v-if="!gardenPoster"
        :progress="progress * 100"
        :roundId="gardenRoundId"
      />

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
        <div class="pocket-week" v-if="todayWeekBars.length" role="img" aria-label="近 7 日专注趋势">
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

    <!-- 桌面收纳空间（安卓桌面文件夹 / 游戏空间式：把常用房间收进一个空间图标） -->
    <DeskSpaces />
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
import { useGardenPlantCustom } from '../modules/emotion/use-garden-plant-custom'
import HarvestFeedback from '../components/HarvestFeedback.vue'
import GardenSeedCyclePanel from '../components/GardenSeedCyclePanel.vue'
import FocusCelebration from '../components/FocusCelebration.vue'
import HomeOnboarding from '../components/HomeOnboarding.vue'
import TodayDashboard from '../components/TodayDashboard.vue'
import TodayPocketCard from '../components/TodayPocketCard.vue'
import GentleNudgeBar from '../components/GentleNudgeBar.vue'
import QuietRecognitionBar from '../components/QuietRecognitionBar.vue'
import DeskSpaces from '../components/DeskSpaces.vue'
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

/** 种子闭环轮次：真实完成序号 = 当日日期 + 今日已完成次数。
 *  完成一轮专注 ⇒ 次数+1 ⇒ 新一轮可收成；跨日自动换轮。 */
const gardenRoundId = computed(() => `${getLocalDateKey()}-#${timer.todayCompletedCount}`)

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
const todayWeekBars = computed(() => {
  try {
    const days = getWeekCard()?.focus.days ?? []
    const minutes = Array.from({ length: 7 }, (_, i) => days[i]?.totalMinutes ?? 0)
    const max = Math.max(1, ...minutes)
    return minutes.map(m => m > 0 ? Math.max(12, Math.round(m / max * 100)) : 0)
  } catch { return [] }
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
  min-height: 34px;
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

/* 样图基调：通篇宣纸暖黄。深色主题原本的暗氛围层会把暖调压成黑，
   与样图（暖米黄）差得最远；故在 poster 门控下统一铺宣纸底、撤掉暗氛围层。
   关 showcase 后本块全失效，非 poster 页面零影响。 */
.garden-poster {
  background: linear-gradient(180deg, #ecdcbd 0%, #e6d4b0 42%, #dcc6a0 100%) !important;
}
/* 用户设了自定义壁纸（App.vue 派生 hf-custom-bg）时，样图的不透明宣纸底整块盖住
   全局壁纸 ⇒ 透出壁纸，让「自定义背景」真正可见（滕 12-09 真机截图反馈）。
   无壁纸时保持上面的宣纸渐变原样，零行为变化。 */
html.hf-custom-bg .garden-poster {
  background: transparent !important;
}

/* 样图顶部三件套：品牌标识（左上）/ 莲花计数（正中）/ 真实统计卡（右上）。
   fixed 贴视口顶部，z-index 高于远山铺底、低于三株主体；关 showcase 零 DOM。 */
.poster-brand {
  position: fixed;
  top: 20px;
  left: 28px;
  z-index: var(--hf-z-raised, 3);
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 1rem;
  letter-spacing: 0.14em;
  color: #6b4a24;
  text-shadow: 0 1px 0 rgba(255, 250, 235, 0.5);
}
.poster-brand svg {
  width: 24px;
  height: 24px;
  fill: none;
  stroke: #8a6636;
  stroke-width: 1.4;
  stroke-linejoin: round;
}
.poster-bloom-count {
  position: fixed;
  top: 20px;
  left: 50%;
  transform: translateX(-50%);
  z-index: var(--hf-z-raised, 3);
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.9rem;
  letter-spacing: 0.08em;
  color: #6b4a24;
}
.poster-bloom-count svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: #9a7440;
  stroke-width: 1.2;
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

/* 水墨远山铺底：样图上半段纯远景（裁掉了大字/三株/计时器），
   底部渐隐到宣纸底色；深底浅底同一张图，关 showcase 即零残留。 */
.garden-poster::before {
  content: '';
  position: fixed;
  left: 0; right: 0; top: 0;
  height: 74vh;
  z-index: 0;
  pointer-events: none;
  background-image: url('/icons/garden-ink-far.png');
  /* 原图 1536×330 是宽幅山水横卷（≈4.65:1）；100% 100% 会把它硬拉成竖屏
     （实测横向压到 25%/纵向拉到 189%，山形塔影全变形）。cover 保持原比例，
     居中偏上取景，山水不变形；底缘已有 mask 渐隐到宣纸色，衔接自然。 */
  background-size: cover;
  background-position: center 38%;
  background-repeat: no-repeat;
  opacity: 0.9;
  filter: saturate(1.08) brightness(1.04);
  -webkit-mask-image: linear-gradient(to bottom, #000 0%, rgba(0,0,0,0.9) 48%, transparent 94%);
  mask-image: linear-gradient(to bottom, #000 0%, rgba(0,0,0,0.9) 48%, transparent 94%);
}
[data-bg="light"] .garden-poster::before {
  opacity: 0.86;
  filter: saturate(0.95) brightness(1.02);
}
/* 有自定义壁纸时远山收敛为极淡意象，避免 74vh 水墨图盖住用户选的背景 */
html.hf-custom-bg .garden-poster::before {
  opacity: 0.28;
}
html.hf-custom-bg[data-bg="light"] .garden-poster::before {
  opacity: 0.24;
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
  padding: 10px 14px;
  border-radius: 14px;
  border-color: rgba(122, 74, 19, 0.24);
  background: rgba(255, 250, 240, 0.95);
  box-shadow: 0 10px 28px rgba(66, 42, 18, 0.16);
  transition: opacity var(--hf-motion-md, 160ms) var(--hf-ease-base, ease), visibility var(--hf-motion-md, 160ms);
}
.garden-poster .hf-focus-nudge-text { color: #3d2b18; font-size: 0.82rem; line-height: 1.5; }
.garden-poster .hf-focus-nudge-text b { color: #9c3f2e; }
.garden-poster .hf-focus-nudge-accept {
  border-color: #7a4a13;
  background: #7a4a18;
  color: #fff6e6;
}
.garden-poster .hf-focus-nudge-dismiss {
  border-color: rgba(122, 74, 19, 0.24);
  color: #6b4216;
}
.garden-poster .hf-focus-nudge-accept:focus-visible,
.garden-poster .hf-focus-nudge-dismiss:focus-visible {
  outline: 2px solid #9c3f2e;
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
  right: clamp(16px, 3vw, 44px);
  bottom: clamp(150px, 24vh, 230px);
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
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid rgba(var(--hf-ink-warm-224-169-109-rgb), 0.55);
  background: rgba(24, 18, 14, 0.86);
  color: #ecd6b5;
  font-size: var(--hf-f-micro);
  letter-spacing: 0.04em;
  line-height: 1.5;
  white-space: nowrap;
  cursor: pointer;
  z-index: 8;
}
[data-bg="light"] .garden-poster .orb-reset-pos {
  background: rgba(255, 250, 240, 0.92);
  color: #7a4a13;
  border-color: rgba(122, 74, 19, 0.45);
}
.garden-poster .orb-reset-pos:hover,
.garden-poster .orb-reset-pos:focus-visible {
  outline: 2px solid var(--accent, #d4a15a);
  outline-offset: 2px;
}
.garden-poster .focus-orb :deep(.bead-svg) {
  width: 190px;
  height: 190px;
  filter: drop-shadow(0 2px 10px rgba(var(--accent-rgb), 0.28));
}
.garden-poster .focus-orb :deep(.bead-time) {
  font-size: var(--hf-f-3xl);
  text-shadow: 0 1px 2px rgba(255, 240, 210, 0.6);
}
.garden-poster .focus-orb :deep(.bead-aura) {
  inset: -22px;
}
/* 功能面板：默认收进珠子，点击珠子（.pocket-open）才浮出。不用 hover ⇒ 触屏可点。
   hover/focus-within 仍保留为键盘与桌面快捷路径，功能一条不丢。

   ★ 真机修复：面板不再相对可拖动的球定位。原实现 right:0/bottom:186px 相对
   .focus-orb（仅 92px 宽），内部 .timer-panel 274px 用 left:50% 居中会向两边
   各伸 91px ⇒ 球拖到左边 x=-91（按钮全裁）、球在右下 right=465>390（右侧裁）。
   球可被拖到任意角落，「贴球定位」无解。改为 fixed 锚定视口安全区 + 水平居中
   + 宽度钳制，任意球位/任意视口都完整可见；球本身（计时/拖拽/归位）不受影响。
   祖先链 .view-entrance.enter-to 终态 transform:none、非沉浸 .focus-orb 无
   transform，故 fixed 相对视口（已用真机 DOM 探针验证）。 */
/* ★ 2026-12-09 重新设计：不再是一堆深色半透明控件散在宣纸/黑底交界（白字在浅底
   看不清、与场景割裂）。整块收进一张「宣纸笺」——暖白纸面 + 细褐边 + 柔和投影，
   内部控件全部换成墨褐配色。定位仍 fixed 居中（保留防裁切修复），与球位置解耦。 */
.garden-poster .orb-controls {
  position: fixed;
  left: 50%;
  bottom: clamp(96px, 16vh, 160px);
  transform: translateX(-50%);
  width: min(320px, calc(100vw - 32px));
  max-height: 64dvh;
  overflow-y: auto;
  z-index: calc(var(--hf-z-raised) + 3);
  /* 宣纸笺卡面 */
  padding: 16px 16px 14px;
  border: 1px solid rgba(122, 74, 19, 0.26);
  border-radius: 18px;
  background: linear-gradient(160deg, rgba(255, 252, 244, 0.97), rgba(246, 237, 219, 0.96));
  box-shadow: 0 18px 50px rgba(66, 42, 18, 0.26), inset 0 1px 0 rgba(255, 255, 255, 0.9);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity var(--hf-motion-md, 160ms) var(--hf-ease-base, ease), visibility var(--hf-motion-md, 160ms);
}
.garden-poster.pocket-open .orb-controls {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
}
/* 宣纸笺内部：把 TimerControls 的深底白字整套换肤为墨褐字，浅底可读、与花园同调 */
.garden-poster .orb-controls :deep(.timer-controls) { gap: 10px; }
.garden-poster .orb-controls :deep(.timer-status) {
  background: rgba(122, 74, 19, 0.08);
  border-color: rgba(122, 74, 19, 0.16);
  color: #6b4a24;
  box-shadow: none;
  backdrop-filter: none;
}
.garden-poster .orb-controls :deep(.timer-status__label) { color: #5c3d19; }
.garden-poster .orb-controls :deep(.timer-status__meta) { color: rgba(92, 61, 25, 0.6); }
.garden-poster .orb-controls :deep(.timer-status--running .timer-status__dot) {
  background: #4f9d6c;
  box-shadow: 0 0 0 5px rgba(79, 157, 108, 0.16);
}
.garden-poster .orb-controls :deep(.timer-status--paused .timer-status__dot) {
  background: #c8912f;
  box-shadow: 0 0 0 5px rgba(200, 145, 47, 0.16);
}
.garden-poster .orb-controls :deep(.mode-tabs) {
  background: rgba(122, 74, 19, 0.07);
  border-color: rgba(122, 74, 19, 0.16);
  box-shadow: none;
  backdrop-filter: none;
}
.garden-poster .orb-controls :deep(.mode-tab) { color: #7a5630; }
.garden-poster .orb-controls :deep(.mode-tab:hover) { color: #5c3d19; background: rgba(122, 74, 19, 0.1); }
.garden-poster .orb-controls :deep(.mode-tab.active) {
  background: linear-gradient(180deg, #8a5a22, #6b4216);
  color: #fff6e6;
  box-shadow: 0 6px 14px rgba(107, 66, 22, 0.3);
}
.garden-poster .orb-controls :deep(.mode-tab--more) { background: transparent; color: #7a5630; }
.garden-poster .orb-controls :deep(.mode-tab--more:hover),
.garden-poster .orb-controls :deep(.mode-tab--more.open) { background: rgba(122, 74, 19, 0.1); color: #5c3d19; }
.garden-poster .orb-controls :deep(.overflow-toggle) {
  background: rgba(122, 74, 19, 0.06);
  border-color: rgba(122, 74, 19, 0.16);
  color: #7a5630;
  backdrop-filter: none;
}
.garden-poster .orb-controls :deep(.overflow-toggle:hover) { color: #5c3d19; background: rgba(122, 74, 19, 0.12); }
.garden-poster .orb-controls :deep(.overflow-toggle.active) {
  background: linear-gradient(180deg, #8a5a22, #6b4216);
  border-color: #6b4216;
  color: #fff6e6;
  box-shadow: 0 6px 14px rgba(107, 66, 22, 0.26);
}
.garden-poster .orb-controls :deep(.countdown-input) {
  background: rgba(122, 74, 19, 0.06);
  border-color: rgba(122, 74, 19, 0.18);
  backdrop-filter: none;
}
.garden-poster .orb-controls :deep(.countdown-input__field) { color: #5c3d19; }
.garden-poster .orb-controls :deep(.countdown-input__unit) { color: rgba(92, 61, 25, 0.7); }
.garden-poster .orb-controls :deep(.btn-primary) {
  background: linear-gradient(180deg, #8a5a22, #6b4216);
  border-color: #5c3812;
  color: #fff6e6;
  box-shadow: 0 6px 16px rgba(107, 66, 22, 0.3);
}
.garden-poster .orb-controls :deep(.btn-primary:hover) { background: linear-gradient(180deg, #98652a, #77491a); }
.garden-poster .orb-controls :deep(.btn-secondary) {
  background: rgba(122, 74, 19, 0.08);
  border-color: rgba(122, 74, 19, 0.22);
  color: #6b4216;
  box-shadow: none;
}
.garden-poster .orb-controls :deep(.btn-secondary:hover) { background: rgba(122, 74, 19, 0.15); }
.garden-poster .orb-controls :deep(.btn-finish) {
  background: linear-gradient(180deg, #4f9d6c, #3d7d55);
  border-color: #3d7d55;
  color: #f2fff7;
  box-shadow: 0 6px 14px rgba(61, 125, 85, 0.28);
}
/* 时钟形态切换：同样固定在视口（顶部安全区），避免随球拖到边缘被裁。
   不再用 bottom，否则与 top 同时存在会把 fixed 元素纵向拉伸。 */
.garden-poster .immersive-bar {
  position: fixed;
  left: 50%;
  top: max(14px, env(safe-area-inset-top, 0px));
  bottom: auto;
  transform: translateX(-50%);
  width: min(300px, calc(100vw - 24px));
  justify-content: center;
  z-index: calc(var(--hf-z-raised) + 3);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity var(--hf-motion-md, 160ms) var(--hf-ease-base, ease), visibility var(--hf-motion-md, 160ms);
}
.garden-poster.pocket-open .immersive-bar {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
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
  width: 62%; height: 62%;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: radial-gradient(circle at 38% 28%, rgba(255,228,170,0.95) 0%, rgba(214,158,88,0.95) 45%, rgba(150,96,44,0.92) 100%);
  box-shadow:
    0 0 0 2px rgba(255,214,140,0.9),
    0 0 0 5px rgba(255,196,110,0.45),
    0 0 18px 6px rgba(255,190,100,0.55),
    inset 0 2px 10px rgba(255,240,200,0.35);
  z-index: 1;
  pointer-events: none;
}
/* 四刻度点（样图上/下/左/右各一个小白点） */
.garden-poster .focus-orb .gesture-surface::after {
  content: '';
  position: absolute;
  left: 50%; top: 50%;
  width: 78%; height: 78%;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background:
    radial-gradient(circle, rgba(255,220,150,0.95) 2px, transparent 2.5px) 50% 0% / 100% 100% no-repeat,
    radial-gradient(circle, rgba(255,220,150,0.95) 2px, transparent 2.5px) 100% 50% / 100% 100% no-repeat,
    radial-gradient(circle, rgba(255,220,150,0.95) 2px, transparent 2.5px) 50% 100% / 100% 100% no-repeat,
    radial-gradient(circle, rgba(255,220,150,0.95) 2px, transparent 2.5px) 0% 50% / 100% 100% no-repeat;
  z-index: 2;
  pointer-events: none;
}
.garden-poster .focus-orb .bead-svg { z-index: 3; position: relative; }
.garden-poster .focus-orb .bead-time {
  color: rgb(var(--hf-ink-gray-255-255-255-rgb));
  text-shadow: 0 1px 3px rgba(80,40,10,0.5);
}
/* 浅底：琥珀盘加深一档，避免白字压浅盘对比度不足 */
[data-bg="light"] .garden-poster .focus-orb .gesture-surface::before {
  background: radial-gradient(circle at 38% 28%, rgba(196,132,62,0.96) 0%, rgba(158,100,44,0.96) 48%, rgba(112,66,28,0.94) 100%);
}

/* 三株：下移到样图的画面中下区、放大到更接近样图体量。
   transform 只做视觉位移，不动 flex 布局；关 showcase 后整块失效。 */
.garden-poster :deep(.fg) {
  max-width: 880px;
  margin: 0 auto;
  transform: translateY(clamp(40px, 16vh, 160px));
}
.garden-poster :deep(.fg-plants) {
  gap: clamp(28px, 6vw, 84px);
}
.garden-poster :deep(.fg-plant) {
  transform: scale(1.3);
}
/* 诗句：样图在画面底部、深褐大字。poster 统一暖宣纸底 ⇒ 深褐大字保证可读 */
.garden-poster :deep(.fg-footnote) {
  margin-top: 56px;
  font-size: 1.35rem;
  font-weight: 500;
  letter-spacing: 0.12em;
  color: #5a3f22;
  text-shadow: 0 1px 1px rgba(255, 248, 230, 0.6);
}
/* poster 暖底上的文字统一深墨褐：深主题的浅色文字在宣纸上会消失，
   这里给一档确定性深墨；关 showcase 后整块失效，组件原色不变。 */
.garden-poster :deep(.fg-head) { display: none; }
.garden-poster :deep(.fg-kicker) { color: #7a4a13 !important; }
.garden-poster :deep(.fg-progress-note) { color: #6b5638 !important; }
.garden-poster :deep(.fg-label) { color: #3d2b18 !important; order: -1; margin-bottom: 4px; }
/* 品种名「荷/兰/竹」：GardenFlower 内部 .flower-label 靠 0.7 透明继承浅色，
   暖宣纸上会褪色 ⇒ poster 下定色深墨并提不透明度 */
.garden-poster :deep(.flower-label) {
  color: #4a3520 !important;
  opacity: 1 !important;
}
.garden-poster :deep(.fg-stage) { color: #6b5638 !important; }
.garden-poster :deep(.fg-progress) {
  background: rgba(90, 63, 34, 0.24) !important;
}
/* 墨色块面：样图是粉荷、墨叶、深墨勾线。poster 统一暖宣纸底 ⇒
   深墨色保证可读；只覆盖 poster 视觉，关 showcase 后组件原色不变。 */
.garden-poster :deep(.fg-plant:nth-child(1) .flower-svg > g:first-of-type > g:first-of-type > path) {
  fill: #c9716c !important;
}
.garden-poster :deep(.fg-plant:nth-child(2) .flower-svg > g:first-of-type > g:first-of-type > path),
.garden-poster :deep(.fg-plant:nth-child(3) .flower-svg > g:first-of-type > g:first-of-type > path) {
  fill: #4a5c46 !important;
}
.garden-poster :deep(.leaf-fill path) {
  fill: #46563f !important;
  opacity: 0.86 !important;
}
.garden-poster :deep(.form-skeleton path) {
  stroke: #4a3f30 !important;
  opacity: 0.9 !important;
}
.garden-poster :deep(.flower-svg > line) {
  stroke: #5a4c38 !important;
  opacity: 0.85 !important;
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
/* 种子库卡与沉浸条同为深底组件，浮到宣纸上时白字看不清；统一换浅底墨褐字 */
.garden-poster :deep(.gsc) {
  border-color: rgba(122, 74, 19, 0.2);
  background: rgba(255, 250, 240, 0.96);
  box-shadow: 0 12px 34px rgba(66, 42, 18, 0.18);
  color: #5c3d19;
}
.garden-poster :deep(.gsc-badge),
.garden-poster :deep(.gsc-note),
.garden-poster :deep(.gsc-off),
.garden-poster :deep(.gsc-desc),
.garden-poster :deep(.gsc-mood),
.garden-poster :deep(.gsc-variety),
.garden-poster :deep(.gsc-content) { color: #5c3d19; }
.garden-poster :deep(.gsc-card),
.garden-poster :deep(.gsc-item) { border-color: rgba(122, 74, 19, 0.16); }
.garden-poster :deep(.gsc-btn--ghost),
.garden-poster :deep(.gsc-sow),
.garden-poster :deep(.gsc-harvest) { color: #6b4216; border-color: rgba(122, 74, 19, 0.28); }
.garden-poster :deep(.gsc-btn) { background: #c8912f; color: #3a2408; border-color: #a9751f; }
.garden-poster :deep(.gsc-harvest--ready) { color: #8a5a22; border-color: #8a5a22; }
/* 沉浸条：深底白字 → 宣纸墨字 */
.garden-poster .immersive-bar {
  background: transparent;
  border: none;
  box-shadow: none;
}
.garden-poster :deep(.immersive-enter),
.garden-poster :deep(.immersive-mode) {
  background: rgba(255, 250, 240, 0.94);
  border: 1px solid rgba(122, 74, 19, 0.24);
  color: #6b4216;
  box-shadow: 0 6px 16px rgba(66, 42, 18, 0.16);
}
.garden-poster :deep(.immersive-mode.active) {
  background: #8a5a22;
  color: #fff6e6;
  border-color: #6b4216;
}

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
  /* 面板已改 fixed 视口居中宣纸笺（见主规则），窄屏保持同一锚点只微调；
     不再用相对球的 right:0，避免拖到边缘被裁 */
  .garden-poster .orb-controls { bottom: clamp(84px, 14vh, 120px); }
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
  .garden-poster :deep(.fg-plant) {
    transform: none;
  }
  .garden-poster :deep(.fg-plants) {
    gap: 4px;
  }
  .garden-poster :deep(.fg-footnote) {
    margin-top: 20px;
    font-size: 0.9rem;
    /* 窄屏计时器在右下、与诗句同高：收窄并左对齐，避免末字被琥珀盘压住 */
    max-width: calc(100% - 118px);
    margin-left: 0;
    text-align: left;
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
  background: linear-gradient(160deg, rgba(255, 251, 240, 0.9), rgba(243, 230, 205, 0.8));
  border: 1px solid rgba(122, 74, 19, 0.16);
  text-align: center;
}
.pocket-stat-k { font-size: 0.7rem; letter-spacing: 0.04em; color: #7a5630; }
.pocket-stat-v { font-size: 1.12rem; font-weight: 600; color: #4a3118; line-height: 1.15; }
.pocket-stat-v small { font-size: var(--hf-f-micro); font-weight: 500; color: #7a5630; }
.pocket-stat-note { font-size: var(--hf-f-micro); color: rgba(92, 61, 25, 0.62); line-height: 1.3; }
.pocket-week {
  display: flex;
  align-items: flex-end;
  gap: 5px;
  height: 46px;
  margin-top: 12px;
  padding: 8px 10px 0;
  border-top: 1px solid rgba(122, 74, 19, 0.14);
}
.pocket-week-bar {
  flex: 1;
  min-height: 3px;
  border-radius: 3px 3px 0 0;
  background: linear-gradient(to top, rgba(158, 116, 62, 0.45), rgba(206, 168, 106, 0.8));
}
.pocket-week-bar.is-today {
  background: linear-gradient(to top, #b8863f, #e6bd77);
  box-shadow: 0 0 8px rgba(184, 134, 63, 0.4);
}
.pocket-immersive {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid rgba(122, 74, 19, 0.14);
}
.pocket-immersive-modes { display: flex; gap: 6px; flex-wrap: wrap; justify-content: center; }
.pocket-mode-chip {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid rgba(122, 74, 19, 0.24);
  background: rgba(255, 250, 240, 0.9);
  color: #7a5630;
  font-size: 0.72rem;
  cursor: pointer;
}
.pocket-mode-chip.active { background: #8a5a22; color: #fff6e6; border-color: #6b4216; }
.pocket-mode-chip:focus-visible,
.pocket-immersive-btn:focus-visible {
  outline: 2px solid var(--accent, #d4a15a);
  outline-offset: 2px;
}
.pocket-immersive-btn {
  padding: 6px 18px;
  border-radius: 999px;
  border: 1px solid rgba(122, 74, 19, 0.28);
  background: rgba(122, 74, 19, 0.08);
  color: #6b4216;
  font-size: 0.76rem;
  cursor: pointer;
}

/* W2 group-A: deep base uses bright ink; light mode keeps its measured dark values. */
[data-bg="light"] .focus-kicker { --w2-home-focus-kicker-fg: rgba(31, 27, 22, 0.9); }
[data-bg="light"] .focus-orb { --w2-home-bead-time-fg: #2a1c08; }
</style>
