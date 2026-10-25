<script setup lang="ts">
withDefaults(
  defineProps<{
    modelValue?: string | number
    options?: { value: string | number; label: string; disabled?: boolean }[]
    /** 空选项 label：值为 '' 时不显示 */
    placeholder?: string
    disabled?: boolean
    /** 校验失败态：danger 描边 + 环，透出 aria-invalid */
    invalid?: boolean
    id?: string
    label?: string
  }>(),
  {
    modelValue: '',
    options: () => [],
    placeholder: '',
    disabled: false,
    invalid: false,
  },
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'change', value: string): void
}>()

function onChange(e: Event) {
  const v = (e.target as HTMLSelectElement).value
  emit('update:modelValue', v)
  emit('change', v)
}
</script>

<template>
  <div class="hf-field hf-field--select">
    <label v-if="label" :for="id" class="hf-field__label">{{ label }}</label>
    <div class="hf-select-wrap">
      <select
        :id="id"
        class="hf-select"
        :value="modelValue"
        :disabled="disabled"
        :aria-invalid="invalid || undefined"
        @change="onChange"
      >
        <option v-if="placeholder" value="" disabled>{{ placeholder }}</option>
        <option
          v-for="opt in options"
          :key="opt.value"
          :value="opt.value"
          :disabled="opt.disabled"
        >{{ opt.label }}</option>
      </select>
      <!-- 自定义箭头：pointer-events:none 让原生 select 点击穿透 -->
      <span class="hf-select__arrow" aria-hidden="true">▾</span>
    </div>
  </div>
</template>

<style scoped>
.hf-field--select {
  width: 100%;
}

/* select 外壳：padding-right 留箭头位（14px + 8px gap） */
.hf-select-wrap {
  position: relative;
  width: 100%;
}
.hf-select {
  width: 100%;
  appearance: none;
  -webkit-appearance: none;
  background: var(--bg-surface);
  color: var(--text-primary);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md, 10px);
  padding: var(--hf-s-sm) var(--hf-s-3xl) var(--hf-s-sm) var(--hf-s-md);
  font-family: var(--font-body-zh);
  font-size: var(--hf-f-base);
  cursor: pointer;
  transition:
    border-color calc(calc(var(--hf-motion-md) - 20ms) / var(--hf-animate-speed, 1)) var(--hf-ease-base),
    box-shadow calc(calc(var(--hf-motion-md) - 20ms) / var(--hf-animate-speed, 1)) var(--hf-ease-base),
    background-color calc(calc(var(--hf-motion-md) - 20ms) / var(--hf-animate-speed, 1)) var(--hf-ease-base);
  /* Firefox 去原生箭头 */
  -moz-appearance: none;
  text-overflow: ellipsis;
}
.hf-select option {
  background: var(--bg-elevated);
  color: var(--text-primary);
}

/* 悬停预反馈 */
@media (hover: hover) {
  .hf-select:hover:not(:disabled) {
    border-color: var(--accent-dim);
    background: var(--bg-secondary);
  }
}

/* 聚焦环：与 BaseInput 风格统一（3px 环 + 琥珀辉光） */
.hf-select:focus {
  outline: none;
  border-color: var(--accent);
  background: var(--bg-secondary);
  box-shadow:
    0 0 0 3px rgba(var(--accent-rgb), 0.2),
    0 0 16px rgba(var(--accent-rgb), 0.14);
}

/* 自定义箭头：叠在右侧，pointer-events:none 让 select 接收点击 */
.hf-select__arrow {
  position: absolute;
  top: 50%;
  right: 10px;
  transform: translateY(-50%);
  color: var(--text-medium);
  font-size: var(--hf-f-xs);
  line-height: 1;
  pointer-events: none;
  transition: color calc(calc(var(--hf-motion-md) - 20ms) / var(--hf-animate-speed, 1)) var(--hf-ease-base);
}
@media (hover: hover) {
  .hf-select:hover:not(:disabled) + .hf-select__arrow,
  .hf-select:focus + .hf-select__arrow {
    color: var(--accent-text);
  }
}

/* 错误态 */
.hf-select[aria-invalid='true'] {
  border-color: var(--danger);
}
.hf-select[aria-invalid='true']:focus {
  border-color: var(--danger);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--danger) 26%, transparent);
}

/* 禁用态：褪色 + 去悬停暗示 */
.hf-select:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  border-color: var(--border-light);
  box-shadow: none;
  background: var(--bg-surface);
}

/* 减少动态：去掉颜色过渡 */
@media (prefers-reduced-motion: reduce) {
  .hf-select,
  .hf-select__arrow { transition: none; }
}
</style>
