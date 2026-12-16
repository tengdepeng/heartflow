<template>
  <section class="cvp">
    <div class="hf-panel-head cvp-head">
      <div class="cvp-title-wrap">
        <span class="hf-panel-title cvp-title">🗝️ 胶囊库档案</span>
        <span class="hf-panel-sub cvp-sub">封存、等待、开启，皆是时光的仪式</span>
      </div>
      <span v-if="vault.total" class="cvp-tag" :style="tagStyle">{{ tagLabel }}</span>
    </div>

    <!-- 空态引导 -->
    <div v-if="!vault.total" class="cvp-empty">
      <p class="cvp-empty-title">胶囊库未启</p>
      <p class="cvp-empty-desc">
        时光匣还空着。封存第一封胶囊，它会在这里显影成一段等待的刻度——封存、等待、开启，皆是时光的仪式。
      </p>
    </div>

    <template v-else>
      <!-- 状态分布 -->
      <div class="hf-panel-status cvp-status">
        <div v-for="s in statusRows" :key="s.key" class="cvp-status-cell" :style="{ '--st': s.color }">
          <span class="cvp-status-icon">{{ s.icon }}</span>
          <b>{{ s.count }}</b>
          <span class="cvp-status-label">{{ s.label }}</span>
        </div>
      </div>

      <!-- 下一封 -->
      <div v-if="vault.nextToOpen" class="cvp-next">
        <div class="cvp-next-head">
          <span class="cvp-next-label">下一封</span>
          <span class="cvp-next-status" :style="{ color: nextMeta.color }">{{ nextMeta.icon }} {{ nextMeta.label }}</span>
        </div>
        <p class="cvp-next-title">{{ vault.nextToOpen.title }}</p>
        <p class="cvp-next-count">{{ countdownText(vault.nextToOpen, now) }}</p>
      </div>

      <!-- 逾末催启 -->
      <div v-if="vault.overdueList.length" class="cvp-block">
        <span class="cvp-block-title">逾末催启 · {{ vault.overdueList.length }}</span>
        <div v-for="c in vault.overdueList" :key="c.id" class="cvp-row">
          <span class="cvp-row-icon">⏰</span>
          <span class="cvp-row-title">{{ c.title }}</span>
          <span class="cvp-row-meta">{{ countdownText(c, now) }}</span>
        </div>
      </div>

      <!-- 即将开启 -->
      <div v-if="upcoming.length" class="cvp-block">
        <span class="cvp-block-title">即将开启 · {{ upcoming.length }}</span>
        <div v-for="c in upcoming" :key="c.id" class="cvp-row">
          <span class="cvp-row-icon">🗝️</span>
          <span class="cvp-row-title">{{ c.title }}</span>
          <span class="cvp-row-meta">{{ countdownText(c, now) }}</span>
        </div>
      </div>

      <!-- 最近开启回看 -->
      <div v-if="vault.recentlyOpened.length" class="cvp-block">
        <span class="cvp-block-title">最近开启回看 · {{ vault.recentlyOpened.length }}</span>
        <div v-for="c in vault.recentlyOpened" :key="c.id" class="cvp-row">
          <span class="cvp-row-icon">📖</span>
          <span class="cvp-row-title">{{ c.title }}</span>
          <span class="cvp-row-meta">{{ formatDate(c.openedAt) }}</span>
        </div>
      </div>

      <!-- 温和洞察 -->
      <ul v-if="insights.length" class="cvp-insights">
        <li v-for="(s, i) in insights" :key="i">{{ s }}</li>
      </ul>
    </template>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import type { TimeCapsule } from '../modules/capsule'
import {
  capsuleVault,
  capsuleStatus,
  countdownText,
  capsuleVaultInsights,
  CAPSULE_STATUS_META,
  CAPSULE_STATUS_ORDER,
  type CapsuleStatus,
  type CapsuleVault,
} from '../modules/capsule/capsule-vault'

const props = defineProps<{ capsules: TimeCapsule[] }>()

const STATUS_COLORS: Record<CapsuleStatus, string> = {
  sealed: 'hsl(272 46% 58%)',
  openable: 'hsl(40 46% 55%)',
  overdue: '#c46a5a',
  open: '#8a9a7a',
}

const now = ref(new Date())
const vault = ref<CapsuleVault>(capsuleVault([], now.value))
const insights = ref<string[]>([])

function refresh() {
  now.value = new Date()
  vault.value = capsuleVault(props.capsules, now.value)
  insights.value = capsuleVaultInsights(vault.value, now.value)
}

watch(() => props.capsules, () => refresh(), { deep: true })

const statusRows = computed(() =>
  CAPSULE_STATUS_ORDER.map((key) => ({
    key,
    ...CAPSULE_STATUS_META[key],
    count: vault.value[key],
    color: STATUS_COLORS[key],
  })),
)

const nextMeta = computed(() => {
  const s = vault.value.nextToOpen ? capsuleStatus(vault.value.nextToOpen, now.value) : 'sealed'
  return { ...CAPSULE_STATUS_META[s], color: STATUS_COLORS[s] }
})

const tagLabel = computed(() => nextMeta.value.label)
const tagStyle = computed(() => ({
  background: `${nextMeta.value.color}22`,
  color: nextMeta.value.color,
}))

const upcoming = computed(() =>
  vault.value.imminent.filter((c) => capsuleStatus(c, now.value) !== 'overdue'),
)

function formatDate(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

refresh()
</script>

<style scoped>
.cvp {
  margin: var(--hf-s-sm) auto 0;
  max-width: 640px;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg, rgba(15, 13, 20, 0.6));
  border: 1px solid var(--border, var(--hf-overlay-white-6));
}
.cvp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.cvp-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.cvp-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high, rgba(var(--text-primary-rgb), 0.88)); }
.cvp-sub { font-size: var(--hf-f-xs); color: var(--text-bright); }
.cvp-tag { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); white-space: nowrap; }

.cvp-empty { padding: var(--hf-s-sm) 0 var(--hf-s-xs); }
.cvp-empty-title { font-size: var(--hf-f-sm); color: rgba(var(--hf-ink-cool-226-220-240-rgb), 0.7); margin: 0 0 var(--hf-s-xs); }
.cvp-empty-desc { font-size: var(--hf-f-xs); line-height: 1.7; color: var(--w2-cvp-empty-desc-fg, rgba(var(--hf-ink-cool-226-220-240-rgb), 0.85)); margin: 0; }

.cvp-status { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.cvp-status-cell {
  flex: 1; display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs); border-radius: var(--hf-r-md); background: var(--bg-card, var(--bg-surface));
}
.cvp-status-icon { font-size: var(--hf-icon-micro); }
.cvp-status-cell b { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: var(--text-high, rgba(var(--text-primary-rgb), 0.88)); }
.cvp-status-label { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-cool-226-220-240-rgb), 0.4); }
.cvp-status-cell b { color: var(--st); }

.cvp-next {
  padding: var(--hf-s-md) var(--hf-s-md); border-radius: var(--hf-r-md); margin-bottom: var(--hf-s-md);
  background: rgba(124, 108, 240, 0.07); border: 1px solid rgba(124, 108, 240, 0.2);
}
.cvp-next-head { display: flex; align-items: center; justify-content: space-between; }
.cvp-next-label { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-cool-226-220-240-rgb), 0.45); }
.cvp-next-status { font-size: var(--hf-f-xs); }
.cvp-next-title { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: rgba(var(--hf-ink-white-rgb), 0.9); margin: var(--hf-s-sm) 0 var(--hf-s-xxs); }
.cvp-next-count { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-cool-226-220-240-rgb), 0.55); margin: 0; }

.cvp-block { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
.cvp-block-title { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-cool-226-220-240-rgb), 0.5); margin-bottom: var(--hf-s-xxs); }
.cvp-row {
  display: flex; align-items: center; gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: var(--bg-card, var(--bg-surface));
}
.cvp-row-icon { width: 18px; text-align: center; font-size: var(--hf-icon-micro); }
.cvp-row-title { flex: 1; font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-cool-226-220-240-rgb), 0.75); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cvp-row-meta { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-cool-226-220-240-rgb), 0.45); flex-shrink: 0; }

.cvp-insights { list-style: none; margin: 0; padding: var(--hf-s-md) 0 0; border-top: 1px dashed rgba(var(--accent-rgb), 0.14); display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.cvp-insights li { font-size: var(--hf-f-xs); line-height: 1.65; color: rgba(var(--hf-ink-cool-226-220-240-rgb), 0.6); }
.cvp-insights li::before { content: '· '; color: rgba(var(--accent-rgb), 0.85); }

/* W2 group-A: light-mode empty desc must stay dark ink (measured light base rgb(252,251,249)). */
[data-bg="light"] .cvp-empty-desc { --w2-cvp-empty-desc-fg: rgba(31, 27, 22, 0.9); }
</style>
