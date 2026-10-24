<template>
  <!-- 承载光点（幕僚 / 计时器通用视觉壳）：净透琉璃 + 多形态。行为由宿主自行包裹。 -->
  <div
    class="ms-orb"
    :class="[orbState, `form-${form}`, { active, 'meteor-bloom': meteorOpen, 'meteor-flash': orbFlash, 'skin-moon': skin === 'moon', fill }]"
    :style="orbStyle"
  >
    <div class="ms-aura" />
    <img v-if="carrierImage" class="ms-img" :src="carrierImage" alt="" />
    <svg v-else-if="form !== 'orb'" class="ms-shape" viewBox="0 0 100 100" aria-hidden="true" preserveAspectRatio="xMidYMid meet">
      <g v-if="form === 'crystal'">
        <path class="ms-shape-fill" d="M50 16 L76 40 L64 78 L36 78 L24 40 Z" />
        <path class="ms-shape-line" d="M50 16 L50 78 M24 40 L76 40" />
      </g>
      <g v-else-if="form === 'flame'">
        <path class="ms-shape-fill" d="M50 14 C68 40 84 56 50 88 C16 56 32 40 50 14 Z" />
        <path class="ms-shape-line" d="M50 34 C58 48 64 56 50 74 C36 56 42 48 50 34 Z" />
      </g>
      <g v-else-if="form === 'seed'">
        <path class="ms-shape-fill" d="M50 14 C74 36 74 66 50 88 C26 66 26 36 50 14 Z" />
        <path class="ms-shape-line" d="M50 20 L50 82" />
      </g>
    </svg>
    <!-- 净透琉璃层：触碰微光 → 下缘焦散 → 上缘高光 → 掠光 → 厚边环（自下而上叠） -->
    <div class="ms-glow" />
    <div class="ms-caustic" />
    <div class="ms-spec" />
    <div class="ms-orb-sheen" />
    <div class="ms-rim" />
  </div>
  <span class="ms-name">{{ displayName }}</span>
</template>

<script setup lang="ts">
import type { AdvisorCarrierGeometry } from '../types/advisor'

defineProps<{
  /** 载体几何形态：orb / crystal / flame / seed */
  form: AdvisorCarrierGeometry
  /** 玻璃自定义变量（--orb-glass / --orb-glow / --orb-size / --orb-tint / --orb-tint-opacity） */
  orbStyle: Record<string, string>
  /** 时段状态类（orb-dawn / day / dusk / night），驱动外晕色相 */
  orbState?: string
  /** 激活态（对话/气泡）透出触碰微光 */
  active: boolean
  /** 流星绽放（点珠触发功能时球体 bloom） */
  meteorOpen?: boolean
  /** 流星闪光 */
  orbFlash?: boolean
  /** 用户导入图片形态（非空时呈现 img 而非几何） */
  carrierImage?: string | null
  /** 名称标签（静默不显形，hover / 激活时淡入） */
  displayName: string
  /** 皮肤：classic（默认·幕僚净透琉璃）/ moon（暖玉白计时器） */
  skin?: 'classic' | 'moon'
  /** 充满父容器（计时器按容器尺寸铺满，而非固定 54px） */
  fill?: boolean
}>()
</script>

<style scoped>
/* ========== 载体光点（净透琉璃 + 多形态） ==========
   材质：近无色玻璃球 —— 上缘锐高光 + 侧壁冷调折射 + 下缘焦散亮弧 + 厚边环定义轮廓。
   球心静默干净；被触（hover / 唤出对话）时才透出一团淡暖光（触碰微光）。 */
.ms-orb {
  position: relative;
  width: calc(54px * var(--orb-size, 1));
  height: calc(54px * var(--orb-size, 1));
  opacity: var(--orb-glass, 1);
  border-radius: 50%;
  transition: transform var(--hf-motion-xl) var(--hf-ease-base), box-shadow var(--hf-motion-xl) var(--hf-ease-base);
  background:
    linear-gradient(178deg, rgba(var(--hf-white-rgb), 0.26) 0%, var(--hf-overlay-white-5) 24%, rgba(var(--hf-white-rgb), 0) 44%),
    radial-gradient(ellipse 80% 32% at 50% 97%, rgba(var(--hf-white-rgb), 0.26), rgba(var(--hf-white-rgb), 0) 74%),
    radial-gradient(circle at 74% 66%, rgba(150, 176, 216, 0.15), rgba(150, 176, 216, 0) 58%),
    radial-gradient(circle at 40% 34%, rgba(var(--hf-white-rgb), 0.09), rgba(var(--hf-white-rgb), 0.025) 56%, rgba(var(--hf-white-rgb), 0.008) 100%);
  border: 1px solid var(--hf-overlay-white-10);
  backdrop-filter: blur(3px) saturate(1.5) brightness(1.08);
  -webkit-backdrop-filter: blur(3px) saturate(1.5) brightness(1.08);
  box-shadow:
    inset 0 1px 1.5px rgba(var(--hf-white-rgb), 0.78),
    inset 2px 3px 7px rgba(var(--hf-white-rgb), 0.28),
    inset -3px -4px 10px rgba(142, 172, 216, 0.2),
    inset 0 -2px 5px rgba(var(--hf-white-rgb), 0.22),
    0 4px 14px rgba(4, 8, 16, 0.3),
    0 0 calc(6px + 22px * var(--orb-glow, 0.6)) var(--orb-state-glow, rgba(var(--accent-rgb), calc(0.1 + 0.32 * var(--orb-glow, 0.6))));
}

/* 色调叠加层：随载体 tint 着色（soft-light 混合，不破坏玉质高光） */
.ms-orb::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: var(--orb-tint, transparent);
  mix-blend-mode: soft-light;
  opacity: var(--orb-tint-opacity, 0);
  pointer-events: none;
}

/* 时段微差：净透琉璃本体无色，时段只改「外晕色相」。
   外晕幅度仍受载体辉光 --orb-glow 驱动（宪法第二条超级自定义） */
.orb-dawn {
  --orb-aura: rgba(255, 214, 180, 0.3);
  --orb-state-glow: rgba(255, 214, 180, calc(0.1 + 0.3 * var(--orb-glow, 0.6)));
}
.orb-day {
  --orb-aura: rgba(206, 224, 255, 0.3);
  --orb-state-glow: rgba(206, 224, 255, calc(0.12 + 0.34 * var(--orb-glow, 0.6)));
}
.orb-dusk {
  --orb-aura: rgba(var(--accent-rgb), 0.32);
  --orb-state-glow: rgba(var(--accent-rgb), calc(0.11 + 0.32 * var(--orb-glow, 0.6)));
}
.orb-night {
  --orb-aura: rgba(150, 168, 215, 0.32);
  --orb-state-glow: rgba(150, 168, 215, calc(0.1 + 0.3 * var(--orb-glow, 0.6)));
}

/* 暖玉白皮肤（计时器）：月白中带暖玉调 —— 比 classic 更白、更暖，外晕/辉光转暖金。
   仅改背景渐变 + 边框 + 内阴影冷调 + 外晕/辉光/色调变量，结构与其他皮肤同源。 */
.ms-orb.skin-moon {
  --orb-aura: rgba(255, 226, 178, 0.38);
  --orb-state-glow: rgba(255, 222, 168, calc(0.12 + 0.34 * var(--orb-glow, 0.6)));
  --orb-tint: rgba(255, 240, 214, 0.55);
  --orb-tint-opacity: 0.32;
  background:
    linear-gradient(178deg, var(--hf-overlay-white-10) 0%, rgba(var(--hf-white-rgb), 0.16) 24%, rgba(var(--hf-white-rgb), 0) 44%),
    radial-gradient(ellipse 80% 32% at 50% 97%, rgba(255, 248, 232, 0.4), rgba(255, 248, 232, 0) 74%),
    radial-gradient(circle at 74% 66%, rgba(255, 236, 205, 0.22), rgba(255, 236, 205, 0) 58%),
    radial-gradient(circle at 40% 34%, var(--hf-overlay-white-9), var(--hf-overlay-white-2) 56%, rgba(var(--hf-white-rgb), 0.012) 100%);
  border-color: rgba(255, 248, 235, 0.55);
  box-shadow:
    inset 0 1px 1.5px rgba(var(--hf-white-rgb), 0.9),
    inset 2px 3px 7px rgba(var(--hf-white-rgb), 0.34),
    inset -3px -4px 10px rgba(224, 198, 152, 0.28),
    inset 0 -2px 5px rgba(255, 246, 226, 0.3),
    0 4px 14px rgba(4, 8, 16, 0.3),
    0 0 calc(6px + 22px * var(--orb-glow, 0.6)) var(--orb-state-glow, rgba(212, 165, 116, calc(0.12 + 0.34 * var(--orb-glow, 0.6))));
}

/* 充满父容器：计时器按承载盒尺寸铺满（而非固定 54px） */
.ms-orb.fill {
  width: 100%;
  height: 100%;
}

/* 用户导入图片形态 */
.ms-img {
  position: absolute;
  inset: 8%;
  width: 84%;
  height: 84%;
  border-radius: 50%;
  object-fit: cover;
  box-shadow: 0 0 16px rgba(190, 214, 245, 0.35);
}

/* 非玉珠几何形态：内嵌 SVG（晶簇 / 焰 / 种），统一玉光描边 */
.ms-shape {
  position: absolute;
  inset: 14%;
  width: 72%;
  height: 72%;
  filter: drop-shadow(0 0 6px rgba(190, 214, 245, 0.5));
}
.ms-shape-fill {
  fill: var(--orb-tint, rgba(205, 224, 248, 0.85));
  stroke: var(--hf-overlay-white-11);
  stroke-width: 1.6;
  stroke-linejoin: round;
}
.ms-shape-line {
  fill: none;
  stroke: rgba(var(--hf-white-rgb), 0.45);
  stroke-width: 1.2;
  stroke-linecap: round;
}

/* 触碰微光：球心偏下一团淡暖光。静默不可见，hover / 唤出对话时透出并随呼吸明灭。
   刻意偏下 + 大范围虚化，读作「玉中有光」，不构成瞳孔（幕僚无脸）。 */
.ms-glow {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  overflow: hidden;
  pointer-events: none;
  opacity: 0;
  transition: opacity calc(var(--hf-motion-2xl) + 50ms) var(--hf-ease-base);
}
.ms-glow::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: radial-gradient(
    ellipse 46% 34% at 52% 63%,
    rgba(255, 238, 212, 0.44) 0%,
    rgba(255, 226, 190, 0.16) 44%,
    rgba(255, 220, 180, 0) 74%
  );
  filter: blur(2px);
  animation: ms-glow-pulse 5.4s var(--hf-ease-in-out) infinite;
}
.ms-orb.active .ms-glow {
  opacity: 1;
}

/* 下缘焦散亮弧：光自玻璃底缘汇聚（screen 只加光不减光） */
.ms-caustic {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  pointer-events: none;
  mix-blend-mode: screen;
  filter: blur(0.6px);
  background: radial-gradient(
    ellipse 54% 22% at 50% 91%,
    rgba(var(--hf-white-rgb), 0.62),
    rgba(var(--hf-white-rgb), 0) 72%
  );
}

/* 上缘锐高光 + 柔光斑：玻璃第一高光 */
.ms-spec {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  pointer-events: none;
  background:
    radial-gradient(ellipse 24% 15% at 30% 21%, rgba(var(--hf-white-rgb), 0.95), rgba(var(--hf-white-rgb), 0) 72%),
    radial-gradient(ellipse 38% 20% at 34% 29%, rgba(var(--hf-white-rgb), 0.32), rgba(var(--hf-white-rgb), 0) 76%);
}

/* 玻璃厚边环：利落珠缘，任何背景上都能定义轮廓（替代原 ::before 细 rim） */
.ms-rim {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  pointer-events: none;
  box-shadow:
    inset 0 0 0 1.4px rgba(var(--hf-white-rgb), 0.2),
    inset 0 0 5px rgba(var(--hf-white-rgb), 0.13);
}

/* 外柔光晕：净透琉璃的外晕（色相随时段 --orb-aura，幅度随载体辉光 --orb-glow） */
.ms-aura {
  position: absolute;
  inset: -40%;
  border-radius: 50%;
  background: radial-gradient(
    circle at 50% 50%,
    var(--orb-aura, rgba(var(--accent-rgb), 0.26)),
    transparent 68%
  );
  pointer-events: none;
  animation: ms-aura-breathe 7s var(--hf-ease-in-out) infinite;
  will-change: transform, opacity;
}

/* 游走高光 sheen：玉珠水头（9s 缓扫一次，克制） */
.ms-orb-sheen {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  overflow: hidden;
  pointer-events: none;
}
.ms-orb-sheen::after {
  content: '';
  position: absolute;
  top: -60%;
  left: -60%;
  width: 220%;
  height: 220%;
  background: linear-gradient(
    115deg,
    transparent 38%,
    var(--hf-overlay-white-9) 50%,
    transparent 62%
  );
  transform: translateX(-32%);
  animation: ms-orb-sheen-sweep 9s var(--hf-ease-in-out) infinite;
  will-change: transform;
}

@keyframes ms-aura-breathe {
  0%, 100% { opacity: 0.78; transform: scale(1); }
  50% { opacity: 1; transform: scale(1.04); }
}
@keyframes ms-orb-sheen-sweep {
  0% { transform: translateX(-32%); }
  50% { transform: translateX(32%); }
  100% { transform: translateX(-32%); }
}
@keyframes ms-glow-pulse {
  0%, 100% { opacity: 0.62; }
  50% { opacity: 1; }
}

/* 流星绽放：点珠触发功能时球体 bloom */
.meteor-bloom,
.meteor-flash { animation: ms-bloom var(--hf-motion-3xl) var(--hf-ease-out); }
@keyframes ms-bloom {
  0% { transform: scale(1); filter: brightness(1); }
  45% { transform: scale(1.12); filter: brightness(1.18) drop-shadow(0 0 14px rgba(212, 165, 116, 0.7)); }
  100% { transform: scale(1); filter: brightness(1); }
}

/* 名称（精简：去掉时段标签；静默不显形，hover / 唤出对话时淡入） */
.ms-name {
  font-size: var(--hf-f-micro);
  letter-spacing: 2px;
  color: rgba(var(--hf-ink-white-rgb), 0.62);
  opacity: 0;
  transition: opacity var(--hf-motion-xl) var(--hf-ease-base), color var(--hf-motion-xl) var(--hf-ease-base);
}
.ms-orb.active .ms-name {
  opacity: 1;
  color: rgba(var(--hf-ink-white-rgb), 0.85);
}

/* 减弱动态：关闭 idle 动画，保留交互态（hover/active 由 transform 即时响应） */
@media (prefers-reduced-motion: reduce) {
  .ms-aura,
  .ms-orb-sheen::after,
  .ms-glow::after { animation: none; }
  .ms-orb-sheen::after { transform: translateX(0); }
}

/* ---- 浅底适配（W1 第四批）----
   组件私有色板不随全局令牌翻转 ⇒ 浅底上仍是深底/浅字。
   本块按语义给出浅底档：深底面板底→浅色面板底、浅色文字→深墨、
   强调色→保色相深色、装饰辉光→减弱、边框→深墨弱边框。
   ⚠️ 必须用**后代选择器**（[data-bg="light"] .root）：
      scoped 会给选择器末尾加 [data-v-xxx]，写成裸 [data-bg="light"] {…}
      会编译成 [data-bg="light"][data-v-xxx] ⇒ 永不匹配（<html> 无 data-v）。
   值守恒：仅新增浅底覆写块，深底态取值完全不变。 */
[data-bg="light"] .ms-orb.skin-moon {
  --orb-tint: rgba(120, 96, 64, 0.30);
}
</style>
