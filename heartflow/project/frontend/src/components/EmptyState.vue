<script setup lang="ts">
interface Props {
  /** 图标（emoji 或字符），默认一朵花 */
  icon?: string
  /** 主文案 */
  title?: string
  /** 辅助引导语（沉默条款激活时自动隐藏） */
  hint?: string
  /** 主行动按钮文案，默认「新建」 */
  ctaLabel?: string
  /** 是否显示氛围光晕，默认 true */
  glow?: boolean
  /** 主行动按钮禁用态（默认 false，对既有调用零行为变更） */
  ctaDisabled?: boolean
  /** 紧凑变体：用于 tab 内小区域空态，去视觉锚点/光晕（默认 false，零行为变更） */
  compact?: boolean
}
const props = withDefaults(defineProps<Props>(), {
  icon: '✿',
  title: '',
  hint: '',
  ctaLabel: '新建',
  glow: true,
  ctaDisabled: false,
  compact: false,
})
const emit = defineEmits<{ (e: 'cta'): void }>()

function onCta() {
  // 原生 disabled 已阻断 click；此处再拦一道，防止插槽内自定义 cta 时漏网
  if (props.ctaDisabled) return
  emit('cta')
}
</script>

<template>
  <div class="hf-empty" :class="{ 'hf-empty--flat': !glow, 'hf-empty--compact': compact }" data-enter>
    <!-- 视觉锚点：双环轨道 + 图标。icon 插槽允许插画替换，未传则回落字符串 icon（向后兼容 180 处调用） -->
    <div v-if="icon || $slots.icon" class="hf-empty__visual">
      <span class="hf-empty__orbit" aria-hidden="true" />
      <div class="hf-empty__icon-wrap">
        <slot name="icon">
          <span v-if="icon" class="hf-empty__icon">{{ icon }}</span>
        </slot>
        <span v-if="glow" class="hf-empty__glow" aria-hidden="true" />
      </div>
    </div>
    <p v-if="title" class="hf-empty__title">{{ title }}</p>
    <p v-if="hint" class="hf-empty__hint">{{ hint }}</p>
    <button
      v-if="$slots.cta || ctaLabel"
      type="button"
      class="hf-empty__cta"
      :disabled="ctaDisabled || undefined"
      @click="onCta"
    >
      <slot name="cta">{{ ctaLabel }}</slot>
    </button>
  </div>
</template>

<style scoped>
/* 紧凑变体：与小区域（tab 内空列表）对齐原有虚线框视觉，不引入大号轨道/光晕 */
.hf-empty--compact {
  padding: var(--spacing-md);
  border-style: dashed;
  border-color: rgba(var(--accent-rgb), 0.2);
  background: none;
}
.hf-empty--compact .hf-empty__visual {
  display: none;
}
.hf-empty--compact .hf-empty__title {
  font-size: var(--hf-f-sm);
  color: rgba(var(--accent-text-rgb), 0.8);
}
.hf-empty {

  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  position: relative;
  /* 留白条款（--hf-empty-space=1）激活时加大纵向留白，呼应「克制」宪法 */
  padding: calc(var(--spacing-xl) * (1 + var(--hf-empty-space, 0) * 0.6)) var(--spacing-md);
  /* 虚线框升级为柔和实线 + 极淡强调色晕：空态是「邀请」而非「缺失占位」 */
  border: 1px solid var(--hf-empty-border, var(--border-light));
  border-radius: var(--radius-lg);
  /* 第一条：不支持 color-mix 的旧 WebView 保留原实底，行为守恒 */
  background:
    radial-gradient(120% 80% at 50% 0%, var(--accent-glow) 0%, transparent 70%),
    var(--bg-surface);
  /* 第二条：现代浏览器走组件级令牌，与房间壁纸融为一体（深底近透明无框） */
  background:
    radial-gradient(120% 80% at 50% 0%, var(--accent-glow) 0%, transparent 70%),
    var(--hf-empty-surface, var(--bg-surface));
  -webkit-backdrop-filter: var(--hf-empty-blur, blur(12px));
  backdrop-filter: var(--hf-empty-blur, blur(12px));
}
/* 视觉锚点容器：双环轨道围绕图标，给空态一个明确的视线落点 */
.hf-empty__visual {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-bottom: var(--spacing-md);
}
.hf-empty__orbit {
  position: absolute;
  inset: -14px;
  border-radius: 50%;
  border: 1px solid var(--accent-dim);
  background: radial-gradient(circle, var(--accent-glow) 0%, transparent 68%);
  pointer-events: none;
}
.hf-empty__orbit::after {
  content: '';
  position: absolute;
  inset: 7px;
  border-radius: 50%;
  border: 1px dashed var(--border-light);
}
/* 纯说明型空态（glow=false）：去轨道微光，只留线框，尊重沉默条款调用者 */
.hf-empty--flat .hf-empty__orbit {
  background: none;
}
.hf-empty__icon-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
}
.hf-empty__icon {
  font-size: var(--hf-f-6xl);
  line-height: 1;
  opacity: 0.9;
}
.hf-empty__glow {
  position: absolute;
  inset: -18px;
  border-radius: 50%;
  background: radial-gradient(circle, var(--accent-glow) 0%, transparent 70%);
  /* 呼吸光晕周期由宪法 --hf-breathing-speed 调速 */
  animation: hf-empty-breathe calc(4.5s / var(--hf-breathing-speed, 1)) var(--hf-ease-in-out) infinite;
  pointer-events: none;
}
.hf-empty__title {
  /* 主标题升一档字号 + 字重，成为空态真正的视线锚点（原 14px/常规，与 hint 层级过近） */
  font-size: var(--hf-f-md);
  font-weight: 500;
  letter-spacing: 0.3px;
  /* 主文案上提一档（α0.55 → α0.7），与下方引导语拉开清晰层级 */
  color: var(--w2-hf-empty-title-fg, var(--text-bright));
  margin: 0 0 var(--spacing-xs);
}
.hf-empty__hint {
  font-size: var(--hf-f-sm);
  /* 对比度修复：原 --text-muted（α0.3≈2.5:1）不达 WCAG AA 4.5:1；
     --text-secondary（α0.55≈4.9:1）达标，且仍弱于标题，层级不塌 */
  color: var(--text-secondary);
  margin: 0;
  /* 沉默条款（--hf-silence=1）激活时隐藏引导文案，仅留主文案 */
  opacity: calc(1 - var(--hf-silence, 0));
}
.hf-empty__cta {
  margin-top: var(--spacing-lg);
  padding: var(--spacing-sm) var(--spacing-lg);
  border: 1px solid var(--accent-dim);
  border-radius: var(--radius-md);
  /* CTA 从极淡 glow 升级为略实底，让主行动在空态里有明确落点 */
  background: var(--accent-glow);
  color: var(--accent-text, var(--text-primary));
  font-weight: 500;
  font-size: var(--hf-f-base);
  cursor: pointer;
  transition:
    background-color calc(calc(var(--hf-motion-md) - 20ms) / var(--hf-animate-speed, 1)) var(--hf-ease-base),
    border-color calc(calc(var(--hf-motion-md) - 20ms) / var(--hf-animate-speed, 1)) var(--hf-ease-base),
    box-shadow calc(calc(var(--hf-motion-md) - 20ms) / var(--hf-animate-speed, 1)) var(--hf-ease-base),
    transform calc(calc(var(--hf-motion-md) - 20ms) / var(--hf-animate-speed, 1)) var(--hf-ease-base);
}
@media (hover: hover) {
  .hf-empty__cta:hover:not(:disabled) {
    background: var(--accent-dim);
    border-color: var(--sr-accent, var(--accent));
    transform: translateY(-1px);
  }
}
.hf-empty__cta:active:not(:disabled) {
  transform: translateY(0) scale(0.98);
}
.hf-empty__cta:focus-visible {
  outline: none;
  box-shadow:
    var(--hf-ring-focus);
}
.hf-empty__cta:disabled {
  opacity: 0.45;
  cursor: not-allowed;
  transform: none;
}
@media (prefers-reduced-motion: reduce) {
  .hf-empty__glow {
    animation: none;
  }
}
@keyframes hf-empty-breathe {
  0%, 100% { opacity: 0.35; transform: scale(1); }
  50% { opacity: 0.65; transform: scale(1.08); }
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .hf-empty__icon { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.9); }


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .hf-empty__title { --w2-hf-empty-title-fg: rgba(31, 27, 22, 1.00); }


/* 2026-12-14：房间空态黑块修复 —— 全局统一为「融入壁纸的透明层」。
   根因：深底主题 --bg-surface=#141218 是近黑实底，压在房间浅色壁纸上像一块补丁
   （真机实测 .hf-empty computed backgroundColor=rgb(20,18,24)，祖先全透明）。
   修法：深底走极淡 scrim（α0.14）+ 去边框 + 去模糊，与房间其他区块（标题/引导语
   直接压壁纸）视觉一致；文字加 text-shadow 兜底可读性（浅色壁纸上的白字仍清晰）。
   浅底 [data-bg="light"] 保持原 --bg-surface + 原边框（白色半透），零行为变化。
   compact 变体（tab 内小空态）不参与，保持原虚线框。
   不碰全局 --bg-surface（全站 221 处消费，会破坏 W2 对比度收口）。 */
:root:not([data-bg="light"]) .hf-empty:not(.hf-empty--compact) {
  --hf-empty-surface: color-mix(in srgb, var(--bg-surface) 14%, transparent);
  --hf-empty-border: transparent;
  --hf-empty-blur: none;
}
/* 透明层上的文字兜底：白色文字压任意浅/深壁纸均保轮廓，不用 background-clip（已知高风险） */
:root:not([data-bg="light"]) .hf-empty:not(.hf-empty--compact) .hf-empty__title,
:root:not([data-bg="light"]) .hf-empty:not(.hf-empty--compact) .hf-empty__hint {
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85), 0 0 12px rgba(0, 0, 0, 0.55);
}
[data-bg="light"] .hf-empty:not(.hf-empty--compact) {
  --hf-empty-surface: var(--bg-surface);
}
</style>
