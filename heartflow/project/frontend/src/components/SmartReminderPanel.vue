<template>
  <section class="sr-panel" aria-label="智能提醒">
    <div class="hf-panel-head sr-panel-head">
      <span class="hf-panel-title sr-panel-title">⏰ 智能提醒</span>
      <span class="hf-panel-sub sr-panel-sub">本地规则 · 宪法门控 · 不诱导</span>
      <button class="hf-btn hf-btn--primary" @click="runCheck">检查提醒</button>
    </div>

    <!-- 待确认提醒 -->
    <div v-if="pendingReminders.length" class="sr-block">
      <span class="sr-block-label">待确认 · {{ pendingReminders.length }}</span>
      <div v-for="r in pendingReminders" :key="r.id" class="sr-pending">
        <span class="sr-pending-msg">{{ r.message }}</span>
        <span class="sr-pending-time">{{ fmtTime(r.triggeredAt) }}</span>
        <button class="hf-btn" @click="ack(r.id)">确认</button>
      </div>
    </div>

    <!-- 提醒规则 -->
    <div class="sr-block">
      <span class="sr-block-label">提醒规则 · {{ reminder.rules.value.length }}</span>
      <div v-for="rule in reminder.rules.value" :key="rule.id" class="sr-rule">
        <div class="sr-rule-main">
          <span class="sr-rule-type" :style="{ color: RULE_TYPE_META[rule.type].color }">
            {{ RULE_TYPE_META[rule.type].icon }} {{ RULE_TYPE_META[rule.type].label }}
          </span>
          <span class="sr-rule-msg">{{ rulePreview(rule) }}</span>
          <span class="sr-rule-prio" :class="`prio-${rule.priority}`">{{ PRIORITY_LABELS[rule.priority] }}</span>
        </div>
        <button
          class="sr-toggle"
          :class="{ on: rule.enabled }"
          @click="reminder.toggleRule(rule.id)"
        >{{ rule.enabled ? '开' : '关' }}</button>
      </div>
    </div>

    <!-- 提醒记录 -->
    <div v-if="records.length" class="sr-block">
      <span class="sr-block-label">提醒记录 · {{ records.length }}</span>
      <div v-for="r in records.slice(0, 8)" :key="r.id" class="sr-record">
        <span class="sr-record-dot" :class="{ done: r.acknowledged }" />
        <span class="sr-record-msg">{{ r.message }}</span>
        <span class="sr-record-time">{{ fmtTime(r.triggeredAt) }}</span>
      </div>
    </div>
    <p v-else class="sr-hint">还没有提醒记录。点击「检查提醒」按当前锚点状态生成提醒。</p>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useSmartReminder } from '../modules/anchor/celebration'
import type { ReminderRule } from '../modules/anchor/celebration'
import type { Anchor } from '../modules/anchor/types'

const props = defineProps<{ anchors: Anchor[] }>()

const RULE_TYPE_META: Record<ReminderRule['type'], { label: string; icon: string; color: string }> = {
  time: { label: '定时', icon: '🕐', color: '#9fc4e8' },
  priority: { label: '优先级', icon: '⚑', color: '#f0c040' },
  deadline: { label: '截止', icon: '⏳', color: '#e0a96d' },
  drift: { label: '漂移', icon: '↻', color: '#c46a5a' },
  idle: { label: '空闲', icon: '◌', color: '#8a97ad' },
  streak: { label: '连续', icon: '🔥', color: '#d98c7a' },
}

const PRIORITY_LABELS: Record<ReminderRule['priority'], string> = {
  low: '低',
  medium: '中',
  high: '高',
}

const reminder = useSmartReminder()
onMounted(() => reminder.loadAll())

const pendingReminders = computed(() => reminder.getPendingReminders())
const records = computed(() => reminder.records.value)

function runCheck() {
  reminder.checkReminders(props.anchors)
}

/** 规则列表展示示例文案：把运行期占位符替换成条件阈值，避免界面出现原始 {days}/{count}。 */
function rulePreview(rule: ReminderRule): string {
  const { condition } = rule
  const values: Record<string, string | number | undefined> = {
    anchorText: '锚点',
    days: rule.type === 'streak' ? condition.streakDays : condition.idleDays,
    count: rule.type === 'drift' ? condition.maxDriftCount : 'N',
  }
  return rule.messageTemplate.replace(/\{(\w+)\}/g, (_, key: string) =>
    String(values[key] ?? '…'),
  )
}

function ack(id: string) {
  reminder.acknowledgeReminder(id)
}

function fmtTime(iso: string) {
  const d = new Date(iso)
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
</script>

<style scoped>
.sr-panel {
  background: linear-gradient(135deg, rgba(60, 70, 90, 0.35), rgba(40, 48, 64, 0.25));
  border: 1px solid rgba(140, 160, 190, 0.18);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
  margin: var(--hf-s-md) 0;
}
.sr-panel-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.sr-panel-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.sr-panel-sub {
  flex: 1;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
}
.sr-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: transparent;
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.sr-btn-primary {
  background: rgba(var(--accent-rgb), .2);
  border-color: rgba(var(--accent-rgb), .5);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.sr-block { margin-bottom: var(--hf-s-md); }
.sr-block-label {
  display: block;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
  margin-bottom: var(--hf-s-sm);
}
.sr-pending {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.08);
  border: 1px solid rgba(var(--hf-ink-warm-240-192-64-rgb), 0.25);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  margin-bottom: var(--hf-s-xs);
}
.sr-pending-msg {
  flex: 1;
  font-size: var(--hf-f-xs);
  color: #e8d9a8;
}
.sr-pending-time {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
}
.sr-rule {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  background: rgba(20, 26, 38, 0.45);
  border: 1px solid rgba(140, 160, 190, 0.12);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  margin-bottom: var(--hf-s-xs);
}
.sr-rule-main {
  flex: 1;
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  min-width: 0;
}
.sr-rule-type {
  font-size: var(--hf-f-xs);
  white-space: nowrap;
}
.sr-rule-msg {
  flex: 1;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sr-rule-prio {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(140, 160, 190, 0.12);
}
.sr-rule-prio.prio-high { color: #d87e6e; }
.sr-rule-prio.prio-medium { color: rgb(var(--hf-ink-warm-224-169-109-rgb)); }
.sr-rule-prio.prio-low { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.sr-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  width: 34px;
  height: 22px;
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(140, 160, 190, 0.3);
  background: rgba(20, 26, 38, 0.6);
  color: rgb(var(--hf-ink-azure-122-135-156-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;

  min-height: 24px;
  min-width: 24px;
}
.sr-toggle.on {
  background: rgba(120, 150, 200, 0.3);
  border-color: rgba(140, 170, 220, 0.5);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.sr-record {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-xs);
}
.sr-record-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--warning);
  flex-shrink: 0;
}
.sr-record-dot.done {
  background: rgb(var(--hf-ink-moss-138-154-122-rgb));
}
.sr-record-msg {
  flex: 1;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
}
.sr-record-time {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-122-135-156-rgb));
}
.sr-hint {
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-122-135-156-rgb));
  margin: var(--hf-s-sm) 0 0;
}
/* 夜蓝面板的浅底实底化：.sr-panel 原是半透明深蓝渐变（0.35/0.25 alpha），
   浅底主题下合成到 rgb(144,145,148) 中灰 —— 整套浅色文字（#aab6c9/#dce4f0/
   #8a97ad…）实测 1.03~2.66 共 29 处不可读。本面板是刻意的「夜空」设计语言
   （深蓝渐变 + 浅蓝灰文字 + 金/琥珀强调），故浅底下实底化为不透明深青而非
   翻转文字色（翻转需同时改 RULE_TYPE_META 内联色，且中灰底上深字也仅 2.93）。
   色值按最暗文字 #7a8a9a 反推：渐变最浅色标 ≤ rgb(28,31,36) 才达 4.5，
   取 #141920（实测 4.85）。深底下本段不生效 ⇒ 渲染逐字节不变。 */
[data-bg="light"] .sr-panel {
  background: linear-gradient(135deg, #141920, #10141b);
}
</style>
