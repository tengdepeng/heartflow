<script setup lang="ts">
import { useSceneSequences } from '@/modules/customization/scene-sequences'

const { sequences, totalSteps } = useSceneSequences()
</script>

<template>
  <section class="ssp">
    <h3 class="hf-panel-title ssp-title">✦ 场景序列</h3>
    <p class="hf-panel-sub ssp-sub">场景序列 · 共 {{ totalSteps }} 步</p>

    <div class="ssp-section">
      <h4 class="ssp-section__title">我的序列</h4>
      <ul v-if="sequences.length" class="ssp-list">
        <li v-for="s in sequences" :key="s.id" class="ssp-item">
          <span class="ssp-item__name">{{ s.name }}</span>
          <span class="ssp-item__meta">{{ s.steps.length }} 步 · {{ s.enabled ? '启用' : '停用' }}</span>
        </li>
      </ul>
      <p v-else class="ssp-empty">还没有序列，新建一个开始编排吧。</p>
    </div>
  </section>
</template>

<style scoped>
.ssp {
  padding: calc(var(--hf-radius) * 0.8);
  background: var(--hf-surface);
  border: 1px solid var(--hf-border);
  border-radius: var(--hf-radius);
  box-shadow: var(--hf-shadow);
  color: var(--hf-text);
}
.ssp-title {
  margin: 0 0 var(--hf-s-xxs);
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--hf-primary);
}
.ssp-sub {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted);
}
.ssp-section__title {
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--hf-text);
}
.ssp-list {
  margin: 0;
  padding: 0;
  list-style: none;
}
.ssp-item {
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
.ssp-item__name {
  font-size: var(--hf-f-sm);
  color: var(--hf-text);
}
.ssp-item__meta {
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted);
}
.ssp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted);
}
</style>
