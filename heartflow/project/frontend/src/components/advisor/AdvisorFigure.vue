<template>
  <span
    class="adp-doll"
    :class="[`act-${activity}`, `adp-doll--${size}`, reaction ? `react-${reaction}` : '', shifting ? 'adp-doll--shift' : '']"
    :style="dollStyle"
    :data-move="currentMove?.id"
    :data-move-name="currentMove?.name"
    :role="interactive ? 'button' : undefined"
    :tabindex="interactive ? 0 : undefined"
    :aria-label="interactive ? `点点${label}，看看小人反应` : `${label}：${activityLabel}`"
    :title="interactive ? '点我看看小人反应' : `${label} · ${activityLabel}`"
    @click="react"
    @keydown.enter.prevent="react"
    @keydown.space.prevent="react"
  >
    <span class="adp-shadow" aria-hidden="true" />
    <span class="adp-body" aria-hidden="true">
      <span class="adp-leg adp-leg--l">
        <span class="adp-shin"><span class="adp-foot" /></span>
      </span>
      <span class="adp-leg adp-leg--r">
        <span class="adp-shin"><span class="adp-foot" /></span>
      </span>
      <span class="adp-torso">
        <span class="adp-collar" />
        <span class="adp-emblem">{{ glyph }}</span>
      </span>
      <span class="adp-arm adp-arm--l">
        <span class="adp-forearm"><span class="adp-hand" /></span>
      </span>
      <span class="adp-arm adp-arm--r">
        <span class="adp-forearm"><span class="adp-hand" /></span>
      </span>
      <span class="adp-head">
        <img v-if="avatarSrc" class="adp-face-img" :src="avatarSrc" alt="" draggable="false" />
        <template v-else>
          <span class="adp-hair" />
          <span class="adp-eyes" />
          <span class="adp-mouth" />
        </template>
      </span>
    </span>
    <span class="adp-prop" aria-hidden="true">{{ activityIcon }}</span>
    <span v-if="showZzz" class="adp-zzz" aria-hidden="true">z</span>
  </span>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ACTIVITY_META } from '../../modules/advisor/types'
import type { ActivityType } from '../../modules/advisor/types'
import { movesForActivity, moveToCssVars, type DollMove } from '../../modules/advisor/figure-moves'
import {
  carrierGlyph,
  carrierIsImage,
  advisorCarrierStageOf,
  type AdvisorProfile,
} from '../../types'

const props = withDefaults(defineProps<{
  advisor?: AdvisorProfile | null
  activity?: ActivityType
  delay?: number
  size?: 'sm' | 'md'
  interactive?: boolean
}>(), {
  advisor: null,
  activity: 'resting',
  delay: 0,
  size: 'md',
  interactive: true,
})

const ROLE_GLYPH: Record<string, string> = {
  hermit: '🌿',
  scholar: '📖',
  craftsman: '🔨',
  guardian: '🛡️',
}

const label = computed(() => props.advisor?.name ?? '幕僚')
const activityLabel = computed(() => ACTIVITY_META[props.activity]?.label ?? props.activity)
const activityIcon = computed(() => ACTIVITY_META[props.activity]?.icon ?? '·')
const showZzz = computed(() => props.activity === 'resting' || props.activity === 'dreaming')
const dollColor = computed(() => props.advisor?.customColorScheme?.primary ?? '#c9a56f')

const avatarSrc = computed(() => {
  const a = props.advisor
  if (!a?.carrier) return ''
  const stage = advisorCarrierStageOf(a)
  return carrierIsImage(a.carrier, stage) ? (a.carrier.imageData ?? '') : ''
})

const glyph = computed(() => {
  const a = props.advisor
  if (!a) return '✦'
  return carrierGlyph(a.carrier, advisorCarrierStageOf(a)) ?? ROLE_GLYPH[a.role] ?? '✦'
})

// 点击互动反应：挥手 / 蹦跳 / 转圈 / 鞠躬 / 点头 / 欢呼 / 害羞 / 指向前方
const REACTIONS = ['wave', 'hop', 'spin', 'bow', 'nod', 'cheer', 'shy', 'point'] as const
const REACTION_MS: Record<(typeof REACTIONS)[number], number> = {
  wave: 820, hop: 760, spin: 860, bow: 820, nod: 760, cheer: 900, shy: 880, point: 800,
}
let reactionIndex = 0
let reactionTimer: ReturnType<typeof setTimeout> | null = null
const reaction = ref('')
function react(e?: Event) {
  if (!props.interactive) return
  if (e) e.stopPropagation()
  const next = REACTIONS[reactionIndex % REACTIONS.length]
  reaction.value = next
  reactionIndex += 1
  if (reactionTimer) clearTimeout(reactionTimer)
  reactionTimer = setTimeout(() => {
    reaction.value = ''
    reactionTimer = null
  }, REACTION_MS[next])
}

// 动作库调度：10 个活动 × 12 个动作 = 120 个动作，按幕僚自身种子错开顺序与相位
function hashCode(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}
const seed = computed(() => hashCode(`${label.value}|${props.advisor?.id ?? ''}|${props.delay}`))
const currentMove = ref<DollMove | null>(null)
const shifting = ref(false)
let moveCursor = 0
let lastMoveId = ''
let moveTimer: ReturnType<typeof setTimeout> | null = null
let shiftTimer: ReturnType<typeof setTimeout> | null = null

function prefersReduced(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function pickMove(reset = false): DollMove {
  const list = movesForActivity(props.activity)
  if (reset) {
    moveCursor = seed.value % list.length
    lastMoveId = ''
  }
  let idx = moveCursor % list.length
  if (list.length > 1 && list[idx].id === lastMoveId) idx = (idx + 1) % list.length
  const move = list[idx]
  lastMoveId = move.id
  // 每次跨 1~3 个动作取下一个，六个小人不会同步摆同一个动作
  moveCursor = (idx + 1 + ((seed.value + moveCursor) % 3)) % list.length
  return move
}

function pulseShift() {
  if (prefersReduced()) return
  shifting.value = true
  if (shiftTimer) clearTimeout(shiftTimer)
  shiftTimer = setTimeout(() => {
    shifting.value = false
    shiftTimer = null
  }, 480)
}

function scheduleNextMove() {
  if (moveTimer) clearTimeout(moveTimer)
  if (prefersReduced()) return
  const secs = currentMove.value?.seconds ?? 5
  moveTimer = setTimeout(() => {
    if (typeof document !== 'undefined' && document.hidden) {
      scheduleNextMove()
      return
    }
    currentMove.value = pickMove()
    pulseShift()
    scheduleNextMove()
  }, Math.max(2600, secs * 1000))
}

function resetMoves() {
  currentMove.value = pickMove(true)
  pulseShift()
  scheduleNextMove()
}

onMounted(() => {
  currentMove.value = pickMove(true)
  scheduleNextMove()
})

watch(() => props.activity, () => resetMoves())

onBeforeUnmount(() => {
  if (reactionTimer) clearTimeout(reactionTimer)
  if (moveTimer) clearTimeout(moveTimer)
  if (shiftTimer) clearTimeout(shiftTimer)
})

const dollStyle = computed<Record<string, string>>(() => {
  const style: Record<string, string> = {
    '--doll-phase': `${props.delay}s`,
    '--doll-color': dollColor.value,
  }
  if (currentMove.value) {
    Object.assign(style, moveToCssVars(currentMove.value, seed.value, props.delay))
  }
  return style
})
</script>

<style scoped>
/* ============================================================
   幕僚小人：关节化人形（头 / 躯干 / 上臂 / 前臂 / 手 / 大腿 / 小腿 / 脚）
   所有动作只用 transform / opacity；同一活动下各关节不同相位、不同节奏。
   全组件只写一条 infinite 动画声明，通过 CSS 变量给各关节分配动作。
   ============================================================ */
.adp-doll {
  --doll-color: #c9a56f;
  --doll-phase: 0s;
  --adp-anim: adp-root-idle;
  --adp-dur: 4.2s;
  --adp-ease: ease-in-out;
  --adp-delay: var(--doll-phase, 0s);
  position: relative;
  display: inline-flex;
  align-items: flex-end;
  justify-content: center;
  width: 51px;
  height: 76px;
  flex: none;
  vertical-align: middle;
  font-size: 1.12px;
  cursor: pointer;
  outline: none;
  transform-origin: 50% 96%;
}
.adp-doll--sm {
  width: 33px;
  height: 49px;
  font-size: 0.7px;
}
.adp-doll:focus-visible {
  filter: drop-shadow(0 0 3px var(--accent, #d8a866));
}

.adp-shadow {
  --adp-anim: adp-shadow-idle;
  --adp-dur: 3.8s;
  --adp-ease: ease-in-out;
  position: absolute;
  left: 50%;
  bottom: 0;
  width: 30em;
  height: 6em;
  margin-left: -15em;
  border-radius: 50%;
  background: radial-gradient(ellipse at center, rgba(0, 0, 0, 0.34), transparent 70%);
  transform-origin: 50% 50%;
  pointer-events: none;
}

.adp-body {
  --adp-anim: adp-body-breathe;
  --adp-dur: 3.8s;
  --adp-ease: ease-in-out;
  position: relative;
  width: 34em;
  height: 60em;
  transform-origin: 50% 100%;
  pointer-events: none;
}

/* ---- 头 ---- */
.adp-head {
  --adp-anim: adp-head-idle;
  --adp-dur: 4.6s;
  --adp-ease: ease-in-out;
  position: absolute;
  top: 0;
  left: 50%;
  z-index: 5;
  width: 19em;
  height: 19em;
  margin-left: -9.5em;
  border-radius: 50%;
  background: radial-gradient(circle at 38% 32%, #f8e2ca, #e6c3a2 72%, #cfaa88);
  box-shadow: 0 1.5em 2.5em rgba(0, 0, 0, 0.28);
  transform-origin: 50% 92%;
}
.adp-hair {
  position: absolute;
  top: -1.2em;
  left: 50%;
  width: 20.4em;
  height: 10.2em;
  margin-left: -10.2em;
  border-radius: 10.5em 10.5em 4.5em 4.5em;
  background: linear-gradient(180deg, color-mix(in srgb, var(--doll-color) 34%, #241b16), color-mix(in srgb, var(--doll-color) 16%, #1c1512));
  box-shadow: inset 0 1em 2em rgba(255, 255, 255, 0.08);
}
.adp-eyes {
  --adp-anim: adp-blink;
  --adp-dur: 5.4s;
  --adp-ease: ease-in-out;
  --adp-delay: calc(var(--doll-phase, 0s) - 1.2s);
  position: absolute;
  left: 50%;
  top: 10.4em;
  z-index: 2;
  width: 9.4em;
  height: 2.6em;
  margin-left: -4.7em;
  transform-origin: 50% 50%;
}
.adp-eyes::before,
.adp-eyes::after {
  content: '';
  position: absolute;
  top: 0.2em;
  width: 2.3em;
  height: 2.3em;
  border-radius: 50%;
  background: #33261f;
}
.adp-eyes::before { left: 0.8em; }
.adp-eyes::after { right: 0.8em; }
.adp-mouth {
  position: absolute;
  left: 50%;
  top: 13.4em;
  z-index: 2;
  width: 4.2em;
  height: 1.8em;
  margin-left: -2.1em;
  border-bottom: 0.65em solid rgba(120, 72, 58, 0.72);
  border-radius: 0 0 3em 3em;
}
.adp-face-img {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
}

/* ---- 躯干 ---- */
.adp-torso {
  --adp-anim: adp-torso-idle;
  --adp-dur: 4.6s;
  --adp-ease: ease-in-out;
  position: absolute;
  top: 18em;
  left: 50%;
  z-index: 4;
  width: 23em;
  height: 25em;
  margin-left: -11.5em;
  border-radius: 8em 8em 7em 7em;
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--doll-color) 86%, #ffffff),
    color-mix(in srgb, var(--doll-color) 58%, #1c1e2a)
  );
  box-shadow: inset 0 1.5em 2.5em rgba(255, 255, 255, 0.18), 0 2em 4em rgba(0, 0, 0, 0.24);
  transform-origin: 50% 100%;
  overflow: hidden;
}
.adp-collar {
  position: absolute;
  top: -0.5em;
  left: 50%;
  width: 11.5em;
  height: 6em;
  margin-left: -5.75em;
  background: linear-gradient(180deg, #f1d6bc, #e3c1a1);
  border-radius: 0 0 6.5em 6.5em;
  box-shadow: 0 0.5em 1.2em rgba(0, 0, 0, 0.12);
}
.adp-emblem {
  position: absolute;
  left: 0;
  top: 36%;
  width: 100%;
  text-align: center;
  font-size: 8.5em;
  line-height: 1;
  color: rgba(255, 255, 255, 0.86);
  text-shadow: 0 0.2em 0.5em rgba(0, 0, 0, 0.28);
}

/* ---- 手臂：上臂绕肩，前臂绕肘，手在末端 ---- */
.adp-arm {
  --adp-anim: adp-arm-idle-l;
  --adp-dur: 4.2s;
  --adp-ease: ease-in-out;
  position: absolute;
  top: 21em;
  z-index: 6;
  width: 6.4em;
  height: 11em;
  border-radius: 4em;
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--doll-color) 80%, #ffffff),
    color-mix(in srgb, var(--doll-color) 55%, #1c1e2a)
  );
  box-shadow: 0 1em 2em rgba(0, 0, 0, 0.18);
  transform-origin: 50% 12%;
}
.adp-arm--l { left: 1.4em; }
.adp-arm--r {
  --adp-anim: adp-arm-idle-r;
  --adp-delay: calc(var(--doll-phase, 0s) - 0.22s);
  right: 1.4em;
}
.adp-forearm {
  --adp-anim: adp-forearm-idle;
  --adp-dur: 4.2s;
  --adp-ease: ease-in-out;
  --adp-delay: calc(var(--doll-phase, 0s) - 0.1s);
  position: absolute;
  top: 8.6em;
  left: 0;
  width: 100%;
  height: 10em;
  border-radius: 4em;
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--doll-color) 76%, #ffffff),
    color-mix(in srgb, var(--doll-color) 62%, #1c1e2a)
  );
  transform-origin: 50% 10%;
}
.adp-hand {
  position: absolute;
  bottom: -1.8em;
  left: 50%;
  width: 5.6em;
  height: 5.6em;
  margin-left: -2.8em;
  border-radius: 50%;
  background: radial-gradient(circle at 38% 32%, #f8e2ca, #e2bd9b 78%);
  box-shadow: 0 0.5em 1em rgba(0, 0, 0, 0.18);
}

/* ---- 腿：大腿绕髋，小腿绕膝，脚在末端 ---- */
.adp-leg {
  --adp-anim: adp-leg-idle-l;
  --adp-dur: 4.2s;
  --adp-ease: ease-in-out;
  position: absolute;
  top: 37.5em;
  z-index: 2;
  width: 7.4em;
  height: 11em;
  border-radius: 4em;
  background: linear-gradient(180deg, #3d3748, #272533);
  transform-origin: 50% 10%;
}
.adp-leg--l { left: 8.1em; }
.adp-leg--r {
  --adp-anim: adp-leg-idle-r;
  --adp-delay: calc(var(--doll-phase, 0s) - 0.15s);
  right: 8.1em;
}
.adp-shin {
  --adp-anim: adp-shin-idle;
  --adp-dur: 4.2s;
  --adp-ease: ease-in-out;
  --adp-delay: calc(var(--doll-phase, 0s) - 0.08s);
  position: absolute;
  top: 8.4em;
  left: 0;
  width: 100%;
  height: 12em;
  border-radius: 4em;
  background: linear-gradient(180deg, #393445, #23212d);
  transform-origin: 50% 10%;
}
.adp-foot {
  position: absolute;
  bottom: -0.6em;
  left: 50%;
  width: 9.6em;
  height: 4.2em;
  margin-left: -4.8em;
  border-radius: 50% 50% 3.2em 3.2em;
  background: linear-gradient(180deg, #2a2533, #17151e);
  box-shadow: 0 0.6em 1.2em rgba(0, 0, 0, 0.25);
}

/* ---- 活动道具徽标 / 睡眠气泡 ---- */
.adp-prop {
  --adp-anim: adp-prop-float;
  --adp-dur: 2.8s;
  --adp-ease: ease-in-out;
  --adp-delay: calc(var(--doll-phase, 0s) - 0.4s);
  position: absolute;
  top: -2px;
  right: -5px;
  z-index: 8;
  font-size: 11px;
  line-height: 1;
  pointer-events: none;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.25));
}
.adp-doll--sm .adp-prop {
  top: -1px;
  right: -4px;
  font-size: 8px;
}
.adp-zzz {
  --adp-anim: adp-zzz;
  --adp-dur: 2.4s;
  --adp-ease: ease-out;
  position: absolute;
  top: 7px;
  left: 0;
  z-index: 9;
  font-size: 9px;
  font-weight: 700;
  line-height: 1;
  color: color-mix(in srgb, var(--doll-color) 85%, white);
  pointer-events: none;
}

/* ============================================================
   唯一一条无限动画声明：所有关节共用，动作由变量决定
   ============================================================ */
.adp-doll,
.adp-shadow,
.adp-body,
.adp-head,
.adp-eyes,
.adp-torso,
.adp-arm,
.adp-forearm,
.adp-leg,
.adp-shin,
.adp-prop,
.adp-zzz {
  animation: var(--adp-anim) var(--adp-dur) var(--adp-ease) infinite var(--adp-delay);
}

/* ============================================================
   各关节读取动作编译器写入的 --mv-* 变量（120 个动作共用同一组关节）
   ============================================================ */
.adp-doll { --adp-anim: var(--mv-root, adp-root-idle); --adp-dur: var(--mv-root-d, 4.8s); --adp-delay: var(--mv-root-dl, var(--doll-phase, 0s)); }
.adp-shadow { --adp-anim: var(--mv-shadow, adp-shadow-idle); --adp-dur: var(--mv-shadow-d, 4.2s); --adp-delay: var(--mv-shadow-dl, var(--doll-phase, 0s)); }
.adp-body { --adp-anim: var(--mv-body, adp-body-breathe); --adp-dur: var(--mv-body-d, 4.8s); --adp-delay: var(--mv-body-dl, var(--doll-phase, 0s)); }
.adp-head { --adp-anim: var(--mv-head, adp-head-idle); --adp-dur: var(--mv-head-d, 4.6s); --adp-delay: var(--mv-head-dl, var(--doll-phase, 0s)); }
.adp-eyes { --adp-anim: var(--mv-eyes, adp-blink); --adp-dur: var(--mv-eyes-d, 5.4s); --adp-delay: var(--mv-eyes-dl, calc(var(--doll-phase, 0s) - 1.2s)); }
.adp-torso { --adp-anim: var(--mv-torso, adp-torso-idle); --adp-dur: var(--mv-torso-d, 4.6s); --adp-delay: var(--mv-torso-dl, var(--doll-phase, 0s)); }
.adp-arm--l { --adp-anim: var(--mv-armL, adp-arm-idle-l); --adp-dur: var(--mv-armL-d, 4.2s); --adp-delay: var(--mv-armL-dl, var(--doll-phase, 0s)); }
.adp-arm--r { --adp-anim: var(--mv-armR, adp-arm-idle-r); --adp-dur: var(--mv-armR-d, 4.2s); --adp-delay: var(--mv-armR-dl, calc(var(--doll-phase, 0s) - 0.22s)); }
.adp-arm--l .adp-forearm { --adp-anim: var(--mv-forearmL, adp-forearm-idle); --adp-dur: var(--mv-forearmL-d, 4.2s); --adp-delay: var(--mv-forearmL-dl, calc(var(--doll-phase, 0s) - 0.1s)); }
.adp-arm--r .adp-forearm { --adp-anim: var(--mv-forearmR, adp-forearm-idle); --adp-dur: var(--mv-forearmR-d, 4.2s); --adp-delay: var(--mv-forearmR-dl, calc(var(--doll-phase, 0s) - 0.1s)); }
.adp-leg--l { --adp-anim: var(--mv-legL, adp-leg-idle-l); --adp-dur: var(--mv-legL-d, 4.4s); --adp-delay: var(--mv-legL-dl, var(--doll-phase, 0s)); }
.adp-leg--r { --adp-anim: var(--mv-legR, adp-leg-idle-r); --adp-dur: var(--mv-legR-d, 4.4s); --adp-delay: var(--mv-legR-dl, calc(var(--doll-phase, 0s) - 0.15s)); }
.adp-leg--l .adp-shin { --adp-anim: var(--mv-shinL, adp-shin-idle); --adp-dur: var(--mv-shinL-d, 4.4s); --adp-delay: var(--mv-shinL-dl, calc(var(--doll-phase, 0s) - 0.08s)); }
.adp-leg--r .adp-shin { --adp-anim: var(--mv-shinR, adp-shin-idle); --adp-dur: var(--mv-shinR-d, 4.4s); --adp-delay: var(--mv-shinR-dl, calc(var(--doll-phase, 0s) - 0.08s)); }
.adp-prop { --adp-anim: var(--mv-prop, adp-prop-float); --adp-dur: var(--mv-prop-d, 2.8s); --adp-delay: var(--mv-prop-dl, calc(var(--doll-phase, 0s) - 0.4s)); }
.adp-zzz { --adp-anim: var(--mv-zzz, adp-zzz); --adp-dur: var(--mv-zzz-d, 2.4s); --adp-delay: var(--mv-zzz-dl, var(--doll-phase, 0s)); }

.act-meditating .adp-eyes,
.act-resting .adp-eyes,
.act-dreaming .adp-eyes {
  animation: none;
  transform: scaleY(0.3) scaleX(1.18);
  opacity: 0.85;
}

/* 动作切换时的一次短促重心缓冲，遮住关节切换的硬切感 */
.adp-doll.adp-doll--shift { --adp-anim: adp-move-shift; --adp-dur: 0.46s; animation-iteration-count: 1; }

/* 点击互动反应：单次播放（覆盖循环动作） */
.adp-doll.react-wave { --adp-anim: adp-react-wave; --adp-dur: 0.8s; animation-iteration-count: 1; }
.adp-doll.react-hop { --adp-anim: adp-react-hop; --adp-dur: 0.75s; animation-iteration-count: 1; }
.adp-doll.react-spin { --adp-anim: adp-react-spin; --adp-dur: 0.85s; animation-iteration-count: 1; }
.adp-doll.react-bow { --adp-anim: adp-react-bow; --adp-dur: 0.8s; animation-iteration-count: 1; }
.adp-doll.react-nod { --adp-anim: adp-react-nod; --adp-dur: 0.76s; animation-iteration-count: 1; }
.adp-doll.react-cheer { --adp-anim: adp-react-cheer; --adp-dur: 0.9s; animation-iteration-count: 1; }
.adp-doll.react-shy { --adp-anim: adp-react-shy; --adp-dur: 0.88s; animation-iteration-count: 1; }
.adp-doll.react-point { --adp-anim: adp-react-point; --adp-dur: 0.8s; animation-iteration-count: 1; }

@media (prefers-reduced-motion: reduce) {
  .adp-doll,
  .adp-doll * {
    animation: none !important;
  }
}
</style>

<style>
/* Global keyframes: animation names are referenced through CSS variables (--adp-anim),
   which Vue scoped CSS does not rewrite to the scoped keyframes name. Keep them global. */
@keyframes adp-root-idle {
  0%, 100% { transform: translateY(0) scale(1); }
  50% { transform: translateY(-0.6em) scale(1.004); }
}
@keyframes adp-body-breathe {
  0%, 100% { transform: translateY(0) scale(1, 1); }
  50% { transform: translateY(-0.6em) scale(1.012, 1.018); }
}
@keyframes adp-torso-idle {
  0%, 100% { transform: rotate(0deg); }
  50% { transform: rotate(0.9deg); }
}
@keyframes adp-head-idle {
  0%, 100% { transform: rotate(0deg) translateY(0); }
  35% { transform: rotate(-2.6deg) translateY(-0.3em); }
  70% { transform: rotate(2.2deg) translateY(0.2em); }
}
@keyframes adp-blink {
  0%, 91%, 100% { transform: scaleY(1); }
  95% { transform: scaleY(0.12); }
}
@keyframes adp-arm-idle-l {
  0%, 100% { transform: rotate(5deg); }
  50% { transform: rotate(-3deg); }
}
@keyframes adp-arm-idle-r {
  0%, 100% { transform: rotate(-5deg); }
  50% { transform: rotate(3deg); }
}
@keyframes adp-forearm-idle {
  0%, 100% { transform: rotate(-3deg); }
  50% { transform: rotate(4deg); }
}
@keyframes adp-leg-idle-l {
  0%, 100% { transform: rotate(1deg); }
  50% { transform: rotate(0deg); }
}
@keyframes adp-leg-idle-r {
  0%, 100% { transform: rotate(-1deg); }
  50% { transform: rotate(0deg); }
}
@keyframes adp-shin-idle {
  0%, 100% { transform: rotate(0deg); }
  50% { transform: rotate(1deg); }
}
@keyframes adp-shadow-idle {
  0%, 100% { transform: scaleX(1); opacity: 0.82; }
  50% { transform: scaleX(0.92); opacity: 0.64; }
}
@keyframes adp-prop-float {
  0%, 100% { transform: translateY(0) rotate(0deg) scale(1); }
  50% { transform: translateY(-2px) rotate(8deg) scale(1.08); }
}
@keyframes adp-zzz {
  0% { transform: translate(0, 0) scale(0.82); opacity: 0; }
  30% { opacity: 0.92; }
  100% { transform: translate(6px, -13px) scale(1.12); opacity: 0; }
}
@keyframes adp-body-read {
  0%, 100% { transform: translateY(0) rotate(0deg); }
  50% { transform: translateY(-0.7em) rotate(1.2deg); }
}
@keyframes adp-head-read {
  0%, 100% { transform: rotate(7deg) translateY(0.8em); }
  50% { transform: rotate(11deg) translateY(1.2em); }
}
@keyframes adp-read-arm-l {
  0%, 100% { transform: rotate(-40deg); }
  50% { transform: rotate(-45deg); }
}
@keyframes adp-read-arm-r {
  0%, 100% { transform: rotate(38deg); }
  50% { transform: rotate(42deg); }
}
@keyframes adp-read-forearm-l {
  0%, 100% { transform: rotate(-62deg); }
  50% { transform: rotate(-68deg); }
}
@keyframes adp-read-forearm-r {
  0%, 100% { transform: rotate(55deg); }
  45% { transform: rotate(58deg); }
  55% { transform: rotate(78deg); }
  75% { transform: rotate(66deg); }
  100% { transform: rotate(55deg); }
}
@keyframes adp-body-write {
  0%, 100% { transform: translateY(0) rotate(0deg); }
  50% { transform: translateY(-0.5em) rotate(0.8deg); }
}
@keyframes adp-head-write {
  0%, 100% { transform: rotate(8deg) translateY(0.8em); }
  50% { transform: rotate(10.5deg) translateY(1em); }
}
@keyframes adp-write-arm-l {
  0%, 100% { transform: rotate(-32deg); }
  50% { transform: rotate(-30deg); }
}
@keyframes adp-write-arm-r {
  0%, 100% { transform: rotate(28deg); }
  50% { transform: rotate(31deg); }
}
@keyframes adp-write-forearm-l {
  0%, 100% { transform: rotate(-52deg); }
  50% { transform: rotate(-56deg); }
}
@keyframes adp-write-forearm-r {
  0% { transform: rotate(48deg); }
  25% { transform: rotate(68deg); }
  50% { transform: rotate(52deg); }
  75% { transform: rotate(72deg); }
  100% { transform: rotate(48deg); }
}
@keyframes adp-body-cook {
  0%, 100% { transform: translateY(0) rotate(0deg); }
  25% { transform: translateY(-0.8em) rotate(-1.2deg); }
  50% { transform: translateY(0) rotate(0deg); }
  75% { transform: translateY(-0.7em) rotate(1.2deg); }
}
@keyframes adp-head-cook {
  0%, 100% { transform: rotate(4deg); }
  50% { transform: rotate(7deg); }
}
@keyframes adp-cook-arm-l {
  0%, 100% { transform: rotate(-26deg); }
  50% { transform: rotate(-30deg); }
}
@keyframes adp-cook-arm-r {
  0%, 100% { transform: rotate(34deg); }
  50% { transform: rotate(38deg); }
}
@keyframes adp-cook-forearm-l {
  0%, 100% { transform: rotate(-42deg); }
  50% { transform: rotate(-48deg); }
}
@keyframes adp-cook-forearm-r {
  0% { transform: rotate(42deg); }
  25% { transform: rotate(62deg); }
  50% { transform: rotate(48deg); }
  75% { transform: rotate(68deg); }
  100% { transform: rotate(42deg); }
}
@keyframes adp-body-garden {
  0%, 100% { transform: translateY(0) scaleY(1) rotate(0deg); }
  50% { transform: translateY(1em) scaleY(0.955) rotate(2deg); }
}
@keyframes adp-head-garden {
  0%, 100% { transform: rotate(12deg) translateY(0.8em); }
  50% { transform: rotate(17deg) translateY(1.8em); }
}
@keyframes adp-garden-arm-l {
  0%, 100% { transform: rotate(-24deg); }
  50% { transform: rotate(-34deg); }
}
@keyframes adp-garden-arm-r {
  0%, 100% { transform: rotate(24deg); }
  50% { transform: rotate(36deg); }
}
@keyframes adp-garden-forearm-l {
  0%, 100% { transform: rotate(-12deg); }
  50% { transform: rotate(-34deg); }
}
@keyframes adp-garden-forearm-r {
  0%, 100% { transform: rotate(12deg); }
  50% { transform: rotate(34deg); }
}
@keyframes adp-body-craft {
  0%, 100% { transform: rotate(0deg) translateY(0); }
  50% { transform: rotate(1.4deg) translateY(-0.4em); }
}
@keyframes adp-head-craft {
  0%, 100% { transform: rotate(9deg); }
  50% { transform: rotate(6deg); }
}
@keyframes adp-craft-arm-l {
  0%, 100% { transform: rotate(-28deg); }
  50% { transform: rotate(-32deg); }
}
@keyframes adp-craft-forearm-l {
  0%, 100% { transform: rotate(-50deg); }
  50% { transform: rotate(-55deg); }
}
@keyframes adp-craft-arm-r {
  0% { transform: rotate(-45deg); }
  45% { transform: rotate(25deg); }
  55% { transform: rotate(22deg); }
  100% { transform: rotate(-45deg); }
}
@keyframes adp-craft-forearm-r {
  0% { transform: rotate(-70deg); }
  45% { transform: rotate(20deg); }
  55% { transform: rotate(18deg); }
  100% { transform: rotate(-70deg); }
}
@keyframes adp-body-meditate {
  0%, 100% { transform: translateY(0) scale(1); }
  50% { transform: translateY(-4em) scale(1.015); }
}
@keyframes adp-head-meditate {
  0%, 100% { transform: rotate(-2deg); }
  50% { transform: rotate(2deg); }
}
@keyframes adp-meditate-arm-l {
  0%, 100% { transform: rotate(8deg); }
  50% { transform: rotate(22deg); }
}
@keyframes adp-meditate-arm-r {
  0%, 100% { transform: rotate(-8deg); }
  50% { transform: rotate(-22deg); }
}
@keyframes adp-meditate-forearm-l {
  0%, 100% { transform: rotate(-8deg); }
  50% { transform: rotate(-30deg); }
}
@keyframes adp-meditate-forearm-r {
  0%, 100% { transform: rotate(8deg); }
  50% { transform: rotate(30deg); }
}
@keyframes adp-shadow-float {
  0%, 100% { transform: scaleX(1); opacity: 0.82; }
  50% { transform: scaleX(0.82); opacity: 0.55; }
}
@keyframes adp-body-rest {
  0%, 100% { transform: scaleY(1) translateY(0) rotate(0deg); }
  50% { transform: scaleY(0.952) translateY(0.8em) rotate(0.8deg); }
}
@keyframes adp-head-rest {
  0%, 100% { transform: rotate(4deg) translateY(0); }
  50% { transform: rotate(10deg) translateY(0.8em); }
}
@keyframes adp-rest-arm-l {
  0%, 100% { transform: rotate(10deg); }
  50% { transform: rotate(3deg); }
}
@keyframes adp-rest-arm-r {
  0%, 100% { transform: rotate(-10deg); }
  50% { transform: rotate(-3deg); }
}
@keyframes adp-rest-forearm {
  0%, 100% { transform: rotate(2deg); }
  50% { transform: rotate(-5deg); }
}
@keyframes adp-rest-shadow {
  0%, 100% { transform: scaleX(1); opacity: 0.82; }
  50% { transform: scaleX(0.93); opacity: 0.66; }
}
@keyframes adp-body-dream {
  0%, 100% { transform: translateY(0) rotate(-2deg) scale(1); }
  50% { transform: translateY(-4em) rotate(3deg) scale(1.012); }
}
@keyframes adp-head-dream {
  0%, 100% { transform: rotate(8deg); }
  50% { transform: rotate(16deg); }
}
@keyframes adp-dream-arm-l {
  0%, 100% { transform: rotate(8deg); }
  50% { transform: rotate(32deg); }
}
@keyframes adp-dream-arm-r {
  0%, 100% { transform: rotate(-8deg); }
  50% { transform: rotate(-32deg); }
}
@keyframes adp-dream-forearm-l {
  0%, 100% { transform: rotate(-8deg); }
  50% { transform: rotate(-28deg); }
}
@keyframes adp-dream-forearm-r {
  0%, 100% { transform: rotate(8deg); }
  50% { transform: rotate(28deg); }
}
@keyframes adp-dream-shadow {
  0%, 100% { transform: scaleX(1); opacity: 0.82; }
  50% { transform: scaleX(0.74); opacity: 0.45; }
}
@keyframes adp-dream-leg-l {
  0%, 100% { transform: rotate(2deg) translateY(0); }
  50% { transform: rotate(-4deg) translateY(-0.6em); }
}
@keyframes adp-dream-leg-r {
  0%, 100% { transform: rotate(-2deg) translateY(0); }
  50% { transform: rotate(4deg) translateY(0.4em); }
}
@keyframes adp-dream-shin {
  0%, 100% { transform: rotate(2deg); }
  50% { transform: rotate(12deg); }
}
@keyframes adp-dream-shin-r {
  0%, 100% { transform: rotate(2deg); }
  50% { transform: rotate(6deg); }
}
@keyframes adp-body-wander {
  0%, 100% { transform: translateY(0) rotate(0deg); }
  25% { transform: translateY(-1em) rotate(-1.2deg); }
  50% { transform: translateY(0) rotate(0deg); }
  75% { transform: translateY(-1em) rotate(1.2deg); }
}
@keyframes adp-head-wander {
  0%, 100% { transform: rotate(-5deg); }
  33% { transform: rotate(4deg); }
  66% { transform: rotate(7deg); }
}
@keyframes adp-wander-arm-l {
  0%, 100% { transform: rotate(-22deg); }
  50% { transform: rotate(20deg); }
}
@keyframes adp-wander-arm-r {
  0%, 100% { transform: rotate(22deg); }
  50% { transform: rotate(-20deg); }
}
@keyframes adp-wander-forearm-l {
  0%, 100% { transform: rotate(-12deg); }
  50% { transform: rotate(-28deg); }
}
@keyframes adp-wander-forearm-r {
  0%, 100% { transform: rotate(28deg); }
  50% { transform: rotate(12deg); }
}
@keyframes adp-wander-leg-l {
  0%, 100% { transform: rotate(10deg) translateY(0); }
  25% { transform: rotate(2deg) translateY(-0.6em); }
  50% { transform: rotate(-10deg) translateY(0); }
  75% { transform: rotate(0deg) translateY(0); }
}
@keyframes adp-wander-leg-r {
  0%, 100% { transform: rotate(-10deg) translateY(0); }
  25% { transform: rotate(0deg) translateY(0); }
  50% { transform: rotate(10deg) translateY(0); }
  75% { transform: rotate(2deg) translateY(-0.6em); }
}
@keyframes adp-wander-shin-l {
  0%, 100% { transform: rotate(4deg); }
  25% { transform: rotate(24deg); }
  50% { transform: rotate(4deg); }
  75% { transform: rotate(2deg); }
}
@keyframes adp-wander-shin-r {
  0%, 100% { transform: rotate(4deg); }
  25% { transform: rotate(2deg); }
  50% { transform: rotate(4deg); }
  75% { transform: rotate(24deg); }
}
@keyframes adp-wander-shadow {
  0%, 100% { transform: scaleX(1); opacity: 0.82; }
  25%, 75% { transform: scaleX(0.88); opacity: 0.64; }
}
@keyframes adp-body-observe {
  0%, 100% { transform: rotate(-1.5deg); }
  50% { transform: rotate(1.5deg); }
}
@keyframes adp-head-observe {
  0%, 100% { transform: rotate(-12deg); }
  30% { transform: rotate(2deg); }
  60% { transform: rotate(12deg); }
  90% { transform: rotate(0deg); }
}
@keyframes adp-observe-arm-l {
  0%, 100% { transform: rotate(16deg); }
  50% { transform: rotate(20deg); }
}
@keyframes adp-observe-arm-r {
  0%, 100% { transform: rotate(-16deg); }
  50% { transform: rotate(-20deg); }
}
@keyframes adp-observe-forearm-l {
  0%, 100% { transform: rotate(-48deg); }
  50% { transform: rotate(-55deg); }
}
@keyframes adp-observe-forearm-r {
  0%, 100% { transform: rotate(48deg); }
  50% { transform: rotate(55deg); }
}
@keyframes adp-observe-leg-l {
  0%, 100% { transform: rotate(1deg); }
  50% { transform: rotate(3deg); }
}
@keyframes adp-observe-leg-r {
  0%, 100% { transform: rotate(-2deg); }
  50% { transform: rotate(0deg); }
}
@keyframes adp-react-wave {
  0%, 100% { transform: rotate(0deg) translateY(0); }
  20% { transform: rotate(-12deg) translateY(-2em); }
  40% { transform: rotate(10deg); }
  60% { transform: rotate(-8deg); }
  80% { transform: rotate(6deg); }
}
@keyframes adp-react-hop {
  0%, 100% { transform: translateY(0) scale(1); }
  30% { transform: translateY(-12em) scale(1.06); }
  55% { transform: translateY(0) scale(0.96, 1.03); }
  75% { transform: translateY(-4em); }
}
@keyframes adp-react-spin {
  0% { transform: rotate(0deg) scale(1); }
  50% { transform: translateY(-6em) rotate(180deg) scale(1.05); }
  100% { transform: rotate(360deg) scale(1); }
}
@keyframes adp-react-bow {
  0%, 100% { transform: rotate(0deg) translateY(0); }
  35% { transform: translateY(4em) rotate(12deg) scaleY(0.94); }
  70% { transform: rotate(-4deg); }
}

@keyframes adp-move-shift {
  0%, 100% { transform: translateY(0) scale(1); }
  35% { transform: translateY(4em) scale(0.985, 0.98); }
  65% { transform: translateY(-2.5em) scale(1.01); }
}
@keyframes adp-gest-torso-sway {
  0%, 100% { transform: rotate(-1.5deg); }
  50% { transform: rotate(1.8deg); }
}
@keyframes adp-gest-body-sway-l {
  0%, 100% { transform: translateX(0) rotate(0deg); }
  50% { transform: translateX(-0.9em) rotate(-2.2deg); }
}
@keyframes adp-gest-body-sway-r {
  0%, 100% { transform: translateX(0) rotate(0deg); }
  50% { transform: translateX(0.9em) rotate(2.2deg); }
}
@keyframes adp-gest-body-bob {
  0%, 100% { transform: translateY(0) scale(1); }
  25% { transform: translateY(-1.4em) scale(1.01); }
  50% { transform: translateY(0) scale(1); }
  75% { transform: translateY(-1.1em) scale(1.008); }
}
@keyframes adp-gest-body-lean {
  0%, 100% { transform: translateY(0.3em) rotate(1.8deg); }
  50% { transform: translateY(1.2em) rotate(3.4deg); }
}
@keyframes adp-gest-body-tiptoe {
  0%, 100% { transform: translateY(0) scaleY(1); }
  50% { transform: translateY(-2.2em) scaleY(1.025); }
}
@keyframes adp-gest-head-nod {
  0%, 100% { transform: rotate(3deg) translateY(0.3em); }
  45% { transform: rotate(9deg) translateY(1.4em); }
  65% { transform: rotate(5deg) translateY(0.8em); }
}
@keyframes adp-gest-head-tilt-l {
  0%, 100% { transform: rotate(-7deg) translateY(0.2em); }
  50% { transform: rotate(-11deg) translateY(0.6em); }
}
@keyframes adp-gest-head-tilt-r {
  0%, 100% { transform: rotate(9deg) translateY(0.2em); }
  50% { transform: rotate(13deg) translateY(0.6em); }
}
@keyframes adp-gest-head-up {
  0%, 100% { transform: rotate(-8deg) translateY(-0.4em); }
  50% { transform: rotate(-12deg) translateY(-1.2em); }
}
@keyframes adp-gest-head-glance {
  0%, 100% { transform: rotate(-5deg) translateY(0); }
  35% { transform: rotate(-8deg) translateY(0.2em); }
  68% { transform: rotate(8deg) translateY(0.2em); }
}
@keyframes adp-gest-arm-l-high {
  0%, 100% { transform: rotate(-148deg); }
  50% { transform: rotate(-158deg); }
}
@keyframes adp-gest-arm-r-high {
  0%, 100% { transform: rotate(148deg); }
  50% { transform: rotate(158deg); }
}
@keyframes adp-gest-forearm-wave-l {
  0%, 100% { transform: rotate(-45deg); }
  50% { transform: rotate(-85deg); }
}
@keyframes adp-gest-forearm-wave-r {
  0%, 100% { transform: rotate(45deg); }
  50% { transform: rotate(85deg); }
}
@keyframes adp-gest-arm-l-out {
  0%, 100% { transform: rotate(16deg); }
  50% { transform: rotate(26deg); }
}
@keyframes adp-gest-arm-r-out {
  0%, 100% { transform: rotate(-16deg); }
  50% { transform: rotate(-26deg); }
}
@keyframes adp-gest-leg-tap-l {
  0%, 100% { transform: rotate(1deg); }
  40% { transform: rotate(7deg); }
  55% { transform: rotate(2deg); }
}
@keyframes adp-gest-leg-tap-r {
  0%, 100% { transform: rotate(-1deg); }
  40% { transform: rotate(-7deg); }
  55% { transform: rotate(-2deg); }
}
@keyframes adp-gest-shin-bounce-l {
  0%, 100% { transform: rotate(0deg); }
  45% { transform: rotate(8deg); }
}
@keyframes adp-gest-shin-bounce-r {
  0%, 100% { transform: rotate(0deg); }
  45% { transform: rotate(-8deg); }
}
@keyframes adp-gest-prop-sway {
  0%, 100% { transform: rotate(-8deg) translateY(0); }
  50% { transform: rotate(12deg) translateY(-2px) scale(1.06); }
}
@keyframes adp-react-nod {
  0%, 100% { transform: rotate(0deg) translateY(0); }
  30% { transform: rotate(7deg) translateY(2.2em); }
  55% { transform: rotate(-2deg) translateY(-0.8em); }
  75% { transform: rotate(5deg) translateY(1.6em); }
}
@keyframes adp-react-cheer {
  0%, 100% { transform: translateY(0) scale(1); }
  25% { transform: translateY(-7em) scale(1.03) rotate(-2deg); }
  50% { transform: translateY(0) scale(0.98, 1.02); }
  72% { transform: translateY(-9em) scale(1.03, 1.04) rotate(2deg); }
}
@keyframes adp-react-shy {
  0%, 100% { transform: rotate(0deg) translateX(0); }
  35% { transform: rotate(-4deg) translateX(-2em) scale(0.98); }
  65% { transform: rotate(4deg) translateX(2em) scale(0.98); }
}
@keyframes adp-react-point {
  0%, 100% { transform: translateX(0) rotate(0deg); }
  35% { transform: translateX(3em) rotate(2deg); }
  70% { transform: translateX(1.5em) rotate(-1deg); }
}
</style>
