<!--
  幕僚形象 · 网格裁格头像（表情 / 形态）

  六表情组、六形态图是精修网格图（1536×1024）。本组件用纯 CSS background-position
  裁出单格，零抠图、零云调用、零新依赖。用途：
    - 表情头像：气质选择器 / 对话气泡，让「性格决定表情」真正可见；
    - 形态缩略图：形态库的视觉预览。
  不替换全身透明立绘（风格/比例不同，替换会破坏置顶透明效果）。
-->
<template>
  <span
    class="cf-face"
    :class="[`cf-face--${kind}`, `cf-face--${tone}`]"
    :style="[baseStyle, cellStyle]"
    role="img"
    :aria-label="ariaLabel"
  >
    <!-- 表情图每格底部带英文标签（约 90% 高度起），人物下巴止于 ~85%。
         渐变遮罩盖掉标签带、不碰人物；形态图无标签，不套遮罩。 -->
    <span v-if="kind === 'expression'" class="cf-face__veil" aria-hidden="true" />
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { CompanionMood } from './companion-moods'
import { expressionBackground, formBackground } from './face-grid'

const props = withDefaults(
  defineProps<{
    /** expression=六表情裁格；form=六形态裁格 */
    kind?: 'expression' | 'form'
    /** kind=expression 时的性格 */
    mood?: CompanionMood
    /** kind=form 时的格序号（0..5，行优先） */
    index?: number
    /** 边长 px，正方形 */
    size?: number
    /** 无障碍标签；缺省自动生成 */
    label?: string
    /** 深色底/浅色底描边适配 */
    tone?: 'dark' | 'light'
  }>(),
  {
    kind: 'expression',
    mood: 'gentle',
    index: 0,
    size: 28,
    label: '',
    tone: 'dark',
  },
)

const EXPRESSION_LABEL: Record<CompanionMood, string> = {
  gentle: '温柔', clingy: '黏人', lively: '活泼',
  cool: '高冷', snarky: '毒舌', sleepy: '困倦',
}
const FORM_LABEL = ['人形', '动物', '植物', '2D', '3D', '琉璃球']

const baseStyle = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  backgroundImage: `url(${props.kind === 'form' ? '/companion/forms.png' : '/companion/expressions.png'})`,
}))

const cellStyle = computed(() =>
  props.kind === 'form' ? formBackground(props.index) : expressionBackground(props.mood),
)

const ariaLabel = computed(() =>
  props.label
  || (props.kind === 'form'
    ? `形态：${FORM_LABEL[props.index] ?? '自定义'}`
    : `${EXPRESSION_LABEL[props.mood]}表情`),
)
</script>

<style scoped>
.cf-face {
  position: relative;
  display: inline-block;
  flex: none;
  overflow: hidden;
  border-radius: 8px;
  background-repeat: no-repeat;
  background-color: rgba(0, 0, 0, 0.18);
  box-shadow: inset 0 0 0 1px rgba(212, 165, 116, 0.28);
  vertical-align: middle;
}
/* 盖住底部 ~12% 的英文标签带（标签约 90% 起，下巴止于 ~85%）。
   用与暖色底融合的渐变，避免硬切边；不影响上方人物。 */
.cf-face__veil {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 12%;
  background: linear-gradient(
    to bottom,
    rgba(60, 46, 32, 0) 0%,
    rgba(60, 46, 32, 0.92) 46%,
    rgba(48, 37, 26, 0.97) 100%
  );
  pointer-events: none;
}
.cf-face--light .cf-face__veil {
  background: linear-gradient(
    to bottom,
    rgba(255, 250, 242, 0) 0%,
    rgba(255, 250, 242, 0.9) 46%,
    rgba(255, 250, 242, 0.96) 100%
  );
}
.cf-face--light {
  background-color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.4);
  box-shadow: inset 0 0 0 1px rgba(120, 90, 50, 0.24);
}
</style>
