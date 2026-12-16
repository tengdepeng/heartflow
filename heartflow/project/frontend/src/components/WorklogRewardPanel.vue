<template>
  <section class="wrp" aria-label="劳酬联动">
    <div class="hf-panel-head wrp-head">
      <div class="wrp-title-wrap">
        <span class="hf-panel-title wrp-title">劳酬联动</span>
        <span class="hf-panel-sub wrp-sub">工作日志 · 自动变现，让每一次记录都有回响</span>
      </div>
      <span class="wrp-tag" :class="{ off: !bridge.config.value.enabled }">
        {{ bridge.config.value.enabled ? '已开启' : '已停用' }}
      </span>
    </div>

    <!-- 桥接统计 -->
    <div class="wrp-stats">
      <div class="wrp-stat"><b>{{ stats.totalMappings }}</b><span>累计映射</span></div>
      <div class="wrp-stat"><b>{{ fmtMoney(stats.totalIncome) }}</b><span>累计收入</span></div>
      <div class="wrp-stat"><b>{{ stats.todayMappings }}</b><span>今日</span></div>
      <div class="wrp-stat"><b>{{ fmtMoney(stats.todayIncome) }}</b><span>今日收入</span></div>
    </div>

    <!-- 批量桥接 -->
    <div class="wrp-bridge">
      <div class="wrp-bridge-info">
        <span class="wrp-block-label">待桥接日志</span>
        <span class="wrp-bridge-estimate" v-if="estimate.count > 0">
          预估 {{ estimate.count }} 条 · 约 {{ fmtMoney(estimate.total) }}
        </span>
        <span class="wrp-bridge-estimate" v-else>没有可桥接的日志</span>
      </div>
      <button
        type="button"
        class="hf-btn"
        :disabled="!bridge.config.value.enabled || estimate.count === 0 || bridging"
        @click="bridgeAll"
      >
        {{ bridging ? '桥接中…' : '一键桥接' }}
      </button>
    </div>

    <!-- 配置 -->
    <div class="wrp-config">
      <span class="wrp-block-label">桥接规则</span>
      <div class="wrp-config-row">
        <span class="wrp-config-label">最低内容长度</span>
        <b>{{ bridge.config.value.minContentLength }} 字</b>
      </div>
      <div class="wrp-config-row">
        <span class="wrp-config-label">每日收入上限</span>
        <b>{{ fmtMoney(bridge.config.value.dailyIncomeCap) }}</b>
      </div>
      <div class="wrp-config-row">
        <span class="wrp-config-label">长度加成</span>
        <b>每 100 字 +{{ bridge.config.value.lengthBonusRate }}</b>
      </div>
      <div class="wrp-config-row">
        <span class="wrp-config-label">标签加成</span>
        <b>每个 +{{ bridge.config.value.tagBonusRate }}</b>
      </div>
      <div class="wrp-config-actions">
        <button type="button" class="hf-btn hf-btn--ghost" @click="toggleEnabled">
          {{ bridge.config.value.enabled ? '停用' : '启用' }}
        </button>
      </div>
    </div>

    <!-- 映射记录 -->
    <div v-if="mappings.length" class="wrp-mappings">
      <span class="wrp-block-label">映射记录</span>
      <div v-for="m in mappings.slice(0, 8)" :key="m.worklogId" class="wrp-mapping">
        <span class="wrp-mapping-icon">{{ LOG_TYPE_TO_INCOME[logTypeOf(m.worklogId)]?.label ? '📥' : '📤' }}</span>
        <div class="wrp-mapping-info">
          <span class="wrp-mapping-title">{{ m.worklogTitle }}</span>
          <span class="wrp-mapping-meta">{{ categoryLabel(m.category) }} · {{ fmtDate(m.mappedAt) }}</span>
        </div>
        <span class="wrp-mapping-amount pos">+{{ fmtMoney(m.amount) }}</span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useWorklog } from '../modules/worklog/entries'
import { getLocalDateKey } from '../utils/time'
import { useReward } from '../modules/reward/reward-list'
import { useWorklogRewardBridge, LOG_TYPE_TO_INCOME } from '../modules/reward/worklog-bridge'
import type { IncomeCategory, ExpenseCategory } from '../modules/reward/types'
import type { LogEntryType } from '../modules/worklog/types'
import { INCOME_CATEGORY_META, EXPENSE_CATEGORY_META } from '../modules/reward/types'

const worklog = useWorklog()
const reward = useReward()
const bridging = ref(false)

const bridge = useWorklogRewardBridge(
  () => worklog.entries.value,
  async (type, category, amount, description, projectId, worklogId) => {
    const record = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      type,
      category,
      amount,
      description,
      at: new Date().toISOString(),
    }
    reward.save([...reward.records.value, record])
    return { ...record, recordedAt: record.at, projectId, worklogId }
  },
)

const stats = computed(() => bridge.bridgeStats.value)
const mappings = computed(() => bridge.mappings.value)
const estimate = computed(() => bridge.estimateBatchIncome(worklog.entries.value))

function logTypeOf(worklogId: string): LogEntryType {
  const entry = worklog.entries.value.find(e => e.id === worklogId)
  return entry?.type ?? 'journal'
}

async function bridgeAll() {
  if (bridging.value) return
  bridging.value = true
  try {
    await bridge.bridgeAllUnmapped()
  } finally {
    bridging.value = false
  }
}

function toggleEnabled() {
  bridge.updateConfig({ enabled: !bridge.config.value.enabled })
}

function categoryLabel(cat: string): string {
  return INCOME_CATEGORY_META[cat as IncomeCategory]?.label
    || EXPENSE_CATEGORY_META[cat as ExpenseCategory]?.label
    || cat
}

function fmtMoney(v: number): string {
  return '¥' + Math.round(v).toLocaleString()
}

function fmtDate(iso: string): string {
  return getLocalDateKey(new Date(iso))
}

watch(() => reward.records.value, () => {
  // 记录变化时刷新（映射统计依赖记录列表）
}, { deep: true })
</script>

<style scoped>
.wrp {
  position: relative;
  z-index: var(--hf-z-raised);
  width: 100%;
  background: rgba(10, 9, 6, 0.55);
  border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.12);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
  backdrop-filter: blur(14px);
}
.wrp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.wrp-title-wrap { display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.wrp-title { font-size: var(--hf-f-base); color: var(--w2-wrp-title-fg, rgba(255, 246, 224, 0.92)); letter-spacing: 2px; font-weight: var(--hf-fw-semibold); }
.wrp-sub { font-size: var(--hf-f-xs); color: var(--w2-wrp-sub-fg, rgba(232, 192, 96, 0.6)); letter-spacing: 0.5px; }
.wrp-tag { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-md); background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15); color: var(--w2-wrp-tag-fg, rgb(var(--hf-ink-moss-138-154-122-rgb))); white-space: nowrap; }
.wrp-tag.off { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.15); color: var(--w2-wrp-tag-fg, rgb(var(--hf-ink-warm-196-106-90-rgb))); }

.wrp-stats { display: flex; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.wrp-stat { flex: 1; display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); padding: var(--hf-s-sm) var(--hf-s-xs); border-radius: var(--hf-r-md); background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.05); }
.wrp-stat b { font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); color: rgb(var(--hf-ink-warm-232-192-96-rgb)); font-variant-numeric: tabular-nums; }
.wrp-stat span { font-size: var(--hf-f-micro); color: rgba(255, 246, 224, 0.6); }

.wrp-block-label { font-size: var(--hf-f-micro); color: var(--w2-wrp-block-label-fg, rgba(255, 246, 224, 0.75)); letter-spacing: 1px; }

.wrp-bridge { display: flex; align-items: center; gap: var(--hf-s-md); padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.04); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.08); margin-bottom: var(--hf-s-md); }
.wrp-bridge-info { flex: 1; display: flex; flex-direction: column; gap: var(--hf-s-xxs); }
.wrp-bridge-estimate { font-size: var(--hf-f-xs); color: var(--w2-wrp-bridge-estimate-fg, rgba(232, 192, 96, 0.6)); }

.wrp-btn {
  border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.3);
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.1);
  color: var(--w2-wrp-btn-fg, #e8c060);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  cursor: pointer;
  transition: all var(--hf-motion-md);
  white-space: nowrap;
}
.wrp-btn:hover:not(:disabled) { background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.18); border-color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.45); }
.wrp-btn:disabled { opacity: 0.35; cursor: not-allowed; }
.wrp-btn--sm {
  display: inline-flex;
  align-items: center;
  justify-content: center;
   padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); 
  min-height: var(--hf-ctrl-mini);
}
.wrp-btn--ghost { background: transparent; border-color: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.15); }

.wrp-config { display: flex; flex-direction: column; gap: var(--hf-s-xs); padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.08); margin-bottom: var(--hf-s-md); }
.wrp-config-row { display: flex; align-items: center; justify-content: space-between; }
.wrp-config-label { font-size: var(--hf-f-xs); color: var(--w2-wrp-config-label-fg, rgba(255, 246, 224, 0.55)); }
.wrp-config-row b { font-size: var(--hf-f-xs); color: rgba(255, 246, 224, 0.85); font-weight: var(--hf-fw-medium); }
.wrp-config-actions { display: flex; justify-content: flex-end; margin-top: var(--hf-s-xs); }

.wrp-mappings { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.wrp-mapping { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-sm); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-warm-232-192-96-rgb), 0.06); }
.wrp-mapping-icon { font-size: var(--hf-icon-micro); }
.wrp-mapping-info { flex: 1; display: flex; flex-direction: column; gap: var(--hf-s-xxs); min-width: 0; }
.wrp-mapping-title { font-size: var(--hf-f-xs); color: rgba(255, 246, 224, 0.85); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.wrp-mapping-meta { font-size: var(--hf-f-micro); color: rgba(255, 246, 224, 0.4); }
.wrp-mapping-amount { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); font-variant-numeric: tabular-nums; }
.wrp-mapping-amount.pos { color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .wrp-title { --w2-wrp-title-fg: rgb(255, 255, 255); }
[data-bg="light"] .wrp-sub { --w2-wrp-sub-fg: rgb(255, 255, 255); }
/* 第61批：wrp 深卡浅底叠 rgb119 中灰，亮字上限 4.45 ⇒ 翻近黑全不透明（tag 底同为中灰） */
[data-bg="light"] .wrp-tag { --w2-wrp-tag-fg: rgb(8, 8, 5); }
/* block-label 跨 wrp-bridge(rgb119)/wrp-config(rgb185) 两种底，近黑全不透明两处均达标 */
[data-bg="light"] .wrp-block-label { --w2-wrp-block-label-fg: rgb(0, 0, 0); }
[data-bg="light"] .wrp-bridge-estimate { --w2-wrp-bridge-estimate-fg: rgb(255, 255, 255); }
[data-bg="light"] .wrp-config-label { --w2-wrp-config-label-fg: rgb(70, 67, 61); }
[data-bg="light"] .wrp-btn { --w2-wrp-btn-fg: rgb(80, 66, 33); }
/* 第73批：wrp-stat 中灰卡(rgb122)叠暖白0.05，span α0.4=1.94 / b 金色=2.61 ⇒ 单卡翻浅面并把 b/span 一并翻深墨。
   不动 .wrp 整卡及 title/sub/bridge-estimate 白色通道。 */
[data-bg="light"] .wrp-stat { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.92); }
[data-bg="light"] .wrp-stat b { color: rgb(22, 13, 83); }
[data-bg="light"] .wrp-stat span { color: rgba(var(--hf-ink-warm-36-31-24-rgb), 1); }
</style>
