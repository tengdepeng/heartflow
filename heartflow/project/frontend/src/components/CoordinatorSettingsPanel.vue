<template>
  <section class="csp csp-panel">
    <header class="hf-panel-head csp-head">
      <h3 class="hf-panel-title csp-title">🧭 协调权</h3>
      <p class="hf-panel-sub csp-sub">镜我的总管与协调职能可转移给其他幕僚，也可完全关闭集中协调机制</p>
    </header>

    <div class="csp-current">
      <span class="csp-current-label">当前协调者</span>
      <span v-if="currentCoordinator" class="csp-current-value">
        {{ currentCoordinator.name }}
        <span class="csp-current-role">{{ currentCoordinator.role || '幕僚' }}</span>
      </span>
      <span v-else class="csp-current-value--none">未设置协调者</span>
    </div>

    <div class="csp-modes">
      <button
        v-for="m in modes"
        :key="m.mode"
        class="csp-mode"
        :class="{ on: config.mode === m.mode }"
        :data-mode="m.mode"
        @click="selectMode(m.mode)"
      >
        <span class="csp-mode-label">{{ m.label }}</span>
        <span class="csp-mode-desc">{{ m.desc }}</span>
      </button>
    </div>

    <div v-if="config.mode === 'custom'" class="csp-custom">
      <label class="csp-field">指定幕僚
        <select v-model="selectedAdvisor" class="csp-input" @change="applyCustom">
          <option v-for="a in activeAdvisors" :key="a.id" :value="a.id">{{ a.name }}（{{ a.role || '幕僚' }}）</option>
          <option v-if="activeAdvisors.length === 0" value="">无在位幕僚</option>
        </select>
      </label>
    </div>
  </section>
</template>

<script setup lang="ts">
import { reactive, ref, computed } from 'vue'
import { storage } from '@/engine/storage'
import {
  getCoordinatorConfig,
  setCoordinatorConfig,
  resolveCoordinator,
  type CoordinatorMode,
  type CoordinatorConfig,
} from '@/modules/advisor/coordinator'
import type { AdvisorProfile } from '@/types'

const DEFAULT_CONFIG: CoordinatorConfig = { mode: 'jingwo', advisorId: undefined }
const config = reactive<CoordinatorConfig>(getCoordinatorConfig() ?? DEFAULT_CONFIG)
const selectedAdvisor = ref<string>(config.advisorId ?? '')
const advisors = computed<AdvisorProfile[]>(
  () => (storage.getAdvisors() as AdvisorProfile[] | null | undefined) ?? [],
)
const activeAdvisors = computed(() =>
  advisors.value.filter(a => !a.retired && a.state !== 'slumber'),
)
const currentCoordinator = computed(() => {
  if (config.mode === 'off') return null
  return resolveCoordinator(advisors.value)
})

const modes: { mode: CoordinatorMode; label: string; desc: string }[] = [
  { mode: 'jingwo', label: '🤲 镜我任协调者', desc: '默认 · 镜我统筹全局调度' },
  { mode: 'custom', label: '🎯 指定幕僚', desc: '不在位时自动回退镜我，保证协调不中断' },
  { mode: 'off', label: '🔕 关闭集中协调', desc: '文案转为中性，不再署名协调者' },
]

function selectMode(mode: CoordinatorMode) {
  if (mode === 'custom') {
    config.mode = 'custom'
    config.advisorId = selectedAdvisor.value || undefined
  } else {
    config.mode = mode
    config.advisorId = undefined
  }
  setCoordinatorConfig({ ...config })
}
function applyCustom() {
  config.advisorId = selectedAdvisor.value || undefined
  setCoordinatorConfig({ ...config })
}
</script>

<style scoped>
.csp-panel {
  background: var(--hf-surface);
  border: 1px solid var(--hf-border);
  border-radius: var(--hf-radius);
  box-shadow: var(--hf-shadow);
  padding: var(--hf-s-lg);
  color: var(--hf-text);
  max-width: 480px;
}
.csp-head { margin-bottom: var(--hf-s-md); }
.csp-title { margin: 0; font-size: var(--hf-f-md); }
.csp-sub { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-xs); color: var(--text-bright); }
.csp-current { display: flex; align-items: center; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); font-size: var(--hf-f-sm); }
.csp-current-label { color: var(--w2-csp-current-label-fg, var(--hf-text-muted)); }
.csp-current-value { font-weight: var(--hf-fw-semibold); color: var(--hf-primary); }
.csp-current-role { font-size: var(--hf-f-xs); color: var(--w2-csp-current-role-fg, var(--hf-text-muted)); margin-left: var(--hf-s-xs); }
.csp-current-value--none { color: var(--hf-text-muted); font-style: italic; }
.csp-modes { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.csp-mode {
  display: flex; flex-direction: column; gap: var(--hf-s-xxs); text-align: left;
  background: var(--hf-bg); border: 1px solid var(--hf-border); border-radius: var(--hf-radius);
  padding: var(--hf-s-sm); cursor: pointer; color: var(--hf-text);
}
.csp-mode.on { border-color: var(--hf-primary); box-shadow: 0 0 0 1px var(--hf-primary); }
.csp-mode-label { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); }
.csp-mode-desc { font-size: var(--hf-f-xs); color: var(--hf-text-muted); }
.csp-custom { margin-top: var(--hf-s-sm); }
.csp-field { display: flex; flex-direction: column; gap: var(--hf-s-xxs); font-size: var(--hf-f-xs); color: var(--hf-text-muted); }
.csp-input { background: var(--hf-surface); border: 1px solid var(--hf-border); border-radius: var(--hf-r-xs); padding: var(--hf-s-xs) var(--hf-s-sm); color: var(--hf-text); font-size: var(--hf-f-sm); }


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .csp-current-label { --w2-csp-current-label-fg: rgba(31, 27, 22, 0.9); }
[data-bg="light"] .csp-current-role { --w2-csp-current-role-fg: rgba(31, 27, 22, 0.9); }
</style>
