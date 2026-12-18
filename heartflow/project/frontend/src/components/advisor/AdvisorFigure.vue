<template>
  <span
    class="adp-doll"
    :class="[`act-${activity}`, `adp-doll--${size}`, reaction ? `react-${reaction}` : '']"
    :style="{ '--doll-phase': `${delay}s`, '--doll-color': dollColor }"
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
import { computed, onBeforeUnmount, ref } from 'vue'
import { ACTIVITY_META } from '../../modules/advisor/types'
import type { ActivityType } from '../../modules/advisor/types'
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

// 点击小人触发不同反应动画：挥手 / 蹦跳 / 转圈 / 鞠躬，循环轮换
const REACTIONS = ['wave', 'hop', 'spin', 'bow'] as const
let reactionIndex = 0
let reactionTimer: ReturnType<typeof setTimeout> | null = null
const reaction = ref('')
function react(e?: Event) {
  if (!props.interactive) return
  if (e) e.stopPropagation()
  reaction.value = REACTIONS[reactionIndex % REACTIONS.length]
  reactionIndex += 1
  if (reactionTimer) clearTimeout(reactionTimer)
  reactionTimer = setTimeout(() => {
    reaction.value = ''
    reactionTimer = null
  }, 860)
}
onBeforeUnmount(() => {
  if (reactionTimer) clearTimeout(reactionTimer)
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
   基础待机动作（会呼吸、会眨眼、手臂轻摆）
   ============================================================ */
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

/* ============================================================
   阅读：身体随呼吸轻晃，低头看书，双臂抬起捧书，右手翻页
   ============================================================ */
.act-reading .adp-body { --adp-anim: adp-body-read; --adp-dur: 3.4s; }
.act-reading .adp-head { --adp-anim: adp-head-read; --adp-dur: 3.4s; }
.act-reading .adp-arm--l { --adp-anim: adp-read-arm-l; --adp-dur: 3.4s; }
.act-reading .adp-arm--r { --adp-anim: adp-read-arm-r; --adp-dur: 3.4s; }
.act-reading .adp-arm--l .adp-forearm { --adp-anim: adp-read-forearm-l; --adp-dur: 3.4s; }
.act-reading .adp-arm--r .adp-forearm { --adp-anim: adp-read-forearm-r; --adp-dur: 2.3s; }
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

/* ============================================================
   写作：左手按纸，右手腕快速书写，头随笔画轻点
   ============================================================ */
.act-writing .adp-body { --adp-anim: adp-body-write; --adp-dur: 0.95s; }
.act-writing .adp-head { --adp-anim: adp-head-write; --adp-dur: 0.95s; }
.act-writing .adp-arm--l { --adp-anim: adp-write-arm-l; --adp-dur: 1.9s; }
.act-writing .adp-arm--r { --adp-anim: adp-write-arm-r; --adp-dur: 0.5s; }
.act-writing .adp-arm--l .adp-forearm { --adp-anim: adp-write-forearm-l; --adp-dur: 1.9s; }
.act-writing .adp-arm--r .adp-forearm { --adp-anim: adp-write-forearm-r; --adp-dur: 0.5s; }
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

/* ============================================================
   烹饪：颠勺、搅拌，身体有节奏地轻弹，头看锅
   ============================================================ */
.act-cooking .adp-body { --adp-anim: adp-body-cook; --adp-dur: 1.05s; }
.act-cooking .adp-head { --adp-anim: adp-head-cook; --adp-dur: 1.05s; }
.act-cooking .adp-arm--l { --adp-anim: adp-cook-arm-l; --adp-dur: 1.05s; }
.act-cooking .adp-arm--r { --adp-anim: adp-cook-arm-r; --adp-dur: 1.05s; }
.act-cooking .adp-arm--l .adp-forearm { --adp-anim: adp-cook-forearm-l; --adp-dur: 1.05s; }
.act-cooking .adp-arm--r .adp-forearm { --adp-anim: adp-cook-forearm-r; --adp-dur: 0.85s; }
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

/* ============================================================
   园艺：下蹲弯腰、双手培土，头看地面
   ============================================================ */
.act-gardening .adp-body { --adp-anim: adp-body-garden; --adp-dur: 2.6s; }
.act-gardening .adp-head { --adp-anim: adp-head-garden; --adp-dur: 2.6s; }
.act-gardening .adp-arm--l { --adp-anim: adp-garden-arm-l; --adp-dur: 2.6s; }
.act-gardening .adp-arm--r { --adp-anim: adp-garden-arm-r; --adp-dur: 2.6s; }
.act-gardening .adp-arm--l .adp-forearm { --adp-anim: adp-garden-forearm-l; --adp-dur: 2.6s; }
.act-gardening .adp-arm--r .adp-forearm { --adp-anim: adp-garden-forearm-r; --adp-dur: 2.6s; }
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

/* ============================================================
   匠作：右臂举锤落下敲击，左手扶住工件，身体前倾
   ============================================================ */
.act-crafting .adp-body { --adp-anim: adp-body-craft; --adp-dur: 0.7s; }
.act-crafting .adp-head { --adp-anim: adp-head-craft; --adp-dur: 0.7s; }
.act-crafting .adp-arm--l { --adp-anim: adp-craft-arm-l; --adp-dur: 0.7s; }
.act-crafting .adp-arm--r { --adp-anim: adp-craft-arm-r; --adp-dur: 0.7s; }
.act-crafting .adp-arm--l .adp-forearm { --adp-anim: adp-craft-forearm-l; --adp-dur: 0.7s; }
.act-crafting .adp-arm--r .adp-forearm { --adp-anim: adp-craft-forearm-r; --adp-dur: 0.7s; }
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

/* ============================================================
   冥想：闭眼、身体缓慢悬浮，双臂打开、前臂舒展
   ============================================================ */
.act-meditating .adp-body { --adp-anim: adp-body-meditate; --adp-dur: 4.6s; }
.act-meditating .adp-head { --adp-anim: adp-head-meditate; --adp-dur: 4.6s; }
.act-meditating .adp-arm--l { --adp-anim: adp-meditate-arm-l; --adp-dur: 4.6s; }
.act-meditating .adp-arm--r { --adp-anim: adp-meditate-arm-r; --adp-dur: 4.6s; }
.act-meditating .adp-arm--l .adp-forearm { --adp-anim: adp-meditate-forearm-l; --adp-dur: 4.6s; }
.act-meditating .adp-arm--r .adp-forearm { --adp-anim: adp-meditate-forearm-r; --adp-dur: 4.6s; }
.act-meditating .adp-shadow { --adp-anim: adp-shadow-float; --adp-dur: 4.6s; }
.act-meditating .adp-eyes,
.act-resting .adp-eyes,
.act-dreaming .adp-eyes {
  animation: none;
  transform: scaleY(0.3) scaleX(1.18);
  opacity: 0.85;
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

/* ============================================================
   休息：闭眼、垂头、深呼吸，手臂自然垂落
   ============================================================ */
.act-resting .adp-body { --adp-anim: adp-body-rest; --adp-dur: 4.8s; }
.act-resting .adp-head { --adp-anim: adp-head-rest; --adp-dur: 4.8s; }
.act-resting .adp-arm--l { --adp-anim: adp-rest-arm-l; --adp-dur: 4.8s; }
.act-resting .adp-arm--r { --adp-anim: adp-rest-arm-r; --adp-dur: 4.8s; }
.act-resting .adp-arm--l .adp-forearm,
.act-resting .adp-arm--r .adp-forearm { --adp-anim: adp-rest-forearm; --adp-dur: 4.8s; }
.act-resting .adp-shadow { --adp-anim: adp-rest-shadow; --adp-dur: 4.8s; }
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

/* ============================================================
   入梦：闭眼、侧头、像羽毛一样上下漂浮，双臂轻轻张开
   ============================================================ */
.act-dreaming .adp-body { --adp-anim: adp-body-dream; --adp-dur: 5.2s; }
.act-dreaming .adp-head { --adp-anim: adp-head-dream; --adp-dur: 5.2s; }
.act-dreaming .adp-arm--l { --adp-anim: adp-dream-arm-l; --adp-dur: 5.2s; }
.act-dreaming .adp-arm--r { --adp-anim: adp-dream-arm-r; --adp-dur: 5.2s; }
.act-dreaming .adp-arm--l .adp-forearm { --adp-anim: adp-dream-forearm-l; --adp-dur: 5.2s; }
.act-dreaming .adp-arm--r .adp-forearm { --adp-anim: adp-dream-forearm-r; --adp-dur: 5.2s; }
.act-dreaming .adp-shadow { --adp-anim: adp-dream-shadow; --adp-dur: 5.2s; }
.act-dreaming .adp-leg--l { --adp-anim: adp-dream-leg-l; --adp-dur: 5.2s; }
.act-dreaming .adp-leg--r { --adp-anim: adp-dream-leg-r; --adp-dur: 5.2s; }
.act-dreaming .adp-leg--l .adp-shin { --adp-anim: adp-dream-shin; --adp-dur: 5.2s; }
.act-dreaming .adp-leg--r .adp-shin { --adp-anim: adp-dream-shin-r; --adp-dur: 5.2s; }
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

/* ============================================================
   漫步：迈步摆臂——大腿交替前后摆动、小腿抬脚，身体起伏、左右张望
   ============================================================ */
.act-wandering .adp-body { --adp-anim: adp-body-wander; --adp-dur: 1.05s; }
.act-wandering .adp-head { --adp-anim: adp-head-wander; --adp-dur: 2.1s; }
.act-wandering .adp-arm--l { --adp-anim: adp-wander-arm-l; --adp-dur: 1.05s; }
.act-wandering .adp-arm--r { --adp-anim: adp-wander-arm-r; --adp-dur: 1.05s; }
.act-wandering .adp-arm--l .adp-forearm { --adp-anim: adp-wander-forearm-l; --adp-dur: 1.05s; }
.act-wandering .adp-arm--r .adp-forearm { --adp-anim: adp-wander-forearm-r; --adp-dur: 1.05s; }
.act-wandering .adp-leg--l { --adp-anim: adp-wander-leg-l; --adp-dur: 1.05s; }
.act-wandering .adp-leg--r { --adp-anim: adp-wander-leg-r; --adp-dur: 1.05s; }
.act-wandering .adp-leg--l .adp-shin { --adp-anim: adp-wander-shin-l; --adp-dur: 1.05s; }
.act-wandering .adp-leg--r .adp-shin { --adp-anim: adp-wander-shin-r; --adp-dur: 1.05s; }
.act-wandering .adp-shadow { --adp-anim: adp-wander-shadow; --adp-dur: 1.05s; }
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

/* ============================================================
   观察：背手前倾、左右巡视，重心在双腿间缓慢移动
   ============================================================ */
.act-observing .adp-body { --adp-anim: adp-body-observe; --adp-dur: 4.2s; }
.act-observing .adp-head { --adp-anim: adp-head-observe; --adp-dur: 4.2s; }
.act-observing .adp-arm--l { --adp-anim: adp-observe-arm-l; --adp-dur: 4.2s; }
.act-observing .adp-arm--r { --adp-anim: adp-observe-arm-r; --adp-dur: 4.2s; }
.act-observing .adp-arm--l .adp-forearm { --adp-anim: adp-observe-forearm-l; --adp-dur: 4.2s; }
.act-observing .adp-arm--r .adp-forearm { --adp-anim: adp-observe-forearm-r; --adp-dur: 4.2s; }
.act-observing .adp-leg--l { --adp-anim: adp-observe-leg-l; --adp-dur: 4.2s; }
.act-observing .adp-leg--r { --adp-anim: adp-observe-leg-r; --adp-dur: 4.2s; }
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

/* ============================================================
   点击互动反应：单次播放（覆盖无限循环）
   ============================================================ */
.adp-doll.react-wave { --adp-anim: adp-react-wave; --adp-dur: 0.8s; animation-iteration-count: 1; }
.adp-doll.react-hop { --adp-anim: adp-react-hop; --adp-dur: 0.75s; animation-iteration-count: 1; }
.adp-doll.react-spin { --adp-anim: adp-react-spin; --adp-dur: 0.85s; animation-iteration-count: 1; }
.adp-doll.react-bow { --adp-anim: adp-react-bow; --adp-dur: 0.8s; animation-iteration-count: 1; }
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

@media (prefers-reduced-motion: reduce) {
  .adp-doll,
  .adp-doll * {
    animation: none !important;
  }
}
</style>