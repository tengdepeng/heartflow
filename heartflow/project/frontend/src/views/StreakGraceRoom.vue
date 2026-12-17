<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance sg-view">
    <RoomLayout title="宽容阁" subtitle="连续宽容 · 休息日与冻结卡，全由你决定" size="hero">
      <template #actions>
        <button type="button" class="hf-btn" data-test="go-light" @click="router.push('/goals')">留光阁</button>
      </template>

      <!-- 状态摘要 -->
      <section data-enter class="hf-panel-status sg-status">
        <div class="sg-status-item">
          <span class="sg-status-k">宽容机制</span>
          <span class="sg-status-v">{{ enabled ? '已开启' : '已关闭' }}</span>
        </div>
        <div class="sg-status-item">
          <span class="sg-status-k">本月剩余冻结</span>
          <span class="sg-status-v">{{ remaining }} / {{ quota }}</span>
        </div>
        <div class="sg-status-item">
          <span class="sg-status-k">今天是宽容日</span>
          <span class="sg-status-v">{{ todayIsGrace ? '是' : '否' }}</span>
        </div>
      </section>

      <!-- 总开关 -->
      <section data-enter class="sg-card">
        <div class="sg-row">
          <span class="sg-label">🛡 连续宽容</span>
          <button
            type="button"
            class="hf-btn hf-btn--primary"
            data-test="toggle-grace"
            :aria-pressed="enabled"
            @click="toggleGrace"
          >{{ enabled ? '关闭宽容机制' : '开启宽容机制' }}</button>
        </div>
        <p class="sg-desc">
          休息日与冻结日不再中断连续天数；由你主动标记与消耗，不自动补偿、不强制惩罚或奖励。
          默认关闭，所有配置只存在本机。
        </p>
        <div class="sg-scope" data-test="scope">
          <span class="sg-scope-label">生效范围</span>
          <span>冥想光痕 · 自律习惯 · 每日签到 · 运动连续</span>
        </div>
      </section>

      <!-- 详细配置（开启后可见） -->
      <section v-if="enabled" data-enter class="sg-card">
        <div class="sg-row">
          <span class="sg-label">每周休息日</span>
          <div class="sg-weekdays">
            <button
              v-for="(w, i) in weekdayLabels" :key="i" type="button"
              :class="['sg-day', { on: restWeekdays.includes(i) }]"
              :data-test="'weekday-' + i"
              :aria-pressed="restWeekdays.includes(i)"
              @click="toggleWeekday(i)"
            >{{ w }}</button>
          </div>
        </div>

        <div class="sg-row">
          <span class="sg-label">本月冻结额度</span>
          <input
            v-model.number="quotaDraft" type="number" min="0" max="31"
            class="sg-input" data-test="freeze-quota" @change="commitQuota"
          aria-label="本月冻结额度" />
          <button
            type="button" class="hf-btn" data-test="freeze-today"
            :disabled="remaining <= 0" @click="freezeToday"
          >冻结今天</button>
        </div>

        <div v-if="frozenDates.length" class="sg-frozen" data-test="frozen-list">
          已冻结：{{ frozenDates.join('、') }}
        </div>

        <div class="sg-row sg-row-foot">
          <button type="button" class="hf-btn hf-btn--danger" data-test="reset-grace" @click="reset">恢复默认</button>
          <span class="sg-hint">恢复默认 = 关闭并清空全部配置</span>
        </div>
      </section>

      <section data-enter class="sg-card sg-foot">
        <span>想看宽容规则下的连续天数与光痕热力图？</span>
        <button type="button" class="hf-btn" data-test="go-streak" @click="router.push('/goals')">到留光阁查看光痕</button>
      </section>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import RoomLayout from '../components/RoomLayout.vue'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useStreakGrace, isGraceDay, remainingFreeze } from '../modules/light/streak-grace'
import { getLocalDateKey } from '../utils/time'

const { entranceRef, entranceClass } = useViewEntrance()
const router = useRouter()
const grace = useStreakGrace()

const weekdayLabels = ['日', '一', '二', '三', '四', '五', '六']
const quotaDraft = ref(grace.config.value.freezeQuota)

const enabled = computed(() => grace.config.value.enabled)
const quota = computed(() => grace.config.value.freezeQuota)
const restWeekdays = computed(() => grace.config.value.restWeekdays)
const frozenDates = computed(() => grace.config.value.frozenDates)
const remaining = computed(() => remainingFreeze(grace.config.value))
const todayIsGrace = computed(() => isGraceDay(getLocalDateKey(new Date()), grace.config.value))

function toggleGrace() {
  grace.update({ enabled: !enabled.value })
}

function toggleWeekday(i: number) {
  const cur = restWeekdays.value
  const next = cur.includes(i) ? cur.filter(d => d !== i) : [...cur, i].sort()
  grace.update({ restWeekdays: next })
}

function commitQuota() {
  const n = Number(quotaDraft.value)
  const next = Number.isInteger(n) && n >= 0 ? Math.min(31, n) : 0
  quotaDraft.value = next
  grace.update({ freezeQuota: next })
}

function freezeToday() {
  grace.useFreeze(getLocalDateKey(new Date()))
}

function reset() {
  grace.reset()
  quotaDraft.value = 0
}
</script>

<style scoped>
.sg-view { max-width: 900px; margin: 0 auto; padding: var(--hf-s-lg); }
.sg-status {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-lg);
  padding: var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.16);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.5);
}
.sg-status-item { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.sg-status-k { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.sg-status-v { font-size: var(--hf-f-sm); color: var(--text-primary); }
.sg-card {
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.5);
}
.sg-row { display: flex; align-items: center; flex-wrap: wrap; gap: var(--hf-s-sm); }
.sg-row-foot { margin-top: var(--hf-s-md); }
.sg-label { font-size: var(--hf-f-sm); color: var(--accent-text); }
.sg-desc {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-secondary);
}
.sg-scope {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
  padding-top: var(--hf-s-sm);
  border-top: 1px solid rgba(var(--accent-rgb), 0.12);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}
.sg-scope-label { color: var(--accent-text); }
.sg-btn {
  padding: var(--hf-s-xxs) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.sg-btn:hover:not(:disabled) { background: rgba(var(--accent-rgb), 0.18); }
.sg-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.sg-btn-primary { background: rgba(var(--accent-rgb), 0.2); }
.sg-btn-danger { border-color: rgba(var(--danger-rgb), 0.35); color: var(--danger); }
.sg-weekdays { display: flex; gap: var(--hf-s-xxs); }
.sg-day {
  width: 2em;
  height: 2em;
  padding: 0;
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.sg-day.on {
  background: rgba(var(--accent-rgb), 0.25);
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.55);
}
.sg-input {
  width: 5em;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  border-radius: var(--hf-r-sm);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
}
.sg-frozen { margin-top: var(--hf-s-sm); font-size: var(--hf-f-xs); color: var(--text-secondary); }
.sg-hint { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.sg-foot { display: flex; align-items: center; flex-wrap: wrap; gap: var(--hf-s-md); font-size: var(--hf-f-xs); color: var(--text-secondary); }
</style>
