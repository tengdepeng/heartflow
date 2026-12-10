<template>
  <div class="ms-root" v-if="!isSanctuary">
    <!-- 隐藏态：仅留恢复药丸 -->
    <Transition name="ms-pill">
      <button v-if="hidden" class="ms-restore-pill" type="button" @click="restoreBead" aria-label="显示幕僚">
        <svg class="ms-pill-icon" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="3" class="ms-pill-dot" />
        </svg>
        <span>幕僚</span>
      </button>
    </Transition>

    <div
      v-show="!hidden"
      class="mirror-self-wrapper"
      :class="{ 'mirror-self--embedded': embedded, 'mirror-self--hall': !!hallAnchor, 'mirror-self--home-centered': homeCentered, 'is-dragging': isDragging, 'is-active': meteorOpen || showDialogue || tapLineShow }"
      :style="wrapperStyle"
    >
      <!-- 常驻操作钮（ℹ/✕）已并入流星径向菜单 -->

      <!-- 载体光点 -->
      <button
        ref="orbBtn"
        class="mirror-self"
        type="button"
        :class="[{ 'mirror-self--active': showDialogue }, tapReaction]"
        :aria-label="TAP_FEEDBACK_ARIA"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerCancel"
        @click="onBeadClick"
      >
        <!-- 默认载体改为林晓满小人立绘（复刻桌面独立窗形象），不再是玻璃球；
             拖拽/点击/流星/气泡全在外层 button，立绘只作视觉，pointer-events:none 让手势穿透。
             用户在幕僚设置导入了自定义载体图，或显式选了几何形态时，仍回落到 OrbShell 尊重自定义。 -->
        <img
          v-if="personaMode"
          class="ms-persona"
          :class="tapReaction"
          src="/companion/linxiaoman.png"
          alt="幕僚"
          draggable="false"
          aria-hidden="true"
        />
        <OrbShell
          v-else
          :form="form"
          :orb-style="orbStyle"
          :orb-state="orbState"
          :active="!!advisor.currentBubble || showDialogue"
          :meteor-open="meteorOpen"
          :orb-flash="orbFlash"
          :carrier-image="carrierImage"
          :display-name="displayName"
        />
      </button>

      <!-- 气泡文字 -->
      <Transition name="bubble">
        <div v-if="advisor.currentBubble && !showDialogue" class="ms-bubble">
          <p class="ms-text">{{ advisor.currentBubble }}</p>
        </div>
      </Transition>

      <!-- 单击即时反馈气泡：气质短台词，2.6s 淡出（与当前发言气泡互斥，不抢位） -->
      <Transition name="bubble">
        <div v-if="tapLineShow && !advisor.currentBubble && !showDialogue" class="ms-bubble ms-tap-line">
          <p class="ms-text">{{ tapLine }}</p>
        </div>
      </Transition>

      <!-- 快捷状态面板（hover） -->
      <Transition name="tooltip">
        <div v-if="showInfoSheet && !showDialogue" class="ms-tooltip">
          <div class="ms-tooltip-row">
            <span class="ms-tooltip-label">今日专注</span>
            <span class="ms-tooltip-value">{{ stats.focusCount }} 次</span>
          </div>
          <div class="ms-tooltip-row">
            <span class="ms-tooltip-label">总笔记</span>
            <span class="ms-tooltip-value">{{ stats.noteCount }}</span>
          </div>
          <div class="ms-tooltip-row" v-if="stats.pendingAnchors > 0">
            <span class="ms-tooltip-label">待办锚点</span>
            <span class="ms-tooltip-value">{{ stats.pendingAnchors }}</span>
          </div>
          <div class="ms-tooltip-row">
            <span class="ms-tooltip-label">情绪花房</span>
            <span class="ms-tooltip-value">{{ stats.emotionCount }} 朵</span>
          </div>
          <div class="ms-tooltip-row" v-if="roomNoteCount !== null">
            <span class="ms-tooltip-label">今日记录·本房</span>
            <span class="ms-room-switch">
              <button
                class="ms-room-switch-btn"
                type="button"
                aria-label="切换到上一个房间"
                @click="switchRoom(-1)"
              >‹</button>
              <span class="ms-tooltip-value">{{ roomNoteCount }} 条</span>
              <button
                class="ms-room-switch-btn"
                type="button"
                aria-label="切换到下一个房间"
                @click="switchRoom(1)"
              >›</button>
            </span>
          </div>
          <!-- 定音锤进度 -->
          <div class="ms-tooltip-divider" />
          <div class="ms-tooltip-row" v-for="p in dingyinProgressList" :key="p.label">
            <span class="ms-tooltip-label">{{ p.label }}</span>
            <span class="ms-tooltip-progress">
              <span class="ms-progress-bar">
                <span class="ms-progress-fill" :style="{ width: p.progress * 100 + '%' }" />
              </span>
              <span class="ms-progress-text">{{ p.current }}{{ p.next ? '/' + p.next : '' }}</span>
            </span>
          </div>
          <!-- M6：今日专注时段迷你时间轴（晨→夜分布） -->
          <div class="ms-tooltip-divider" />
          <div class="ms-timeline" role="img" :aria-label="timelineAria">
            <div class="ms-timeline-title">今日专注时段</div>
            <div class="ms-timeline-bar">
              <span
                v-for="b in focusTimeline"
                :key="b.label"
                class="ms-timeline-seg"
                :class="{ 'is-empty': b.count === 0 }"
                :style="{ height: (24 + b.ratio * 64) + '%' }"
                :title="`${b.label} ${b.count} 次`"
              >
                <span class="ms-timeline-count" v-if="b.count > 0">{{ b.count }}</span>
              </span>
            </div>
            <div class="ms-timeline-axis">
              <span v-for="b in focusTimeline" :key="'ax-' + b.label">{{ b.label }}</span>
            </div>
          </div>

          <!-- 手势提示 -->
          <p class="ms-swipe-hint">{{ TAP_FEEDBACK_HINT }}</p>
        </div>
      </Transition>

      <!-- 定音锤四幕已并入流星（专注/情绪/笔记/回响） -->

      <!-- 幕僚对话面板：用 Teleport 送到 body 之外，避免被 .mirror-self-wrapper 的
           transform 创建包含块，导致 position:fixed 锚定到珠子而非视口（面板跑到屏幕顶部） -->
      <Teleport to="body">
        <MirrorDialogue :visible="showDialogue" :active-room-id="activeRoomId" @close="showDialogue = false" />
      </Teleport>

      <!-- 流星径向菜单：点珠展开，功能化作流星环向铺开（暖琥珀） -->
      <Teleport to="body">
        <div v-if="meteorOpen" class="ms-meteor-layer">
          <div class="ms-meteor-center" :style="{ left: meteorCenter.x + 'px', top: meteorCenter.y + 'px' }">
            <div class="ms-meteor-flash" />
          </div>
          <div class="ms-meteor-ring" :style="{ left: meteorCenter.x + 'px', top: meteorCenter.y + 'px' }">
            <div
              v-for="m in meteorItems"
              :key="m.key"
              class="ms-meteor"
              :class="{ fired: firedKey === m.key }"
              :style="meteorStyle(m)"
              @click.stop="onMeteorClick(m)"
              :title="m.desc"
            >
              <div class="ms-hit" />
              <div class="ms-comet">
                <svg class="ms-tails" width="200" height="200" viewBox="-100 -100 200 200" aria-hidden="true">
                  <path :d="`M0 0 Q ${m.ccx.toFixed(1)} ${m.ccy.toFixed(1)} ${m.dx.toFixed(1)} ${m.dy.toFixed(1)}`" fill="none" stroke="url(#msDustGrad)" stroke-width="2.8" stroke-linecap="round" />
                  <path :d="`M0 0 Q ${m.ccx.toFixed(1)} ${m.ccy.toFixed(1)} ${m.dx.toFixed(1)} ${m.dy.toFixed(1)}`" fill="none" stroke="url(#msIonGrad)" stroke-width="7" stroke-linecap="round" opacity="0.4" />
                  <path :d="`M0 0 L ${m.ix.toFixed(1)} ${m.iy.toFixed(1)}`" fill="none" stroke="url(#msIonGrad)" stroke-width="3.2" stroke-linecap="round" opacity="0.5" />
                  <circle class="ms-sp" :cx="m.sx1" :cy="m.sy1" r="1.2" fill="#fff" />
                  <circle class="ms-sp" :cx="m.sx2" :cy="m.sy2" r="1" fill="#ffe" />
                </svg>
                <div class="ms-head" />
              </div>
              <div class="ms-mlabel" :style="m.leftSide ? 'right:14px' : 'left:14px'">{{ m.name }}</div>
            </div>
          </div>
          <svg class="ms-meteor-defs" width="0" height="0" aria-hidden="true"><defs>
            <radialGradient id="msDustGrad" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="110">
              <stop offset="0%" stop-color="#fff6e8" stop-opacity="0.85" />
              <stop offset="26%" stop-color="#f0d2a6" stop-opacity="0.5" />
              <stop offset="66%" stop-color="#d4a574" stop-opacity="0.16" />
              <stop offset="100%" stop-color="#d4a574" stop-opacity="0" />
            </radialGradient>
            <radialGradient id="msIonGrad" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="86">
              <stop offset="0%" stop-color="#e8c9a0" stop-opacity="0.42" />
              <stop offset="100%" stop-color="#d4a574" stop-opacity="0" />
            </radialGradient>
          </defs></svg>
        </div>
      </Teleport>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAdvisor } from '../resonance/bridges/advisor'
import MirrorDialogue from './MirrorDialogue.vue'
import OrbShell from './OrbShell.vue'
import type { AdvisorProfile } from '../types/advisor'
import { useCompanionCarrier } from './companion/use-companion-carrier'
import type { ICompanionStatusAdvisor } from './companion/use-companion-status'
import { useCompanionStatus } from './companion/use-companion-status'
import { useCompanionWidget } from './companion/use-companion-widget'
import { useMeteorMenu } from './companion/use-meteor-menu'
import {
  TAP_FEEDBACK_ARIA,
  TAP_FEEDBACK_HINT,
  pickTapLine,
  resolveTapMood,
  tapReactionClass,
  type TTapFeedbackMood,
} from '../modules/companion/tap-feedback'

const router = useRouter()
const route = useRoute()
const advisor = useAdvisor()

// embedded：作为幕僚坞内的内嵌面板，取消 fixed 定位、随父容器布局
// hallAnchor：门厅态（屏风契约）下，玉珠光球定位到的屏侧坐标（逻辑像素，相对视口）。
//   由 App.vue 从屏风契约矩形计算注入；为空时回落默认右下常驻位。
const props = withDefaults(defineProps<{
  embedded?: boolean
  activeRoomId?: string
  hallAnchor?: { x: number; y: number } | null
  /** 宅院壳激活时居中（中央留白给幕僚）；2D/3D 切换已移至右下浮岛按键，玉珠点击回归唤对话 */
  centered?: boolean
  /** 心流页('/')珠列顶端居中模式：珠抬至计时珠正上方，与居中计时珠形成纵向珠列（D4/D5） */
  homeCentered?: boolean
}>(), {
  embedded: false,
  activeRoomId: '',
  hallAnchor: null,
  centered: false,
  homeCentered: false,
})

const emit = defineEmits<{ (e: 'update:activeRoomId', id: string): void }>()

// 守护岛（安全岛）隐藏整颗珠子
const isSanctuary = computed(() => route.path === '/sanctuary' || route.name === 'sanctuary')

const orbBtn = ref<HTMLElement | null>(null)

// ---- 主陪伴幕僚载体（实时反映「幕僚设置」里的几何形态）----
const carrier = useCompanionCarrier({ advisors: () => advisor.advisors as AdvisorProfile[] })
const { carrierImage, form, orbStyle, displayName } = carrier

// 默认幕僚载体 = 小人立绘（与桌面独立窗同源），不再是玻璃球。
// 尊重超级自定义：用户导入了自定义载体图，或主动选了几何形态（非 orb）时，仍走 OrbShell。
const personaMode = computed(() => !carrierImage.value && form.value === 'orb')

// ---- 状态 / 面板 / 切房 ----
const status = useCompanionStatus({
  advisor: advisor as unknown as ICompanionStatusAdvisor,
  activeRoomId: () => props.activeRoomId,
  emit: (e, id) => emit(e, id),
})
const {
  showDialogue, showInfoSheet, toggleInfoSheet,
  stats, focusTimeline, timelineAria, roomNoteCount, orbState, dingyinProgressList,
  toggleDialogue, switchRoom,
} = status

// ---- 流星径向菜单 ----
const meteor = useMeteorMenu({
  orbBtn,
  showInfoSheet,
  showDialogue,
  toggleDialogue,
  toggleInfoSheet,
  hideBead: () => widget.hideBead(),
  router,
})
const {
  meteorOpen, orbFlash, firedKey, meteorCenter, meteorItems, meteorStyle,
  onMeteorClick, closeMeteors, toggleMeteors,
} = meteor
onUnmounted(() => meteor.dispose())

// ---- 拖拽 + 隐藏 本地持久化与定位样式 ----
const widget = useCompanionWidget({
  embedded: () => props.embedded,
  homeCentered: () => props.homeCentered,
  centered: () => props.centered,
  hallAnchor: () => props.hallAnchor,
  clearPanels: () => { showInfoSheet.value = false },
  onDragEnd: () => closeMeteors(),
})
const {
  hidden, isDragging, restoreBead, wrapperStyle,
  onPointerDown, onPointerMove, onPointerUp, onPointerCancel,
} = widget

/* 单击即时反馈（市面深调 2026-12-10：Duolingo 常驻态/一次性反应分离 + 桌宠点击三件套）。
   轻点 → 气质台词气泡（2.6s 淡出）+ 460ms 一次性动作，再展开流星作为「更多功能」；
   连点按会话内序号轮换台词，不写 KV；prefers-reduced-motion 下只留气泡不抖动。 */
const tapLine = ref('')
const tapLineShow = ref(false)
const tapReaction = ref('')
const tapSeq = ref(0)
let tapLineTimer: number | undefined
let tapReactionTimer: number | undefined
/** 用户显式气质优先，未选时按时段态（晨/昼温柔、黄昏活泼、夜困倦）回落 */
const tapMood = computed<TTapFeedbackMood>(() =>
  resolveTapMood(carrier.companion.value?.care?.temperament, orbState.value),
)
function showTapLine() {
  tapLine.value = pickTapLine(tapMood.value, tapSeq.value++)
  tapLineShow.value = true
  tapReaction.value = tapReactionClass(tapMood.value)
  if (tapLineTimer) window.clearTimeout(tapLineTimer)
  tapLineTimer = window.setTimeout(() => { tapLineShow.value = false }, 2600)
  if (tapReactionTimer) window.clearTimeout(tapReactionTimer)
  tapReactionTimer = window.setTimeout(() => { tapReaction.value = '' }, 500)
}
onUnmounted(() => {
  if (tapLineTimer) window.clearTimeout(tapLineTimer)
  if (tapReactionTimer) window.clearTimeout(tapReactionTimer)
})

function onBeadClick() {
  if (widget.onBeadClick()) {
    showTapLine()
    toggleMeteors()
  }
}
</script>

<style scoped>
.ms-root {
  display: contents;
}

.mirror-self-wrapper {
  position: fixed;
  bottom: calc(80px + env(safe-area-inset-bottom, 0px));
  right: calc(32px + env(safe-area-inset-right, 0px));
  z-index: var(--z-jade, 20);
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--hf-s-sm);
  /* 心流页珠列纵向偏移量：幕僚珠中心相对计时珠中心上移的距离（D5，响应式覆盖见移动端媒体） */
  --column-offset: 220px;
}

/* 心流页('/')珠列顶端居中：珠抬至计时珠正上方；纵向偏移由 --column-offset 驱动（D4/D5） */
.mirror-self--home-centered {
  align-items: center;
}

/* 内嵌于幕僚坞：取消固定定位，随容器横向排布 */
.mirror-self--embedded {
  position: relative;
  bottom: auto;
  right: auto;
  inset: auto;
  align-items: center;
  flex-direction: row;
  gap: var(--hf-s-md);
}

/* 门厅态（屏风契约）：玉珠光球锚定到屏侧，固定屏位不随背景转动 */
.mirror-self--hall {
  position: fixed;
  align-items: center;
}

/* 内嵌时，谏言气泡与长按提示改为浮层弹出，不挤占弹性流 */
.mirror-self--embedded .ms-bubble,
.mirror-self--embedded .ms-tooltip {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  right: 0;
  z-index: calc(var(--hf-z-local) - 8);
}

.mirror-self {
  position: relative;
  cursor: grab;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: 0;
  border: none;
  background: transparent;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
}
.is-dragging .mirror-self { cursor: grabbing; }

/* 默认载体：林晓满小人立绘（替代玻璃球）。竖版 2:3 全身像，底对齐珠位；
   pointer-events:none 让拖拽/点击/流星手势穿透到外层 .mirror-self 按钮。 */
.mirror-self {
  justify-content: flex-end;
}
.ms-persona {
  display: block;
  width: 54px;
  height: 81px;
  object-fit: contain;
  object-position: bottom center;
  pointer-events: none;
  user-select: none;
  -webkit-user-drag: none;
  filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.32));
  animation: ms-persona-breathe 4.8s var(--hf-ease-in-out) infinite;
  will-change: transform;
}
.mirror-self:hover .ms-persona { transform: scale(1.06); }
.mirror-self:active .ms-persona { transform: scale(0.96); }
@keyframes ms-persona-breathe {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-4px); }
}

/* 轻点一次性反应：按钮本体 + 立绘视觉主体同时动，结束回到呼吸循环；不阻塞点击/拖拽。
   根因（真机 computed 实证）：只作用 .mirror-self 按钮时，立绘 .ms-persona 自带
   translateY(-4px) infinite 呼吸，会盖过按钮上的 2~9px 短动作 ⇒ 体感「点了没动画」。
   故立绘也挂 tapReaction 并覆盖其呼吸 animation；460ms 后 class 移除，呼吸自动恢复。 */
.mirror-self.ms-tap-react,
.ms-persona.ms-tap-react {
  animation-duration: 460ms;
  animation-timing-function: var(--hf-ease-in-out);
  animation-fill-mode: both;
  /* .ms-persona 原呼吸 animation 简写带 infinite，须显式覆写为 1 次，
     否则点击动作会无限循环（真机 computed 实证 animIter=infinite）。 */
  animation-iteration-count: 1;
}
.mirror-self.ms-tap-react--gentle,
.ms-persona.ms-tap-react--gentle { animation-name: ms-tap-nod; }
.mirror-self.ms-tap-react--clingy,
.ms-persona.ms-tap-react--clingy { animation-name: ms-tap-lean; }
.mirror-self.ms-tap-react--lively,
.ms-persona.ms-tap-react--lively { animation-name: ms-tap-hop; }
.mirror-self.ms-tap-react--cool,
.ms-persona.ms-tap-react--cool { animation-name: ms-tap-still; }
.mirror-self.ms-tap-react--snarky,
.ms-persona.ms-tap-react--snarky { animation-name: ms-tap-smirk; }
.mirror-self.ms-tap-react--sleepy,
.ms-persona.ms-tap-react--sleepy { animation-name: ms-tap-doze; }
@keyframes ms-tap-nod {
  0%, 100% { transform: translateY(0); }
  45% { transform: translateY(-4px); }
}
@keyframes ms-tap-lean {
  0%, 100% { transform: rotate(0); }
  40% { transform: rotate(-2deg); }
  72% { transform: rotate(1.5deg); }
}
@keyframes ms-tap-hop {
  0%, 100% { transform: translateY(0); }
  35% { transform: translateY(-9px); }
  65% { transform: translateY(2px); }
}
@keyframes ms-tap-still {
  0%, 100% { transform: scale(1); }
  45% { transform: scale(1.03); }
}
@keyframes ms-tap-smirk {
  0%, 100% { transform: rotate(0); }
  40% { transform: rotate(3deg); }
  72% { transform: rotate(-2deg); }
}
@keyframes ms-tap-doze {
  /* 夜间默认档：原 2px/1deg 太弱，真机看不出「点了有反应」；提到可见幅度，
     仍是「困倦微顿」气质（下沉+轻歪），不走活泼的大跳。 */
  0%, 100% { transform: translateY(0) rotate(0); }
  45% { transform: translateY(6px) rotate(-3deg) scale(0.97); }
}
@media (prefers-reduced-motion: reduce) {
  .ms-persona,
  .mirror-self.ms-tap-react { animation: none; }
}

/* 球视觉（.ms-orb / .ms-aura / .ms-glow / .ms-caustic / .ms-spec / .ms-rim /
   .ms-orb-sheen / .ms-img / .ms-shape / .ms-name 及时段态类 + 全部 keyframes）
   已抽至 OrbShell.vue；以下仅保留父态穿透规则（父 .mirror-self 在 MirrorSelf 作用域）。 */

/* 嵌入幕僚坞时稍收，避免挤压坞身（仍随 size 变量缩放） */
.mirror-self--embedded :deep(.ms-orb) {
  width: calc(46px * var(--orb-size, 1));
  height: calc(46px * var(--orb-size, 1));
}

/* 悬停/激活：珠体微放大（穿透到 OrbShell） */
.mirror-self:hover :deep(.ms-orb),
.mirror-self--active :deep(.ms-orb) {
  transform: scale(1.06);
}
.mirror-self:active :deep(.ms-orb) {
  transform: scale(0.96);
}
.mirror-self:hover :deep(.ms-rim),
.mirror-self--active :deep(.ms-rim) {
  box-shadow:
    inset 0 0 0 1.4px rgba(255, 255, 255, 0.38),
    inset 0 0 7px rgba(255, 255, 255, 0.24);
}
/* 触碰微光：静止由 OrbShell 控，hover / 唤出对话时透出（穿透） */
.mirror-self:hover :deep(.ms-glow),
.mirror-self--active :deep(.ms-glow) {
  opacity: 1;
}

.mirror-self:hover :deep(.ms-name),
.mirror-self:focus-visible :deep(.ms-name),
.mirror-self--active :deep(.ms-name) {
  opacity: 1;
  color: var(--bg-elevated);
}

/* 常驻操作钮（ℹ/✕）已并入流星径向菜单 */

/* ========== 隐藏态恢复药丸 ========== */
.ms-restore-pill {
  position: fixed;
  right: calc(32px + env(safe-area-inset-right, 0px));
  bottom: calc(80px + env(safe-area-inset-bottom, 0px));
  z-index: var(--z-jade, 20);
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  height: 34px;
  padding: 0 var(--hf-s-md) 0 var(--hf-s-sm);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(205, 220, 245, 0.22);
  background: rgba(14, 16, 24, 0.82);
  backdrop-filter: blur(12px);
  color: rgba(225, 232, 248, 0.85);
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  font-family: inherit;
  cursor: pointer;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.32), 0 0 16px rgba(170, 196, 230, 0.18);
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}
.ms-restore-pill:hover {
  background: rgba(20, 24, 34, 0.92);
  border-color: rgba(205, 220, 245, 0.4);
  color: #fff;
}
.ms-pill-icon { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.6; }
.ms-pill-dot { fill: currentColor; stroke: none; }

/* 恢复药丸过渡 */
.ms-pill-enter-active, .ms-pill-leave-active { transition: opacity var(--hf-motion-lg) var(--hf-ease-base), transform var(--hf-motion-lg) var(--hf-ease-base); }
.ms-pill-enter-from, .ms-pill-leave-to { opacity: 0; transform: translateY(8px) scale(0.92); }

/* ========== 气泡 ========== */
.ms-bubble {
  background: rgba(14, 16, 24, 0.88);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-md) var(--hf-s-md);
  max-width: 220px;
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.3);
  backdrop-filter: blur(12px);
}

/* 单击气质台词：暖琥珀描边，与流星菜单同源色系，视觉上明确「点到了有回应」 */
.ms-tap-line {
  border-color: rgba(212, 165, 116, 0.42);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.32), 0 0 18px rgba(212, 165, 116, 0.2);
}
.ms-tap-line .ms-text { color: rgba(255, 236, 205, 0.96); }

.ms-text {
  font-size: var(--hf-f-sm);
  color: rgba(240, 242, 255, 0.9);
  line-height: 1.5;
  margin: 0;
}

/* ========== 工具提示面板 ========== */
.ms-tooltip {
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  /* 净透琉璃面板：露底透明 + 上缘反射 + 厚边环（全局「琉璃通透度」主控驱动），
     与镜我对话框 / 幕僚球同源材质，取代原先 0.92 冷黑实底。 */
  background:
    var(--glass-clear-sheen),
    rgba(26, 24, 30, var(--glass-clear-a-surface));
  border: 1px solid var(--glass-clear-rim);
  backdrop-filter: blur(14px) saturate(1.5) brightness(1.06);
  -webkit-backdrop-filter: blur(14px) saturate(1.5) brightness(1.06);
  min-width: 180px;
  box-shadow:
    0 18px 40px rgba(0, 0, 0, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, calc(var(--glass-clear-a-sheen) * 0.6));
}

/* 浮动态（非内嵌）：限制最大宽度，避免在窄屏左侧溢出视口 */
.mirror-self-wrapper:not(.mirror-self--embedded) .ms-tooltip {
  max-width: min(300px, calc(100vw - 40px));
}

.ms-tooltip-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--hf-s-xs) 0;
  gap: var(--hf-s-md);
}

.ms-tooltip-label {
  font-size: var(--hf-f-xs);
  color: rgba(255, 255, 255, 0.45);
  flex-shrink: 0;
}

.ms-tooltip-value {
  font-size: var(--hf-f-xs);
  color: rgba(255, 255, 255, 0.75);
  font-weight: var(--hf-fw-medium);
}

.ms-tooltip-divider {
  height: 1px;
  background: rgba(255, 255, 255, 0.06);
  margin: var(--hf-s-xs) 0;
}

.ms-tooltip-progress {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex: 1;
  justify-content: flex-end;
}

.ms-progress-bar {
  width: 48px;
  height: 3px;
  border-radius: var(--hf-r-hair);
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}

.ms-progress-fill {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-hair);
  background: linear-gradient(90deg, rgba(var(--accent-rgb), 0.4), rgba(var(--accent-rgb), 0.7));
  transition: width calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base);
}

.ms-progress-text {
  font-size: var(--hf-f-micro);
  color: rgba(255, 255, 255, 0.52);
  min-width: 32px;
  text-align: right;
}

/* ========== M6：今日专注时段迷你时间轴 ========== */
.ms-timeline {
  margin-top: var(--hf-s-sm);
}
.ms-timeline-title {
  font-size: var(--hf-f-micro);
  color: rgba(255, 255, 255, 0.55);
  letter-spacing: 1px;
  margin-bottom: var(--hf-s-xs);
}
.ms-timeline-bar {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--hf-s-xs);
  height: 56px;
}
.ms-timeline-seg {
  position: relative;
  flex: 1;
  min-height: 6px;
  border-radius: var(--hf-r-hair) var(--hf-r-hair) 0 0;
  background: linear-gradient(180deg, rgba(var(--accent-rgb), 0.85), rgba(var(--accent-rgb), 0.25));
  transition: height var(--hf-motion-2xl) var(--hf-ease-base);
  display: flex;
  align-items: flex-start;
  justify-content: center;
}
.ms-timeline-seg.is-empty {
  background: rgba(255, 255, 255, 0.06);
}
.ms-timeline-count {
  font-size: var(--hf-f-micro);
  color: var(--bg-elevated);
  transform: translateY(-12px);
  font-weight: var(--hf-fw-medium);
}
.ms-timeline-axis {
  display: flex;
  justify-content: space-between;
  margin-top: var(--hf-s-xs);
}
.ms-timeline-axis span {
  flex: 1;
  text-align: center;
  font-size: var(--hf-f-micro);
  color: rgba(255, 255, 255, 0.5);
  letter-spacing: 0.5px;
}

/* ========== 动画 ========== */
.bubble-enter-active { transition: opacity var(--hf-motion-2xl) var(--hf-ease-out), transform var(--hf-motion-2xl) var(--hf-ease-out); }
.bubble-leave-active { transition: opacity var(--hf-motion-3xl) var(--hf-ease-in), transform var(--hf-motion-3xl) var(--hf-ease-in); }
.bubble-enter-from { opacity: 0; transform: translateY(8px); }
.bubble-leave-to { opacity: 0; transform: translateY(-4px); }

/* 仅过渡合成层属性，避免 animate backdrop-filter/box-shadow 触发主线程卡顿 */
.tooltip-enter-active { transition: opacity var(--hf-motion-xl) var(--hf-ease-out), transform var(--hf-motion-xl) var(--hf-ease-out); }
.tooltip-leave-active { transition: opacity var(--hf-motion-lg) var(--hf-ease-in), transform var(--hf-motion-lg) var(--hf-ease-in); }
.tooltip-enter-from { opacity: 0; transform: translateY(6px) scale(0.96); }
.tooltip-leave-to { opacity: 0; transform: translateY(-2px) scale(0.96); }

.mirror-self:focus-visible {
  outline: none;
}

.mirror-self:focus-visible :deep(.ms-orb) {
  outline: 2px solid rgba(var(--accent-rgb), 0.6);
  outline-offset: 3px;
}

/* 定音锤四幕入口已并入流星（专注/情绪/笔记/回响） */

/* ---- 移动端：避让底部安全区与幕僚坞（移至左下，避免与右下浮坞碰撞） ---- */
@media (max-width: 639px) {
  .mirror-self-wrapper:not(.mirror-self--embedded):not(.mirror-self--home-centered) {
    right: auto;
    left: calc(16px + env(safe-area-inset-left, 0px));
    bottom: calc(96px + env(safe-area-inset-bottom, 0px));
  }
  .ms-restore-pill {
    right: auto;
    left: calc(16px + env(safe-area-inset-left, 0px));
    bottom: calc(96px + env(safe-area-inset-bottom, 0px));
  }
  /* 心流页珠列：豁免左下避让，保持居中珠列；珠体微缩（D7）。
     ★ 2026-11-26 真机修复：原偏移压缩到 150px 使珠心(y≈300)与计时文字(y262~300)重叠 24px，
     且珠体盖住计时点击区（点到镜我球）。230px 实测间隙 18px、距标题 64px。 */
  .mirror-self--home-centered {
    --column-offset: 230px;
  }
  .mirror-self--home-centered :deep(.ms-orb) {
    width: 48px;
    height: 48px;
  }
}

/* ========== M6：房间切换（键盘 / 点击 替代滑动手势） ========== */
.ms-room-switch {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
}
.ms-room-switch-btn {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.05);
  color: rgba(255, 255, 255, 0.7);
  font-size: var(--hf-f-sm);
  line-height: 1;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--hf-motion-md);

  min-height: 24px;
  min-width: 24px;
}
.ms-room-switch-btn:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.16);
  border-color: rgba(var(--accent-rgb), 0.85);
  color: var(--accent);
}
.ms-room-switch-btn:disabled { opacity: 0.3; cursor: default; }
.ms-room-switch-btn:focus-visible {
  outline: 2px solid rgba(124, 108, 240, 0.6);
  outline-offset: 2px;
}

/* ========== M6：手势提示 ========== */
.ms-swipe-hint {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-micro);
  color: rgba(255, 255, 255, 0.5);
  text-align: center;
  letter-spacing: 0.5px;
}

/* ========== 流星径向菜单（点珠唤起，暖琥珀） ========== */
.ms-meteor-layer {
  position: fixed;
  inset: 0;
  z-index: calc(var(--z-jade, 20) + 5);
  pointer-events: none;
}
.ms-meteor-center {
  position: absolute;
  width: 0;
  height: 0;
  transform: translate(-50%, -50%);
}
.ms-meteor-flash {
  position: absolute;
  left: -72px;
  top: -72px;
  width: 144px;
  height: 144px;
  border-radius: 50%;
  border: 1.5px solid rgba(248, 230, 198, 0.8);
  box-shadow:
    0 0 16px 3px rgba(212, 165, 116, 0.38),
    0 0 38px 10px rgba(212, 165, 116, 0.16),
    inset 0 0 14px rgba(212, 165, 116, 0.22);
  opacity: 0.9;
  animation: ms-flash-out 0.6s var(--hf-ease-smooth) forwards;
  pointer-events: none;
}
@keyframes ms-flash-out {
  0% { transform: scale(0.35); opacity: 0.95; }
  100% { transform: scale(4.6); opacity: 0; }
}
.ms-meteor-ring {
  position: absolute;
  width: 0;
  height: 0;
}
.ms-meteor {
  position: absolute;
  width: 0;
  height: 0;
  pointer-events: auto;
  cursor: pointer;
  opacity: 1;
  transform: translate(var(--cx), var(--cy)) scale(1);
  animation: ms-meteor-in 0.7s cubic-bezier(0.25, 0.8, 0.4, 1) backwards;
  animation-delay: calc(var(--i) * 42ms);
  will-change: transform, opacity;
}
.ms-hit {
  position: absolute;
  left: 0;
  top: 0;
  width: 68px;
  height: 68px;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  z-index: calc(var(--hf-z-local) - 7);
  cursor: pointer;
}
@keyframes ms-meteor-in {
  from { opacity: 0; transform: translate(var(--cx), var(--cy)) scale(0.15) rotate(-14deg); }
  55% { opacity: 1; transform: translate(var(--cx), var(--cy)) scale(1.2) rotate(5deg); }
  to { opacity: 1; transform: translate(var(--cx), var(--cy)) scale(1) rotate(0deg); }
}
.ms-meteor.fired {
  opacity: 0;
  transform: translate(0px, 0px) scale(0.2);
  transition: transform calc(var(--hf-motion-3xl) - 50ms) var(--hf-ease-sine), opacity calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base) 0.08s;
}
.ms-comet {
  position: absolute;
  left: 0;
  top: 0;
  /* 物理浮动：上升减速(ease-out) → 落回加速(ease-in)，模拟重力抛物线轨迹 */
  animation: ms-bob var(--bobdur, 4s) infinite;
  animation-delay: var(--bobdelay, 0s);
  will-change: transform;
  pointer-events: none; /* 可见光晕/彗尾不拦截点击，全部穿透给 .ms-hit，使整颗流星可点 */
}
@keyframes ms-bob {
  0% {
    transform: translate(0, 0) rotate(0deg);
    animation-timing-function: var(--hf-ease-smooth); /* 上升：减速至顶点 */
  }
  50% {
    transform: translate(var(--bobx, 3px), calc(-1 * var(--boby, 14px))) rotate(var(--bobrot, 3deg));
    animation-timing-function: cubic-bezier(0.64, 0, 0.78, 0); /* 下落：自顶点加速 */
  }
  100% {
    transform: translate(0, 0) rotate(0deg);
  }
}
.ms-tails {
  position: absolute;
  left: -100px;
  top: -100px;
  overflow: visible;
  filter: drop-shadow(0 0 12px rgba(212, 165, 116, 0.85));
  transition: transform calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base);
  transform-origin: 100px 100px;
  pointer-events: none;
}
.ms-meteor.fired .ms-tails { transform: scale(1.18); }
.ms-sp { animation: ms-spk 3s var(--hf-ease-in-out) infinite; }
@keyframes ms-spk {
  0%, 100% { opacity: 0.15; }
  50% { opacity: 0.95; }
}
.ms-head {
  position: absolute;
  left: -10px;
  top: -10px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: radial-gradient(circle at 38% 34%, #fffdf8 0%, #f6e6cf 44%, var(--accent) 100%);
  box-shadow: 0 0 11px rgba(255, 255, 255, 0.95), 0 0 26px rgba(212, 165, 116, 0.82), 0 0 50px rgba(180, 130, 80, 0.48);
  animation: ms-head-pulse 3.2s var(--hf-ease-in-out) infinite;
  transition: transform var(--hf-motion-lg), box-shadow var(--hf-motion-lg);
}
.ms-head::after {
  content: '';
  position: absolute;
  inset: -6px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(212, 165, 116, 0.35), transparent 70%);
  opacity: 0;
  transform: scale(1);
  transition: opacity var(--hf-motion-xl) var(--hf-ease-base), transform var(--hf-motion-xl) var(--hf-ease-base);
  pointer-events: none;
}
.ms-meteor:hover .ms-head::after {
  opacity: 1;
  transform: scale(1.15);
}
@keyframes ms-head-pulse {
  0%, 100% { box-shadow: 0 0 11px rgba(255, 255, 255, 0.9), 0 0 22px rgba(212, 165, 116, 0.7), 0 0 44px rgba(180, 130, 80, 0.4); }
  50% { box-shadow: 0 0 15px rgba(255, 255, 255, 1), 0 0 34px rgba(224, 184, 130, 0.95), 0 0 62px rgba(190, 140, 90, 0.6); }
}
.ms-mlabel {
  position: absolute;
  top: -12px;
  pointer-events: auto;
  padding: var(--hf-s-xxs) var(--hf-s-md) var(--hf-s-xxs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  white-space: nowrap;
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  letter-spacing: 0.06em;
  color: var(--text-primary, #e8e0d8);
  /* 净透琉璃小件 + 深实底兜底：玻璃 token --glass-clear-a-chip 不透明度过低，
     流星菜单浮到浅色场景（首页水墨海报）时白字发淡看不清。
     底改高不透明深墨（保留 sheen 高光维持质感），深底场景观感几乎不变。 */
  background:
    var(--glass-clear-sheen),
    rgba(26, 24, 30, 0.92);
  border: 1px solid var(--glass-clear-rim);
  backdrop-filter: blur(8px) saturate(1.5) brightness(1.06);
  -webkit-backdrop-filter: blur(8px) saturate(1.5) brightness(1.06);
  box-shadow: 0 4px 18px rgba(0, 0, 0, 0.4), 0 0 14px rgba(212, 165, 116, 0.16), inset 0 1px 0 rgba(255, 255, 255, calc(var(--glass-clear-a-sheen) * 0.6));
  transition: color var(--hf-motion-lg) var(--hf-ease-base), border-color var(--hf-motion-lg) var(--hf-ease-base), box-shadow var(--hf-motion-lg) var(--hf-ease-base);
}
.ms-mlabel::before {
  content: "";
  display: inline-block;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  margin-right: var(--hf-s-sm);
  vertical-align: middle;
  background: #f6e6cf;
  box-shadow: 0 0 7px rgba(212, 165, 116, 0.85);
}
.ms-meteor:hover .ms-head {
  transform: scale(1.2);
  box-shadow: 0 0 17px rgba(255, 255, 255, 1), 0 0 40px rgba(224, 184, 130, 1), 0 0 66px rgba(190, 140, 90, 0.65);
}
.ms-meteor:hover .ms-mlabel {
  color: #fff;
  border-color: rgba(224, 184, 130, 0.5);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.45), 0 0 18px rgba(212, 165, 116, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.16);
}



</style>
