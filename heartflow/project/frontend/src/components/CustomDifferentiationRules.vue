<template>
  <details class="fdr" data-test="fdr">
    <summary class="fdr-summary">
      自定义辨证规则
      <span class="fdr-state" data-test="fdr-state">{{ store.enabled ? '已开启' : '已关闭' }}</span>
    </summary>

    <div class="fdr-body">
      <p class="fdr-note">默认关闭。规则只输出「证据 → 倾向」，不诊断、不处方；条件全部命中才会提示。</p>

      <div class="fdr-toolbar">
        <button type="button" class="fdr-btn" data-test="fdr-toggle" @click="toggleAll">
          {{ store.enabled ? '关闭自定义规则' : '开启自定义规则' }}
        </button>
        <span class="fdr-count">{{ store.rules.length }} 条规则</span>
      </div>

      <ul v-if="store.rules.length" class="fdr-list">
        <li v-for="rule in store.rules" :key="rule.id" class="fdr-rule">
          <label class="fdr-line">
            <input
              type="checkbox"
              :checked="rule.enabled"
              :data-test="`fdr-rule-on-${rule.id}`"
              @change="updateRule(rule.id, { enabled: ($event.target as HTMLInputElement).checked })"
            />
            <span>启用</span>
          </label>
          <label class="fdr-line">
            <span>倾向</span>
            <input
              class="fdr-input"
              :value="rule.tendency"
              :data-test="`fdr-tendency-${rule.id}`"
              @change="updateRule(rule.id, { tendency: ($event.target as HTMLInputElement).value })"
            />
          </label>
          <label class="fdr-line">
            <span>权重</span>
            <select
              class="fdr-input"
              :value="rule.weight"
              :data-test="`fdr-weight-${rule.id}`"
              @change="updateRule(rule.id, { weight: Number(($event.target as HTMLSelectElement).value) as CustomWeight })"
            >
              <option :value="1">低</option>
              <option :value="2">中</option>
              <option :value="3">高</option>
            </select>
          </label>
          <span class="fdr-conditions">
            {{ rule.conditions.map(c => `${fieldLabel(c.field)} ${c.operator === 'contains' ? '含' : '等于'} ${c.value}`).join(' 且 ') }}
          </span>
          <button type="button" class="fdr-btn fdr-remove" :data-test="`fdr-remove-${rule.id}`" @click="remove(rule.id)">删除</button>
        </li>
      </ul>
      <p v-else class="fdr-empty">还没有自定义规则。</p>

      <div class="fdr-add" data-test="fdr-add-form">
        <label class="fdr-line"><span>倾向</span>
          <input v-model="draft.tendency" class="fdr-input" data-test="fdr-draft-tendency" placeholder="如：畏寒" />
        </label>
        <label class="fdr-line"><span>字段</span>
          <select v-model="draft.field" class="fdr-input" data-test="fdr-draft-field">
            <option v-for="f in fields" :key="f.value" :value="f.value">{{ f.label }}</option>
          </select>
        </label>
        <label class="fdr-line"><span>条件</span>
          <select v-model="draft.operator" class="fdr-input" data-test="fdr-draft-operator">
            <option value="equals">等于</option>
            <option value="contains">包含</option>
          </select>
        </label>
        <label class="fdr-line"><span>值</span>
          <input v-model="draft.value" class="fdr-input" data-test="fdr-draft-value" placeholder="如：黄腻" />
        </label>
        <label class="fdr-line"><span>权重</span>
          <select v-model.number="draft.weight" class="fdr-input" data-test="fdr-draft-weight">
            <option :value="1">低</option>
            <option :value="2">中</option>
            <option :value="3">高</option>
          </select>
        </label>
        <button type="button" class="fdr-btn fdr-primary" data-test="fdr-add" @click="add">添加规则</button>
      </div>
      <p v-if="hint" class="fdr-hint" data-test="fdr-hint">{{ hint }}</p>
    </div>
  </details>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import {
  CUSTOM_RULE_FIELDS,
  addCustomRule,
  loadCustomRules,
  removeCustomRule,
  setCustomRulesEnabled,
  updateCustomRule,
  type CustomOperator,
  type CustomRulesStore,
  type CustomWeight,
} from '../modules/body-wisdom/four-diagnosis'

const emit = defineEmits<{ (e: 'changed'): void }>()

const fields = CUSTOM_RULE_FIELDS
const store = ref<CustomRulesStore>(loadCustomRules())
const hint = ref('')

const draft = ref({
  tendency: '',
  field: CUSTOM_RULE_FIELDS[0]?.value ?? 'tongueCoating',
  operator: 'equals' as CustomOperator,
  value: '',
  weight: 1 as CustomWeight,
})

function fieldLabel(field: string): string {
  return fields.find(f => f.value === field)?.label ?? field
}

function reload(): void {
  store.value = loadCustomRules()
  emit('changed')
}

function toggleAll(): void {
  setCustomRulesEnabled(!store.value.enabled)
  reload()
}

function updateRule(id: string, patch: Parameters<typeof updateCustomRule>[1]): void {
  if (!updateCustomRule(id, patch)) {
    hint.value = '规则无效，请检查倾向与条件'
    return
  }
  hint.value = ''
  reload()
}

function remove(id: string): void {
  removeCustomRule(id)
  reload()
}

function add(): void {
  const rule = addCustomRule({
    tendency: draft.value.tendency,
    enabled: true,
    weight: draft.value.weight,
    conditions: [{
      field: draft.value.field,
      operator: draft.value.operator,
      value: draft.value.value,
    }],
  })
  if (!rule) {
    hint.value = '请填写倾向、条件字段与值'
    return
  }
  hint.value = ''
  draft.value.tendency = ''
  draft.value.value = ''
  reload()
}

</script>

<style scoped>
.fdr { margin-top: 12px; border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.12)); border-radius: 10px; padding: 8px 12px; }
.fdr-summary { cursor: pointer; font-size: 0.84rem; color: var(--hf-text-secondary, #a9abb8); }
.fdr-state { margin-left: 8px; font-size: 0.72rem; color: var(--hf-text-muted, #757888); }
.fdr-body { padding-top: 10px; }
.fdr-note, .fdr-empty, .fdr-hint { margin: 0 0 8px; font-size: 0.74rem; color: var(--hf-text-muted, #757888); }
.fdr-hint { color: var(--hf-warn, #e0b060); }
.fdr-toolbar, .fdr-line { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 6px; font-size: 0.76rem; color: var(--hf-text-secondary, #a9abb8); }
.fdr-count { font-size: 0.72rem; color: var(--hf-text-muted, #757888); }
.fdr-list { list-style: none; margin: 8px 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.fdr-rule { border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.08)); border-radius: 8px; padding: 8px; }
.fdr-conditions { font-size: 0.74rem; color: var(--hf-text-muted, #757888); }
.fdr-input { border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.16)); border-radius: 6px; background: var(--hf-surface, rgba(0, 0, 0, 0.2)); color: var(--hf-text-primary, #e4e6ed); padding: 4px 6px; font-size: 0.76rem; }
.fdr-btn { border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.16)); background: transparent; color: var(--hf-text-secondary, #a9abb8); border-radius: 6px; padding: 4px 10px; font-size: 0.74rem; cursor: pointer; }
.fdr-primary { border-color: var(--hf-accent, #7dd3c0); color: var(--hf-accent, #7dd3c0); }
.fdr-remove { margin-left: auto; }
.fdr-add { border-top: 1px solid var(--hf-border, rgba(255, 255, 255, 0.08)); padding-top: 8px; }
</style>
