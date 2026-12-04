<template>
  <div class="vs" data-test="voice-panel">
    <label class="vs-toggle">
      <input type="checkbox" data-test="vs-toggle" :checked="settings.enabled" @change="onToggle" />
      语音搜索（出网路径需出口闸同意）
    </label>
    <p v-if="!settings.enabled" class="vs-hint" data-test="vs-hint">默认关闭。关闭时麦克风全程不可用，检索行为完全不变。</p>
    <template v-else>
      <p class="vs-hint" data-test="vs-hint">
        开启后仍需出口闸同意才能启动识别；未同意时麦克风按钮会被拦截，自动降级为文本输入。
      </p>
      <div class="vs-gate" data-test="vs-gate-status">出口闸状态：{{ consentLabel }}｜{{ gateLabel }}</div>
      <p v-if="!consented" class="vs-hint">{{ VOICE_GATE_MESSAGE }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useExternalAIConsent } from '../engine/ai/external-gate'
import { useVoiceInput, VOICE_GATE_MESSAGE } from '../modules/mirror/voice-input'
import {
  loadPhotoVoiceSearch,
  setPhotoVoiceSearchEnabled,
  voiceSearchGate,
} from '../modules/anchor/photo-voice-search'

const settings = ref(loadPhotoVoiceSearch())
const consented = useExternalAIConsent()
const voice = useVoiceInput()

const gate = computed(() => voiceSearchGate({
  enabled: settings.value.enabled === true,
  consented: consented.value === true,
  supported: voice.isSupported.value === true,
}))

const consentLabel = computed(() => consented.value === true ? '已同意' : '未同意')
const gateLabel = computed(() => {
  if (gate.value.reason === 'off') return '语音搜索关闭'
  if (gate.value.reason === 'no-consent') return '麦克风已拦截'
  if (gate.value.reason === 'unsupported') return '浏览器不支持'
  return '麦克风可用'
})

function onToggle(e: Event): void {
  settings.value = setPhotoVoiceSearchEnabled((e.target as HTMLInputElement).checked)
}
</script>

<style scoped>
.vs { margin-top: 14px; }
.vs-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 0.82rem; cursor: pointer; }
.vs-toggle input { accent-color: var(--accent, #7dd3c0); }
.vs-hint { margin: 6px 0; font-size: 0.74rem; line-height: 1.6; color: var(--text-secondary, #8b8d9a); }
.vs-gate { margin-top: 8px; font-size: 0.74rem; color: var(--accent-text, var(--accent, #7dd3c0)); }
</style>
