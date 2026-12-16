<template>
  <div class="pd-ritual" :class="'pd-ritual-' + cue.kind" data-test="pd-ritual-card">
    <span class="pd-ritual-icon" aria-hidden="true">{{ cue.icon }}</span>
    <div class="pd-ritual-body">
      <span class="pd-ritual-title">{{ cue.title }}</span>
      <p class="pd-ritual-text">{{ cue.body }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { IPhotoRitualCue } from '../modules/anchor/photo-diary-analytics'

defineProps<{
  cue: IPhotoRitualCue
}>()
</script>

<style scoped>
/* 留白呼吸感排版：低饱和、大留白，不与主界面抢注意力（幕僚克制） */
.pd-ritual {
  display: flex;
  align-items: flex-start;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  border: 1px solid rgba(140, 160, 190, 0.18);
  background: var(--bg-surface);
}
.pd-ritual-icon {
  font-size: var(--hf-f-2xl);
  line-height: 1;
}
.pd-ritual-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}
.pd-ritual-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
}
.pd-ritual-text {
  margin: 0;
  font-size: var(--hf-f-sm);
  color: var(--w2-pd-ritual-text-fg, var(--hf-f-muted, #9a958e));
  line-height: 1.6;
}
/* 里程碑态给一点暖色强调（仍保持低饱和） */
.pd-ritual-milestone {
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.3);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.05);
}
.pd-ritual-silence {
  opacity: 0.82;
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .pd-ritual-text { --w2-pd-ritual-text-fg: #6b6353; }
</style>
