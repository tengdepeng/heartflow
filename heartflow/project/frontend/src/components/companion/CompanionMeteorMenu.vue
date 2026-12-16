<!-- 幕僚流星径向菜单 · 三形态共享表现层
     从 MirrorSelf 原样抽取 DOM/CSS（点珠展开的暖琥珀流星环）。
     宿主只需传入 items/center/firedKey 并处理 @select，即可得到与应用内球完全一致的菜单观感。
     应用内球（MirrorSelf）与桌面独立窗（DesktopCompanionWindowView）共用本组件。
     注意：keyframes 放本组件 scoped 内即可——模板与样式同处一组件，Vue 重命名一致，不会跨组件失配。 -->
<template>
  <Teleport to="body">
    <div v-if="open" class="ms-meteor-layer" @keydown.esc.stop.prevent="$emit('close')">
      <div class="ms-meteor-center" :style="{ left: center.x + 'px', top: center.y + 'px' }">
        <div class="ms-meteor-flash" />
      </div>
      <div
        class="ms-meteor-ring"
        role="menu"
        aria-label="幕僚快捷功能"
        :style="{ left: center.x + 'px', top: center.y + 'px' }"
      >
        <div
          v-for="m in items"
          :key="m.key"
          class="ms-meteor"
          :class="{ fired: firedKey === m.key }"
          :style="styleOf(m)"
          :title="m.desc"
          :aria-label="m.name + '：' + m.desc"
          role="menuitem"
          tabindex="0"
          @click.stop="$emit('select', m)"
          @keydown.enter.stop.prevent="$emit('select', m)"
          @keydown.space.stop.prevent="$emit('select', m)"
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
</template>

<script setup lang="ts">
import { watch } from 'vue'
import { meteorStyleOf, type IMeteorItem } from './companion-meteor-geometry'

const props = defineProps<{
  open: boolean
  items: IMeteorItem[]
  center: { x: number; y: number }
  firedKey: string | null
  /** 触发者元素：关闭菜单且焦点仍在菜单内时归还于此（键盘可达，零鼠标交互变化）。 */
  trigger?: HTMLElement | null
}>()
defineEmits<{
  (e: 'select', m: IMeteorItem): void
  (e: 'close'): void
}>()

const styleOf = meteorStyleOf

// 焦点归还：记录展开前焦点；关闭时若焦点落在菜单内（键盘用户），归还触发者。
// 不主动抢焦点到首项——保持鼠标点珠展开后原交互零变化，键盘用户仍可 Tab 进入 menu。
let focusBefore: HTMLElement | null = null
watch(() => props.open, (now, was) => {
  if (now && !was) {
    focusBefore = document.activeElement instanceof HTMLElement ? document.activeElement : null
  } else if (!now && was) {
    const active = document.activeElement
    if (active instanceof HTMLElement && active.closest('.ms-meteor-layer')) {
      ;(props.trigger ?? focusBefore)?.focus?.()
    }
    focusBefore = null
  }
})
</script>

<style scoped>
/* ========== 流星径向菜单（点珠唤起，暖琥珀） — 与 MirrorSelf 原样式逐字一致 ========== */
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
  outline: none;
}
.ms-meteor:focus-visible .ms-head {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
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
  animation: ms-bob var(--bobdur, 4s) infinite;
  animation-delay: var(--bobdelay, 0s);
  will-change: transform;
  pointer-events: none;
}
@keyframes ms-bob {
  0% {
    transform: translate(0, 0) rotate(0deg);
    animation-timing-function: var(--hf-ease-smooth);
  }
  50% {
    transform: translate(var(--bobx, 3px), calc(-1 * var(--boby, 14px))) rotate(var(--bobrot, 3deg));
    animation-timing-function: cubic-bezier(0.64, 0, 0.78, 0);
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
  background: radial-gradient(circle, rgba(var(--hf-accent-rgb, 212,165,116), 0.35), transparent 70%);
  opacity: 0;
  transform: scale(1);
  transition: opacity var(--hf-motion-xl) var(--hf-ease-base), transform var(--hf-motion-xl) var(--hf-ease-base);
  pointer-events: none;
}
.ms-meteor:hover .ms-head::after,
.ms-meteor:focus-visible .ms-head::after {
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
  color: var(--text-primary);
  background:
    var(--glass-clear-sheen),
    rgba(26, 24, 30, 0.92);
  border: 1px solid var(--glass-clear-rim);
  backdrop-filter: blur(8px) saturate(1.5) brightness(1.06);
  -webkit-backdrop-filter: blur(8px) saturate(1.5) brightness(1.06);
  box-shadow: 0 4px 18px rgba(0, 0, 0, 0.4), 0 0 14px rgba(212, 165, 116, 0.16), inset 0 1px 0 rgba(255, 255, 255, calc(var(--glass-clear-a-sheen) * 0.6));
  transition: color var(--hf-motion-lg) var(--hf-ease-base), border-color var(--hf-motion-lg) var(--hf-ease-base), box-shadow var(--hf-motion-lg) var(--hf-ease-base);
}
/* 菜单项图标：三形态共享真源 METEOR_FUNCS.icon → CSS 变量 --micon。
   伪元素 content 不进 DOM text，故 .ms-mlabel.textContent 仍是纯 name，
   MirrorSelf「四幕入口」等断言不受影响；emoji 不依赖字体文件、随系统渲染。 */
.ms-mlabel::before {
  content: var(--micon, "✦");
  display: inline-block;
  margin-right: var(--hf-s-sm);
  vertical-align: middle;
  font-size: 1.05em;
  line-height: 1;
  filter: drop-shadow(0 0 5px rgba(212, 165, 116, 0.55));
}
.ms-meteor:hover .ms-head,
.ms-meteor:focus-visible .ms-head {
  transform: scale(1.2);
  box-shadow: 0 0 17px rgba(255, 255, 255, 1), 0 0 40px rgba(224, 184, 130, 1), 0 0 66px rgba(190, 140, 90, 0.65);
}
.ms-meteor:hover .ms-mlabel,
.ms-meteor:focus-visible .ms-mlabel {
  color: rgb(var(--hf-ink-gray-255-255-255-rgb));
  border-color: rgba(224, 184, 130, 0.5);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.45), 0 0 18px rgba(212, 165, 116, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.16);
}

@media (prefers-reduced-motion: reduce) {
  .ms-meteor-flash,
  .ms-meteor,
  .ms-comet,
  .ms-sp,
  .ms-head { animation: none; }
}
</style>
