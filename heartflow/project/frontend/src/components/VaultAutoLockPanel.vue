<template>
  <section class="val-panel" aria-label="自动锁定">
    <div class="hf-panel-head val-panel-head">
      <span class="hf-panel-title val-panel-title">⏱ 自动锁定</span>
      <span class="hf-panel-sub val-panel-sub">空闲计时 · 切页保护</span>
    </div>

    <!-- 空闲锁定 -->
    <div class="val-block">
      <span class="val-block-label">空闲自动锁定</span>
      <div class="val-row">
        <select :value="settings.idleMinutes" class="val-select" @change="onIdleChange">
          <option v-for="m in IDLE_OPTIONS" :key="m" :value="m">{{ idleLabel(m) }}</option>
        </select>
        <span class="val-hint">{{ idleHint }}</span>
      </div>
    </div>

    <!-- 切页保护 -->
    <div class="val-block">
      <span class="val-block-label">页面保护</span>
      <label class="val-check">
        <input type="checkbox" :checked="settings.lockOnBlur" @change="onBlurChange" />
        切换离开页面时立即锁定
      </label>
    </div>

    <p class="hf-panel-status val-status" :class="{ on: active }">
      {{ active ? '● 自动锁定已启用' : '○ 自动锁定未启用' }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { IDLE_OPTIONS } from '../modules/vault/auto-lock'
import type { AutoLockSettings } from '../modules/vault/auto-lock'

const props = defineProps<{ settings: AutoLockSettings }>()
const emit = defineEmits<{ (e: 'update', patch: Partial<AutoLockSettings>): void }>()

const active = computed(() => props.settings.idleMinutes > 0 || props.settings.lockOnBlur)

const idleHint = computed(() => {
  if (props.settings.idleMinutes <= 0) return '空闲锁定已关闭'
  return `无操作 ${props.settings.idleMinutes} 分钟后自动锁定`
})

function idleLabel(m: number) {
  return m === 0 ? '关闭' : `${m} 分钟`
}

function onIdleChange(e: Event) {
  const v = Number((e.target as HTMLSelectElement).value)
  emit('update', { idleMinutes: v })
}

function onBlurChange(e: Event) {
  emit('update', { lockOnBlur: (e.target as HTMLInputElement).checked })
}
</script>

<style scoped>
.val-panel {
  width: 100%;
  max-width: 520px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--hf-ink-moss-22-26-21-rgb), 0.42);
  border: 1px solid var(--hf-overlay-white-4);
  backdrop-filter: blur(10px);
}
.val-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}
.val-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.92);
}
.val-panel-sub {
  font-size: var(--hf-f-micro);
  letter-spacing: 1px;
  color: var(--text-low);
}
.val-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-3);
}
.val-block-label {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 1px;
  color: var(--text-medium);
}
.val-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.val-select {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px solid var(--hf-overlay-white-6);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
}
.val-hint {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}
.val-check {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.8);
  cursor: pointer;
}
.val-status {
  margin: 0;
  font-size: var(--hf-f-xs);
  letter-spacing: 0.5px;
  color: var(--text-low);
}
.val-status.on {
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
</style>
