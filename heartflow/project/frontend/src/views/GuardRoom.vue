<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance guard">
    <!-- G 批：保险库/数据流出/插件并入守护室，顶部 hub-nav 切内嵌视图 -->
    <div class="gr-hub-nav" data-enter>
      <button v-for="v in embeddedViews" :key="v.id" type="button" class="gr-hub-btn" :class="{'is-on':activeEmbedded===v.id}" @click="setEmbedded(v.id)">
        <span class="gr-hub-icon">{{v.icon}}</span><span>{{v.label}}</span>
      </button>
    </div>

    <div v-if="activeEmbedded" class="gr-embedded-panel" data-test="embedded-panel">
      <div class="gr-embedded-bar">
        <button type="button" class="gr-embedded-back" data-test="embedded-back" @click="setEmbedded('')">← 返回守护室</button>
        <span class="gr-embedded-title">{{ currentEmbedded?.label }}</span>
      </div>
      <component :is="currentEmbedded?.comp" :key="activeEmbedded" :embedded="true" />
    </div>

    <!-- 氛围背景 -->
    <div v-if="!activeEmbedded" data-enter class="guard-atmos">
      <div class="atmos-warm-glow"></div>
    </div>

    <!-- 统一房间壳层：RoomLayout 提供标准化头部（装饰菱形 / 标题 / 副标题）
         注意：这里必须是 v-if，不能写成 v-else —— 否则它会与上面的 guard-atmos 互斥，
         导致默认（未进内嵌视图）时顶层「守护室」标题与全部面板都不渲染，只剩三个导航按钮。 -->
    <RoomLayout v-if="!activeEmbedded"
      title="守护室"
      subtitle="你的安全与隐私控制中心"
      data-enter
    >
      <!-- 数据流出日志（隐藏房间父房内链） -->
      <template #actions>
        <button type="button" class="guard-btn" @click="setEmbedded('data-outflow')">数据流出日志</button>
        <button type="button" class="guard-btn" data-test="link-vault" @click="setEmbedded('vault')">→ 保险库</button>
      </template>
      <template #meta>
        <p class="guard-positioning" data-test="positioning">守护室 = 安全 / 隐私总控中心；保险库 = 加密私密存储。</p>
      </template>

    <!-- 标签导航 -->
    <nav data-enter class="guard-tabs">
      <button
        v-for="tab in GUARD_TABS"
        :key="tab.id"
        class="guard-tab"
        :class="{ active: activeTab === tab.id }"
        @click="activeTab = tab.id"
      >
        <span class="tab-icon">{{ tab.icon }}</span>
        <span class="tab-label">{{ tab.label }}</span>
      </button>
    </nav>

    <!-- 统计概览 -->
    <section data-enter class="stats-overview">
      <div class="stat-card">
        <span class="stat-value">{{ contacts.length }}</span>
        <span class="stat-label">紧急联系人</span>
      </div>
      <div class="stat-card">
        <span class="stat-value">{{ advisorEnabled ? '开' : '关' }}</span>
        <span class="stat-label">幕僚顾问</span>
      </div>
      <div class="stat-card">
        <span class="stat-value">{{ dataReflux ? '开' : '关' }}</span>
        <span class="stat-label">数据回流</span>
      </div>
      <div class="stat-card">
        <span class="stat-value">{{ visitCount }}</span>
        <span class="stat-label">访问次数</span>
      </div>
      <div class="stat-card">
        <span class="stat-value" :style="{ '--w2-guard-stat-src': securityLevel.color }">{{ securityScore }}</span>
        <span class="stat-label">安全评分</span>
      </div>
      <div class="stat-card">
        <span class="stat-value" :style="{ color: sessionStatus.color }">{{ sessionStatus.label }}</span>
        <span class="stat-label">会话状态</span>
      </div>
    </section>

    <!-- 守护档案（guard-analytics 分析引擎） -->
    <GuardArchivePanel
      :visits="visitLogs"
      :sessions="sessionActivity"
      :perms="permissionLights"
      :anonymous-mode="anonymousMode"
      :data-reflux="dataReflux"
      :external-link-control="externalLinkControl"
      :contacts="contacts"
      :crashes="crashLogs"
    />

    <!-- 四大台面板（按当前标签渲染其一） -->
    <GovernPanel v-if="activeTab === 'govern'" />
    <SecurityPanel v-if="activeTab === 'security'" />
    <HealthPanel v-if="activeTab === 'health'" />
    <PsySafePanel v-if="activeTab === 'psyche'" />

    <!-- 专注声场（sound-scene 模块，原已实现但未挂载） -->
    <SoundScenePanel />

    <!-- 跨房间共鸣态势（仅其他房间，过滤本房回声） -->
    <section data-enter class="cross-room-climate">
      <h2 class="climate-title">跨房间共鸣态势</h2>
      <EmptyState v-if="externalFeed.length === 0" icon="" title="各房间尚在静默，去其他房间留一道光痕吧。" :glow="false" cta-label="" />
      <ul v-else class="climate-list">
        <li v-for="s in externalFeed" :key="s.room" class="climate-item">
          <span class="climate-room">{{ roomLabel(s.room) }}</span>
          <span class="climate-signal">{{ s.label }}</span>
        </li>
      </ul>
      <p v-if="externalClimate.rooms.length" class="climate-summary">{{ summarizeClimate(externalClimate) }}</p>
    </section>

    <!-- 感官守护：护眼 / 日出日落自动启停 / 白噪音 -->
    <EyeCarePanel />
    <SunSchedulePanel />
    <WhiteNoisePanel />

    <!-- 设备传感器感知（safety·useSensorIntegration） -->
    <SensorIntegrationPanel />

    <!-- 人身安全（safety·usePersonalSafety：SOS / 跌倒检测 / 紧急联系人） -->
    <PersonalSafetyPanel />

    <!-- 实时异常检测（safety·useAnomalyDetector：行为基线 / 自适应阈值 / 规则，INCR-161） -->
    <AnomalyDetectorPanel />

    <!-- 审计时间线（guard·audit-timeline，INCR-176） -->
    <AuditTimelinePanel />

    <!-- 合规审查（guard·compliance-review，INCR-176） -->
    <ComplianceReviewPanel />

    <!-- 隐私仪表盘（INCR-284 补挂载孤儿组件 PrivacyDashboardPanel：隐私评分/数据暴露面/权限审计/泄露预警/一键锁定，经 usePrivacyDashboard 桥自持读取存储） -->
    <PrivacyDashboardPanel />

    <!-- 安全监护簇（INCR-351：6 个安全/守护面板整簇挂载，零 props 直驱） -->
    <SecurityDashboardPanel />
    <SecurityIncidentPanel />
    <CryptoGuardPanel />
    <DataSecurityPanel />
    <PropertySecurityPanel />
    <PropertySafetyPracticePanel />
    <PersonalSafetyConfigPanel />
    <PsychologicalSafetyPanel />

    <!-- 护眼盾 -->
    <EyeShieldPanel />

    <!-- 用眼休息调度（INCR-261 补挂载孤儿组件：20-20-20 实时倒计时 · 完成/稍后 · 今日节律） -->
    <EyeBreakSchedulerPanel />
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import '../components/guard-room/guard-shared.css'
import { ref, computed, watch, defineAsyncComponent, onMounted } from 'vue'
import { useConfig } from '../resonance/bridges/config'
import { useRoute, useRouter } from 'vue-router'
import { getKV, setKV } from '../engine/storage/kv'
import { useGuard } from '../modules/guard'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useRoomResonance, ROOM_LABELS, aggregateClimate } from '../modules/room-resonance'
import GovernPanel from '../components/guard-room/GovernPanel.vue'
import SecurityPanel from '../components/guard-room/SecurityPanel.vue'
import HealthPanel from '../components/guard-room/HealthPanel.vue'
import PsySafePanel from '../components/guard-room/PsySafePanel.vue'
import SoundScenePanel from '../components/SoundScenePanel.vue'
import EyeShieldPanel from '../components/EyeShieldPanel.vue'
import EyeBreakSchedulerPanel from '../components/EyeBreakSchedulerPanel.vue'
import EyeCarePanel from '../components/EyeCarePanel.vue'
import SunSchedulePanel from '../components/SunSchedulePanel.vue'
import WhiteNoisePanel from '../components/WhiteNoisePanel.vue'
import SensorIntegrationPanel from '../components/SensorIntegrationPanel.vue'
import PersonalSafetyPanel from '../components/PersonalSafetyPanel.vue'
import AnomalyDetectorPanel from '../components/AnomalyDetectorPanel.vue'
import GuardArchivePanel from '../components/GuardArchivePanel.vue'
import AuditTimelinePanel from '../components/AuditTimelinePanel.vue'
import ComplianceReviewPanel from '../components/ComplianceReviewPanel.vue'
import PrivacyDashboardPanel from '../components/PrivacyDashboardPanel.vue'

// 安全/守护面板簇（INCR-351：整簇挂载孤儿组件，零 props 直驱，引擎应用库内唯一）
import SecurityDashboardPanel from '../components/safety/SecurityDashboardPanel.vue'
import CryptoGuardPanel from '../components/safety/CryptoGuardPanel.vue'
import DataSecurityPanel from '../components/safety/DataSecurityPanel.vue'
import PropertySecurityPanel from '../components/safety/PropertySecurityPanel.vue'
import PropertySafetyPracticePanel from '../components/safety/PropertySafetyPracticePanel.vue'
import PersonalSafetyConfigPanel from '../components/safety/PersonalSafetyConfigPanel.vue'
import PsychologicalSafetyPanel from '../components/safety/PsychologicalSafetyPanel.vue'
import SecurityIncidentPanel from '../components/SecurityIncidentPanel.vue'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'

const { entranceRef, entranceClass } = useViewEntrance()

// G 批：原 /vault /data-outflow /plugins 并入本房间为内嵌视图
const route = useRoute()
const router = useRouter()
const EMBEDDED_KEY = 'hf:guard:active-view'
const embeddedViews = [
  { id: 'data-outflow', label: '数据流出', icon: '🚪', comp: defineAsyncComponent(() => import('./DataOutflowView.vue')) },
  { id: 'vault', label: '保险库', icon: '🔐', comp: defineAsyncComponent(() => import('./Vault.vue')) },
  { id: 'plugins', label: '插件权限', icon: '▤', comp: defineAsyncComponent(() => import('./Plugins.vue')) },
] as const
const isValidEmbedded = (v: unknown): v is string => typeof v === 'string' && embeddedViews.some((x) => x.id === v)
const initEmbedded = (route.query?.view ?? getKV<string>(EMBEDDED_KEY, ''))
const activeEmbedded = ref<string>(isValidEmbedded(initEmbedded) ? initEmbedded : '')
const currentEmbedded = computed(() => embeddedViews.find((x) => x.id === activeEmbedded.value))
function setEmbedded(id: string) {
  activeEmbedded.value = id
  setKV(EMBEDDED_KEY, id)
  const query = { ...(route.query ?? {}) }
  if (id) query.view = id; else delete query.view
  void router.replace({ path: route.path, query })
}
watch(() => route.query?.view, (v) => {
  const next = isValidEmbedded(v) ? v : ''
  if (next !== activeEmbedded.value) activeEmbedded.value = next
})

// ---- 跨房间共鸣联动：守护室既消费各房间态势，也发射自身守护信号 ----
const { crossRoomFeed, summarizeClimate, emitRoomSignal, getSignals } = useRoomResonance()

// 本房信号只发射给「其他房间」看，自身态势区块须过滤回声
const externalFeed = computed(() => crossRoomFeed.value.filter(s => s.room !== 'guard-room'))
const externalClimate = computed(() => aggregateClimate(getSignals().filter(s => s.room !== 'guard-room')))

function roomLabel(r: keyof typeof ROOM_LABELS): string {
  return ROOM_LABELS[r]
}

// 守护信号标签：反映本地私有守护现状（守宪法第1条）
function guardSignalLabel(): string {
  const parts: string[] = []
  if (anonymousMode.value) parts.push('匿名模式守护')
  if (dataReflux.value) parts.push('数据回流开启')
  else parts.push('数据不外发')
  if (!externalLinkControl.value) parts.push('外链已受限')
  if (contacts.value.length) parts.push(`${contacts.value.length}位紧急联系人`)
  return parts.length ? parts.join(' · ') : '守护待配置'
}

function emitGuardSignal() {
  emitRoomSignal({
    room: 'guard-room',
    kind: 'security',
    label: guardSignalLabel(),
    detail: '本地私有守护中',
    ts: Date.now(),
  })
}

// 守护室数据层组合式函数（模块级单例，状态跨视图与面板共享）
const guard = useGuard()
const { contacts, visitLogs, sessionActivity, permissionLights, crashLogs, dataReflux, anonymousMode, externalLinkControl } = guard
const configBridge = useConfig()
const advisorEnabled = computed({
  get: () => configBridge.config.advisorEnabled,
  set: (v: boolean) => configBridge.updateAdvisorEnabled(v),
})

onMounted(() => {
  guard.load()
  emitGuardSignal()
})
// 隐私/安全开关变化时刷新守护信号，让其他房间实时感知
watch([anonymousMode, dataReflux, externalLinkControl, contacts], () => emitGuardSignal())

type GuardTab = 'govern' | 'security' | 'health' | 'psyche'

interface GuardTabItem {
  id: GuardTab
  label: string
  icon: string
}

const GUARD_TABS: GuardTabItem[] = [
  { id: 'govern', label: '治理台', icon: '🛡' },
  { id: 'security', label: '安全台', icon: '🔒' },
  { id: 'health', label: '健康台', icon: '❤' },
  { id: 'psyche', label: '心理安全', icon: '🌿' },
]

const activeTab = ref<GuardTab>('govern')

const visitCount = computed(() => visitLogs.value.length)

const sessionStatus = computed(() => {
  const recent = sessionActivity.value.slice(0, 5)
  if (recent.length === 0) return { label: '无活动记录', level: 'idle', color: 'var(--text-dim)' }
  const last = new Date(recent[0].at)
  const now = Date.now()
  const diff = now - last.getTime()
  if (diff < 60000) return { label: '活跃', level: 'active', color: '#34d399' }
  if (diff < 300000) return { label: '近期活跃', level: 'recent', color: '#f0c040' }
  return { label: '空闲', level: 'idle', color: 'var(--text-dim)' }
})

const securityScore = computed(() => {
  let score = 0
  score += 20
  if (anonymousMode.value) score += 15
  if (advisorEnabled.value) score += 10
  if (!dataReflux.value) score += 15
  if (externalLinkControl.value) score += 10
  if (contacts.value.length > 0) score += 10
  if (visitLogs.value.length > 0) score += 10
  return score
})

const securityLevel = computed(() => {
  if (securityScore.value >= 80) return { label: '优秀', color: '#34d399' }
  if (securityScore.value >= 60) return { label: '良好', color: '#f0c040' }
  return { label: '待加强', color: '#ef4444' }
})
</script>

<!-- guard-shared.css 改由下方 script 全局 import 一次；子组件各自 <style scoped src> 会把同一份共享样式编译 N 份带独立 data-v 的副本。 -->

<style scoped>
.cross-room-climate {
  margin: var(--hf-s-2xl) auto 0;
  max-width: 720px;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid var(--border);
}
.climate-title {
  margin: 0 0 var(--hf-s-md);
  font-size: var(--hf-f-base);
  letter-spacing: 2px;
  color: var(--text-high);
}
.climate-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.climate-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  font-size: var(--hf-f-sm);
}
.climate-room {
  flex: 0 0 72px;
  color: rgba(196, 160, 184, 0.85);
}
.climate-signal {
  color: var(--text-high);
}
.climate-summary {
  margin: var(--hf-s-md) 0 0;
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}

/* W2 guard 路由：安全评分原为内联 color，浅底红字仅 3.63。
   内联改传 --w2-guard-stat-src，base 取原值（深底零变化），浅底覆写压深。 */
.stat-value {
  color: var(--w2-guard-stat-fg, var(--w2-guard-stat-src, rgba(var(--text-primary-rgb), 0.85)));
}
[data-bg="light"] .stat-value { --w2-guard-stat-fg: #991515; }

/* G 批：守护室内嵌视图 hub-nav + embedded-panel */
.gr-hub-nav { display: flex; justify-content: center; gap: var(--hf-s-sm); margin-top: var(--hf-s-md); flex-wrap: wrap; }
.gr-hub-btn { display: flex; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-xs) var(--hf-s-lg); border-radius: var(--hf-r-sm); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); border: 1px solid rgba(var(--accent-rgb), 0.1); color: rgba(var(--accent-text-rgb), 0.85); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); }
.gr-hub-btn:hover { border-color: rgba(var(--accent-rgb), 0.25); color: var(--accent-text); }
.gr-hub-btn.is-on { color: var(--accent-text); border-color: rgba(var(--accent-rgb), 0.5); background: rgba(var(--accent-rgb), 0.12); }
.gr-hub-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.gr-hub-icon { font-size: var(--hf-icon-sm); }
.gr-embedded-panel { padding: var(--hf-s-lg) var(--hf-s-xl); margin: var(--hf-s-md) 0; border-radius: var(--hf-r-md); border: 1px solid rgba(var(--accent-rgb), 0.12); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); min-height: 320px; }
.gr-embedded-bar { display: flex; align-items: center; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.gr-embedded-back { padding: var(--hf-s-xxs) var(--hf-s-md); border: 1px solid rgba(var(--accent-rgb), 0.16); border-radius: var(--hf-r-sm); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); color: var(--accent-text); font: inherit; font-size: var(--hf-f-xs); cursor: pointer; }
.gr-embedded-back:hover { border-color: rgba(var(--accent-rgb), 0.4); }
.gr-embedded-back:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>
