<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance time-corridor-view">
    <!-- 氛围背景 -->
    <div data-enter class="tcv-ambient" aria-hidden="true">
      <div class="tcv-glow tcv-glow--top"></div>
      <div class="tcv-glow tcv-glow--bottom"></div>
    </div>

    <!-- 统一房间壳层：RoomLayout 提供标准化头部（装饰菱形 / 标题 / 眉标 / 副标题），
         取代原 bespoke 装饰性顶部；统计卡片上提 RoomHeader #meta 子头位 -->
    <RoomLayout
      :headless="shellProps.embedded"
      title="时间长廊"
      kicker="时间 · 万象"
      subtitle="结晶为光点，在时间轴上铺展"
      :ornament="true"
      data-enter
    >
      <!-- 统计概览（原 tcv-stats 上提 RoomHeader #meta 子头位） -->
      <template #meta>
        <div data-enter class="tcv-stats" v-if="stats">
          <div class="tcv-stat-card">
            <span class="tcv-stat-value">{{ stats.totalCrystals }}</span>
            <span class="tcv-stat-label">总结晶</span>
          </div>
          <div class="tcv-stat-card">
            <span class="tcv-stat-value">{{ stats.uniqueDays }}</span>
            <span class="tcv-stat-label">活跃天数</span>
          </div>
          <div class="tcv-stat-card">
            <span class="tcv-stat-value">{{ stats.totalFocusHours }}h</span>
            <span class="tcv-stat-label">总专注</span>
          </div>
          <div class="tcv-stat-card">
            <span class="tcv-stat-value">{{ stats.avgCrystalsPerDay }}</span>
            <span class="tcv-stat-label">日均结晶</span>
          </div>
        </div>
      </template>

      <!-- 导航栏 -->
      <div data-enter class="tcv-nav">
        <button class="tcv-nav-btn" @click="navTo('/timeline')">
          <span class="tcv-nav-icon">≋</span>
          <span>时间之河</span>
        </button>
        <button class="tcv-nav-btn" @click="navTo('/timeline-index')">
          <span class="tcv-nav-icon">◉</span>
          <span>时间线索引</span>
        </button>
        <button class="tcv-nav-btn" @click="navTo('/garden')">
          <span class="tcv-nav-icon">🌷</span>
          <span>情绪花房</span>
        </button>
        <button class="tcv-nav-btn" @click="navTo('/anchor')">
          <span class="tcv-nav-icon">⚓</span>
          <span>逐日心锚</span>
        </button>
      </div>

      <!-- 专注节奏 · 接线 timer 统计孤儿 (INCR-436：今日/本周/本月专注 + 今日完成 + 连续天数) -->
      <div data-enter class="tcv-focus" v-if="focusStats">
        <div class="tcv-focus-head">专注节奏</div>
        <div class="tcv-focus-grid">
          <div class="tcv-focus-card">
            <span class="tcv-focus-value">{{ focusStats.todayMinutes }}<small>min</small></span>
            <span class="tcv-focus-label">今日专注</span>
          </div>
          <div class="tcv-focus-card">
            <span class="tcv-focus-value">{{ focusStats.weekHours }}<small>h</small></span>
            <span class="tcv-focus-label">本周专注</span>
          </div>
          <div class="tcv-focus-card">
            <span class="tcv-focus-value">{{ focusStats.monthHours }}<small>h</small></span>
            <span class="tcv-focus-label">本月专注</span>
          </div>
          <div class="tcv-focus-card">
            <span class="tcv-focus-value">{{ focusStats.todayCompleted }}</span>
            <span class="tcv-focus-label">今日完成</span>
          </div>
          <div class="tcv-focus-card">
            <span class="tcv-focus-value">{{ focusStats.streak }}</span>
            <span class="tcv-focus-label">连续天数</span>
          </div>
        </div>
        <p class="tcv-focus-tip" v-if="focusStats.longBreakDue">✦ 今日已完成 {{ focusStats.todayCompleted }} 个番茄，建议来一场长休息</p>
      </div>

      <!-- 时间感知·呈现（INCR-562：市面借鉴反哺 · 规格时间/精力节律群 #5/#17/#61/#63/#64） -->
      <section data-enter class="tcv-perception" v-if="hasPerceptionData">
        <div class="section-label-row">
          <span class="section-label">时间感知 · 呈现</span>
          <span class="section-note">只呈现，不评判</span>
        </div>

        <!-- #5 90min 超日节律：专注启动时段分布 -->
        <div class="tp-card">
          <div class="tp-label">你常在哪些时段启动专注</div>
          <div class="tp-note">#5 超日节律 · 启动时刻的自身分布</div>
          <div class="tp-hours">
            <div v-for="b in ultradianBars" :key="b.hour" class="tp-hour" :title="`${b.hour}时 · ${b.count}`">
              <span class="tp-hour-bar" :style="{ height: b.h + '%' }"></span>
              <span class="tp-hour-tick" v-if="b.hour % 6 === 0">{{ b.hour }}</span>
            </div>
          </div>
          <div class="tp-stats">
            <span>峰值 {{ peakHoursLabel }}</span>
            <span>跨度 {{ spanLabel }}</span>
          </div>
        </div>

        <!-- #17 个性化昼夜余弦节律：实际起伏 vs 余弦模板吻合度 -->
        <div class="tp-card">
          <div class="tp-label">你专注时段的起伏</div>
          <div class="tp-note">#17 昼夜余弦 · 与你自身节律的吻合度</div>
          <div class="tp-stats">
            <span>峰值昼相 {{ circadian.dayPhase }}</span>
            <span>吻合度 {{ alignmentPct }}%</span>
          </div>
        </div>

        <!-- #61 时间碎片化损耗：专注块构成 + 同日间隔 -->
        <div class="tp-card">
          <div class="tp-label">你的专注块构成</div>
          <div class="tp-note">#61 碎片化 · 长度分布与同日间隔</div>
          <div class="tp-durs">
            <div v-for="d in durationBars" :key="d.label" class="tp-dur">
              <span class="tp-dur-bar" :style="{ width: Math.round(d.share * 100) + '%' }"></span>
              <span class="tp-dur-label">{{ d.label }}</span>
              <span class="tp-dur-pct">{{ Math.round(d.share * 100) }}%</span>
            </div>
          </div>
          <div class="tp-stats">
            <span>碎片占比 {{ shortSharePct }}%</span>
            <span>均长 {{ avgSessionMin }}min</span>
            <span>最长 {{ longestMin }}min</span>
            <span v-if="avgGapMin !== null">同日间隔 {{ avgGapMin }}min</span>
          </div>
        </div>

        <!-- #63 时间稀缺感知：近期每日专注投入 -->
        <div class="tp-card">
          <div class="tp-label">你近期每天投入多少专注</div>
          <div class="tp-note">#63 稀缺感知 · 近 {{ scarcity.windowDays }} 日逐日铺开</div>
          <div class="tp-days">
            <div v-for="b in scarcityBars" :key="b.key" class="tp-day" :title="`${b.key} · ${b.minutes}min`">
              <span class="tp-day-bar" :style="{ height: b.h + '%' }"></span>
            </div>
          </div>
          <div class="tp-stats">
            <span>日均 {{ scarcityAvgMin }}min</span>
            <span>活跃 {{ scarcity.activeDays }} 天</span>
            <span>连续 {{ scarcity.recentActiveStreak }} 天</span>
          </div>
        </div>

        <!-- #64 时间熵：专注领域分布 -->
        <div class="tp-card">
          <div class="tp-label">专注领域的铺开度</div>
          <div class="tp-note">#64 时间熵 · 只呈现分散度，不评好坏</div>
          <div class="tp-stats">
            <span>熵 {{ entropyBitsStr }} bit</span>
            <span>归一化 {{ entropyNormPct }}%</span>
          </div>
          <div class="tp-entropy" v-if="entropyBars.length">
            <div v-for="b in entropyBars" :key="b.key" class="entropy-row">
              <span class="entropy-label">{{ b.key }}</span>
              <span class="entropy-bar"><i :style="{ width: Math.round(b.share * 100) + '%' }"></i></span>
              <span class="entropy-pct">{{ Math.round(b.share * 100) }}%</span>
            </div>
          </div>
        </div>
      </section>

      <!-- 天文日历 · 观星时节（INCR-05：让时间/星空看得见，纯本地计算） -->
      <div data-enter class="tcv-astro">
        <AstronomyPanel />
        <!-- 月相历 · 逐月观星（timeline/astronomy 引擎：逐日月相+流星雨峰值，INCR-193） -->
        <AstronomyCalendarPanel />
        <!-- 今夜观测计划（observing/observation-plan 引擎：月相/时段/深空/行星分时建议+观星指数，INCR-216） -->
        <ObservationPlanPanel />
      </div>

      <!-- 今日历面 · 传统时序（与上方西式天文日历/星图并置对照：当日七曜 + 二十八宿） -->
      <DailyAlmanacChip margin="0 auto" />

      <!-- 历史上的今天 · 公共历史事件库（on-this-day 引擎，INCR-510） -->
      <div data-enter class="tcv-otd">
        <OnThisDayPanel />
      </div>

      <!-- 时间星图 · 赤道→地平投影 / 四季回溯（sky 引擎，INCR-185） -->
      <div data-enter class="tcv-skygaze">
        <SkyGazePanel />
        <!-- 观星地点库 · 精选暗夜/观星地，设为观测地驱动上方星图（INCR-511） -->
        <StargazingSpotsPanel />
        <!-- 月面地名导览 · 月海/环形山正交投影（sky/moon-atlas 引擎，INCR-512） -->
        <MoonAtlasPanel />
      </div>

      <!-- 生命刻度 · 生之时/死之时/里程碑（life-epoch 引擎，INCR-211） -->
      <div data-enter class="tcv-lifeepoch">
        <LifeEpochPanel />

        <!-- 生命格子（Life in Weeks 借鉴 · 复用 life-epoch 配置，只呈现不评判） -->
        <LifeGridPanel />
      </div>

      <!-- 时光胶囊 · 接入已存在的 modules/capsule（本地私有/沉默默认/允许未定义） -->
      <section data-enter class="tcv-capsule">
        <header class="tcv-capsule-head">
          <span class="tcv-capsule-title">🕰 时光胶囊</span>
          <span class="tcv-capsule-count">封存 {{ sealed.length }} · 今日可开启 {{ openableCapsules.length }}</span>
          <button class="tcv-capsule-go" @click="navTo('/capsule')">前往胶囊阁 →</button>
        </header>

        <div class="tcv-capsule-body">
          <ul class="tcv-capsule-list" v-if="openableCapsules.length">
            <li v-for="c in openableCapsules" :key="c.id" class="tcv-capsule-item">
              <span class="tcv-capsule-name">{{ c.title }}</span>
              <span class="tcv-capsule-hint">已到开启日</span>
              <button class="tcv-capsule-open" @click="openCapsule(c.id)">开启</button>
            </li>
          </ul>
          <p class="tcv-capsule-empty" v-else>暂无今日可开启的胶囊，写一封给未来的信并封存吧。</p>

          <form class="tcv-capsule-form" @submit.prevent="handleCreateCapsule">
            <input
              class="tcv-capsule-input"
              v-model="newCapsuleTitle"
              type="text"
              placeholder="给未来的自己写点什么…"
              maxlength="60"
            aria-label="给未来的自己写点什么" />
            <input class="tcv-capsule-date" v-model="newCapsuleDate" type="date" aria-label="时光胶囊开启日期" />
            <button
              class="tcv-capsule-submit"
              type="submit"
              :disabled="!newCapsuleTitle.trim() || !newCapsuleDate"
            >封存</button>
          </form>
        </div>
      </section>

      <!-- 时间长廊组件 -->
      <div data-enter class="tcv-corridor-container">
        <TimeCorridor :sessionMap="sessionMap" />
      </div>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
const shellProps = defineProps<{ embedded?: boolean }>()
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useViewEntrance } from '../composables/useViewEntrance'
import RoomLayout from '../components/RoomLayout.vue'
import { storage } from '../engine/storage'
import { storageVersion } from '../engine/storage/version-compat'
import TimeCorridor from '../components/TimeCorridor.vue'
import AstronomyPanel from '../components/AstronomyPanel.vue'
import AstronomyCalendarPanel from '../components/AstronomyCalendarPanel.vue'
import SkyGazePanel from '../components/SkyGazePanel.vue'
import StargazingSpotsPanel from '../components/StargazingSpotsPanel.vue'
import MoonAtlasPanel from '../components/MoonAtlasPanel.vue'
import OnThisDayPanel from '../components/OnThisDayPanel.vue'
import LifeEpochPanel from '../components/LifeEpochPanel.vue'
import LifeGridPanel from '../components/LifeGridPanel.vue'
import DailyAlmanacChip from '../components/DailyAlmanacChip.vue'
import ObservationPlanPanel from '../components/ObservationPlanPanel.vue'
import type { FocusSession } from '../types'
import { useTimeCapsule } from '../modules/capsule'
import { getLocalDateKey } from '../utils/time'
// 接线 timer 统计孤儿（INCR-436）：今日/本周/本月专注、今日完成、连续天数、长休提醒
import {
  getTodayFocusTime,
  getWeekFocusTime,
  getMonthFocusTime,
  getTodayCompletedCount,
  getStreakDays,
  isLongBreakDue,
} from '../modules/timer'
// 呈现式时间感知引擎（INCR-562：#5/#17/#61/#63/#64，排除优化器内核 #59/#60/#62）
import {
  ultradianRhythm,
  circadianCosine,
  fragmentation,
  scarcityPerception,
  timeEntropy,
} from '../modules/timeline/time-perception'

const { entranceRef, entranceClass } = useViewEntrance()
const router = useRouter()

const sessionMap = computed<Map<string, FocusSession>>(() => {
  storageVersion.value
  return new Map(storage.getSessions().map(s => [s.id, s]))
})

interface CorridorStats {
  totalCrystals: number
  uniqueDays: number
  totalFocusHours: number
  avgCrystalsPerDay: number
}

// 专注节奏（INCR-436：接线 timer 模块统计孤儿）
interface FocusRhythm {
  todayMinutes: number
  weekHours: number
  monthHours: number
  todayCompleted: number
  streak: number
  longBreakDue: boolean
}

const stats = ref<CorridorStats | null>(null)
const focusStats = ref<FocusRhythm | null>(null)

onMounted(() => {
  const crystals = storage.getCrystals()
  const sessions = storage.getSessions()

  const days = new Set<string>()
  for (const c of crystals) {
    // ⚠️ 活跃天数按本地日历日（createdAt 是 UTC ISO 串）
    if (c.createdAt) days.add(getLocalDateKey(new Date(c.createdAt)))
  }

  const totalFocusMs = sessions.reduce((sum, s) => sum + (s.elapsed || 0), 0)

  stats.value = {
    totalCrystals: crystals.length,
    uniqueDays: days.size || 1,
    totalFocusHours: Math.round(totalFocusMs / 3600000),
    avgCrystalsPerDay: days.size > 0 ? Math.round((crystals.length / days.size) * 10) / 10 : 0,
  }

  // INCR-436：用模块统计函数替换/补足专注节奏展示，接线 timer 孤儿
  focusStats.value = {
    todayMinutes: Math.round(getTodayFocusTime() / 60000),
    weekHours: Math.round((getWeekFocusTime() / 3600000) * 10) / 10,
    monthHours: Math.round((getMonthFocusTime() / 3600000) * 10) / 10,
    todayCompleted: getTodayCompletedCount(),
    streak: getStreakDays(),
    longBreakDue: isLongBreakDue(),
  }
})

// ================================================================
// 时间感知·呈现（INCR-562：市面借鉴反哺 · 规格时间/精力节律群）
// 数据源 = storage.getSessions() 的 FocusSession[]（与更漏同源）。
// 宪法约束：只呈现不评判（不评分、不处方、不推送）。
// 引擎已自行过滤无效会话（startedAt 非空且 elapsed>0）。
// ================================================================
const sessionsList = computed<FocusSession[]>(() => [...sessionMap.value.values()])

const hasPerceptionData = computed(
  () => sessionsList.value.filter((s) => s.startedAt && (s.elapsed || 0) > 0).length >= 2,
)

const ultradian = computed(() => ultradianRhythm(sessionsList.value))
const circadian = computed(() => circadianCosine(sessionsList.value))
const frag = computed(() => fragmentation(sessionsList.value))
const scarcity = computed(() => scarcityPerception(sessionsList.value))
const tEntropy = computed(() => timeEntropy(sessionsList.value))

// —— 模板用格式化（避免在模板里调 Math） ——
const peakHoursLabel = computed(() =>
  ultradian.value.peakHours.length
    ? ultradian.value.peakHours.map((h) => `${h}时`).join(' / ')
    : '—',
)
const spanLabel = computed(() => {
  const e = ultradian.value.earliestHour
  const l = ultradian.value.latestHour
  if (e === null || l === null) return '—'
  return `${e}时 – ${l}时`
})
const alignmentPct = computed(() => Math.round(circadian.value.alignment * 100))
const shortSharePct = computed(() => Math.round(frag.value.shortShare * 100))
const avgSessionMin = computed(() => Math.round(frag.value.avgSessionMin))
const longestMin = computed(() => Math.round(frag.value.longestSingleMin))
const avgGapMin = computed(() => (frag.value.avgGapMin != null ? Math.round(frag.value.avgGapMin) : null))
const scarcityAvgMin = computed(() => Math.round(scarcity.value.avgMinutes))
const entropyBitsStr = computed(() => tEntropy.value.entropyBits.toFixed(2))
const entropyNormPct = computed(() => Math.round(tEntropy.value.normalized * 100))

// 24h 启动分布条（按峰值归一到 100%）
const ultradianBars = computed(() => {
  const b = ultradian.value.hourBuckets
  const max = Math.max(1, ...b.map((x) => x.count))
  return b.map((x) => ({ hour: x.hour, count: x.count, h: Math.round((x.count / max) * 100) }))
})
// 近 14 日专注投入条（按峰值归一到 100%）
const scarcityBars = computed(() => {
  const d = scarcity.value.daily
  const max = Math.max(1, ...d.map((x) => x.minutes))
  return d.map((x) => ({ key: x.dateKey.slice(5), minutes: x.minutes, h: Math.round((x.minutes / max) * 100) }))
})
const durationBars = computed(() =>
  frag.value.durationBuckets.map((b) => ({ label: b.label, share: b.share })),
)
const entropyBars = computed(() => tEntropy.value.distribution.map((b) => ({ key: b.key, share: b.share })))

// ---- 时光胶囊：接入已存在的 modules/capsule ----
// 本地私有（hf:time_capsules，与笔记同源）、沉默默认（不主动提醒，仅走廊内联展示）、
// 允许未定义（旧胶囊缺 note/items 仍正常展示与开启）。
const { sealed, isOpenable, openCapsule, createCapsule } = useTimeCapsule()
const openableCapsules = computed(() =>
  sealed.value.filter(c => isOpenable(c)),
)
const newCapsuleTitle = ref('')
const newCapsuleDate = ref('')
function handleCreateCapsule() {
  if (!newCapsuleTitle.value.trim() || !newCapsuleDate.value) return
  createCapsule(newCapsuleTitle.value, newCapsuleDate.value)
  newCapsuleTitle.value = ''
  newCapsuleDate.value = ''
}

function navTo(path: string) {
  router.push(path)
}
</script>

<style scoped>
/* =============================================
   时间长廊 · 独立视图
   结晶为光点，在时间轴上铺展
   ============================================= */

.time-corridor-view {
  position: relative;
  min-height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: transparent;
}

/* ---- 氛围背景 ---- */
.tcv-ambient {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
}

.tcv-glow {
  position: absolute;
  width: 500px;
  height: 500px;
  border-radius: 50%;
  filter: blur(120px);
  opacity: 0.04;
}

.tcv-glow--top {
  top: -120px;
  right: -60px;
  background: var(--accent);
}

.tcv-glow--bottom {
  bottom: -100px;
  left: -50px;
  background: var(--accent);
}

/* ---- 导航栏 ---- */
/* 统一壳层接入：水平 padding 移交 .room-layout__body，margin-top 保持与头部子头位的间距
   （与 Timeline hub-nav 同款处理） */
.tcv-nav {
  display: flex;
  justify-content: center;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
  flex-shrink: 0;
}

.tcv-nav-btn {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.tcv-nav-btn:hover {
  border-color: rgba(var(--accent-rgb), 0.2);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.tcv-nav-icon {
  font-size: var(--hf-icon-sm);
}

/* ---- 统计卡片 ---- */
/* 统一壳层接入：上提 RoomHeader #meta 子头位，padding/position/z-index 移交壳层 */
.tcv-stats {
  display: flex;
  justify-content: center;
  gap: var(--hf-s-md);
  flex-wrap: wrap;
}

.tcv-stat-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  min-width: 70px;
}

.tcv-stat-value {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  line-height: 1.2;
}

.tcv-stat-label {
  font-size: var(--hf-f-micro);
  color: var(--w2-tcv-stat-label-fg, rgba(var(--accent-text-rgb), 0.85));
  letter-spacing: 1px;
}

/* ---- 专注节奏（INCR-436） ---- */
/* 统一壳层接入：水平 margin（24px）与顶部 margin 移交 .room-layout__body
   （body padding 24px 与原水平 margin 值守恒；纵向由 body gap 20px 承担） */
.tcv-focus {
  position: relative;
  z-index: var(--hf-z-raised);
  margin: 0;
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  flex-shrink: 0;
}

.tcv-focus-head {
  font-size: var(--hf-f-sm);
  color: var(--w2-tcv-focus-head-fg, rgba(var(--accent-text-rgb), 0.85));
  letter-spacing: 2px;
  margin-bottom: var(--hf-s-sm);
}

.tcv-focus-grid {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: var(--hf-s-md);
}

.tcv-focus-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  min-width: 64px;
}

.tcv-focus-value {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  line-height: 1.2;
}

.tcv-focus-value small {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
  margin-left: var(--hf-s-xxs);
}

.tcv-focus-label {
  font-size: var(--hf-f-micro);
  /* W2 第46批：alpha 0.35 ⇒ 深底 1.88；提到 0.85（实测 4.65）。浅底已有覆写 ⇒ 零变化。 */
  color: var(--w2-tcv-focus-label-fg, rgba(var(--accent-text-rgb), 0.85));
  letter-spacing: 1px;
}

.tcv-focus-tip {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  text-align: center;
}

/* ---- 时间长廊容器 ---- */
/* 统一壳层接入：margin 移交 body（flex:1 伸缩链经壳层 flex:1 1 auto 恢复，见文件末壳层规则） */
.tcv-corridor-container {
  position: relative;
  z-index: var(--hf-z-raised);
  flex: 1;
  margin: 0;
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  overflow: hidden;
  padding: var(--hf-s-md);
}

/* ---- 天文日历（INCR-05） ---- */
/* 统一壳层接入：margin 移交 .room-layout__body */
.tcv-astro {
  position: relative;
  z-index: var(--hf-z-raised);
  margin: 0;
}

/* ---- 生命刻度（INCR-211） ---- */
/* 统一壳层接入：margin 移交 .room-layout__body */
.tcv-lifeepoch {
  position: relative;
  z-index: var(--hf-z-raised);
  margin: 0;
}

/* ---- 时光胶囊面板 ---- */
/* 统一壳层接入：margin 移交 .room-layout__body */
.tcv-capsule {
  position: relative;
  z-index: var(--hf-z-raised);
  margin: 0;
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  flex-shrink: 0;
}

.tcv-capsule-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.tcv-capsule-title {
  font-size: var(--hf-f-base);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 2px;
}

.tcv-capsule-count {
  font-size: var(--hf-f-xs);
  color: var(--w2-tcv-capsule-count-fg, rgba(var(--accent-text-rgb), 0.85));
}

.tcv-capsule-go {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  margin-left: auto;
  font-size: var(--hf-f-xs);
  color: var(--w2-tcv-capsule-go-fg, rgba(var(--accent-text-rgb), 0.85));
  background: transparent;
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  cursor: pointer;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}

.tcv-capsule-go:hover {
  color: rgba(var(--accent-text-rgb), 0.85);
  border-color: rgba(var(--accent-rgb), 0.3);
}

.tcv-capsule-body {
  margin-top: var(--hf-s-sm);
}

.tcv-capsule-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.tcv-capsule-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}

.tcv-capsule-name {
  color: rgba(var(--accent-text-rgb), 0.85);
}

.tcv-capsule-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.35);
}

.tcv-capsule-open {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  margin-left: auto;
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.08);
  border: 1px solid rgba(var(--accent-rgb), 0.25);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}

.tcv-capsule-empty {
  font-size: var(--hf-f-xs);
  color: var(--w2-tcv-capsule-empty-fg, rgba(var(--accent-text-rgb), 0.85)); /* W2: deep fallback 0.35 1.9 -> 0.85; light var override unchanged */
  margin: 0 0 var(--hf-s-sm);
}

.tcv-capsule-form {
  display: flex;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
  flex-wrap: wrap;
}

.tcv-capsule-input {
  flex: 1;
  min-width: 140px;
  background: var(--hf-overlay-black-7);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text, #e8e0d8);
}

.tcv-capsule-date {
  background: var(--hf-overlay-black-7);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: var(--text, #e8e0d8);
}

.tcv-capsule-submit {
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.1);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  cursor: pointer;
}

.tcv-capsule-submit:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* ---- 时间感知·呈现（INCR-562） ---- */
/* 统一壳层接入：margin 移交 .room-layout__body */
.tcv-perception {
  position: relative;
  z-index: var(--hf-z-raised);
  margin: 0;
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  flex-shrink: 0;
}

.tcv-perception .section-label-row {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}

.tcv-perception .section-label {
  font-size: var(--hf-f-sm);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 2px;
}

.tcv-perception .section-note {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.3);
  letter-spacing: 1px;
}

.tp-card {
  padding: var(--hf-s-sm) var(--hf-s-md);
  margin-bottom: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.tp-card:last-child {
  margin-bottom: 0;
}

.tp-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 1px;
}

.tp-note {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.32);
  margin-top: var(--hf-s-xxs);
}

.tp-stats {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm) var(--hf-s-md);
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

/* #5 24h 启动分布条 */
.tp-hours {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-xxs);
  height: 48px;
  margin-top: var(--hf-s-sm);
}

.tp-hour {
  position: relative;
  flex: 1;
  display: flex;
  align-items: flex-end;
  height: 100%;
  min-width: 0;
}

.tp-hour-bar {
  width: 100%;
  min-height: 1px;
  background: rgba(var(--accent-rgb), 0.35);
  border-radius: var(--hf-r-hair) var(--hf-r-hair) 0 0;
}

.tp-hour-tick {
  position: absolute;
  bottom: -14px;
  left: 50%;
  transform: translateX(-50%);
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.3);
}

/* #61 时长分布条 */
.tp-durs {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
}

.tp-dur {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.tp-dur-bar {
  display: block;
  height: 8px;
  min-width: 2px;
  background: rgba(var(--accent-rgb), 0.4);
  border-radius: var(--hf-r-xs);
}

.tp-dur-label {
  flex: 1;
  white-space: nowrap;
}

.tp-dur-pct {
  color: rgba(var(--accent-text-rgb), 0.85);
}

/* #63 近 14 日条 */
.tp-days {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-xxs);
  height: 44px;
  margin-top: var(--hf-s-sm);
}

.tp-day {
  flex: 1;
  display: flex;
  align-items: flex-end;
  height: 100%;
  min-width: 0;
}

.tp-day-bar {
  width: 100%;
  min-height: 1px;
  background: rgba(var(--accent-rgb), 0.35);
  border-radius: var(--hf-r-hair) var(--hf-r-hair) 0 0;
}

/* #64 熵分布条（复用 memory-rhythm 同款样式语义） */
.tp-entropy {
  margin-top: var(--hf-s-sm);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.tp-entropy .entropy-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}

.tp-entropy .entropy-label {
  width: 64px;
  color: rgba(var(--accent-text-rgb), 0.85);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tp-entropy .entropy-bar {
  flex: 1;
  height: 7px;
  background: rgba(var(--accent-rgb), 0.1);
  border-radius: var(--hf-r-xs);
  overflow: hidden;
}

.tp-entropy .entropy-bar i {
  display: block;
  height: 100%;
  background: rgba(var(--accent-rgb), 0.4);
  border-radius: var(--hf-r-xs);
}

.tp-entropy .entropy-pct {
  width: 34px;
  text-align: right;
  color: rgba(var(--accent-text-rgb), 0.85);
}

/* ---- 统一房间壳层接入（RoomLayout）----
   ① 整壳抬升到氛围背景 .tcv-ambient（z-base）之上——原各 section 逐一 z-raised，
      壳层头部位无 z-index 会被氛围层（position:absolute + z-index）盖住；
   ② flex:1 1 auto 恢复伸缩链：根(flex column) → 壳 → body → .tcv-corridor-container(flex:1)
      → TimeCorridor(height:100%)。缺此规则时壳层不随根伸缩，内容短于视口时长廊容器不充盈。
   特异性 .time-corridor-view[data-v] :deep(x) = (0,3,0) 稳赢 RoomLayout scoped (0,2,0) */
.time-corridor-view :deep(.room-layout) {
  position: relative;
  z-index: var(--hf-z-raised);
  flex: 1 1 auto;
}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .tcv-stat-label { --w2-tcv-stat-label-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .tcv-focus-head { --w2-tcv-focus-head-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .tcv-focus-label { --w2-tcv-focus-label-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .tcv-capsule-count { --w2-tcv-capsule-count-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .tcv-capsule-go { --w2-tcv-capsule-go-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .tcv-capsule-empty { --w2-tcv-capsule-empty-fg: rgba(32, 20, 123, 0.9); }
</style>