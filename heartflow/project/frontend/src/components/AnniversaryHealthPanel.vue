<template>
  <section class="ahp-panel" aria-label="纪念日与羁绊健康">
    <div class="ahp-head">
      <span class="ahp-title">💝 纪念日与羁绊健康</span>
      <span class="ahp-sub">纪念日 · 提醒 · 关系健康</span>
    </div>

    <!-- 纪念日统计 -->
    <div class="ahp-block">
      <h3 class="ahp-block-title">纪念日统计</h3>
      <div class="ahp-grid">
        <div class="ahp-cell">
          <b>{{ stats.total }}</b><span>总纪念日</span>
        </div>
        <div class="ahp-cell">
          <b>{{ stats.upcoming }}</b><span>即将到来</span>
        </div>
        <div class="ahp-cell">
          <b>{{ stats.reminders }}</b><span>需提醒</span>
        </div>
        <div class="ahp-cell">
          <b>{{ stats.persons }}</b><span>覆盖人物</span>
        </div>
      </div>
    </div>

    <!-- 添加纪念日 -->
    <div class="ahp-block">
      <h3 class="ahp-block-title">添加纪念日</h3>
      <div class="ahp-form">
        <select v-model="form.personId" class="ahp-select" aria-label="人物">
          <option value="" disabled>选择人物</option>
          <option v-for="p in props.persons" :key="p.id" :value="p.id">{{ p.name }}</option>
        </select>
        <input v-model="form.title" type="text" class="ahp-input" placeholder="纪念日名称（如：相识纪念日）" aria-label="纪念日名称" />
        <input v-model="form.date" type="date" class="ahp-input" aria-label="纪念日日期" />
        <div class="ahp-type-picker" aria-label="纪念日类型">
          <button
            v-for="(meta, t) in ANNIVERSARY_TYPE_META"
            :key="t"
            type="button"
            class="ahp-type-btn"
            :class="{ 'ahp-type-btn--on': form.type === t }"
            @click="form.type = t"
          >{{ meta.icon }} {{ meta.label }}</button>
        </div>
        <div class="ahp-form-row">
          <label class="ahp-check"><input v-model="form.recurring" type="checkbox" /> 每年重复</label>
          <label class="ahp-remind">提前
            <input v-model.number="form.reminderDays" type="number" min="0" max="30" class="ahp-num" aria-label="提前提醒天数" /> 天提醒
          </label>
        </div>
        <input v-model="form.note" type="text" class="ahp-input" placeholder="备注（可选）" aria-label="备注" />
        <button class="ahp-save" :disabled="!canAdd" @click="onAdd">保存纪念日</button>
      </div>
    </div>

    <!-- 即将到来 -->
    <div class="ahp-block" v-if="upcoming.length">
      <h3 class="ahp-block-title">即将到来</h3>
      <div v-for="a in upcoming" :key="a.id" class="ahp-ann">
        <span class="ahp-ann-icon">{{ metaOf(a.type).icon }}</span>
        <span class="ahp-ann-title">{{ a.title }}</span>
        <span class="ahp-ann-person">{{ personName(a.personId) }}</span>
        <span class="ahp-ann-date">{{ a.date }}</span>
        <span class="ahp-ann-days">{{ daysLabel(a.id) }}</span>
      </div>
    </div>

    <!-- 需提醒 -->
    <div class="ahp-block" v-if="reminders.length">
      <h3 class="ahp-block-title">需提醒</h3>
      <div v-for="a in reminders" :key="a.id" class="ahp-ann">
        <span class="ahp-ann-icon">{{ metaOf(a.type).icon }}</span>
        <span class="ahp-ann-title">{{ a.title }}</span>
        <span class="ahp-ann-person">{{ personName(a.personId) }}</span>
        <span class="ahp-ann-date">{{ a.date }}</span>
        <span class="ahp-ann-remind">提前 {{ a.reminderDays }} 天</span>
      </div>
    </div>

    <!-- 纪念日列表 -->
    <div class="ahp-block">
      <h3 class="ahp-block-title">纪念日列表</h3>
      <template v-if="anniversaries.length">
        <div v-for="a in anniversaries" :key="a.id" class="ahp-ann">
          <span class="ahp-ann-icon">{{ metaOf(a.type).icon }}</span>
          <span class="ahp-ann-title">{{ a.title }}</span>
          <span class="ahp-ann-person">{{ personName(a.personId) }}</span>
          <span class="ahp-ann-date">{{ a.date }}</span>
          <span v-if="a.recurring" class="ahp-ann-recur">每年</span>
          <button type="button" class="ahp-ann-del" aria-label="删除纪念日" @click="onRemove(a.id)"><UiIcon name="close" /></button>
        </div>
      </template>
      <EmptyState v-else icon="📅" title="暂无纪念日" hint="在下方添加第一个纪念日。" />
    </div>

    <!-- 关系健康 -->
    <div class="ahp-block">
      <h3 class="ahp-block-title">关系健康</h3>
      <template v-if="healthList.length">
        <div v-for="h in healthList" :key="h.personId" class="ahp-health">
          <div class="ahp-health-head">
            <span class="ahp-health-name">{{ h.personName }}</span>
            <span class="ahp-health-score" :style="{ color: levelMeta(h.level).color }">{{ h.score }}</span>
            <span
              class="ahp-health-level"
              :style="{ color: levelMeta(h.level).color, borderColor: levelMeta(h.level).color + '55', background: levelMeta(h.level).color + '14' }"
            >{{ levelMeta(h.level).label }}</span>
          </div>
          <div class="ahp-health-meta">
            <span>互动 {{ h.interactionCount }} 次</span>
            <span>频率 {{ h.interactionFrequency }}</span>
            <span>纪念日 {{ h.anniversaryCount }}</span>
          </div>
          <ul v-if="h.suggestions.length" class="ahp-health-sug">
            <li v-for="(s, i) in h.suggestions" :key="i">💡 {{ s }}</li>
          </ul>
        </div>
      </template>
      <EmptyState v-else icon="💞" title="还没有人物数据" hint="添加羁绊后，在这里查看关系健康。" />
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { reactive, computed, onMounted } from 'vue'
import EmptyState from './EmptyState.vue'
import type { Person } from '../modules/relation/types'
import {
  useInteractionJournal,
  useAnniversaries,
  useRelationshipHealth,
  ANNIVERSARY_TYPE_META,
  HEALTH_LEVEL_META,
} from '../modules/relation/interaction-journal'
import type { Anniversary, RelationshipHealth } from '../modules/relation/interaction-journal'

const props = defineProps<{ persons: Person[] }>()

const journal = useInteractionJournal()
const anniversariesModule = useAnniversaries()
const healthModule = useRelationshipHealth(journal, anniversariesModule)

const anniversaries = computed(() => anniversariesModule.anniversaries.value)
const upcoming = computed(() => anniversariesModule.getUpcomingAnniversaries(30))
const reminders = computed(() => anniversariesModule.getReminderAnniversaries())
const healthList = computed(() => healthModule.computeAllHealth(props.persons))

const stats = computed(() => {
  const uniquePersons = new Set(anniversaries.value.map((a) => a.personId))
  return {
    total: anniversaries.value.length,
    upcoming: upcoming.value.length,
    reminders: reminders.value.length,
    persons: uniquePersons.size,
  }
})

function metaOf(type: Anniversary['type']) {
  return ANNIVERSARY_TYPE_META[type] ?? { label: type, icon: '📌', color: '#f0c040' }
}

function levelMeta(level: RelationshipHealth['level']) {
  return HEALTH_LEVEL_META[level] ?? { label: level, color: '#94a3b8', minScore: 0 }
}

function personName(personId: string): string {
  return props.persons.find((p) => p.id === personId)?.name ?? '未知'
}

function daysLabel(anniversaryId: string): string {
  const days = anniversariesModule.daysUntilAnniversary(anniversaryId)
  if (days === null) return ''
  if (days === 0) return '今天'
  return `${days} 天后`
}

// ---- 添加纪念日 ----
const form = reactive({
  personId: '',
  title: '',
  date: '',
  type: 'custom' as Anniversary['type'],
  recurring: true,
  reminderDays: 3,
  note: '',
})

const canAdd = computed(() => form.personId !== '' && form.title.trim() !== '' && form.date !== '')

function onAdd(): void {
  if (!canAdd.value) return
  anniversariesModule.createAnniversary(
    form.personId,
    form.title.trim(),
    form.date,
    form.type,
    form.recurring,
    form.reminderDays,
    form.note.trim() || undefined,
  )
  form.title = ''
  form.date = ''
  form.type = 'custom'
  form.note = ''
}

function onRemove(id: string): void {
  anniversariesModule.removeAnniversary(id)
}

onMounted(() => {
  journal.loadInteractions()
  anniversariesModule.loadAnniversaries()
})
</script>

<style scoped>
.ahp-panel {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: linear-gradient(160deg, rgba(var(--hf-ink-warm-240-192-64-rgb), 0.07), rgba(var(--hf-ink-moss-138-154-122-rgb), 0.04));
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.18);
}

.ahp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
}

.ahp-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: #e8e0d8;
}

.ahp-sub {
  font-size: var(--hf-f-xs);
  color: var(--w2-ahp-sub-fg, #a89e90);
}

.ahp-block {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.ahp-block-title {
  margin: 0;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-warm-216-204-184-rgb));
}

.ahp-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}

.ahp-cell {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.07);
  text-align: center;
}

.ahp-cell b {
  font-size: var(--hf-f-md);
  color: rgb(var(--hf-ink-warm-232-192-96-rgb));
}

.ahp-cell span {
  font-size: var(--hf-f-xs);
  color: #a89e90;
}

.ahp-form {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.ahp-select,
.ahp-input {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.25);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
  color: #e8e0d8;
  font-size: var(--hf-f-xs);
  outline: none;
  width: 100%;
}

.ahp-select option {
  background: #1c1814;
  color: #e8e0d8;
}

.ahp-type-picker {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.ahp-type-btn {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.25);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
  color: #a89e90;
  cursor: pointer;
}

.ahp-type-btn--on {
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.5);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.16);
  color: rgb(var(--hf-ink-warm-232-192-96-rgb));
}

.ahp-form-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-lg);
  font-size: var(--hf-f-xs);
  color: #a89e90;
}

.ahp-check {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  cursor: pointer;
}

.ahp-remind {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
}

.ahp-num {
  width: 48px;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.25);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
  color: #e8e0d8;
  font-size: var(--hf-f-xs);
  outline: none;
}

.ahp-save {
  align-self: flex-start;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.4);
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.16);
  color: rgb(var(--hf-ink-warm-232-192-96-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}

.ahp-save:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.ahp-ann {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.06);
  flex-wrap: wrap;
}

.ahp-ann-icon {
  font-size: var(--hf-icon-micro);
}

.ahp-ann-title {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: #e8e0d8;
}

.ahp-ann-person {
  font-size: var(--hf-f-xs);
  color: #a89e90;
}

.ahp-ann-date {
  font-size: var(--hf-f-xs);
  color: #a89e90;
  margin-left: auto;
}

.ahp-ann-days {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-warm-232-192-96-rgb));
}

.ahp-ann-remind {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
}

.ahp-ann-recur {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid rgba(var(--hf-ink-moss-138-154-122-rgb), 0.3);
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.1);
  color: rgb(var(--hf-ink-moss-138-154-122-rgb));
}

.ahp-ann-del {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  width: 22px;
  height: 22px;
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--hf-ink-warm-196-106-90-rgb), 0.3);
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.1);
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;

  min-height: 24px;
  min-width: 24px;
}

.ahp-health {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.06);
}

.ahp-health-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.ahp-health-name {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: #e8e0d8;
}

.ahp-health-score {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
}

.ahp-health-level {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid transparent;
}

.ahp-health-meta {
  display: flex;
  gap: var(--hf-s-md);
  font-size: var(--hf-f-xs);
  color: #a89e90;
}

.ahp-health-sug {
  margin: 0;
  padding-left: var(--hf-s-lg);
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: #c8bca8;
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .ahp-sub { --w2-ahp-sub-fg: #6b6353; }
</style>
