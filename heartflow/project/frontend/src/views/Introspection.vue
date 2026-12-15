<!--
  省察室 · 向内看的三个分支

  设计口径（与用户 2026-12-14 拍板一致）：
    · 一个房间、三条分支，共享房间壳
    · 已实装「情绪拆解」（CBT，检验真假）与「自省探查」（执着本质自查，只看见不辩论）
      —— 两支操作语义相反，分属独立 tab，不混引导流
    · 「事件复盘」仍标注未开放，不造假数据、不放空壳冒充功能
    · 检验派（本房间前两支）与觉察派（冥想/正念，留光阁）物理分离
-->
<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import RoomLayout from '../components/RoomLayout.vue'
import CbtThoughtRecord from '../components/CbtThoughtRecord.vue'
import ClingingInquiry from '../components/ClingingInquiry.vue'
import IntentBoundaryHint from '../components/IntentBoundaryHint.vue'
import { readIntentFromQuery } from '../modules/writing-intent'
import { useViewEntrance } from '../composables/useViewEntrance'

const { entranceRef, entranceClass } = useViewEntrance()

interface BranchDef {
  key: string
  icon: string
  label: string
  desc: string
  ready: boolean
}
const BRANCHES: BranchDef[] = [
  { key: 'cbt', icon: '🪞', label: '情绪拆解', desc: '事件 → 想法 → 证据 → 平衡说法', ready: true },
  { key: 'self', icon: '🔍', label: '自省探查', desc: '看见执着的形状、在守什么、它的代价', ready: true },
  { key: 'review', icon: '🧭', label: '事件复盘', desc: '事实 → 得失 → 下一步行动', ready: false },
]

const active = ref('cbt')
const route = useRoute()
const writingIntent = computed(() => {
  const id = readIntentFromQuery(route.query)
  return id === 'inquire' ? id : null
})
</script>

<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance introspection">
    <div data-enter class="intro-ambient" aria-hidden="true">
      <div class="intro-glow intro-glow--top"></div>
      <div class="intro-glow intro-glow--bottom"></div>
    </div>

    <IntentBoundaryHint :intent="writingIntent" />

    <RoomLayout title="省察室" kicker="向内看的三条路" data-enter>
      <template #meta>
        <nav class="intro-branches" role="tablist" aria-label="向内分支">
          <button
            v-for="b in BRANCHES"
            :key="b.key"
            role="tab"
            :aria-selected="active === b.key"
            :class="['intro-branch', { active: active === b.key, locked: !b.ready }]"
            @click="active = b.key"
          >
            <span class="intro-branch-icon" aria-hidden="true">{{ b.icon }}</span>
            <span class="intro-branch-body">
              <span class="intro-branch-label">{{ b.label }}<span v-if="!b.ready" class="intro-locked-mark">未开放</span></span>
              <span class="intro-branch-desc">{{ b.desc }}</span>
            </span>
          </button>
        </nav>
      </template>

      <section data-enter class="intro-content">
        <CbtThoughtRecord v-if="active === 'cbt'" />
        <ClingingInquiry v-else-if="active === 'self'" />
        <div v-else class="intro-pending" role="status">
          <span class="intro-pending-icon" aria-hidden="true">🧭</span>
          <h3 class="intro-pending-title">事件复盘 · 尚未开放</h3>
          <p class="intro-pending-text">
            这一支会还原事件过程、得失与下一步。目前还没有实装，可先用锚点日记的复盘功能。
          </p>
        </div>
      </section>
    </RoomLayout>
  </div>
</template>

<style scoped>
.intro-ambient { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.intro-glow { position: absolute; border-radius: 50%; }
.intro-glow--top { width: 520px; height: 520px; top: -260px; left: 10%; background: radial-gradient(circle, rgba(var(--accent-rgb), 0.06), transparent 70%); }
.intro-glow--bottom { width: 420px; height: 420px; bottom: -220px; right: 5%; background: radial-gradient(circle, rgba(var(--accent-rgb), 0.04), transparent 70%); }

.intro-branches { display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; }
.intro-branch {
  display: inline-flex; align-items: center; gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid rgba(var(--hf-white-rgb), 0.2);
  border-radius: var(--hf-r-md);
  background: transparent;
  color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82);
  font-size: var(--hf-f-xs); text-align: left; cursor: pointer;
  transition: border-color 0.18s ease, background 0.18s ease;
}
.intro-branch:hover { background: rgba(var(--hf-white-rgb), 0.05); }
.intro-branch.active { border-color: var(--accent); background: rgba(var(--accent-rgb), 0.1); color: rgb(var(--hf-ink-azure-240-242-255-rgb)); }
.intro-branch.locked { opacity: 0.6; }
.intro-branch-icon { font-size: var(--hf-f-md); }
.intro-branch-body { display: flex; flex-direction: column; gap: 2px; }
.intro-branch-label { font-weight: 500; }
.intro-branch-desc { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.72); }
.intro-locked-mark { font-size: var(--hf-f-micro); font-weight: 400; margin-left: 6px; padding: 1px 5px; border-radius: var(--hf-r-pill); border: 1px solid rgba(var(--hf-white-rgb), 0.2); }

.intro-content { margin-top: var(--hf-s-lg); }
.intro-pending { padding: var(--hf-s-xl); border-radius: var(--hf-r-lg); background: var(--bg-surface); text-align: center; }
.intro-pending-icon { font-size: 28px; }
.intro-pending-title { font-size: var(--hf-f-md); font-weight: 500; margin: var(--hf-s-sm) 0; color: rgb(var(--hf-ink-azure-240-242-255-rgb)); }
.intro-pending-text { font-size: var(--hf-f-xs); line-height: 1.7; color: rgba(var(--hf-ink-azure-240-242-255-rgb), 0.82); margin: 0 auto; max-width: 480px; }
</style>
