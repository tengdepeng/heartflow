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
  background: rgba(255, 255, 255, 0.03);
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
  color: var(--hf-f-muted, #9a958e);
  line-height: 1.6;
}
/* 里程碑态给一点暖色强调（仍保持低饱和） */
.pd-ritual-milestone {
  border-color: rgba(240, 192, 64, 0.3);
  background: rgba(240, 192, 64, 0.05);
}
.pd-ritual-silence {
  opacity: 0.82;
}
</style>
