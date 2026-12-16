<template>
  <div class="dialogue-session-list">
    <div class="hf-panel-head dsl-head">
      <span class="hf-panel-title dsl-title">🪞 镜我对白会话</span>
      <span class="dsl-count">{{ activeSessions.length }} 活跃 · {{ archivedSessions.length }} 归档</span>
    </div>

    <!-- 活跃会话 -->
    <div v-if="activeSessions.length" class="dsl-group">
      <div v-for="s in activeSessions" :key="s.id" class="dsl-item">
        <div class="dsl-body">
          <div class="dsl-line">
            <span class="dsl-name">{{ s.title }}</span>
            <span class="dsl-meta">{{ s.entries.length }} 条 · {{ fmtDate(s.lastActiveAt) }}</span>
          </div>
          <div v-if="s.primaryIntents.length" class="dsl-intents">
            <span v-for="it in s.primaryIntents" :key="it" class="dsl-intent">{{ intentLabel(it) }}</span>
          </div>
        </div>
        <button class="hf-btn" @click="dlg.archiveSession(s.id)">归档</button>
      </div>
    </div>
    <p v-else-if="!archivedSessions.length" class="dsl-empty">还没有镜我对白会话</p>

    <!-- 已归档会话 -->
    <div v-if="archivedSessions.length" class="dsl-group dsl-archived">
      <div v-for="s in archivedSessions" :key="s.id" class="dsl-item dsl-item-archived">
        <div class="dsl-body">
          <div class="dsl-line">
            <span class="dsl-name">{{ s.title }}</span>
            <span class="dsl-meta">{{ s.entries.length }} 条 · {{ fmtDate(s.lastActiveAt) }}</span>
          </div>
          <div v-if="s.summary" class="dsl-summary">{{ s.summary }}</div>
        </div>
        <button class="hf-btn dsl-btn-restore" @click="dlg.restoreSession(s.id)">恢复</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useDialoguePersistence } from '../modules/mirror'
import { INTENT_INFO } from '../modules/mirror/intents'
import type { IntentCategory } from '../modules/mirror/types'

const dlg = useDialoguePersistence()
const { activeSessions, archivedSessions } = dlg

function intentLabel(it: IntentCategory): string {
  return INTENT_INFO[it]?.label ?? it
}

function fmtDate(iso: string): string {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  return `${d.getMonth() + 1}月${d.getDate()}日`
}
</script>

<style scoped>
.dialogue-session-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.dsl-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.dsl-title {
  font-size: var(--hf-f-sm);
  color: var(--text-secondary);
  font-weight: var(--hf-fw-regular);
}
.dsl-count {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}
.dsl-group {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.dsl-archived { opacity: 0.7; margin-top: var(--hf-s-xs); }
.dsl-item {
  display: flex;
  align-items: flex-start;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
  transition: border-color var(--hf-motion-md);
}
.dsl-item:hover { border-color: rgba(var(--accent-rgb), 0.14); }
.dsl-item-archived { opacity: 0.6; }
.dsl-body { flex: 1; min-width: 0; }
.dsl-line { display: flex; align-items: baseline; justify-content: space-between; gap: var(--hf-s-sm); }
.dsl-name { font-size: var(--hf-f-sm); color: var(--text-high); }
.dsl-meta { font-size: var(--hf-f-micro); color: var(--text-dim); flex-shrink: 0; }
.dsl-intents { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin-top: var(--hf-s-xxs); }
.dsl-intent {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--text-low);
}
.dsl-summary {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
  margin-top: var(--hf-s-xxs);
  opacity: 0.85;
}
.dsl-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  font-style: italic;
  margin: var(--hf-s-xs) 0 0;
}
.dsl-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  flex-shrink: 0;
  align-self: center;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-sm);

  min-height: var(--hf-ctrl-mini);
}
.dsl-btn:hover { background: rgba(var(--accent-rgb), 0.18); }
.dsl-btn-restore {
  border-color: rgba(var(--success-rgb), 0.2);
  background: rgba(var(--success-rgb), 0.08);
  color: rgba(var(--success-rgb), 0.75);
}
.dsl-btn-restore:hover {
  background: rgba(var(--success-rgb), 0.16);
  border-color: rgba(var(--success-rgb), 0.35);
}
</style>
