<script setup lang="ts">
// ============================================================
// 全局 UI · 分步引导蒙层 · 启动面板（INCR-500）
// 列出内置引导，一键开始；显示完成态并可重置。
// 与 GuideTourOverlay.vue 配套：本面板负责启动，覆盖层负责呈现。
// ============================================================
import { useGuideTour } from '../modules/guide-tour/guide-tour'

const { tours, isCompleted, start, reset } = useGuideTour()
</script>

<template>
  <section class="gtp-panel">
    <header class="hf-panel-head gtp-head">
      <span class="gtp-kicker">引导 · 蒙层</span>
      <h4 class="hf-panel-title gtp-title">分步引导</h4>
      <p class="hf-panel-sub gtp-sub">逐目标高亮 + 气泡说明，第一次也能快速上手</p>
    </header>

    <div class="gtp-list">
      <div
        v-for="t in tours"
        :key="t.id"
        class="gtp-item"
        :class="{ 'is-done': isCompleted(t.id) }"
      >
        <div class="gtp-item-main">
          <span class="gtp-name">
            {{ t.name }}
            <em v-if="isCompleted(t.id)" class="gtp-done-tag">已完成</em>
          </span>
          <span class="gtp-desc">{{ t.desc }}</span>
          <span class="gtp-meta">{{ t.steps.length }} 步</span>
        </div>
        <div class="gtp-item-actions">
          <button class="hf-btn hf-btn--primary" type="button" @click="start(t.id)">开始引导</button>
          <button v-if="isCompleted(t.id)" class="hf-btn" type="button" @click="reset(t.id)">重置</button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.gtp-panel {
  padding: var(--hf-s-md) var(--hf-s-lg) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: rgba(var(--bg-card-rgb), 0.45);
}

.gtp-head { margin-bottom: var(--hf-s-sm); }
.gtp-kicker { font-size: var(--hf-f-xs); letter-spacing: 0.14em; color: rgba(var(--accent-rgb), 0.85); }
.gtp-title { margin: var(--hf-s-xxs) 0 0; font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: var(--accent-text); letter-spacing: 1px; }
.gtp-sub { margin: var(--hf-s-xs) 0 0; font-size: var(--hf-f-xs); color: rgba(var(--text-primary-rgb), 0.42); }

.gtp-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.gtp-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-md);
  background: var(--hf-overlay-black-3);
}
.gtp-item.is-done { border-color: rgba(var(--accent-rgb), 0.28); background: rgba(var(--accent-rgb), 0.06); }

.gtp-item-main {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}

.gtp-name {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}

.gtp-done-tag {
  font-style: normal;
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--accent-text);
}

.gtp-desc { font-size: var(--hf-f-xs); line-height: 1.4; color: rgba(var(--text-primary-rgb), 0.45); }
.gtp-meta { font-size: var(--hf-f-micro); color: rgba(var(--accent-rgb), 0.85); }

.gtp-item-actions {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-shrink: 0;
}

.gtp-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.06);
  color: rgba(var(--text-primary-rgb), 0.8);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.gtp-btn:hover { border-color: rgba(var(--accent-rgb), 0.34); }

.gtp-btn--primary {
  border-color: rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-text);
}

/* 第63批 A4：.gtp-panel rgba(--bg-card-rgb,0.45) 浅底叠中灰 ⇒ 翻浅面；
   accent 原色/低α暖白逐类翻深墨；深底既有低α（3.39~3.72）用 html:not 提亮 */
[data-bg="light"] .gtp-panel { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.88); }
[data-bg="light"] .gtp-kicker,
[data-bg="light"] .gtp-meta { color: rgb(15,9,56); }
[data-bg="light"] .gtp-sub,
[data-bg="light"] .gtp-desc { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 0.85); }
html:not([data-bg="light"]) .gtp-kicker,
html:not([data-bg="light"]) .gtp-meta { color: rgba(var(--accent-text-rgb), 0.95); }
html:not([data-bg="light"]) .gtp-sub,
html:not([data-bg="light"]) .gtp-desc { color: rgba(var(--text-primary-rgb), 0.68); }
</style>
