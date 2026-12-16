<template>
  <BaseModal :model-value="open" :title="title" @update:model-value="onModel">
    <p class="hf-confirm-msg">{{ message }}</p>
    <template #footer>
      <button type="button" class="hf-btn" @click="settleConfirm(false)">{{ cancelText }}</button>
      <button
        type="button"
        class="hf-btn"
        :class="{ 'hf-btn--danger': danger }"
        @click="settleConfirm(true)"
      >
        {{ confirmText }}
      </button>
    </template>
  </BaseModal>
</template>

<script setup lang="ts">
// 全站唯一确认框宿主：挂在 App.vue 根部，由 askConfirm() 驱动（见 composables/useConfirm.ts）
import { computed, onMounted, onUnmounted } from 'vue'
import BaseModal from './BaseModal.vue'
import { registerConfirmHost, settleConfirm, useConfirmState } from '../../composables/useConfirm'

const state = useConfirmState()
let unregisterHost: (() => void) | null = null

onMounted(() => {
  unregisterHost = registerConfirmHost()
})
onUnmounted(() => {
  unregisterHost?.()
  unregisterHost = null
})

const open = computed(() => !!state.current)
const title = computed(() => state.current?.title ?? '请确认')
const message = computed(() => state.current?.message ?? '')
const confirmText = computed(() => state.current?.confirmText ?? '确定')
const cancelText = computed(() => state.current?.cancelText ?? '取消')
const danger = computed(() => state.current?.danger ?? false)

// Esc / 关闭按钮 / 遮罩点击 → BaseModal emit update:modelValue(false) → 按取消结算
function onModel(value: boolean): void {
  if (!value) settleConfirm(false)
}
</script>

<style scoped>
.hf-confirm-msg {
  margin: 0;
  color: var(--text-bright);
  font-size: var(--hf-f-base);
  line-height: 1.65;
  white-space: pre-line;
  overflow-wrap: anywhere;
}
</style>