<template>
  <BaseModal :model-value="open" :title="title" @update:model-value="onModel">
    <label class="hf-prompt-label">
      <span class="hf-prompt-msg">{{ message }}</span>
      <input
        ref="inputEl"
        v-model="draft"
        class="hf-prompt-input"
        type="text"
        :placeholder="placeholder"
        :aria-label="message"
        @keydown.enter.prevent="submit"
      />
    </label>
    <template #footer>
      <button type="button" class="hf-btn" @click="settlePrompt(null)">{{ cancelText }}</button>
      <button type="button" class="hf-btn hf-btn--primary" @click="submit">{{ confirmText }}</button>
    </template>
  </BaseModal>
</template>

<script setup lang="ts">
// 全站唯一输入框宿主：挂在 App.vue 根部，由 askPrompt() 驱动（见 composables/usePrompt.ts）
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import BaseModal from './BaseModal.vue'
import { registerPromptHost, settlePrompt, usePromptState } from '../../composables/usePrompt'

const state = usePromptState()
let unregisterHost: (() => void) | null = null
const inputEl = ref<HTMLInputElement | null>(null)
const draft = ref('')

onMounted(() => {
  unregisterHost = registerPromptHost()
})
onUnmounted(() => {
  unregisterHost?.()
  unregisterHost = null
})

const open = computed(() => !!state.current)
const title = computed(() => state.current?.title ?? '请输入')
const message = computed(() => state.current?.message ?? '')
const placeholder = computed(() => state.current?.placeholder ?? '')
const confirmText = computed(() => state.current?.confirmText ?? '确定')
const cancelText = computed(() => state.current?.cancelText ?? '取消')

// 每次打开重置草稿并聚焦输入框（全选默认值便于直接改写）
watch(
  () => state.current,
  (cur) => {
    if (!cur) return
    draft.value = cur.defaultValue ?? ''
    nextTick(() => {
      inputEl.value?.focus()
      inputEl.value?.select()
    })
  },
)

function submit(): void {
  settlePrompt(draft.value)
}

// Esc / 关闭按钮 / 遮罩点击 → BaseModal emit update:modelValue(false) → 按取消结算
function onModel(value: boolean): void {
  if (!value) settlePrompt(null)
}
</script>

<style scoped>
.hf-prompt-label {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.hf-prompt-msg {
  margin: 0;
  color: var(--text-bright);
  font-size: var(--hf-f-base);
  line-height: 1.65;
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.hf-prompt-input {
  width: 100%;
  box-sizing: border-box;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid var(--border-color);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: var(--hf-f-base);
  line-height: 1.5;
}
.hf-prompt-input::placeholder {
  color: var(--text-medium);
}
.hf-prompt-input:focus-visible {
  outline: 2px solid var(--hf-accent, var(--accent));
  outline-offset: 1px;
}
</style>