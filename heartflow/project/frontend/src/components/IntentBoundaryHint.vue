<!--
  落点边界提示 · 只在用户明确从「想写点什么」走了某条路后出现
  ------------------------------------------------------------
  复述这条路的会得到 / 不会得到，可关闭；不推断、不评分、不自动换房间。
-->
<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, ref, watch } from 'vue'
import { getWritingIntent, type WritingIntentId } from '../modules/writing-intent'

const props = defineProps<{ intent: WritingIntentId | null }>()

const dismissed = ref(false)
const intent = computed(() => (props.intent ? getWritingIntent(props.intent) : null))

watch(() => props.intent, () => { dismissed.value = false })
</script>

<template>
  <aside
    v-if="intent && !dismissed"
    class="ibh"
    role="status"
    :aria-label="`${intent.kicker}的边界说明`"
    data-test="intent-boundary-hint"
  >
    <div class="ibh-body">
      <p class="ibh-kicker">{{ intent.kicker }} · {{ intent.title }}</p>
      <p class="ibh-row"><span>会得到</span>{{ intent.gains }}</p>
      <p class="ibh-row"><span>不会得到</span>{{ intent.doesNot }}</p>
      <p class="ibh-note">这只是你选的那条路；随时可以从快速新建重选。</p>
    </div>
    <button class="ibh-close" type="button" aria-label="收起边界说明" data-test="intent-hint-close" @click="dismissed = true"><UiIcon name="close" /></button>
  </aside>
</template>

<style scoped>
.ibh {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-md);
  margin: var(--hf-s-md) 0;
  padding: var(--hf-s-md) var(--hf-s-lg);
  border: 1px solid var(--border-color);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}

.ibh-body {
  min-width: 0;
}

.ibh-kicker {
  margin: 0 0 var(--hf-s-xs);
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}

.ibh-row {
  margin: 2px 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-secondary);
}

.ibh-row span {
  display: inline-block;
  min-width: 4em;
  margin-right: var(--hf-s-sm);
  color: var(--text-medium);
}

.ibh-note {
  margin: var(--hf-s-xs) 0 0;
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}

.ibh-close {
  flex: 0 0 auto;
  min-width: 28px;
  min-height: 28px;
  border: 1px solid var(--border-color);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-medium);
  font-size: var(--hf-f-md);
  line-height: 1;
  cursor: pointer;
}

.ibh-close:hover {
  background: var(--bg-elevated);
  color: var(--text-primary);
}

.ibh-close:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

/* 粗指针 / 窄屏：关闭钮触摸目标 ≥44px（设计稿 P1-1 落地）。 */
@media (pointer: coarse), (max-width: 639px) {
  .ibh-close { min-width: 44px; min-height: 44px; }
}
</style>
