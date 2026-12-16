<template>
  <section class="rup-wrap" aria-label="常用入口排行">
    <div class="hf-panel-head rup-head">
      <span class="hf-panel-title rup-title">常用入口 · 本地估算</span>
      <button class="hf-btn" @click="onToggle">{{ enabled ? '关闭排行' : '开启排行' }}</button>
    </div>

    <template v-if="enabled">
      <ul v-if="ranking.hasData" class="rup-list">
        <li v-for="(row, i) in ranking.rows" :key="row.id" class="rup-row">
          <span class="rup-rank">{{ i + 1 }}</span>
          <span class="rup-name" :title="row.route || row.name">{{ row.name }}</span>
          <span class="rup-track"><i :style="{ width: row.percent + '%' }"></i></span>
          <b class="rup-pct">{{ row.percent }}%</b>
          <span class="rup-count">{{ row.count }} 次</span>
        </li>
      </ul>
      <p v-else class="rup-empty">暂无入口访问数据。</p>
      <p class="rup-note">来源：应用内入口访问次数 · 非系统级 App 时长</p>
    </template>
    <p v-else class="rup-off">默认关闭 · 开启后只在本机呈现应用内入口访问次数。</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { storage } from '../engine/storage'
import { buildRoomUsageRanking, type RoomUsageInput } from '../modules/attention/room-usage'

const props = defineProps<{ entries: RoomUsageInput[] }>()

const ENABLED_KEY = 'hf:attention:room-usage-on'
const enabled = ref<boolean>(readEnabled())
const ranking = computed(() => buildRoomUsageRanking(props.entries))

function readEnabled(): boolean {
  try { return storage.getKV<string>(ENABLED_KEY, '') === 'true' } catch { return false }
}

function onToggle(): void {
  const next = !enabled.value
  enabled.value = next
  try { storage.setKV(ENABLED_KEY, String(next)) } catch { /* fail-soft */ }
}
</script>

<style scoped>
.rup-wrap {
  display: flex; flex-direction: column; gap: 10px;
  margin: 12px 0 4px; padding: 14px;
  border: 1px solid var(--color-border-tertiary);
  border-radius: var(--border-radius-md, 8px);
  background: var(--color-background-tertiary);
}
.rup-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.rup-title { font-size: 13px; font-weight: 600; color: var(--color-text-primary); }
.rup-btn {
  border: 1px solid var(--color-border-tertiary);
  border-radius: var(--border-radius-sm, 6px);
  padding: 5px 12px; font-size: 12px; cursor: pointer;
  color: var(--color-text-primary); background: var(--color-background-secondary);
}
.rup-btn:hover { border-color: var(--accent); }
.rup-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.rup-row { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--color-text-secondary); }
.rup-rank {
  width: 20px; height: 20px; flex-shrink: 0;
  display: inline-flex; align-items: center; justify-content: center;
  border-radius: var(--border-radius-sm, 6px);
  border: 1px solid var(--color-border-tertiary);
  color: var(--accent); font-weight: 600;
}
.rup-name {
  flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--color-text-primary);
}
.rup-track {
  width: 72px; height: 5px; flex-shrink: 0;
  border-radius: var(--border-radius-pill, 999px);
  background: var(--color-border-tertiary); overflow: hidden;
}
.rup-track i { display: block; height: 100%; background: var(--accent); }
.rup-pct { width: 34px; text-align: right; flex-shrink: 0; color: var(--color-text-primary); font-variant-numeric: tabular-nums; }
.rup-count { width: 46px; text-align: right; flex-shrink: 0; color: var(--color-text-tertiary); font-variant-numeric: tabular-nums; }
.rup-empty, .rup-off, .rup-note { margin: 0; font-size: 11px; color: var(--color-text-tertiary); }
</style>
