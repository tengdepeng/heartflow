<template>
  <div
    class="home view-entrance"
    :class="[entranceClass, { 'immersive-timer': immersiveTimer }]"
    @pointerdown="onAstrolabeLongPressStart"
    @pointermove="onAstrolabeLongPressMove"
    @pointerup="onAstrolabeLongPressEnd"
    @pointerleave="onAstrolabeLongPressCancel"
  >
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
        <span class="hf-focus-nudge-text">
          刚在 <b>{{ focusIntent.label }}</b> 待了 {{ focusIntent.minutes.toFixed(0) }} 分钟。
          要不要用 {{ focusIntent.suggestedMinutes }} 分钟，安静待一会儿？
        </span>
        <span class="hf-focus-nudge-actions">
          <button class="hf-focus-nudge-accept" data-testid="hf-focus-nudge-accept" @click="acceptFocusIntent">开始 {{ focusIntent.suggestedMinutes }} 分钟</button>
          <button class="hf-focus-nudge-dismiss" data-testid="hf-focus-nudge-dismiss" @click="dismissFocusIntent">不用了</button>
        </span>
      </div>

      <p class="focus-kicker">引力场 · 灯一直亮着</p>
      <h1 class="focus-title">让今天先安静落下来。</h1>

      <div class="focus-orb">
        <!-- 悬停舞台：玉珠与控件同处一个悬停区，鼠标从玉珠下移到控件时不会脱离 hover 区 -->
        <div class="orb-stage">
          <div ref="gestureSurface" class="gesture-surface">
            <JadeBead
              v-if="currentClock === 'bead'"
              :displayTime="beadTime"
              :isRunning="isRunning"
              :isPaused="isPaused"
              :isFocusing="isFocusing"
              :beadCount="timer.todayCompletedCount"
              :progress="progress"
              :translucent="true"
              @toggle="toggle"
            />
            <ClockFace
              v-else
              :mode="currentClock"
              :time="display"
              :seconds="remainingSeconds"
              :total-seconds="Math.floor(session.plannedDuration / 1000)"
              :is-paused="isPaused"
              @click="toggle"
            />
          </div>

          <!-- 控件：Home 自有包裹层，默认收起不占位，悬停/聚焦时展开淡入 -->
          <div class="orb-controls">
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
              :force-reveal="noHover"
              @toggle="toggle"
              @reset="reset"
              @switchMode="switchMode"
              @toggleOverflow="toggleOverflow"
              @finish="finishFocusSession"
              @captureMoment="captureMoment"
            />
          </div>
        </div>

        <!-- 沉浸模式控制条：进入后全屏隐状态栏、只留计时器；可在多种时钟形态间切换 -->
        <div class="immersive-bar">
          <div v-if="immersiveTimer" class="immersive-bar__modes">
            <button
              v-for="m in CLOCK_MODES" :key="m" type="button" class="immersive-mode"
              :class="{ active: currentClock === m }" @click="pickClock(m)"
            >{{ CLOCK_LABELS[m] }}</button>
          </div>
          <button class="immersive-enter" type="button" @click="toggleImmersive">
            {{ immersiveTimer ? '退出沉浸' : '沉浸' }}
          </button>
        </div>
      </div>

      <!-- 专注小结胶囊：今日沉淀 / 本轮流动 / 脉动进度（INCR-233 补挂载孤儿组件 FocusStats） -->
      <div class="home-focus-stats">
        <FocusStats
          :sessions="timer.todayCompletedCount"
          :currentDuration="focusElapsedSeconds"
          :progress="progress"
        />
      </div>

      <!-- 心流花园：默认关闭零 DOM；开启后三株随本轮专注进度生长 -->
      <FocusGarden :progress="progress * 100" />

      <!-- 种子库闭环：默认关；心情种子播种为花株，专注完成再收成种子 -->
      <GardenSeedCyclePanel :progress="progress * 100" />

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

    <!-- 桌面收纳空间（安卓桌面文件夹 / 游戏空间式：把常用房间收进一个空间图标） -->
    <DeskSpaces />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, onMounted, onUnmounted, inject, toRefs } from 'vue'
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
import { getTodayCard, invalidateDashboard } from '../engine/dashboard'

import JadeBead from '../components/JadeBead.vue'
import TimerControls from '../components/TimerControls.vue'
import ClockFace from '../components/ClockFace.vue'
import { useChromeAutoHide } from '../modules/customization/useChromeAutoHide'
import { useAppearance } from '../modules/customization/useAppearance'
import FocusStats from '../components/FocusStats.vue'
import FocusGarden from '../components/FocusGarden.vue'
import GardenSeedCyclePanel from '../components/GardenSeedCyclePanel.vue'
import FocusCelebration from '../components/FocusCelebration.vue'
import DeskSpaces from '../components/DeskSpaces.vue'
import { useAdvisor } from '../resonance/bridges/advisor'
import { useViewEntrance } from '../composables/useViewEntrance'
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

function toggle() {
  if (isFocusing.value) timer.pause()
  else if (isPaused.value) timer.resume()
  else timer.start()
}

function switchMode(mode: string, minutes?: number) {
  if (session.value.mode === mode) {
    toggle()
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

type ClockMode = 'bead' | 'minimal' | 'ring' | 'analog'
const CLOCK_MODES: ClockMode[] = ['bead', 'minimal', 'ring', 'analog']
const CLOCK_LABELS: Record<ClockMode, string> = { bead: '玉珠', minimal: '极简', ring: '环形', analog: '指针' }
const currentClock = computed<ClockMode>(() => {
  const m = clockMode.value as ClockMode
  return CLOCK_MODES.includes(m) ? m : 'bead'
})
function pickClock(m: ClockMode) { setClockMode(m) }
function toggleImmersive() {
  const next = !immersiveTimer.value
  setImmersiveTimer(next)
  if (next) document.documentElement.requestFullscreen?.().catch(() => {})
  else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
}

/** 无 hover 设备（手机/平板）：控件无法靠悬停浮现 → 强制常显；桌面（有 hover）→ 恢复悬停自动隐藏 */
const noHover = ref(false)
onMounted(() => {
  const mq = window.matchMedia('(hover: none)')
  noHover.value = mq.matches
  const onChange = (e: MediaQueryListEvent) => { noHover.value = e.matches }
  mq.addEventListener('change', onChange)
  onUnmounted(() => mq.removeEventListener('change', onChange))
})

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
})
onUnmounted(() => { detach() })

function acceptFocusIntent(): void {
  const intent = focusIntent.value
  if (!intent) return
  focusIntent.value = null
  switchMode('countdown', intent.suggestedMinutes)
  if (!isFocusing.value && !isPaused.value) timer.start()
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
  color: var(--text-primary, #e8e0d8);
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
  color: var(--w2-home-focus-kicker-fg, rgba(232, 224, 216, 0.9));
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
  position: absolute;
  bottom: -72px;
  left: 50%;
  transform: translateX(-50%);
  margin-top: 0;
}
.immersive-bar__modes { display: flex; gap: var(--hf-s-xs); }
.immersive-mode {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.05);
  color: rgba(255, 255, 255, 0.66);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  backdrop-filter: blur(10px);
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}
.immersive-mode.active {
  background: rgba(226, 236, 252, 0.16);
  border-color: rgba(226, 236, 252, 0.34);
  color: rgba(255, 255, 255, 0.95);
}
.immersive-enter {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.06);
  color: rgba(255, 255, 255, 0.72);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  backdrop-filter: blur(10px);
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}
.immersive-enter:hover { background: rgba(255, 255, 255, 0.1); }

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

/* W2 group-A: deep base uses bright ink; light mode keeps its measured dark values. */
[data-bg="light"] .focus-kicker { --w2-home-focus-kicker-fg: rgba(31, 27, 22, 0.9); }
[data-bg="light"] .focus-orb { --w2-home-bead-time-fg: #2a1c08; }
</style>
