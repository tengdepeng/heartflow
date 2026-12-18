<template>
  <section class="adp">
    <div class="hf-panel-head adp-head">
      <div class="adp-title-wrap">
        <span class="hf-panel-title adp-title">🌗 作息与场景</span>
        <span class="hf-panel-sub adp-sub">幕僚此刻在做什么</span>
      </div>
      <span class="adp-slot">🌗 {{ TIME_SLOT_META[life.currentTimeSlot.value]?.label ?? '' }} · {{ TIME_SLOT_META[life.currentTimeSlot.value]?.vibe ?? '' }}</span>
    </div>

    <!-- 空态 -->
    <EmptyState v-if="!advisors.length" icon="🌗" title="先创建幕僚，才能安排他们的作息" :glow="false" cta-label="" />

    <template v-else>
      <!-- 场景分布 -->
      <div class="adp-scenes">
        <div v-for="s in life.getAllScenes()" :key="s.id" class="adp-scene" :class="{ active: sceneHasAdvisors(s.id) }">
          <div class="adp-scene-head">
            <span class="adp-scene-name">{{ s.name }}</span>
            <span class="adp-scene-occ">{{ s.presentAdvisors.length }}/{{ s.maxAdvisors }}</span>
          </div>
          <p class="adp-scene-desc">{{ s.description }}</p>
          <div v-if="sceneHasAdvisors(s.id)" class="adp-stage" aria-hidden="true">
            <AdvisorFigure
              v-for="(act, i) in sceneActivities(s.id)"
              :key="act.id"
              :advisor="advisorFor(act.advisorId)"
              :activity="act.type"
              :delay="i * -0.8"
            />
          </div>
          <div v-if="sceneHasAdvisors(s.id)" class="adp-scene-acts">
            <span v-for="act in sceneActivities(s.id)" :key="act.id" class="adp-act-chip">
              {{ actIcon(act.type) }} {{ nameOf(act.advisorId) }} · {{ actLabel(act.type) }}
            </span>
          </div>
          <div v-else class="adp-scene-empty">空</div>
        </div>
      </div>

      <!-- 幕僚作息 -->
      <div class="adp-list">
        <div v-for="(a, idx) in advisors" :key="a.id" class="adp-item">
          <div class="adp-item-head">
            <div class="adp-item-person">
              <AdvisorFigure
                :advisor="a"
                :activity="currentActs(a.id)[0] ?? 'resting'"
                size="sm"
                :delay="idx * -0.65"
              />
              <span class="adp-item-name">{{ a.name }}</span>
            </div>
            <span class="adp-item-state" :class="{ off: !isActive(a.id) }">{{ isActive(a.id) ? '活跃' : '休眠' }}</span>
          </div>
          <div class="adp-item-acts">
            <span v-for="t in currentActs(a.id)" :key="t" class="adp-act-chip">
              {{ actIcon(t) }} {{ actLabel(t) }}
            </span>
          </div>
          <div class="adp-item-ctrl">
            <select v-model="form[a.id]" class="adp-select">
              <option v-for="(meta, type) in ACTIVITY_META" :key="type" :value="type">{{ meta.icon }} {{ meta.label }}</option>
            </select>
            <button class="hf-btn" @click="start(a.id)">开始</button>
            <button class="hf-btn hf-btn--ghost" @click="end(a.id)">结束</button>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useAdvisorDailyLife } from '../modules/advisor/daily-life'
import { TIME_SLOT_META, ACTIVITY_META } from '../modules/advisor/types'
import type { ActivityType } from '../modules/advisor/types'
import type { AdvisorProfile } from '../types/advisor'
import EmptyState from './EmptyState.vue'
import AdvisorFigure from './advisor/AdvisorFigure.vue'

const props = defineProps<{ advisors: AdvisorProfile[] }>()

const life = useAdvisorDailyLife()
const form = ref<Record<string, ActivityType>>({})

function nameOf(id: string) {
  return advisorFor(id).name
}
function advisorFor(id: string): AdvisorProfile {
  return props.advisors.find(a => a.id === id) ?? ({
    id,
    name: '未知',
    role: 'hermit',
    personality: 'steady',
    state: 'awake',
    affinity: 0,
    level: 0,
    totalInteractions: 0,
    createdAt: '',
    lastActiveAt: null,
    unlocked: true,
  } as AdvisorProfile)
}
function actLabel(t: ActivityType) {
  return ACTIVITY_META[t]?.label ?? t
}
function actIcon(t: ActivityType) {
  return ACTIVITY_META[t]?.icon ?? '·'
}
function isActive(id: string) {
  const s = life.scenes.value
  void s
  const schedule = (life as unknown as { currentActivities: { value: { advisorId: string }[] } }).currentActivities.value
  return schedule.some(a => a.advisorId === id)
}
function currentActs(id: string): ActivityType[] {
  // 正在进行的活动优先于作息表：列表小人与场景舞台保持一致
  const active = life.currentActivities.value.find(a => a.advisorId === id)
  return active ? [active.type] : life.getCurrentActivities(id)
}
function sceneHasAdvisors(sceneId: string) {
  return life.getSceneActivities(sceneId).length > 0
}
function sceneActivities(sceneId: string) {
  return life.getSceneActivities(sceneId)
}

function sceneForActivity(type: ActivityType): string {
  const scenes = life.getAllScenes()
  // 休息保持默认进书房（不打扰已有书桌仪式），其余活动优先去适配且未满的场景
  if (type !== 'resting') {
    const fit = scenes.find(s =>
      s.suitableActivities.includes(type)
      && life.getSceneActivities(s.id).length < s.maxAdvisors,
    )
    if (fit) return fit.id
  }
  return scenes[0]?.id ?? 'study-room'
}
function start(id: string) {
  const type = form.value[id] ?? 'resting'
  life.startActivity(id, type, sceneForActivity(type))
}
function end(id: string) {
  life.endActivity(id)
}

onMounted(() => {
  props.advisors.forEach(a => {
    form.value[a.id] = 'resting'
    if (!(life as unknown as { currentActivities: { value: { advisorId: string }[] } }).currentActivities.value.some(act => act.advisorId === a.id)) {
      life.initSchedule(a.id, a.personality ?? 'hermit')
    }
  })
})
</script>

<style scoped>
.adp {
  margin: var(--hf-s-sm) 0 0;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg, rgba(18, 14, 11, 0.6));
  border: 1px solid var(--border, rgba(255, 255, 255, 0.08));
}
.adp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.adp-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.adp-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.adp-sub { font-size: var(--hf-f-xs); color: rgba(var(--accent-text-rgb), 0.85); }
.adp-slot { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--accent-rgb), 0.12); color: rgba(var(--accent-rgb), 0.85); white-space: nowrap; }

.adp-scenes { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.adp-scene { padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); }
.adp-scene.active { border-color: rgba(var(--accent-rgb), 0.25); }
.adp-scene-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); }
.adp-scene-name { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.adp-scene-occ { font-size: var(--hf-f-xs); color: var(--w2-adp-scene-occ-fg, rgba(232, 221, 208, 0.65)); }
.adp-scene-desc { font-size: var(--hf-f-xs); color: var(--w2-adp-scene-desc-fg, rgba(232, 221, 208, 0.65)); margin: var(--hf-s-xs) 0; line-height: 1.4; }
.adp-stage { display: flex; align-items: flex-end; gap: var(--hf-s-sm); min-height: 50px; margin: 0 0 var(--hf-s-xs); padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: linear-gradient(180deg, rgba(var(--accent-rgb), 0.04), rgba(var(--accent-rgb), 0.09)); overflow: hidden; }
.adp-scene-acts { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); }
.adp-scene-empty { font-size: var(--hf-f-xs); color: var(--w2-adp-scene-empty-fg, rgba(232, 221, 208, 0.65)); }
/* W2 第39批原锁暖墨 0.4/0.45，实测浅底仅 1.11~1.13（白字白底）⇒ 改深墨 0.9 */
[data-bg="light"] .adp-scene-occ { --w2-adp-scene-occ-fg: rgba(62, 52, 40, 0.9); }
[data-bg="light"] .adp-scene-desc { --w2-adp-scene-desc-fg: rgba(62, 52, 40, 0.9); }
[data-bg="light"] .adp-scene-empty { --w2-adp-scene-empty-fg: rgba(62, 52, 40, 0.9); }
/* 浅底：item-state 灰绿 / btn 金 在浅底不达标 ⇒ 深墨 0.9（solver 8.79）；深底 base 不动 */
[data-bg="light"] .adp-item-state,
[data-bg="light"] .adp-btn:not(.adp-btn--ghost),
[data-bg="light"] .adp-btn--ghost { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
/* .adp-item-state.off 与本段同特异性且定义更靠后 ⇒ 需 3 类特异性压过（休眠态 solver 8.12） */
[data-bg="light"] .adp-item-state.off { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }

.adp-list { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.adp-item { padding: var(--hf-s-md) var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); }
.adp-item-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-xs); }
.adp-item-person { display: flex; align-items: center; gap: var(--hf-s-xs); min-width: 0; }
.adp-item-name { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.adp-item-state { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.adp-item-state.off { background: rgba(148,163,184,0.12); color: #94a3b8; }
.adp-item-acts { display: flex; flex-wrap: wrap; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.adp-act-chip { font-size: var(--hf-f-xs); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-xs); background: rgba(var(--accent-rgb), 0.12); color: rgba(var(--accent-rgb), 0.85); }
.adp-item-ctrl { display: flex; gap: var(--hf-s-xs); align-items: center; }
.adp-select { flex: 1; padding: var(--hf-s-xs) var(--hf-s-sm); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-size: var(--hf-f-xs); font-family: inherit; outline: none; }
.adp-select:focus { border-color: rgba(var(--accent-rgb), 0.85); }
.adp-btn { padding: var(--hf-s-xs) var(--hf-s-md); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.3); background: rgba(var(--accent-rgb), 0.1); color: var(--accent-text); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); }
.adp-btn:hover { background: rgba(var(--accent-rgb), 0.18); }
.adp-btn--ghost { background: transparent; border-color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.15); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }
.adp-btn--ghost:hover { border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.4); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.08); }

@media (max-width: 639px) {
  .adp { padding: var(--hf-s-md) var(--hf-s-md); }
  .adp-scenes { grid-template-columns: 1fr; }
  .adp-item-ctrl { flex-wrap: wrap; }
}
</style>