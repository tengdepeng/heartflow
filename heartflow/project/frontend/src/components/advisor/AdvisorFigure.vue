<template>
  <span
    class="adp-doll"
    :class="[`act-${activity}`, `adp-doll--${size}`, reaction ? `react-${reaction}` : '']"
    :style="{ '--adp-delay': `${delay}s`, '--doll-color': dollColor }"
    :role="interactive ? 'button' : undefined"
    :tabindex="interactive ? 0 : undefined"
    :aria-label="interactive ? `点点${label}，看看小人反应` : `${label}：${activityLabel}`"
    :title="interactive ? '点我看看小人反应' : `${label} · ${activityLabel}`"
    @click="react"
    @keydown.enter.prevent="react"
    @keydown.space.prevent="react"
  >
    <span class="adp-doll-accessory" aria-hidden="true">{{ activityIcon }}</span>
    <span class="adp-doll-head">
      <img v-if="avatarSrc" class="adp-doll-img" :src="avatarSrc" alt="" draggable="false" />
      <span v-else class="adp-doll-glyph" aria-hidden="true">{{ glyph }}</span>
    </span>
    <span class="adp-doll-body" aria-hidden="true">
      <span class="adp-doll-arm adp-doll-arm--left" />
      <span class="adp-doll-arm adp-doll-arm--right" />
    </span>
    <span v-if="showZzz" class="adp-doll-zzz" aria-hidden="true">z</span>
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
.adp-doll {
  --doll-color: #c9a56f;
  --adp-delay: 0s;
  --adp-anim: adp-breathe;
  --adp-dur: 3.8s;
  --adp-ease: ease-in-out;
  position: relative;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  width: 34px;
  height: 46px;
  flex: none;
  vertical-align: middle;
  cursor: pointer;
  transform-origin: 50% 92%;
  outline: none;
}
.adp-doll--sm {
  width: 26px;
  height: 36px;
}
.adp-doll:focus-visible {
  filter: drop-shadow(0 0 3px var(--accent, #d8a866));
}
.adp-doll-head {
  position: relative;
  z-index: 2;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--doll-color) 72%, white);
  background: color-mix(in srgb, var(--doll-color) 26%, transparent);
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.16);
}
.adp-doll--sm .adp-doll-head {
  width: 14px;
  height: 14px;
}
.adp-doll-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 50%;
}
.adp-doll-glyph {
  font-size: 12px;
  line-height: 1;
}
.adp-doll--sm .adp-doll-glyph {
  font-size: 9px;
}
.adp-doll-body {
  position: relative;
  z-index: 1;
  width: 14px;
  height: 17px;
  margin-top: -2px;
  border-radius: 7px 7px 6px 6px;
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--doll-color) 88%, white),
    color-mix(in srgb, var(--doll-color) 64%, black)
  );
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25);
}
.adp-doll--sm .adp-doll-body {
  width: 10px;
  height: 13px;
  margin-top: -1px;
}
.adp-doll-arm {
  position: absolute;
  top: 4px;
  width: 4px;
  height: 9px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--doll-color) 78%, black);
  transform-origin: 50% 0;
  transition: transform var(--hf-motion-md, .25s) var(--hf-ease-base, ease);
}
.adp-doll--sm .adp-doll-arm {
  top: 3px;
  width: 3px;
  height: 7px;
}
.adp-doll-arm--left { left: -3px; transform: rotate(18deg); }
.adp-doll-arm--right { right: -3px; transform: rotate(-18deg); }

/* 活动姿态：只改手臂静态角度，不增加动画开销 */
.act-reading .adp-doll-arm--left { transform: rotate(52deg); }
.act-reading .adp-doll-arm--right { transform: rotate(-52deg); }
.act-writing .adp-doll-arm--right { transform: rotate(-64deg); }
.act-cooking .adp-doll-arm--left { transform: rotate(38deg); }
.act-cooking .adp-doll-arm--right { transform: rotate(-38deg); }
.act-meditating .adp-doll-arm--left { transform: rotate(28deg); }
.act-meditating .adp-doll-arm--right { transform: rotate(-28deg); }
.act-gardening .adp-doll-arm--right { transform: rotate(32deg); }
.act-crafting .adp-doll-arm--right { transform: rotate(-74deg); }

.adp-doll-accessory {
  --adp-anim: adp-accessory-float;
  --adp-dur: 2.8s;
  --adp-ease: ease-in-out;
  position: absolute;
  top: -4px;
  right: -5px;
  z-index: 3;
  font-size: 12px;
  line-height: 1;
  pointer-events: none;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.25));
}
.adp-doll--sm .adp-doll-accessory {
  top: -3px;
  right: -4px;
  font-size: 9px;
}
.adp-doll-zzz {
  --adp-anim: adp-zzz;
  --adp-dur: 2.4s;
  --adp-ease: ease-out;
  position: absolute;
  top: 0;
  left: -2px;
  z-index: 0;
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
  color: var(--doll-color);
  pointer-events: none;
}

/* 单一无限动画声明 + 活动变量切换；所有 keyframes 只动 transform / opacity */
.adp-doll,
.adp-doll-accessory,
.adp-doll-zzz {
  animation: var(--adp-anim) var(--adp-dur) var(--adp-ease) infinite var(--adp-delay);
  will-change: transform;
}

.adp-doll.act-reading { --adp-anim: adp-read; --adp-dur: 3.2s; }
.adp-doll.act-writing { --adp-anim: adp-write; --adp-dur: 0.95s; }
.adp-doll.act-meditating { --adp-anim: adp-meditate; --adp-dur: 4.6s; }
.adp-doll.act-cooking { --adp-anim: adp-cook; --adp-dur: 1.05s; }
.adp-doll.act-gardening { --adp-anim: adp-garden; --adp-dur: 2.6s; }
.adp-doll.act-crafting { --adp-anim: adp-craft; --adp-dur: 0.85s; }
.adp-doll.act-resting { --adp-anim: adp-rest; --adp-dur: 4.8s; }
.adp-doll.act-wandering { --adp-anim: adp-wander; --adp-dur: 3.4s; }
.adp-doll.act-observing { --adp-anim: adp-observe; --adp-dur: 3.1s; }
.adp-doll.act-dreaming { --adp-anim: adp-dream; --adp-dur: 5.2s; }

/* 点击互动反应：单次播放 */
.adp-doll.react-wave { --adp-anim: adp-react-wave; --adp-dur: 0.8s; animation-iteration-count: 1; }
.adp-doll.react-hop { --adp-anim: adp-react-hop; --adp-dur: 0.75s; animation-iteration-count: 1; }
.adp-doll.react-spin { --adp-anim: adp-react-spin; --adp-dur: 0.85s; animation-iteration-count: 1; }
.adp-doll.react-bow { --adp-anim: adp-react-bow; --adp-dur: 0.8s; animation-iteration-count: 1; }

@keyframes adp-breathe {
  0%, 100% { transform: translateY(0) scale(1); }
  50% { transform: translateY(-2px) scale(1.02); }
}
@keyframes adp-read {
  0%, 100% { transform: rotate(-1.6deg) translateY(0); }
  50% { transform: rotate(1.6deg) translateY(-1.5px); }
}
@keyframes adp-write {
  0%, 100% { transform: translate(0, 0) rotate(-1deg); }
  25% { transform: translate(1px, -1px) rotate(1.8deg); }
  50% { transform: translate(-0.5px, 0) rotate(-1.4deg); }
  75% { transform: translate(1px, 0) rotate(1.2deg); }
}
@keyframes adp-meditate {
  0%, 100% { transform: translateY(0) scale(1); }
  50% { transform: translateY(-4px) scale(1.025); }
}
@keyframes adp-cook {
  0%, 100% { transform: translateY(0) rotate(0); }
  25% { transform: translateY(-4px) rotate(-4deg); }
  50% { transform: translateY(0) rotate(0); }
  75% { transform: translateY(-3px) rotate(4deg); }
}
@keyframes adp-garden {
  0%, 100% { transform: translateY(0) rotate(0); }
  50% { transform: translateY(2px) rotate(-7deg) scaleY(0.96); }
}
@keyframes adp-craft {
  0%, 100% { transform: rotate(0) translateY(0); }
  20% { transform: rotate(-5deg) translateY(-1px); }
  40% { transform: rotate(3deg) translateY(0); }
  60% { transform: rotate(-4deg) translateY(-1px); }
  80% { transform: rotate(2deg); }
}
@keyframes adp-rest {
  0%, 100% { transform: translateY(0) scale(1); }
  50% { transform: translateY(1px) scale(1.015); }
}
@keyframes adp-wander {
  0% { transform: translateX(-4px); }
  50% { transform: translateX(4px) translateY(-2px); }
  100% { transform: translateX(-4px); }
}
@keyframes adp-observe {
  0%, 100% { transform: rotate(-4deg); }
  40% { transform: rotate(7deg) translateY(-1px); }
  70% { transform: rotate(-6deg); }
}
@keyframes adp-dream {
  0%, 100% { transform: translateY(0) rotate(-2deg); }
  50% { transform: translateY(-6px) rotate(3deg); }
}
@keyframes adp-accessory-float {
  0%, 100% { transform: translateY(0) rotate(0) scale(1); }
  50% { transform: translateY(-3px) rotate(8deg) scale(1.08); }
}
@keyframes adp-zzz {
  0% { transform: translate(0, 0) scale(0.85); opacity: 0; }
  30% { opacity: 0.9; }
  100% { transform: translate(5px, -10px) scale(1.1); opacity: 0; }
}
@keyframes adp-react-wave {
  0%, 100% { transform: rotate(0) translateY(0); }
  20% { transform: rotate(-12deg) translateY(-2px); }
  40% { transform: rotate(10deg); }
  60% { transform: rotate(-8deg); }
  80% { transform: rotate(6deg); }
}
@keyframes adp-react-hop {
  0%, 100% { transform: translateY(0) scale(1); }
  30% { transform: translateY(-12px) scale(1.08); }
  55% { transform: translateY(0) scale(0.96); }
  75% { transform: translateY(-4px); }
}
@keyframes adp-react-spin {
  0% { transform: rotate(0) scale(1); }
  50% { transform: translateY(-6px) rotate(180deg) scale(1.05); }
  100% { transform: rotate(360deg) scale(1); }
}
@keyframes adp-react-bow {
  0%, 100% { transform: rotate(0) translateY(0); }
  35% { transform: translateY(4px) rotate(12deg) scaleY(0.94); }
  70% { transform: rotate(-4deg); }
}

@media (prefers-reduced-motion: reduce) {
  .adp-doll,
  .adp-doll-accessory,
  .adp-doll-zzz {
    animation: none;
  }
}
</style>