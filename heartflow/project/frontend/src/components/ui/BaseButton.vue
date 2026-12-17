<script setup lang="ts">
withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
    size?: 'sm' | 'md'
    type?: 'button' | 'submit' | 'reset'
    disabled?: boolean
    block?: boolean
  }>(),
  {
    variant: 'primary',
    size: 'md',
    type: 'button',
    disabled: false,
    block: false,
  },
)

defineEmits<{ (e: 'click', ev: MouseEvent): void }>()
</script>

<template>
  <!-- 样式唯一真源：src/assets/panel-system.css（main.ts 全局导入）。
       与全站 <button class="hf-btn ..."> 共用同一套基线，避免组件内外两套按钮长得不一样。 -->
  <button
    class="hf-btn"
    :class="[
      `hf-btn--${variant}`,
      size === 'sm' ? 'hf-btn--sm' : '',
      { 'hf-btn--block': block },
    ]"
    :type="type"
    :disabled="disabled"
    @click="$emit('click', $event)"
  >
    <slot />
  </button>
</template>