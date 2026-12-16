<script setup lang="ts">
import { useEnvironmentTemplates } from '@/modules/customization/environment-template-manager'

const { templates, builtinCount, customCount } = useEnvironmentTemplates()
</script>

<template>
  <section class="etp">
    <h3 class="hf-panel-title etp-title">◈ 环境模板</h3>
    <p class="hf-panel-sub etp-sub">环境模板 · 内置 {{ builtinCount }} / 自定义 {{ customCount }}</p>

    <div class="etp-section">
      <h4 class="etp-section__title">全部模板</h4>
      <ul v-if="templates.length" class="etp-list">
        <li v-for="t in templates" :key="t.id" class="etp-item">
          <span class="etp-item__name">{{ t.name }}</span>
          <span class="etp-item__meta">{{ t.atmosphere }}</span>
        </li>
      </ul>
      <p v-else class="etp-empty">暂无模板。</p>
    </div>
  </section>
</template>

<style scoped>
.etp {
  padding: calc(var(--hf-radius) * 0.8);
  background: var(--hf-surface);
  border: 1px solid var(--hf-border);
  border-radius: var(--hf-radius);
  box-shadow: var(--hf-shadow);
  color: var(--hf-text);
}
.etp-title {
  margin: 0 0 var(--hf-s-xxs);
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--hf-primary);
}
.etp-sub {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted);
}
.etp-section__title {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--hf-text);
}
.etp-list {
  margin: 0;
  padding: 0;
  list-style: none;
}
.etp-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  margin-bottom: var(--hf-s-xs);
  background: var(--hf-bg);
  border: 1px solid var(--hf-border);
  border-radius: calc(var(--hf-radius) * 0.5);
}
.etp-item__name {
  font-size: var(--hf-f-sm);
  color: var(--hf-text);
}
.etp-item__meta {
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted);
}
.etp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted);
}
</style>
