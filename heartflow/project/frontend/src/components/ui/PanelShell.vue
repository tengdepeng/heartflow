<script setup lang="ts">
/**
 * PanelShell · 统一 Panel 外壳
 *
 * 提供标准化的 Panel 头部 + 可选 body 容器 + footer 区域。
 * 旧面板可以：
 *   A) 用 <PanelShell title="xxx" subtitle="xxx"> 替换自定义 head（推荐）
 *   B) 继续用自定义 head 但引入 .hf-btn / .hf-panel-head 等共享 CSS class
 *
 * 不强制迁移，渐进消费。
 */
withDefaults(
  defineProps<{
    title?: string
    subtitle?: string
    /** 状态标记（如 已开启/已关闭/自动/手动） */
    status?: string
    /** status 颜色语义 */
    statusKind?: 'on' | 'off' | 'primary' | 'warn' | 'danger'
    /** 整体 root class 前缀（如 pup / fg / ec），可选；给面板保留自己的样式空间 */
    scope?: string
    /** 额外的 root class */
    class?: string
  }>(),
  {
    statusKind: 'off',
    scope: '',
  },
)

const emit = defineEmits<{ (e: 'click-status', ev: MouseEvent): void }>()
</script>

<template>
  <section class="hf-panel" :class="scope ? `${scope}-panel` : ''" :aria-label="title">
    <header class="hf-panel-head">
      <span v-if="title" class="hf-panel-title">{{ title }}</span>
      <span v-if="subtitle" class="hf-panel-sub">{{ subtitle }}</span>
      <span
        v-if="status"
        class="hf-panel-status"
        :class="`hf-panel-status--${statusKind}`"
        role="status"
        @click="emit('click-status', $event)"
      >{{ status }}</span>
      <slot name="head-end" />
    </header>

    <div class="hf-panel-body">
      <slot />
    </div>

    <footer v-if="$slots.footer" class="hf-panel-footer">
      <slot name="footer" />
    </footer>
  </section>
</template>

<style scoped>
/* Root panel card */
.hf-panel {
  padding: var(--hf-s-md) var(--hf-s-lg);
  background: var(--bg-surface);
  border: 1px solid rgba(var(--accent-rgb, 127, 209, 167), 0.1);
  border-radius: var(--hf-r-md);
  font-family: var(--font-body-zh);
  font-size: var(--hf-f-base);
  color: var(--text-primary);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}

/* Panel header */
.hf-panel-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  margin-bottom: var(--hf-s-xs);
  padding-bottom: var(--hf-s-sm);
  border-bottom: 1px solid rgba(var(--accent-rgb, 127, 209, 167), 0.08);
}

.hf-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text, var(--accent));
  line-height: 1.4;
}

.hf-panel-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--text-primary-rgb, 45, 38, 30), 0.55);
  line-height: 1.3;
}

.hf-panel-status {
  margin-left: auto;
  font-size: var(--hf-f-xs);
  padding: 2px var(--hf-s-sm);
  border-radius: var(--hf-r-badge);
  font-weight: var(--hf-fw-medium);
  line-height: 1.4;
  cursor: default;
  user-select: none;
}
.hf-panel-status--on {
  background: rgba(127, 209, 167, 0.15);
  color: #5fb893;
}
.hf-panel-status--off {
  background: rgba(var(--text-primary-rgb, 45, 38, 30), 0.08);
  color: rgba(var(--text-primary-rgb, 45, 38, 30), 0.55);
}
.hf-panel-status--primary {
  background: rgba(var(--accent-rgb, 127, 209, 167), 0.18);
  color: var(--accent);
}
.hf-panel-status--warn {
  background: rgba(232, 184, 122, 0.18);
  color: #c79654;
}
.hf-panel-status--danger {
  background: rgba(232, 115, 115, 0.18);
  color: #c95a5a;
}

/* Body + footer */
.hf-panel-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.hf-panel-footer {
  margin-top: var(--hf-s-xs);
  padding-top: var(--hf-s-sm);
  border-top: 1px solid rgba(var(--accent-rgb, 127, 209, 167), 0.06);
  display: flex;
  justify-content: flex-end;
  gap: var(--hf-s-sm);
}

/* ---- 共享 block + row + label（面板内部通用结构） ---- */
:deep(.hf-block) {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
:deep(.hf-block-label) {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--text-primary-rgb, 45, 38, 30), 0.65);
}
:deep(.hf-row) {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: center;
  flex-wrap: wrap;
}

/* ---- 共享 chip（切换开关 pill） ---- */
:deep(.hf-chip) {
  font-size: var(--hf-f-xs);
  padding: 2px var(--hf-s-sm);
  border-radius: var(--hf-r-badge);
  border: 1px solid rgba(var(--accent-rgb, 127, 209, 167), 0.2);
  background: transparent;
  color: rgba(var(--text-primary-rgb, 45, 38, 30), 0.6);
  cursor: pointer;
  font-family: inherit;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
  line-height: 1.4;
}
:deep(.hf-chip:hover) {
  border-color: rgba(var(--accent-rgb, 127, 209, 167), 0.4);
  color: var(--text-primary);
}
:deep(.hf-chip.is-on) {
  background: rgba(var(--accent-rgb, 127, 209, 167), 0.15);
  border-color: var(--accent);
  color: var(--accent-text, var(--accent));
}

/* ---- 共享 stat ---- */
:deep(.hf-stat) {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: var(--hf-s-sm);
  background: rgba(var(--accent-rgb, 127, 209, 167), 0.04);
  border-radius: var(--hf-r-sm);
}
:deep(.hf-stat-num) {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}
:deep(.hf-stat-label) {
  font-size: var(--hf-f-micro);
  color: rgba(var(--text-primary-rgb, 45, 38, 30), 0.5);
}
</style>
