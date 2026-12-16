<template>
  <div class="light-records-panel">
    <!-- 冥想记录 -->
    <section class="lr-section">
      <div class="lr-section-head">
        <span class="lr-section-title">🧘 冥想记录</span>
        <span class="lr-count">{{ activeMeditations.length }} 活跃 · {{ archivedMeditations.length }} 归档</span>
      </div>

      <div v-if="activeMeditations.length" class="lr-list">
        <div v-for="m in activeMeditations" :key="m.id" class="lr-item">
          <span class="lr-icon">{{ MEDITATION_TYPE_META[m.type]?.icon || '🧘' }}</span>
          <div class="lr-body">
            <div class="lr-line">
              <span class="hf-panel-title lr-title">{{ MEDITATION_TYPE_META[m.type]?.label || m.type }}</span>
              <span class="lr-meta">{{ m.duration }} 分钟 · {{ m.date }}</span>
            </div>
            <div v-if="m.stateBefore || m.stateAfter" class="hf-panel-sub lr-sub">
              {{ m.stateBefore || '—' }} → {{ m.stateAfter || '—' }}
            </div>
            <div v-if="m.insight" class="lr-insight">💡 {{ m.insight }}</div>
          </div>
          <button class="hf-btn" @click="pavilion.archiveMeditation(m.id)">归档</button>
        </div>
      </div>
      <p v-else-if="!archivedMeditations.length" class="lr-empty">还没有冥想记录</p>

      <div v-if="archivedMeditations.length" class="lr-archived">
        <div v-for="m in archivedMeditations" :key="m.id" class="lr-item lr-item-archived">
          <span class="lr-icon">{{ MEDITATION_TYPE_META[m.type]?.icon || '🧘' }}</span>
          <div class="lr-body">
            <div class="lr-line">
              <span class="hf-panel-title lr-title">{{ MEDITATION_TYPE_META[m.type]?.label || m.type }}</span>
              <span class="lr-meta">{{ m.duration }} 分钟 · {{ m.date }}</span>
            </div>
          </div>
          <button class="hf-btn lr-btn-restore" @click="pavilion.restoreMeditation(m.id)">恢复</button>
        </div>
      </div>
    </section>

    <!-- 释怀记录 -->
    <section class="lr-section">
      <div class="lr-section-head">
        <span class="lr-section-title">🌊 释怀记录</span>
        <span class="lr-count">{{ activeReleases.length }} 活跃 · {{ archivedReleases.length }} 归档</span>
      </div>

      <div v-if="activeReleases.length" class="lr-list">
        <div v-for="r in activeReleases" :key="r.id" class="lr-item">
          <span class="lr-icon">{{ RELEASE_METHOD_META[r.method]?.icon || '🌊' }}</span>
          <div class="lr-body">
            <div class="lr-line">
              <span class="hf-panel-title lr-title">{{ RELEASE_METHOD_META[r.method]?.label || r.method }}</span>
              <span class="lr-meta">{{ r.date }}</span>
            </div>
            <div class="hf-panel-sub lr-sub lr-clamp">{{ r.content }}</div>
            <div v-if="r.feelingAfter" class="lr-insight">释怀后：{{ r.feelingAfter }}</div>
          </div>
          <button class="hf-btn" @click="pavilion.archiveRelease(r.id)">归档</button>
        </div>
      </div>
      <p v-else-if="!archivedReleases.length" class="lr-empty">还没有释怀记录</p>

      <div v-if="archivedReleases.length" class="lr-archived">
        <div v-for="r in archivedReleases" :key="r.id" class="lr-item lr-item-archived">
          <span class="lr-icon">{{ RELEASE_METHOD_META[r.method]?.icon || '🌊' }}</span>
          <div class="lr-body">
            <div class="lr-line">
              <span class="hf-panel-title lr-title">{{ RELEASE_METHOD_META[r.method]?.label || r.method }}</span>
              <span class="lr-meta">{{ r.date }}</span>
            </div>
            <div class="hf-panel-sub lr-sub lr-clamp">{{ r.content }}</div>
          </div>
          <button class="hf-btn lr-btn-restore" @click="pavilion.restoreRelease(r.id)">恢复</button>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { useLightPavilion } from '../modules/light'
import { MEDITATION_TYPE_META, RELEASE_METHOD_META } from '../modules/light/types'

const pavilion = useLightPavilion()
const { activeMeditations, archivedMeditations, activeReleases, archivedReleases } = pavilion
</script>

<style scoped>
.light-records-panel {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
}
.lr-section {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.5);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.lr-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-sm);
}
.lr-section-title {
  font-size: var(--hf-f-sm);
  color: var(--text-secondary);
  font-weight: var(--hf-fw-regular);
}
.lr-count {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
}
.lr-list, .lr-archived {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.lr-archived { margin-top: var(--hf-s-xs); opacity: 0.7; }
.lr-item {
  display: flex;
  align-items: flex-start;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
  transition: border-color var(--hf-motion-md);
}
.lr-item:hover { border-color: rgba(var(--accent-rgb), 0.14); }
.lr-item-archived { opacity: 0.6; }
.lr-icon { font-size: var(--hf-icon-sm); flex-shrink: 0; line-height: 1.4; }
.lr-body { flex: 1; min-width: 0; }
.lr-line { display: flex; align-items: baseline; justify-content: space-between; gap: var(--hf-s-sm); }
.lr-title { font-size: var(--hf-f-sm); color: var(--text-high); }
.lr-meta { font-size: var(--hf-f-micro); color: var(--text-dim); flex-shrink: 0; }
.lr-sub { font-size: var(--hf-f-xs); color: var(--text-low); margin-top: var(--hf-s-xxs); }
.lr-clamp {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lr-insight { font-size: var(--hf-f-xs); color: var(--text-low); margin-top: var(--hf-s-xxs); opacity: 0.85; }
.lr-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  font-style: italic;
  margin: var(--hf-s-xs) 0 0;
}
.lr-btn {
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
.lr-btn:hover { background: rgba(var(--accent-rgb), 0.18); }
.lr-btn-restore {
  border-color: rgba(var(--success-rgb), 0.2);
  background: rgba(var(--success-rgb), 0.08);
  color: rgba(var(--success-rgb), 0.75);
}
.lr-btn-restore:hover {
  background: rgba(var(--success-rgb), 0.16);
  border-color: rgba(var(--success-rgb), 0.35);
}

/* W2 A4 第68批：.lr-section rgba(--bg-card-rgb,0.5) 浅底未翻浅面，实测 rgb(146,145,145) 中灰卡，
   .lr-count / .lr-empty 的 --text-secondary（浅底暖墨 α0.85）仅 4.37:1。
   浅底翻浅面 + 文字翻深墨；深底 base 一字不改（值守恒）。 */
[data-bg="light"] .lr-section { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92); }
[data-bg="light"] .lr-count,
[data-bg="light"] .lr-empty { color: #2b2620; }
</style>
