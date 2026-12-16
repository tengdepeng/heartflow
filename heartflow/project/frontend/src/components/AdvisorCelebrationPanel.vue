<template>
  <section class="acp">
    <div class="hf-panel-head acp-head">
      <div class="acp-title-wrap">
        <span class="hf-panel-title acp-title">🎉 庆祝与退休</span>
        <span class="hf-panel-sub acp-sub">为幕僚的里程碑举杯，为告别留一份遗产</span>
      </div>
      <span v-if="stats.total" class="acp-count">{{ stats.total }} 场仪式</span>
    </div>

    <!-- 空态 -->
    <EmptyState v-if="!advisors.length" icon="🎉" title="先创建幕僚，才能为他们庆祝" :glow="false" cta-label="" />

    <template v-else>
      <!-- 创建庆祝 -->
      <div class="acp-add">
        <span class="acp-add-label">创建庆祝事件</span>
        <div class="acp-add-row">
          <select v-model="form.advisorId" class="acp-select">
            <option v-for="a in advisors" :key="a.id" :value="a.id">{{ a.name }}</option>
          </select>
          <select v-model="form.type" class="acp-select">
            <option v-for="(meta, type) in CELEBRATION_TYPE_META" :key="type" :value="type">{{ meta.icon }} {{ meta.label }}</option>
          </select>
        </div>
        <div class="acp-add-row">
          <input v-model="form.title" class="acp-input" placeholder="标题（如：入幕满百日）" />
          <input v-model="form.description" class="acp-input" placeholder="描述…" />
          <button class="acp-add-btn" :disabled="!form.title.trim()" @click="create">创建</button>
        </div>
      </div>

      <!-- 庆祝列表 -->
      <div v-if="celebrations.length" class="acp-list">
        <div v-for="e in sortedCelebrations" :key="e.id" class="acp-item" :class="{ done: e.celebrated }">
          <div class="acp-item-head">
            <span class="acp-item-icon">{{ celIcon(e.type) }}</span>
            <span class="acp-item-name">{{ nameOf(e.advisorId) }}</span>
            <span class="acp-item-type">{{ celLabel(e.type) }}</span>
            <span class="acp-item-date">{{ e.date }}</span>
            <span v-if="e.celebrated" class="acp-done">已庆祝</span>
            <button v-else class="hf-btn hf-btn--sm" @click="complete(e.id)">完成</button>
          </div>
          <p class="acp-item-title">{{ e.title }}</p>
          <p v-if="e.description" class="acp-item-desc">{{ e.description }}</p>
          <div v-if="e.ritual && !e.celebrated" class="acp-ritual">
            <span class="acp-ritual-name">{{ e.ritual.name }}</span>
            <ol class="acp-ritual-steps">
              <li v-for="(s, i) in e.ritual.steps" :key="i">{{ s }}</li>
            </ol>
          </div>
        </div>
      </div>
      <p v-else class="acp-none">还没有庆祝事件。为幕僚的里程碑举杯。</p>

      <!-- 退休仪式 -->
      <div v-if="activeRetirements.length || legacies.length" class="acp-retire">
        <div class="acp-retire-head">
          <span class="acp-retire-title">🕊 退休与遗产</span>
          <span class="acp-retire-sub">{{ stats.completed }} 场完成 · {{ legacies.length }} 件遗产</span>
        </div>
        <div v-for="r in activeRetirements" :key="r.id" class="acp-retire-item">
          <div class="acp-retire-item-head">
            <span class="acp-retire-name">{{ nameOf(r.advisorId) }} 的退休仪式</span>
            <span class="acp-retire-phase">{{ phaseLabel(r.phase) }}</span>
          </div>
          <p class="acp-retire-reason">{{ r.reason }}</p>
          <div class="acp-retire-ctrl">
            <button class="hf-btn hf-btn--sm" @click="advance(r.id)">推进阶段</button>
            <button class="hf-btn hf-btn--ghost" @click="startRetire(r.advisorId)">新退休仪式</button>
          </div>
        </div>
        <div v-if="legacies.length" class="acp-legacies">
          <div v-for="l in legacies" :key="l.id" class="acp-legacy">
            <span class="acp-legacy-icon">{{ legacyIcon(l.type) }}</span>
            <div class="acp-legacy-body">
              <span class="acp-legacy-title">{{ l.title }}</span>
              <p class="acp-legacy-content">{{ l.content }}</p>
            </div>
            <span v-if="l.inheritable" class="acp-legacy-inherit">可继承</span>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useAdvisorCelebration } from '../modules/advisor/celebration'
import { CELEBRATION_TYPE_META } from '../modules/advisor/types'
import type { CelebrationType, RetirementPhase } from '../modules/advisor/types'
import type { AdvisorProfile } from '../types/advisor'
import EmptyState from './EmptyState.vue'

const props = defineProps<{ advisors: AdvisorProfile[] }>()

const cel = useAdvisorCelebration()

const celebrations = computed(() => cel.celebrations.value)
const retirements = computed(() => cel.retirements.value)
const stats = computed(() => cel.getRetirementStats())
const legacies = computed(() => cel.getAllLegacies())
const activeRetirements = computed(() =>
  retirements.value.filter(r => !r.completedAt)
)

const form = ref<{ advisorId: string; type: CelebrationType; title: string; description: string }>({
  advisorId: '',
  type: 'milestone',
  title: '',
  description: '',
})

const sortedCelebrations = computed(() =>
  [...celebrations.value].sort((a, b) => (a.date < b.date ? 1 : -1))
)

function nameOf(id: string) {
  return props.advisors.find(a => a.id === id)?.name ?? '未知'
}
function celLabel(t: CelebrationType) {
  return CELEBRATION_TYPE_META[t]?.label ?? t
}
function celIcon(t: CelebrationType) {
  return CELEBRATION_TYPE_META[t]?.icon ?? '🎉'
}
const PHASE_META: Record<RetirementPhase, string> = {
  contemplation: '沉思',
  farewell: '告别',
  archiving: '归档',
  legacy: '传承',
}
function phaseLabel(p: RetirementPhase) {
  return PHASE_META[p] ?? p
}
const LEGACY_ICON: Record<string, string> = {
  wisdom: '🦉',
  memory: '📷',
  artifact: '🏺',
  blessing: '🕊',
}
function legacyIcon(t: string) {
  return LEGACY_ICON[t] ?? '📦'
}

function create() {
  if (!form.value.advisorId || !form.value.title.trim()) return
  cel.createCelebration(form.value.advisorId, form.value.type, form.value.title.trim(), form.value.description.trim())
  form.value.title = ''
  form.value.description = ''
}
function complete(id: string) {
  cel.completeCelebration(id)
}
function advance(id: string) {
  cel.advanceRetirementPhase(id)
}
function startRetire(advisorId: string) {
  cel.startRetirement(advisorId, '完成使命，荣休归隐')
}

onMounted(() => {
  if (props.advisors.length) form.value.advisorId = props.advisors[0].id
})
</script>

<style scoped>
.acp {
  margin: var(--hf-s-sm) 0 0;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg, rgba(18, 14, 11, 0.6));
  border: 1px solid var(--border, rgba(255, 255, 255, 0.08));
}
.acp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.acp-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.acp-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.acp-sub { font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); }
.acp-count { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.12); color: rgba(var(--accent-rgb), 0.85); white-space: nowrap; }

.acp-add { display: flex; flex-direction: column; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06); }
.acp-add-label { font-size: var(--hf-f-xs); letter-spacing: 1px; color: rgba(var(--accent-text-rgb), 0.85); }
.acp-add-row { display: flex; gap: var(--hf-s-sm); align-items: center; }
.acp-select { flex: 1; padding: var(--hf-s-sm) var(--hf-s-sm); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-size: var(--hf-f-xs); font-family: inherit; outline: none; }
.acp-select:focus { border-color: rgba(var(--accent-rgb), 0.85); }
.acp-input { flex: 1; padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-size: var(--hf-f-xs); font-family: inherit; outline: none; }
.acp-input:focus { border-color: rgba(var(--accent-rgb), 0.85); }
.acp-input::placeholder { color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.35); }
.acp-add-btn { padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.3); background: rgba(var(--accent-rgb), 0.1); color: var(--accent); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); }
.acp-add-btn:hover:not(:disabled) { background: rgba(var(--accent-rgb), 0.18); border-color: rgba(var(--accent-rgb), 0.85); }
.acp-add-btn:disabled { opacity: 0.35; cursor: not-allowed; }

.acp-list { display: flex; flex-direction: column; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.acp-item { padding: var(--hf-s-md) var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); }
.acp-item.done { opacity: 0.55; }
.acp-item-head { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; margin-bottom: var(--hf-s-xs); }
.acp-item-icon { font-size: var(--hf-icon-micro); }
.acp-item-name { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.acp-item-type { font-size: var(--hf-f-xs); color: rgba(var(--accent-rgb), 0.85); }
.acp-item-date { margin-left: auto; font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.35); }
.acp-done { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.acp-item-title { font-size: var(--hf-f-xs); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); margin: 0 0 var(--hf-s-xxs); }
.acp-item-desc { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5); margin: 0 0 var(--hf-s-xs); line-height: 1.5; }
.acp-ritual { padding: var(--hf-s-sm) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.06); border: 1px dashed rgba(var(--hf-ink-warm-240-192-64-rgb), 0.2); }
.acp-ritual-name { font-size: var(--hf-f-xs); color: var(--warning); }
.acp-ritual-steps { margin: var(--hf-s-xs) 0 0; padding-left: var(--hf-s-lg); font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55); line-height: 1.7; }

.acp-btn { padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.3); background: rgba(var(--accent-rgb), 0.1); color: var(--accent); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); }
.acp-btn:hover { background: rgba(var(--accent-rgb), 0.18); }
.acp-btn--small {
  display: inline-flex;
  align-items: center;
  justify-content: center;
   padding: var(--hf-s-xxs) var(--hf-s-sm); font-size: var(--hf-f-micro); 
  min-height: var(--hf-ctrl-mini);
}
.acp-btn--ghost { background: transparent; border-color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.15); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }
.acp-btn--ghost:hover { border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.08); }

.acp-none { font-size: var(--hf-f-xs); color: var(--w2-acp-none-fg, rgba(232, 221, 208, 0.6)); text-align: center; padding: var(--hf-s-lg) 0; margin: 0; }
/* 浅底：原锁暖墨 0.45 实测仅 1.12 ⇒ 深墨 0.9 抬到 8.66；深底 base 不动 */
[data-bg="light"] .acp-none { --w2-acp-none-fg: rgba(62, 52, 40, 0.9); }

.acp-retire { padding: var(--hf-s-md) var(--hf-s-md); border-radius: var(--hf-r-md); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06); }
.acp-retire-head { display: flex; align-items: baseline; justify-content: space-between; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }
.acp-retire-title { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.acp-retire-sub { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4); }
.acp-retire-item { padding: var(--hf-s-sm) 0; border-top: 1px dashed rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06); }
.acp-retire-item-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); }
.acp-retire-name { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.acp-retire-phase { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.12); color: var(--warning); }
.acp-retire-reason { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5); margin: var(--hf-s-xs) 0 var(--hf-s-sm); }
.acp-retire-ctrl { display: flex; gap: var(--hf-s-xs); }
.acp-legacies { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-top: var(--hf-s-sm); }
.acp-legacy { display: flex; align-items: flex-start; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: var(--bg-surface); }
.acp-legacy-icon { font-size: var(--hf-icon-sm); }
.acp-legacy-body { flex: 1; min-width: 0; }
.acp-legacy-title { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.acp-legacy-content { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.55); margin: var(--hf-s-xxs) 0 0; line-height: 1.5; }
.acp-legacy-inherit { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-xs); border-radius: var(--hf-r-xs); background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); white-space: nowrap; }

@media (max-width: 639px) {
  .acp { padding: var(--hf-s-md) var(--hf-s-md); }
  .acp-add-row { flex-direction: column; align-items: stretch; }
}
</style>