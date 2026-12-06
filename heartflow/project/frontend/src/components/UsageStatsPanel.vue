<template>
  <section class="us-panel" data-testid="us-panel" data-enter>
    <h3 class="us-head">
      <span>📊 用机记录</span>
      <span class="us-badge">系统授权 · 本地存储</span>
    </h3>

    <!-- 关闭态：沉默默认，明示隐私与授权来源（不预读、不联网） -->
    <div v-if="!enabled" class="us-off">
      <p class="us-desc">
        开启后读取本机各应用的前台使用时长。数据只存在本机、不联网、不上传；
        需要你在系统「使用情况访问权」中手动授权，可随时关闭并清空。
      </p>
      <button class="us-btn" data-testid="us-enable" @click="onEnable">开启用机记录</button>
    </div>

    <!-- 开启但系统未授权：引导到系统设置页 -->
    <div v-else-if="!permission" class="us-perm">
      <p class="us-desc">应用内开关已开，但系统尚未授权。请到系统设置开启「使用情况访问权」后返回。</p>
      <button class="us-btn" data-testid="us-open-perm" @click="onOpenPermission">前往系统设置</button>
      <button class="us-btn us-btn--ghost" data-testid="us-disable" @click="onDisable">关闭</button>
    </div>

    <!-- 已授权：当日时长排行（本地私有） -->
    <div v-else class="us-on">
      <!-- 7 日滚动趋势：默认关，开启后本地累积每日总分钟；只呈现不评判 -->
      <div v-if="trendOn" class="us-trend" data-testid="us-trend">
        <div class="us-trend-head">
          <span class="us-trend-label">7 日日均</span>
          <template v-if="trend.enough">
            <b class="us-trend-avg">{{ trend.avg7.toFixed(0) }}′</b>
            <span
              v-if="trend.deltaPct !== null"
              class="us-trend-delta"
              :class="trend.deltaPct > 0 ? 'us-trend-delta--up' : trend.deltaPct < 0 ? 'us-trend-delta--down' : ''"
            >{{ trend.deltaPct > 0 ? '↑' : trend.deltaPct < 0 ? '↓' : '→' }} {{ Math.abs(trend.deltaPct).toFixed(0) }}% 较前 7 日</span>
            <span v-else class="us-trend-hint">首周数据 · 暂无环比</span>
          </template>
          <span v-else class="us-trend-hint">累积中 · 满 1 天后显示日均</span>
        </div>
        <div class="us-trend-bars" aria-hidden="true">
          <span
            v-for="day in trendDays"
            :key="day.date"
            class="us-trend-bar"
            :class="{ 'us-trend-bar--has': day.value > 0 }"
            :style="{ height: barHeight(day.value) }"
            :title="day.date"
          />
        </div>
      </div>

      <div class="us-summary">
        <span>今日已记录 <b>{{ totalMinutes.toFixed(0) }}</b> 分钟 · {{ items.length }} 个应用</span>
        <button class="us-btn us-btn--ghost us-btn--sm" data-testid="us-refresh" @click="load">刷新</button>
      </div>

      <ul v-if="items.length" class="us-list" :class="{ 'us-list--nudge': nudgeOn }" data-testid="us-list">
        <li v-for="it in items" :key="it.pkg" class="us-row" :class="{ 'us-row--nudge': nudgeOn }">
          <span class="us-label" :title="it.pkg">{{ it.label }}</span>
          <span class="us-bar-track"><span class="us-bar-fill" :style="{ width: barWidth(it.value) }" /></span>
          <span class="us-min">{{ it.value.toFixed(1) }}′</span>
          <button
            v-if="nudgeOn"
            class="us-nudge-btn"
            :data-testid="`us-nudge-${it.pkg}`"
            :title="`以此应用为提醒，开始一次 ${suggestFocusMinutes(it.value)} 分钟专注`"
            @click="onNudge(it)"
          >去专注</button>
        </li>
      </ul>
      <p v-else class="us-empty" data-testid="us-empty">今日暂无使用记录（系统刚授权时可能需等一会）。</p>

      <div class="us-trend-toggle">
        <button
          class="us-btn us-btn--ghost us-btn--sm"
          data-testid="us-trend-toggle"
          :aria-pressed="trendOn ? 'true' : 'false'"
          @click="onToggleTrend"
        >{{ trendOn ? '关闭 7 日趋势' : '开启 7 日趋势' }}</button>
        <span class="us-trend-toggle-hint">仅本机累积每日总分钟，不含应用明细</span>
      </div>

      <div class="us-nudge-toggle">
        <button
          class="us-btn us-btn--ghost us-btn--sm"
          data-testid="us-nudge-toggle"
          :aria-pressed="nudgeOn ? 'true' : 'false'"
          @click="onToggleNudge"
        >{{ nudgeOn ? '关闭「洞察到行动」' : '开启「洞察到行动」' }}</button>
        <span class="us-nudge-toggle-hint">开启后排行可一键发起专注，需你确认才开始</span>
      </div>

      <p class="us-note">来源：Android 使用情况访问权（系统级）。数据仅存本机，Heartflow 不联网、不上报。</p>
      <button class="us-btn us-btn--ghost" data-testid="us-disable" @click="onDisable">关闭并停止读取</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  getUsageStatsState,
  setUsageStats,
  openUsageStatsPermission,
  readUsageStats,
  toUsageChartItems,
} from '../modules/customization/android-usage-stats'
import {
  useUsageHistory,
  computeUsageTrend,
} from '../modules/customization/usage-history'
import {
  useUsageFocusNudge,
  saveFocusIntent,
  suggestFocusMinutes,
} from '../modules/customization/usage-focus-intent'
import { dateKeysOf } from '../modules/wellness/wellness-trends'

const router = useRouter()
const { enabled: trendOn, days: trendDaysRaw, setEnabled: setTrendOn, recordToday } = useUsageHistory()
const { enabled: nudgeOn, setEnabled: setNudgeOn } = useUsageFocusNudge()

const enabled = ref(false)
const permission = ref(false)
const rawItems = ref<{ package: string; minutes: number }[]>([])
const labelMap = ref<Record<string, string>>({})

const items = computed(() => toUsageChartItems(rawItems.value, (pkg) => labelMap.value[pkg] ?? ''))
const totalMinutes = computed(() => items.value.reduce((s, it) => s + it.value, 0))
const maxMinutes = computed(() => items.value[0]?.value || 1)
function barWidth(v: number): string {
  return `${Math.max(2, Math.round((v / maxMinutes.value) * 100))}%`
}

// ---- 7 日趋势（本地日键，纯呈现） ----
function todayKey(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const trend = computed(() => computeUsageTrend(trendDaysRaw.value, todayKey()))
const trendDays = computed(() => {
  const map = trendDaysRaw.value
  return dateKeysOf(7, todayKey()).map((date) => ({ date, value: map[date] ?? 0 }))
})
const trendMax = computed(() => Math.max(1, ...trendDays.value.map((d) => d.value)))
function barHeight(v: number): string {
  return `${v > 0 ? Math.max(10, Math.round((v / trendMax.value) * 100)) : 4}%`
}

async function refreshState() {
  const s = await getUsageStatsState()
  enabled.value = !!s?.enabled
  permission.value = !!s?.permission
}

async function load() {
  await refreshState()
  if (!enabled.value || !permission.value) return
  const data = await readUsageStats()
  rawItems.value = data?.items ?? []
  // 趋势开启时累积当日总分钟（关闭态 recordToday 内部直接忽略，零落盘）
  recordToday(totalMinutes.value, todayKey())
}

async function onEnable() {
  const res = await setUsageStats(true)
  if (res?.needPermission) {
    await openUsageStatsPermission()
    enabled.value = true
    permission.value = false
    return
  }
  enabled.value = true
  permission.value = !!res?.running
  await load()
}

async function onOpenPermission() {
  await openUsageStatsPermission()
  // 从系统设置返回后重读状态（插件 onResume 也会重放偏好）
  await load()
}

async function onToggleTrend() {
  const next = !trendOn.value
  setTrendOn(next)
  // 开启当下立即落一次今日快照（若已授权且有数据），避免用户等刷新
  if (next && enabled.value && permission.value) {
    recordToday(totalMinutes.value, todayKey())
  }
}

/** 洞察到行动：写一次性意图后导航回 Home，由用户主动确认才启动计时器 */
function onNudge(it: { pkg: string; label: string; value: number }): void {
  saveFocusIntent({
    pkg: it.pkg,
    label: it.label,
    minutes: it.value,
    suggestedMinutes: suggestFocusMinutes(it.value),
    createdAt: new Date().toISOString(),
  })
  void router.push('/')
}

function onToggleNudge(): void {
  setNudgeOn(!nudgeOn.value)
}

async function onDisable() {
  await setUsageStats(false)
  enabled.value = false
  permission.value = false
  rawItems.value = []
  // 趋势历史保留（用户数据不因关闭用机读取而被删），仅停止累积
  // nudge 开关独立保留（超级自定义：用户偏好不因关闭读取而丢失）
}

// 包名→中文名映射由外部可选注入（桌面/WebView 若无 PackageManager 则回退短包名）
function setLabels(map: Record<string, string>) { labelMap.value = map }
defineExpose({ load, setLabels })

onMounted(load)
</script>

<style scoped>
.us-panel {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  border: 1px solid var(--hf-overlay-white-10);
  background: var(--hf-surface-1, var(--card));
}
.us-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  margin: 0 0 var(--hf-s-sm);
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
}
.us-badge {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.6));
  padding: 2px 8px;
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb), 0.1);
}
.us-desc,
.us-note {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.66));
  line-height: 1.6;
  margin: 0 0 var(--hf-s-sm);
}
.us-btn {
  min-height: 36px;
  padding: 0 var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.5);
  background: rgba(var(--accent-rgb), 0.16);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  cursor: pointer;
}
.us-btn:hover { background: rgba(var(--accent-rgb), 0.26); }
.us-btn--ghost { background: transparent; border-color: var(--hf-overlay-white-10); }
.us-btn--sm { min-height: 30px; padding: 0 var(--hf-s-sm); }
.us-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  margin-bottom: var(--hf-s-sm);
}
.us-summary b { color: var(--accent-text, var(--accent)); }
.us-list { list-style: none; margin: 0 0 var(--hf-s-sm); padding: 0; }
.us-row {
  display: grid;
  grid-template-columns: minmax(72px, 1fr) 2fr auto;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: 4px 0;
  font-size: var(--hf-f-xs);
}
.us-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
.us-bar-track {
  display: block;
  height: 8px;
  border-radius: var(--hf-r-pill);
  background: rgba(var(--text-primary-rgb), 0.08);
  overflow: hidden;
}
.us-bar-fill {
  display: block;
  height: 100%;
  border-radius: var(--hf-r-pill);
  background: linear-gradient(90deg, rgba(var(--accent-rgb), 0.55), var(--accent));
}
.us-min {
  font-variant-numeric: tabular-nums;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.7));
  min-width: 42px;
  text-align: right;
}
.us-empty { font-size: var(--hf-f-xs); opacity: 0.7; }

/* ---- 洞察到行动（默认关：仅在开启时多一列按钮） ---- */
.us-row--nudge { grid-template-columns: minmax(64px, 1fr) 1.6fr auto auto; }
.us-nudge-btn {
  min-height: 26px;
  padding: 0 var(--hf-s-sm);
  border-radius: var(--hf-r-sm, var(--hf-r-md));
  border: 1px solid rgba(var(--accent-rgb), 0.45);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text, var(--accent));
  font-size: var(--hf-f-micro);
  cursor: pointer;
  white-space: nowrap;
}
.us-nudge-btn:hover { background: rgba(var(--accent-rgb), 0.24); }
.us-nudge-toggle {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--hf-s-xs) var(--hf-s-sm);
  margin: var(--hf-s-sm) 0;
}
.us-nudge-toggle-hint {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.6));
}

/* ---- 7 日趋势（只读呈现，不评判） ---- */
.us-trend {
  padding: var(--hf-s-sm) var(--hf-s-md);
  margin-bottom: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--hf-overlay-white-10);
  background: rgba(var(--accent-rgb), 0.05);
}
.us-trend-head {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}
.us-trend-label { color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.66)); }
.us-trend-avg { color: var(--accent-text, var(--accent)); font-size: var(--hf-f-sm); }
.us-trend-delta { color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.66)); }
.us-trend-delta--up { color: var(--accent-text, var(--accent)); }
.us-trend-hint { color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.6)); opacity: 0.8; }
.us-trend-bars {
  display: flex;
  align-items: flex-end;
  gap: 4px;
  height: 32px;
  margin-top: var(--hf-s-xs);
}
.us-trend-bar {
  flex: 1;
  min-width: 4px;
  border-radius: 2px 2px 0 0;
  background: rgba(var(--text-primary-rgb), 0.08);
}
.us-trend-bar--has { background: rgba(var(--accent-rgb), 0.55); }
.us-trend-toggle {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--hf-s-xs) var(--hf-s-sm);
  margin: var(--hf-s-sm) 0;
}
.us-trend-toggle-hint {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.6));
}
</style>
