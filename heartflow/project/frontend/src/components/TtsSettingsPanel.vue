<script setup lang="ts">
import { computed, watch } from 'vue'
import { useConfigStore } from '../stores/config'
import { setTtsPreferences } from '../modules/tts'
import { useSettingsPanelFold } from '../modules/settings/use-settings-panel-fold'

// 与黄历显示项面板同款收纳：默认收起、开合持久化，v-show 保住既有 DOM 契约
const { collapsed, toggleFold } = useSettingsPanelFold('tts')

const configStore = useConfigStore()
const tts = computed(() => configStore.config.tts)

// 同步偏好到 TTS 引擎注册中心（模块不耦合 pinia，由此处注入）
watch(tts, (v) => {
  setTtsPreferences({ activeProvider: v.activeProvider, breeze: v.breeze })
}, { immediate: true, deep: true })

const breezeEnabled = computed(() => tts.value.activeProvider === 'breeze-tts2')
const breezeReady = computed(() => breezeEnabled.value && tts.value.breeze.acceptedNonCommercial)

function onToggleBreeze(e: Event) {
  const on = (e.target as HTMLInputElement).checked
  configStore.updateTts({ activeProvider: on ? 'breeze-tts2' : 'web-speech' })
}
function onAccept(e: Event) {
  const on = (e.target as HTMLInputElement).checked
  configStore.updateTtsBreeze({ acceptedNonCommercial: on })
}
function onEndpoint(e: Event) {
  configStore.updateTtsBreeze({ endpoint: (e.target as HTMLInputElement).value })
}
function onInstruction(e: Event) {
  configStore.updateTtsBreeze({ instruction: (e.target as HTMLInputElement).value })
}
function onCfg(e: Event) {
  configStore.updateTtsBreeze({ cfgScale: Number((e.target as HTMLInputElement).value) })
}
</script>

<template>
  <div class="tts-panel">
    <div class="tts-head">
      <div>
        <h3 class="tts-title">语音合成（TTS）</h3>
        <p class="tts-desc" v-show="!collapsed">字典朗读与幕僚发声共用的语音引擎。默认使用系统内置语音；可选接入本地大模型语音以获得更自然的角色化音色。</p>
        <p class="tts-summary" v-show="collapsed">语音引擎设置 · 点开查看</p>
      </div>
      <span class="tts-badge">{{ breezeReady ? 'Breeze TTS 2 · 本地' : '系统语音' }}</span>
      <button
        class="tts-fold"
        type="button"
        data-test="tts-fold"
        :aria-expanded="!collapsed"
        aria-label="展开或收起语音合成设置"
        @click="toggleFold"
      >{{ collapsed ? '▶' : '▼' }}</button>
    </div>

    <div v-show="!collapsed" class="tts-body">
    <label class="tts-toggle">
      <span class="tts-toggle__label">
        启用 Breeze TTS 2（本地大模型语音）
        <span class="tts-toggle__hint">需本地自跑推理服务，不打包权重，默认关闭</span>
      </span>
      <input type="checkbox" :checked="breezeEnabled" @change="onToggleBreeze" />
    </label>

    <div v-if="breezeEnabled && !tts.breeze.acceptedNonCommercial" class="tts-license">
      <label class="tts-check">
        <input type="checkbox" @change="onAccept" />
        <span>我已阅读并接受 <strong>BreezeBlue 研究/非商用许可</strong>（商用需 RESONIA 书面授权）。Breeze TTS 2 权重仅可用于本地研究、自用场景。</span>
      </label>
    </div>

    <div v-if="breezeReady" class="tts-config">
      <label class="tts-field">
        <span>本地服务地址</span>
        <input type="text" :value="tts.breeze.endpoint" @input="onEndpoint" placeholder="http://127.0.0.1:7860" spellcheck="false" />
      </label>
      <label class="tts-field">
        <span>音色描述（自然语言）</span>
        <input type="text" :value="tts.breeze.instruction" @input="onInstruction" placeholder="一位温柔沉静的年轻女性，声音清晰亲切" />
      </label>
      <label class="tts-field">
        <span>指令遵循强度（CFG）：{{ tts.breeze.cfgScale }}</span>
        <input type="range" min="1" max="8" step="1" :value="tts.breeze.cfgScale" @input="onCfg" />
      </label>
      <p class="tts-hint">本地运行 <code>python -m breeze_infer.api &lt;模型目录&gt; --port 7860</code> 后，字典与幕僚朗读将自动经此服务提供语音。</p>
    </div>
    </div>
  </div>
</template>

<style scoped>
.tts-panel {
  border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.08));
  border-radius: var(--hf-radius-lg, 14px);
  background: var(--hf-bg-elevated, rgba(255, 255, 255, 0.03));
  padding: var(--hf-s-lg, 18px);
  margin-bottom: var(--hf-s-lg, 18px);
}
.tts-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}
.tts-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--hf-text, #f0f0f0);
}
.tts-desc {
  margin: 6px 0 0;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--hf-text-secondary, #aaaaaa);
}
.tts-fold {
  flex: none;
  appearance: none;
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  min-width: 44px !important;
  width: 44px !important;
  max-width: 44px !important;
  height: 24px !important;
  min-height: 24px !important;
  max-height: 24px !important;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--hf-accent, #9cc4ff) 30%, transparent);
  background: var(--hf-accent-soft, rgba(120, 160, 220, 0.18));
  color: var(--hf-accent, #9cc4ff);
  font-size: 10px;
  line-height: 1;
  cursor: pointer;
}
.tts-fold:hover { background: color-mix(in srgb, var(--hf-accent, #9cc4ff) 22%, transparent); }
.tts-fold::after { content: ''; position: absolute; inset: -10px -4px; }
.tts-fold:focus-visible { outline: 2px solid var(--hf-accent, #9cc4ff); outline-offset: 2px; }
[data-bg="light"] .tts-fold { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
.tts-summary {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--hf-text-secondary, #aaaaaa);
}
.tts-badge {
  flex: none;
  font-size: 11px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--hf-accent-soft, rgba(120, 160, 220, 0.18));
  color: var(--hf-accent, #9cc4ff);
  white-space: nowrap;
}
.tts-toggle {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-top: 14px;
  cursor: pointer;
}
.tts-toggle__label {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 13.5px;
  color: var(--hf-text, #f0f0f0);
}
.tts-toggle__hint {
  font-size: 11.5px;
  color: var(--hf-text-tertiary, #888888); /* W2: fallback #7a7a7a 4.32 on deep -> #888888; light override below */
}
[data-bg="light"] .tts-desc,
[data-bg="light"] .tts-summary { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); } /* 浅灰 2.07→7.96 */
[data-bg="light"] .tts-badge { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); } /* 浅蓝徽章 1.36→7.11 */
[data-bg="light"] .tts-toggle__hint { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); } /* 灰 3.64→7.96 */
.tts-toggle input {
  width: 18px;
  height: 18px;
  accent-color: var(--hf-accent, #9cc4ff);
  flex: none;
  cursor: pointer;
}
.tts-license {
  margin-top: 12px;
  padding: 12px 14px;
  border-radius: var(--hf-radius-md, 10px);
  background: var(--hf-warning-soft, rgba(220, 180, 90, 0.10));
  border: 1px solid var(--hf-warning-border, rgba(220, 180, 90, 0.25));
}
.tts-check {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--hf-text-secondary, #c0c0c0);
  cursor: pointer;
}
.tts-check input {
  margin-top: 2px;
  width: 16px;
  height: 16px;
  accent-color: var(--hf-accent, #9cc4ff);
  flex: none;
  cursor: pointer;
}
.tts-config {
  margin-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.tts-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12.5px;
  color: var(--hf-text-secondary, #c0c0c0);
}
.tts-field input[type='text'] {
  width: 100%;
  padding: 8px 10px;
  border-radius: var(--hf-radius-md, 8px);
  border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.12));
  background: var(--hf-bg-input, rgba(0, 0, 0, 0.25));
  color: var(--hf-text, #f0f0f0);
  font-size: 13px;
  outline: none;
}
.tts-field input[type='text']:focus {
  border-color: var(--hf-accent, #9cc4ff);
}
.tts-field input[type='range'] {
  accent-color: var(--hf-accent, #9cc4ff);
  width: 100%;
}
.tts-hint {
  margin: 2px 0 0;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--hf-text-tertiary, #7a7a7a);
}
.tts-hint code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
  padding: 1px 5px;
  border-radius: 4px;
}
</style>
