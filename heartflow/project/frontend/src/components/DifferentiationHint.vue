<template>
  <section class="dh" aria-label="辨证提示">
    <div class="hf-panel-head dh-head">
      <span class="hf-panel-title dh-title">辨证提示 · 弹性条款</span>
      <button
        type="button"
        class="dh-toggle"
        :class="{ 'dh-toggle-on': enabled }"
        role="switch"
        :aria-checked="enabled"
        :aria-label="enabled ? '关闭辨证提示' : '开启辨证提示'"
        @click="toggle"
      >
        <span class="dh-knob"></span>
        <span class="dh-toggle-text">{{ enabled ? '开' : '关' }}</span>
      </button>
    </div>

    <!-- 关闭时零倾向 DOM：既不出倾向也不调规则引擎 -->
    <div v-if="enabled" class="dh-body">
      <div v-for="hint in hints" :key="hint.id" class="dh-hint">
        <div class="dh-hint-head">
          <span class="dh-tendency">{{ hint.tendency }}</span>
          <span class="dh-confidence">{{ confidenceLabel[hint.confidence] }}</span>
        </div>
        <ul class="dh-evidence">
          <li v-for="(item, index) in hint.evidence" :key="index" class="dh-ev">
            <span class="dh-ev-value">{{ item.label }}：{{ item.value }}</span>
            <span class="dh-ev-source">（{{ evidenceSourceLabel(item.source) }}）</span>
          </li>
        </ul>
      </div>
      <p v-if="hints.length === 0" class="dh-empty">暂无可参考的倾向提示。</p>
    </div>

    <!-- 免责声明常驻：开关关闭时同样可见 -->
    <p class="dh-disclaimer">{{ disclaimer }}</p>
  </section>
</template>

<script setup lang="ts">
import { evidenceSourceLabel } from '../modules/body-wisdom/four-diagnosis'
import { useFourDiagnosisHint } from '../composables/useFourDiagnosis'

const { enabled, hints, disclaimer, toggle, refresh } = useFourDiagnosisHint()

const confidenceLabel: Record<'low' | 'medium' | 'high', string> = {
  low: '供参考',
  medium: '供参考',
  high: '供参考',
}

defineExpose({ refresh })
</script>

<style scoped>
.dh {
  border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.12));
  border-radius: 12px;
  padding: 14px 16px;
  background: var(--hf-surface-soft, rgba(255, 255, 255, 0.04));
  margin: 16px 0;
}

.dh-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.dh-title {
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--hf-text-primary, #e8e8ee);
}

.dh-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.16));
  background: transparent;
  color: var(--hf-text-secondary, #a9abb8);
  border-radius: 999px;
  padding: 4px 10px 4px 5px;
  cursor: pointer;
  transition: border-color var(--hf-motion-md) var(--hf-ease-base, ease),
    color var(--hf-motion-md) var(--hf-ease-base, ease);
}

.dh-toggle-on {
  border-color: var(--hf-accent, #7dd3c0);
  color: var(--hf-accent, #7dd3c0);
}

.dh-knob {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--hf-text-muted, #757888);
  transition: background var(--hf-motion-md) var(--hf-ease-base, ease);
}

.dh-toggle-on .dh-knob {
  background: var(--hf-accent, #7dd3c0);
}

.dh-toggle-text {
  font-size: 0.78rem;
}

.dh-body {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.dh-hint {
  border-left: 2px solid var(--hf-accent, #7dd3c0);
  padding-left: 10px;
}

.dh-hint-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.dh-tendency {
  color: var(--hf-text-primary, #e8e8ee);
  font-weight: 600;
  font-size: 0.9rem;
}

.dh-confidence {
  color: var(--hf-text-muted, #757888);
  font-size: 0.72rem;
}

.dh-evidence {
  list-style: none;
  margin: 6px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.dh-ev {
  font-size: 0.8rem;
  color: var(--hf-text-secondary, #a9abb8);
}

.dh-ev-source {
  color: var(--hf-text-muted, #757888);
}

.dh-empty,
.dh-disclaimer {
  margin: 10px 0 0;
  font-size: 0.74rem;
  line-height: 1.6;
  color: var(--hf-text-muted, #757888);
}

.dh-disclaimer {
  border-top: 1px dashed var(--hf-border, rgba(255, 255, 255, 0.12));
  padding-top: 8px;
}
</style>
