<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance rest">
    <!-- 氛围背景层：息壤 - 自然休憩 -->
    <div data-enter class="rest-ambient" aria-hidden="true">
      <div class="rest-glow rest-glow--top"></div>
      <div class="rest-glow rest-glow--bottom"></div>
      <!-- 树叶飘落 SVG -->
      <div class="rest-leaves" aria-hidden="true">
        <svg viewBox="0 0 400 800" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g stroke="currentColor" stroke-width="0.5" opacity="0.025">
            <path d="M80,60 Q100,40 120,60 Q100,80 80,60Z" />
            <path d="M280,140 Q300,120 320,140 Q300,160 280,140Z" />
            <path d="M150,260 Q170,240 190,260 Q170,280 150,260Z" />
            <path d="M250,380 Q270,360 290,380 Q270,400 250,380Z" />
            <path d="M100,480 Q120,460 140,480 Q120,500 100,480Z" />
            <path d="M300,560 Q320,540 340,560 Q320,580 300,560Z" />
            <path d="M180,660 Q200,640 220,660 Q200,680 180,660Z" />
            <!-- 波浪线：湖面 -->
            <path d="M60,400 Q130,390 200,400 Q270,410 340,400" />
            <path d="M60,420 Q130,410 200,420 Q270,430 340,420" />
            <path d="M60,440 Q130,430 200,440 Q270,450 340,440" />
          </g>
        </svg>
      </div>
      <!-- 浮动光点 -->
      <div class="rest-firefly rest-firefly-1"></div>
      <div class="rest-firefly rest-firefly-2"></div>
      <div class="rest-firefly rest-firefly-3"></div>
      <div class="rest-firefly rest-firefly-4"></div>
      <div class="rest-firefly rest-firefly-5"></div>
    </div>

    <!-- 通用氛围光晕 -->
    <div data-enter class="rest-atmos" aria-hidden="true">
      <div class="atmos-warm-glow"></div>
      <div class="atmos-work-light"></div>
    </div>

    <RoomLayout
      title="息壤"
      kicker="工作间歇与休假"
      subtitle="在奔忙的日常中，留一片滋养身心的休憩之地。"
      data-enter
    >
      <template #breadcrumb>
        <nav class="rest-breadcrumb">
          <router-link to="/home-space" class="bc-link">家</router-link>
          <span class="bc-sep">→</span>
          <router-link to="/worklog" class="bc-link">更漏</router-link>
          <span class="bc-sep">→</span>
          <span class="bc-current">息壤</span>
        </nav>
      </template>

    <!-- ===== 标签导航 ===== -->
    <div class="rest-season-indicator">
      <span class="rest-season-badge">{{ seasonLabel }}季</span>
    </div>

    <nav data-enter class="rest-tabs">
      <button
        class="rest-tab-btn"
        :class="{ 'rest-tab-btn--active': activeTab === 'rest' }"
        @click="activeTab = 'rest'"
      >🌿 休憩</button>
      <button
        class="rest-tab-btn"
        :class="{ 'rest-tab-btn--active': activeTab === 'sleep' }"
        @click="activeTab = 'sleep'"
      >🌙 睡眠</button>
      <button
        class="rest-tab-btn"
        :class="{ 'rest-tab-btn--active': activeTab === 'ritual' }"
        @click="activeTab = 'ritual'"
      >🕯️ 仪式</button>
    </nav>

    <!-- ===== 休憩标签页 ===== -->
    <template v-if="activeTab === 'rest'">

    <!-- ===== 搜索筛选 ===== -->
    <section data-enter class="rest-section">
      <div class="rest-search">
        <span class="rest-search-icon">🔍</span>
        <input
          v-model="searchQuery"
          type="text"
          class="rest-search-input"
          aria-label="搜索休憩方式或记录"
          placeholder="搜索休憩方式或记录..."
        />
        <button aria-label="清空搜索"
          v-if="searchQuery"
          class="rest-search-clear"
          @click="searchQuery = ''"
        >✕</button>
      </div>
    </section>

    <!-- ===== 概览统计 ===== -->
    <section data-enter class="rest-section">
      <div class="rest-overview">
        <div class="rest-overview-stat">
          <span class="ros-value">{{ overview.restDays }}</span>
          <span class="ros-label">休息日</span>
        </div>
        <div class="rest-overview-stat">
          <span class="ros-value">{{ overview.avgRecovery }}<span class="ros-unit">%</span></span>
          <span class="ros-label">平均恢复度</span>
        </div>
        <div class="rest-overview-stat">
          <span class="ros-value">{{ overview.breakCount }}</span>
          <span class="ros-label">小憩次数</span>
        </div>
      </div>
    </section>

    <!-- ===== 漫步功能 ===== -->
    <section data-enter class="rest-section">
      <div class="rest-stroll-area">
        <button class="rest-stroll-btn" @click="startStroll" :disabled="strolling || practicesData.length === 0">
          <span class="rest-stroll-icon">{{ strolling ? '🚶' : '🌿' }}</span>
          <span class="rest-stroll-text">{{ strolling ? '漫步中...' : '漫步 · 随机休憩' }}</span>
        </button>
        <div v-if="strolling && strollingActivity" class="rest-stroll-result">
          <span class="rest-stroll-result-icon">{{ strollingActivity.icon }}</span>
          <span class="rest-stroll-result-name">{{ strollingActivity.name }}</span>
          <span class="rest-stroll-result-desc">{{ strollingActivity.description }}</span>
        </div>
      </div>
    </section>

    <!-- ===== 休憩记录表单 ===== -->
    <section data-enter class="rest-section">
      <button
        class="rest-form-toggle"
        @click="showForm = !showForm"
        :class="{ 'rest-form-toggle--active': showForm }"
      >
        <span class="rft-icon">{{ showForm ? '−' : '+' }}</span>
        <span class="rft-text">{{ showForm ? '收起记录' : '记录休憩' }}</span>
      </button>
      <div v-if="showForm" class="rest-form">
        <div class="rest-form-row">
          <div class="rest-form-field rest-form-field--half">
            <label class="rff-label">活动类型</label>
            <select v-model="newBreak.activity" aria-label="休憩活动类型" class="rff-select">
              <option value="" disabled>选择活动</option>
              <option
                v-for="p in practicesData"
                :key="p.id"
                :value="p.id"
              >{{ p.icon }} {{ p.name }}</option>
            </select>
          </div>
          <div class="rest-form-field rest-form-field--half">
            <label class="rff-label">时长（分钟）</label>
            <input
              v-model.number="newBreak.duration"
              type="number"
              min="1"
              max="480"
              aria-label="休憩时长（分钟）"
              class="rff-input"
            />
          </div>
        </div>
        <div class="rest-form-row">
          <div class="rest-form-field rest-form-field--half">
            <label class="rff-label">心情</label>
            <div class="rff-mood-row">
              <button
                v-for="m in 5"
                :key="m"
                class="rff-mood-btn hf-touch-target"
                :class="{ 'rff-mood-btn--active': newBreak.mood === m }"
                @click="newBreak.mood = m"
              >{{ m }}</button>
            </div>
          </div>
          <div class="rest-form-field rest-form-field--half">
            <label class="rff-label">备注（可选）</label>
            <input
              v-model="newBreak.note"
              type="text"
              class="rff-input"
              aria-label="休憩备注（可选）"
              placeholder="记录感受..."
              maxlength="60"
            />
          </div>
        </div>
        <div class="rest-form-actions">
          <button
            class="rfa-btn rfa-btn--primary"
            :disabled="!newBreak.activity"
            @click="addBreakRecord"
          >保存记录</button>
          <button
            class="rfa-btn rfa-btn--cancel"
            @click="showForm = false"
          >取消</button>
        </div>
      </div>
    </section>

    <!-- ===== 休憩方式 ===== -->
    <section data-enter class="rest-section">
      <h3 class="section-label">休憩方式</h3>
      <div class="rest-practices-grid">
        <div
          v-for="practice in practices"
          :key="practice.id"
          class="rest-practice-card"
          :style="{ '--prac-color': practice.color }"
          role="button"
          tabindex="0"
          :aria-label="'编辑休憩方式 ' + practice.name"
          @click="openEditPractice(practice)"
          @keydown.enter.prevent="openEditPractice(practice)"
          @keydown.space.prevent="openEditPractice(practice)"
        >
          <div class="rpc-header">
            <span class="rpc-icon">{{ practice.icon }}</span>
            <span class="rpc-name">{{ practice.name }}</span>
          </div>
          <div class="rpc-vegetation" v-if="VEGETATION_MAP[practice.id]">
            <span class="rpc-veg-icon">{{ VEGETATION_MAP[practice.id].icon }}</span>
            <span class="rpc-veg-name">{{ VEGETATION_MAP[practice.id].plant }}</span>
          </div>
          <p class="rpc-desc">{{ practice.description }}</p>
          <div class="rpc-recovery">
            <div class="rpc-recovery-track">
              <div
                class="rpc-recovery-fill"
                :style="{ width: practice.recovery + '%' }"
              ></div>
            </div>
            <span class="rpc-recovery-label">{{ practice.recovery }}% 恢复力</span>
          </div>
          <div class="rpc-tags">
            <span
              v-for="tag in practice.tags"
              :key="tag"
              class="rpc-tag"
            >{{ tag }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- ===== 近期休憩记录 ===== -->
    <section class="rest-section">
      <h3 class="section-label">近期休憩</h3>
      <div class="rest-recent">
        <div
          v-for="(entry, idx) in recentBreaks"
          :key="entry.id"
          class="rest-recent-card"
          :style="{ '--break-delay': idx * 0.06 + 's' }"
        >
          <span class="rrc-icon">{{ entry.icon }}</span>
          <div class="rrc-content">
            <span class="rrc-title">{{ entry.activity }}</span>
            <span class="rrc-meta">{{ entry.duration }} · {{ entry.date }}</span>
            <span v-if="entry.note" class="rrc-note">{{ entry.note }}</span>
          </div>
          <span class="rrc-mood">{{ entry.mood }}</span>
          <button
            type="button"
            class="rrc-withdraw"
            title="撤回这条休憩记录"
            :aria-label="`撤回${entry.activity}记录`"
            @click="withdrawBreakRecord(entry.id)"
          >撤回</button>
        </div>
        <EmptyState
          v-if="recentBreaks.length === 0"
          icon="🌿"
          title="尚未记录休憩"
          hint="试着在忙碌中给自己一个短暂的停顿。"
          :glow="false"
          cta-label=""
        />
      </div>
    </section>

    <!-- ===== 恢复力建议 ===== -->
    <section class="rest-section">
      <h3 class="section-label">休憩建议</h3>
      <div class="rest-tips">
        <div
          v-for="(tip, idx) in restTips"
          :key="idx"
          class="rest-tip-card"
          :style="{ '--tip-delay': idx * 0.08 + 's' }"
        >
          <span class="rtc-icon">{{ tip.icon }}</span>
          <div class="rtc-content">
            <span class="rtc-title">{{ tip.title }}</span>
            <p class="rtc-desc">{{ tip.description }}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- ===== 电子木鱼 · 功德计数器（息壤·INCR-487，借鉴 96 APK 电子木鱼） ===== -->
    <MeritWoodenFishPanel />

    <!-- ===== 休息提醒（rest·useRestReminders：番茄钟/定时/疲劳/姿势规则 + 模拟触发，INCR-164） ===== -->
    <RestReminderPanel />

    <!-- ===== 专注休憩联动（rest·useFocusRestLink，INCR-174） ===== -->
    <RestFocusLinkPanel />

    <!-- ===== 恢复闭环（rest·recovery-loop：更漏负荷+情绪余量+身体睡眠三房联动，默认关） ===== -->
    <RestRecoveryLoopPanel />

    <!-- ===== 休息质量面板（rest，INCR-174） ===== -->
    <RestQualityPanel />

    <!-- ===== 休憩档案（rest/rest-analytics 引擎：总览/活动分布/节律/恢复健康/洞察，INCR-199） ===== -->
    <RestArchivePanel :records="breakRecords" :practices="practicesData" />

    <!-- Rest 深化：休憩记录独立导出（dialog.save + fs.writeTextFile，复用 H10 saveWithDialog） -->
    <div class="rest-export-bar">
      <button class="btn-primary" @click="handleExportRest">📤 导出休憩记录</button>
    </div>

    <!-- ===== 休憩成就与趋势（rest/rest-advanced 引擎：趋势概览/30日柱状图/成就勋章/重置，INCR-200） ===== -->
    <RestAchievementTrendPanel :records="breakRecords" :practices="practicesData" />

    <!-- ===== 底部导航 ===== -->
    <section class="rest-section">
      <div class="rest-footer-nav">
        <router-link to="/worklog" class="rest-nav-link">
          <span class="rnl-icon">⏳</span>
          <span class="rnl-text">返回更漏</span>
        </router-link>
        <router-link to="/home-space" class="rest-nav-link">
          <span class="rnl-icon">🏠</span>
          <span class="rnl-text">回到家的</span>
        </router-link>
        <router-link to="/craft" class="rest-nav-link">
          <span class="rnl-icon">🔧</span>
          <span class="rnl-text">匠庐</span>
        </router-link>
        <router-link to="/bag" class="rest-nav-link">
          <span class="rnl-icon">🎒</span>
          <span class="rnl-text">行囊</span>
        </router-link>
      </div>
    </section>

    <!-- 底部铭文 -->
    <footer class="rest-colophon">
      <div class="colophon-ornament">
        <span class="orn-line"></span>
        <span class="orn-diamond">✦</span>
        <span class="orn-line"></span>
      </div>
      <p class="colophon-text">息者 · 养也</p>
    </footer>

    </template>

    <!-- ===== 睡眠标签页 ===== -->
    <template v-if="activeTab === 'sleep'">
      <RestSleepPanel />
      <!-- 睡前放松引导 + 睡眠故事（INCR-658，全本地文本 + TTS 零网络）：2026-12-16 从留光阁迁入，
           与睡眠仪表盘同处，房间语义归位 -->
      <SleepStoryPanel />
    </template>

    <!-- ===== 仪式标签页 ===== -->
    <template v-if="activeTab === 'ritual'">
      <RestRitualPanel />
    </template>

    <!-- ===== H12 定时桌面提醒 ===== -->
    <section data-enter class="rest-section">
      <h3 class="section-label">🔔 定时提醒</h3>
      <!-- P0-3：通知被宪法门控默认拦住时给出可见引导（零强制：只告知去哪开，不擅自放行）。
           默认关是宪法第5条要求，保留；用户此前加了提醒却不响、不知原因，此处补「为什么 + 去哪开」。 -->
      <div v-if="osNotificationBlocked" class="notification-gate-hint" role="status">
        <span class="ngh-icon">🔕</span>
        <span class="ngh-text">系统通知默认关闭（本地私有·零推送），提醒暂时不会弹出。想开启请到宪法页自主决定。</span>
        <button type="button" class="ngh-link hf-touch-target" @click="goConstitutionForNotification">去宪法页 →</button>
      </div>
      <div class="reminder-list">
        <div
          v-for="r in hfReminders"
          :key="r.id"
          class="reminder-item"
          :class="{ disabled: !r.enabled }"
        >
          <span class="reminder-time">{{ String(r.minute).padStart(2, '0') }}分</span>
          <span class="reminder-title">{{ r.title }}</span>
          <button class="reminder-toggle hf-touch-target" @click="hfToggleReminder(r.id)">
            {{ r.enabled ? '🟢' : '⚪' }}
          </button>
          <button aria-label="删除提醒" class="reminder-del hf-touch-target" @click="hfRemoveReminder(r.id)"><UiIcon name="close" /></button>
        </div>
        <div v-if="hfReminders.length === 0" class="reminder-empty">暂无定时提醒 · 宪法门控默认静默</div>
      </div>
      <div class="reminder-add">
        <input v-model="hfNewTitle" placeholder="提醒标题（如：护眼休息）" aria-label="提醒标题" class="hf-input-title" />
        <input v-model.number="hfNewMinute" type="number" min="0" max="59" placeholder="分钟" aria-label="提醒分钟" class="hf-input-min" />
        <button class="hf-btn-add hf-touch-target" @click="hfAddReminder">+ 添加</button>
      </div>
    </section>

    <!-- ===== 实践编辑弹窗 ===== -->
    <Teleport to="body">
      <div v-if="editingPractice" class="rest-modal-overlay" @click.self="editingPractice = null">
        <div class="rest-modal" role="dialog" aria-modal="true" aria-label="编辑休憩方式">
          <h3 class="rest-modal-title">编辑休憩方式</h3>
          <div class="rest-modal-body">
            <div class="rest-modal-field">
              <label class="rmf-label">名称</label>
              <input
                v-model="editingPractice.name"
                type="text"
                class="rmf-input"
                aria-label="休憩方式名称"
                maxlength="10"
              />
            </div>
            <div class="rest-modal-field">
              <label class="rmf-label">恢复力（0-100）</label>
              <input
                v-model.number="editingPractice.recovery"
                type="number"
                min="0"
                max="100"
                aria-label="恢复力（0 到 100）"
                class="rmf-input"
              />
              <div class="rmf-range-track">
                <div
                  class="rmf-range-fill"
                  :style="{ width: Math.min(100, Math.max(0, editingPractice.recovery)) + '%' }"
                ></div>
              </div>
            </div>
            <div class="rest-modal-field">
              <label class="rmf-label">标签（逗号分隔）</label>
              <input
                :value="editingPractice.tags.join('、')"
                @input="onTagsInput"
                type="text"
                class="rmf-input"
                aria-label="休憩方式标签，逗号分隔"
                placeholder="标签1、标签2"
              />
            </div>
          </div>
          <div class="rest-modal-actions">
            <button class="rma-btn rma-btn--primary" @click="savePractice">保存</button>
            <button class="rma-btn rma-btn--cancel" @click="editingPractice = null">取消</button>
          </div>
        </div>
      </div>
    </Teleport>
  </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
import { ref, computed, onMounted } from 'vue'
import { useConfig } from '../resonance/bridges/config'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useRestSeasonTheme, VEGETATION_MAP } from '../modules/rest/use-rest-season-theme'
import { useRestReminders } from '../modules/rest/use-rest-reminders'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'
import { useRest } from '../modules/rest'
import { saveWithDialog } from '../composables/useDataBackup'
import { showToast } from '../modules/toast'
import { getLocalDateKey } from '../utils/time'
import type { RestPractice, BreakRecord } from '../modules/rest'
import RestSleepPanel from './RestSleepPanel.vue'
import RestRitualPanel from './RestRitualPanel.vue'
import SleepStoryPanel from '../components/SleepStoryPanel.vue'
import RestReminderPanel from '../components/RestReminderPanel.vue'
import RestFocusLinkPanel from '../components/RestFocusLinkPanel.vue'
import RestRecoveryLoopPanel from '../components/RestRecoveryLoopPanel.vue'
import RestQualityPanel from '../components/RestQualityPanel.vue'
import RestArchivePanel from '../components/RestArchivePanel.vue'
import RestAchievementTrendPanel from '../components/RestAchievementTrendPanel.vue'
import MeritWoodenFishPanel from '../components/MeritWoodenFishPanel.vue'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'

const {
  hfReminders, hfNewTitle, hfNewMinute, hfAddReminder, hfToggleReminder, hfRemoveReminder,
} = useRestReminders()

// ---- 标签导航 ----
const activeTab = ref<'rest' | 'sleep' | 'ritual'>('rest')

// ---- 休憩方式定义 ----
const { entranceRef, entranceClass } = useViewEntrance()

// ---- 四季主题 + 漫步（useRestSeasonTheme；practicesData 以 getter 注入避免 TDZ）----
const {
  strolling, strollingActivity, startStroll,
  seasonLabel, seasonAccentColor, seasonAccentRgb, seasonGlowColor, seasonBackground,
} = useRestSeasonTheme(() => practicesData.value)

// ---- 默认休憩方式（12 种）已下沉至 useRest 模块（DEFAULT_PRACTICES） ----

// ---- 休息数据层（休憩方式 + 休息记录） ----
const rest = useRest()
const { practicesData, breakRecords } = rest
onMounted(rest.load)

// Rest 深化：休憩记录独立导出（复用 H10 saveWithDialog）
async function handleExportRest() {
  const content = JSON.stringify(breakRecords.value ?? breakRecords, null, 2)
  await saveWithDialog(content, `rest-records-${getLocalDateKey()}.json`, ['json'])
}

const configBridge = useConfig()
const { config: configRef } = configBridge

// P0-3：通知门控状态（宪法第5条默认关）。只在被拦时显示引导，不擅自放行。
const osNotificationBlocked = computed(() => !!configRef?.complianceOverride?.notificationBlocked)
function goConstitutionForNotification() {
  window.location.hash = '/constitution'
}

// ---- 搜索筛选 ----
const searchQuery = ref('')

// ---- 表单状态 ----
const showForm = ref(false)
const newBreak = ref({
  activity: '',
  duration: 15,
  mood: 3,
  note: '',
})

// ---- 编辑实践状态 ----
const editingPractice = ref<RestPractice | null>(null)

// Esc 关闭契约：实践编辑浮层（Esc = 放弃未保存改动）
useEscapeDismiss(() => !!editingPractice.value, () => { editingPractice.value = null })
useBodyScrollLock(() => !!editingPractice.value)

// ---- 过滤后的休憩方式 ----
const practices = computed<RestPractice[]>(() => {
  if (!searchQuery.value) return practicesData.value
  const q = searchQuery.value.toLowerCase()
  return practicesData.value.filter(
    p => p.name.toLowerCase().includes(q) || p.tags.some(t => t.toLowerCase().includes(q))
  )
})

// ---- 心情展示辅助 ----
function getMoodDisplay(mood: number): string {
  const map: Record<number, string> = {
    1: '不佳 😞',
    2: '稍弱 😕',
    3: '一般 😐',
    4: '不错 😊',
    5: '很好 😌',
  }
  return map[mood] || '一般 😐'
}

// ---- 近期休憩记录（从 breakRecords 派生） ----
interface BreakEntry {
  id: string
  icon: string
  activity: string
  duration: string
  date: string
  mood: string
  note?: string
}

// 真实记录优先；未记录时显示诚实空态（不塞演示数据冒充用户历史）
const recentBreaks = computed<BreakEntry[]>(() => {
  // 如果有实际记录，从 breakRecords 派生
  if (breakRecords.value.length > 0) {
    let records = breakRecords.value
    if (searchQuery.value) {
      const q = searchQuery.value.toLowerCase()
      records = records.filter(r => {
        const practice = practicesData.value.find(p => p.id === r.activity)
        return (practice?.name.toLowerCase().includes(q)) || r.activity.toLowerCase().includes(q) || (r.note ?? '').toLowerCase().includes(q)
      })
    }
    return records.slice().reverse().slice(0, 10).map(r => {
      const practice = practicesData.value.find(p => p.id === r.activity)
      return {
        id: r.id,
        icon: practice?.icon || '🌿',
        activity: practice?.name || r.activity,
        duration: `${r.duration} 分钟`,
        date: r.date,
        mood: getMoodDisplay(r.mood),
        note: r.note,
      }
    })
  }
  return []
})

// ---- 添加休憩记录 ----
function addBreakRecord() {
  if (!newBreak.value.activity) return
  const record: BreakRecord = {
    id: Date.now().toString(),
    activity: newBreak.value.activity,
    duration: newBreak.value.duration,
    mood: newBreak.value.mood,
    note: newBreak.value.note || undefined,
    // ⚠️ 落库日键按本地日历日（与 rest 模块读取口径一致）
    date: getLocalDateKey(),
  }
  breakRecords.value = [...breakRecords.value, record]
  rest.saveBreakRecords()
  // 重置表单
  newBreak.value = { activity: '', duration: 15, mood: 3, note: '' }
  showForm.value = false
}

// ---- 撤回休憩记录 ----
function withdrawBreakRecord(id: string) {
  const next = breakRecords.value.filter(r => r.id !== id)
  if (next.length === breakRecords.value.length) return
  breakRecords.value = next
  rest.saveBreakRecords()
  showToast('已撤回这条休憩记录')
}

// ---- 打开编辑实践弹窗 ----
function openEditPractice(practice: RestPractice) {
  editingPractice.value = { ...practice }
}

// ---- 标签输入处理 ----
function onTagsInput(e: Event) {
  if (!editingPractice.value) return
  const val = (e.target as HTMLInputElement).value
  editingPractice.value.tags = val.split(/[、,，]/).map(t => t.trim()).filter(Boolean)
}

// ---- 保存实践编辑 ----
function savePractice() {
  if (!editingPractice.value) return
  const idx = practicesData.value.findIndex(p => p.id === editingPractice.value!.id)
  if (idx !== -1) {
    practicesData.value[idx] = { ...editingPractice.value! }
    rest.savePractices()
  }
  editingPractice.value = null
}

// ---- 计算概览统计 ----
const overview = computed(() => {
  const records = breakRecords.value
  const pracs = practicesData.value
  const avgRecovery = pracs.length > 0
    ? Math.round(pracs.reduce((sum, p) => sum + p.recovery, 0) / pracs.length)
    : 0
  const breakCount = records.length
  const uniqueDays = new Set(records.map(r => r.date)).size
  const restDays = uniqueDays > 0 ? uniqueDays : configRef.display.statsWindowDays
  return { restDays, avgRecovery, breakCount }
})

// ---- 休憩建议 ----
interface RestTip {
  icon: string
  title: string
  description: string
}

const restTips: RestTip[] = [
  {
    icon: '⏰',
    title: '番茄工作法',
    description: '每 25 分钟专注后，安排 5 分钟小憩，让大脑保持高效运转。',
  },
  {
    icon: '🌿',
    title: '自然接触',
    description: '每天至少 15 分钟户外时间，接触自然光与绿色植物。',
  },
  {
    icon: '💧',
    title: '补水提醒',
    description: '工作间隙别忘了喝水，脱水会导致疲劳感加重。',
  },
  {
    icon: '🧘',
    title: '呼吸调节',
    description: '4-7-8 呼吸法：吸气 4 秒，屏息 7 秒，呼气 8 秒，快速平复情绪。',
  },
  {
    icon: '📵',
    title: '数字排毒',
    description: '每工作 2 小时，远离屏幕 10 分钟，给眼睛和大脑休息。',
  },
  {
    icon: '🌙',
    title: '睡眠规律',
    description: '保持固定的作息时间，高质量的睡眠是最好的恢复。',
  },
]
</script>

<style scoped>
/* =============================================================
   息壤视图 — 青绿自然主题 (#7ab87a)
   ============================================================= */

/* P0-3：系统通知门控引导条（默认关时可见，零强制只引导） */
.notification-gate-hint {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin: 0 0 14px;
  padding: 10px 14px;
  border: 1px solid rgba(122, 184, 122, 0.32);
  border-radius: var(--hf-radius-md, 10px);
  background: rgba(122, 184, 122, 0.08);
  font-size: 13px;
  line-height: 1.6;
}
.ngh-icon { font-size: 18px; flex: none; }
.ngh-text { flex: 1 1 240px; color: var(--text-secondary, #6a7a6a); }
.ngh-link {
  flex: none;
  border: 0;
  background: none;
  color: var(--accent, #5a9a5a);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.ngh-link:focus-visible { outline: 2px solid var(--accent, #5a9a5a); outline-offset: 2px; }

/* ---- 根容器 ---- */
.rest {
  position: relative;
  max-width: 860px;
  margin: 0 auto;
  min-height: 100%;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-3xl);
  --accent: v-bind(seasonAccentColor);
  --accent-rgb: v-bind(seasonAccentRgb);
  --text-primary: #d8e8d8;
  --text-secondary: rgba(216, 232, 216, 0.55);
  --text-muted: rgba(216, 232, 216, 0.3);
  --card-bg: rgba(30, 42, 30, 0.4);
  --card-border: rgba(122, 184, 122, 0.08);
  --card-hover-bg: rgba(40, 55, 40, 0.5);
  --card-hover-border: rgba(122, 184, 122, 0.2);
  --transition: 0.25s var(--hf-ease-base);
  background: v-bind(seasonBackground);
  /* Root 自带的 --text-primary 是浅绿墨(#d8e8d8)：本路由背景恒为深渐变，文字应恒浅。
     显式设 color 让子元素继承本 root 令牌，而非 App.vue 浅底 body 的近墨覆写
     （否则 rpc-icon 等无 color 元素近墨压深卡 1.29）。深底同值，双主题一致。 */
  color: var(--text-primary);
}

:deep(.room-layout) {
  position: relative;
  z-index: var(--hf-z-raised);
}
/* W2 对比度：rest 用四季深渐变壳，深浅两主题底色都为深(rgb14,10,6)，
   rh-kicker 须浅色文字（全局浅底覆写会把它改成深墨 ⇒ 1.12:1 失败）。 */
.rest :deep(.rh-kicker) { color: rgba(var(--hf-ink-warm-232-224-216-rgb), 0.72); }

/* ---- 氛围背景层 ---- */
.rest-ambient {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
  overflow: hidden;
}

.rest-glow {
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
}

.rest-glow--top {
  top: -15%;
  left: 50%;
  transform: translateX(-50%);
  width: 600px;
  height: 400px;
  background: radial-gradient(ellipse, v-bind(seasonGlowColor) 0%, transparent 70%);
}

.rest-glow--bottom {
  bottom: -10%;
  right: -10%;
  width: 350px;
  height: 350px;
  background: radial-gradient(circle, v-bind(seasonGlowColor) 0%, transparent 65%);
}

.rest-leaves {
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 100%;
  max-width: 500px;
  height: 100%;
  color: var(--accent-text);
  opacity: 0.5;
}

.rest-leaves svg {
  width: 100%;
  height: 100%;
}

/* ---- 萤火虫光点 ---- */
.rest-firefly {
  position: absolute;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--accent);
  opacity: 0;
  animation: firefly-drift 10s var(--hf-ease-in-out) infinite;
}

.rest-firefly-1 { top: 12%; left: 20%; animation-delay: 0s; }
.rest-firefly-2 { top: 35%; right: 15%; animation-delay: 2.5s; }
.rest-firefly-3 { top: 55%; left: 25%; animation-delay: 5s; }
.rest-firefly-4 { top: 75%; right: 20%; animation-delay: 7.5s; }
.rest-firefly-5 { top: 90%; left: 50%; animation-delay: 3s; }

@keyframes firefly-drift {
  0%, 100% { opacity: 0; transform: translate(0, 0) scale(0.5); }
  25% { opacity: 0.08; transform: translate(10px, -15px) scale(1.2); }
  50% { opacity: 0.15; transform: translate(-5px, -30px) scale(1.5); }
  75% { opacity: 0.06; transform: translate(15px, -10px) scale(0.8); }
}

/* ---- 通用氛围光晕 ---- */
.rest-atmos {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: var(--hf-z-base);
  overflow: hidden;
}

.atmos-warm-glow {
  position: absolute;
  top: -10%;
  left: 10%;
  width: 80%;
  height: 50%;
  background: radial-gradient(
    ellipse at 30% 40%,
    v-bind(seasonGlowColor) 0%,
    transparent 60%
  );
  animation: rest-breathe 7s var(--hf-ease-in-out) infinite;
}

@keyframes rest-breathe {
  0%, 100% { opacity: 0.5; }
  50% { opacity: 1; }
}

/* ---- 铭文装饰 ---- */
.orn-line {
  display: block;
  width: 60px;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(122, 184, 122, 0.25),
    transparent
  );
}

.orn-diamond {
  font-size: var(--hf-f-micro);
  color: var(--accent-text);
  opacity: 0.8;
}
/* W2 A4 尾部：.orn-diamond 深靛 --accent-text 压极深卡 rgb(60,57,52) 仅 1.25（glyph）。
   深卡两主题都深 ⇒ 浅底文字改暖亮 glyph；深底 base 不动（值守恒）。 */
[data-bg="light"] .orn-diamond { color: rgba(255, 246, 224, 0.92); }

/* ---- 面包屑 ---- */
.rest-breadcrumb {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
  font-size: var(--hf-f-xs);
}

.bc-link {
  color: var(--text-secondary);
  text-decoration: none;
  transition: color var(--hf-motion-lg) var(--hf-ease-base);
  letter-spacing: 0.5px;
}

.bc-link:hover {
  color: var(--accent-text);
}

.bc-sep {
  color: var(--text-secondary);
  opacity: 0.8;
  font-size: var(--hf-f-micro);
}

.bc-current {
  color: var(--text-secondary);
  letter-spacing: 0.5px;
}

/* ---- 标题 ---- */



/* ---- 标签导航 ---- */
.rest-tabs {
  display: flex;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-md);
  z-index: var(--hf-z-raised);
  position: relative;
}

.rest-tab-btn {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-lg);
  background: transparent;
  border: none;
  border-radius: var(--hf-r-sm);
  color: var(--text-secondary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  letter-spacing: 1px;
}

.rest-tab-btn:hover {
  color: var(--text-secondary);
  background: rgba(var(--success-rgb), .05);
}

.rest-tab-btn--active {
  background: rgba(var(--success-rgb), .1);
  color: var(--accent-text);
  font-weight: var(--hf-fw-regular);
}

/* ---- 搜索栏 ---- */
.rest-search {
  position: relative;
  display: flex;
  align-items: center;
  z-index: var(--hf-z-raised);
}

.rest-search-icon {
  position: absolute;
  left: 14px;
  font-size: var(--hf-icon-micro);
  opacity: 0.4;
  pointer-events: none;
}

.rest-search-input {
  width: 100%;
  padding: var(--hf-s-md) var(--hf-s-4xl) var(--hf-s-md) var(--hf-s-4xl);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-sm);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  letter-spacing: 0.5px;
  outline: none;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.rest-search-input::placeholder {
  color: var(--text-secondary);
  opacity: 0.6;
}

.rest-search-input:focus {
  border-color: rgba(122, 184, 122, 0.25);
  background: rgba(40, 55, 40, 0.5);
}

.rest-search-clear {
  position: absolute;
  right: 10px;
  background: none;
  border: none;
  color: var(--text-secondary);
  font-size: var(--hf-f-base);
  cursor: pointer;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  opacity: 0.6;
  transition: opacity var(--hf-motion-lg) var(--hf-ease-base);
}

.rest-search-clear:hover {
  opacity: 1;
}

/* ---- 概览统计 ---- */
.rest-overview {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-md);
}

.rest-overview-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xl) var(--hf-s-md);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-sm);
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.rest-overview-stat:hover {
  background: var(--card-hover-bg);
  border-color: var(--card-hover-border);
}

.ros-value {
  font-size: var(--hf-f-4xl);
  font-weight: var(--hf-fw-light);
  color: var(--text-primary);
  letter-spacing: 1px;
  line-height: 1;
}

.ros-unit {
  font-size: var(--hf-f-base);
  opacity: 0.5;
  margin-left: var(--hf-s-xxs);
}

.ros-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  letter-spacing: 1px;
}

/* ---- 区域标题 ---- */
.section-label {
  margin: 0 0 var(--hf-s-lg);
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-regular);
  color: var(--text-secondary);
  letter-spacing: 2px;
}

/* ---- 休憩记录表单 ---- */
.rest-form-toggle {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  width: 100%;
  padding: var(--hf-s-md) var(--hf-s-lg);
  background: var(--card-bg);
  border: 1px dashed var(--card-border);
  border-radius: var(--hf-r-sm);
  color: var(--text-secondary);
  font-size: var(--hf-f-sm);
  letter-spacing: 1px;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  z-index: var(--hf-z-raised);
  position: relative;
}

.rest-form-toggle:hover {
  background: var(--card-hover-bg);
  border-color: var(--card-hover-border);
  color: var(--text-primary);
}

.rest-form-toggle--active {
  border-style: solid;
  border-color: rgba(122, 184, 122, 0.2);
  background: rgba(40, 55, 40, 0.5);
}

.rft-icon {
  font-size: var(--hf-icon-sm);
  font-weight: var(--hf-fw-light);
  width: 20px;
  text-align: center;
}

.rft-text {
  font-size: var(--hf-f-xs);
}

.rest-form {
  margin-top: var(--hf-s-sm);
  padding: var(--hf-s-xl);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-sm);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  z-index: var(--hf-z-raised);
  position: relative;
  animation: rest-card-in var(--hf-motion-xl) var(--hf-ease-base) both;
}

.rest-form-row {
  display: flex;
  gap: var(--hf-s-md);
}

.rest-form-field {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.rest-form-field--half {
  flex: 1;
  min-width: 0;
}

.rff-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  letter-spacing: 0.5px;
}

.rff-input {
  padding: var(--hf-s-sm) var(--hf-s-md);
  background: var(--hf-overlay-black-7);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-xs);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  outline: none;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.rff-input:focus {
  border-color: rgba(122, 184, 122, 0.25);
}

.rff-input::placeholder {
  color: var(--text-secondary);
  opacity: 0.5;
}

.rff-select {
  padding: var(--hf-s-sm) var(--hf-s-md);
  background: var(--hf-overlay-black-7);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-xs);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  outline: none;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  cursor: pointer;
  appearance: none;
  -webkit-appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0,0 L5,6 L10,0' fill='none' stroke='%23d8e8d8' stroke-width='1' opacity='0.4'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 12px center;
  padding-right: var(--hf-s-3xl);
}

.rff-select:focus {
  border-color: rgba(122, 184, 122, 0.25);
}

.rff-select option {
  background: #0d0b09;
  color: var(--text-primary);
}

.rff-mood-row {
  display: flex;
  gap: var(--hf-s-xs);
}

.rff-mood-btn {
  flex: 1;
  padding: var(--hf-s-sm) 0;
  background: var(--hf-overlay-black-7);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-xs);
  color: var(--text-secondary);
  font-size: var(--hf-f-sm);
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  text-align: center;
}

.rff-mood-btn:hover {
  border-color: rgba(var(--success-rgb), .2);
  color: var(--text-secondary);
}

.rff-mood-btn--active {
  background: rgba(var(--success-rgb), .15);
  border-color: rgba(var(--success-rgb), .3);
  color: var(--accent-text);
}

.rest-form-actions {
  display: flex;
  gap: var(--hf-s-sm);
  justify-content: flex-end;
}

.rfa-btn {
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-xs);
  letter-spacing: 0.5px;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  border: 1px solid transparent;
}

.rfa-btn--primary {
  background: rgba(var(--success-rgb), .15);
  border-color: rgba(var(--success-rgb), .25);
  color: var(--accent-text);
}

.rfa-btn--primary:hover:not(:disabled) {
  background: rgba(var(--success-rgb), .25);
  border-color: rgba(var(--success-rgb), .4);
}

.rfa-btn--primary:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.rfa-btn--cancel {
  background: transparent;
  border-color: var(--card-border);
  color: var(--text-secondary);
}

.rfa-btn--cancel:hover {
  border-color: var(--text-secondary);
  color: var(--text-secondary);
}

/* ---- 休憩方式网格 ---- */
.rest-practices-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}

.rest-practice-card {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-lg);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-md);
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  cursor: pointer;
}

.rest-practice-card:hover {
  background: var(--card-hover-bg);
  border-color: var(--card-hover-border);
  transform: translateY(-2px);
}

.rest-practice-card:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
  border-color: var(--card-hover-border);
}

.rpc-header {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.rpc-icon {
  font-size: var(--hf-icon-md);
  opacity: 0.8;
}

.rpc-name {
  font-size: var(--hf-f-sm);
  color: var(--text-primary);
  letter-spacing: 1px;
}

.rpc-desc {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  line-height: 1.4;
}

.rpc-recovery {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.rpc-recovery-track {
  flex: 1;
  height: 4px;
  background: rgba(122, 184, 122, 0.1);
  border-radius: var(--hf-r-hair);
  overflow: hidden;
}

.rpc-recovery-fill {
  height: 100%;
  background: linear-gradient(90deg, rgba(122, 184, 122, 0.4), var(--accent));
  border-radius: var(--hf-r-hair);
  transition: width var(--hf-motion-3xl) var(--hf-ease-base);
}

.rpc-recovery-label {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  white-space: nowrap;
}

.rpc-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.rpc-tag {
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  background: rgba(122, 184, 122, 0.06);
  border: 1px solid rgba(122, 184, 122, 0.1);
  border-radius: var(--hf-r-hair);
  letter-spacing: 0.5px;
}

/* ---- 近期休憩 ---- */
.rest-recent {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.rest-recent-card {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-lg);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-sm);
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  animation: rest-card-in var(--hf-motion-2xl) var(--hf-ease-base) both;
  animation-delay: var(--break-delay);
}

@keyframes rest-card-in {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

.rest-recent-card:hover {
  background: var(--card-hover-bg);
  border-color: var(--card-hover-border);
}

.rrc-icon {
  font-size: var(--hf-icon-md);
  opacity: 0.7;
  flex-shrink: 0;
}

.rrc-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.rrc-title {
  font-size: var(--hf-f-sm);
  color: var(--text-primary);
  letter-spacing: 0.5px;
}

.rrc-meta {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

.rrc-note {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  opacity: 0.82;
  overflow-wrap: anywhere;
}

.rrc-mood {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  flex-shrink: 0;
}

.rrc-withdraw {
  flex-shrink: 0;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  cursor: pointer;
}

.rrc-withdraw:hover {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.5);
}

/* 已迁共享 EmptyState */

/* ---- 休憩建议 ---- */
.rest-tips {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
}

.rest-tip-card {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-lg);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-sm);
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  animation: rest-card-in var(--hf-motion-2xl) var(--hf-ease-base) both;
  animation-delay: var(--tip-delay);
}

.rest-tip-card:hover {
  background: var(--card-hover-bg);
  border-color: var(--card-hover-border);
  transform: translateY(-2px);
}

.rtc-icon {
  font-size: var(--hf-icon-lg);
  opacity: 0.7;
}

.rtc-title {
  font-size: var(--hf-f-xs);
  color: var(--text-primary);
  letter-spacing: 1px;
}

.rtc-desc {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  line-height: 1.5;
}

/* ---- 实践编辑弹窗 ---- */
.rest-modal-overlay {
  position: fixed;
  inset: 0;
  background: var(--hf-overlay-black-13);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: var(--hf-z-dialog);
  animation: modal-fade-in var(--hf-motion-md) var(--hf-ease-base);
}

@keyframes modal-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.rest-modal {
  width: 90%;
  max-width: 420px;
  background: linear-gradient(170deg, #0d0b09 0%, #0c100c 50%, #0d0b09 100%);
  border: 1px solid rgba(122, 184, 122, 0.15);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-2xl) var(--hf-s-2xl);
  max-height: 86vh;
  overflow-y: auto;
  animation: modal-scale-in var(--hf-motion-lg) var(--hf-ease-base);
}

@keyframes modal-scale-in {
  from { opacity: 0; transform: scale(0.95); }
  to { opacity: 1; transform: scale(1); }
}

.rest-modal-title {
  margin: 0 0 var(--hf-s-xl);
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-regular);
  color: var(--text-primary);
  letter-spacing: 2px;
  text-align: center;
}

.rest-modal-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
}

.rest-modal-field {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.rmf-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  letter-spacing: 0.5px;
}

.rmf-input {
  padding: var(--hf-s-sm) var(--hf-s-md);
  background: var(--hf-overlay-black-9);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-xs);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  outline: none;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.rmf-input:focus {
  border-color: rgba(122, 184, 122, 0.25);
}

.rmf-input::placeholder {
  color: var(--text-secondary);
  opacity: 0.5;
}

.rmf-range-track {
  height: 4px;
  background: rgba(122, 184, 122, 0.1);
  border-radius: var(--hf-r-hair);
  overflow: hidden;
  margin-top: var(--hf-s-xxs);
}

.rmf-range-fill {
  height: 100%;
  background: linear-gradient(90deg, rgba(122, 184, 122, 0.4), var(--accent));
  border-radius: var(--hf-r-hair);
  transition: width var(--hf-motion-xl) var(--hf-ease-base);
}

.rest-modal-actions {
  display: flex;
  gap: var(--hf-s-sm);
  justify-content: flex-end;
  margin-top: var(--hf-s-2xl);
}

.rma-btn {
  padding: var(--hf-s-sm) var(--hf-s-2xl);
  border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-xs);
  letter-spacing: 0.5px;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  border: 1px solid transparent;
}

.rma-btn--primary {
  background: rgba(var(--success-rgb), .15);
  border-color: rgba(var(--success-rgb), .25);
  color: var(--accent-text);
}

.rma-btn--primary:hover {
  background: rgba(var(--success-rgb), .25);
  border-color: rgba(var(--success-rgb), .4);
}

.rma-btn--cancel {
  background: transparent;
  border-color: var(--card-border);
  color: var(--text-secondary);
}

.rma-btn--cancel:hover {
  border-color: var(--text-secondary);
  color: var(--text-secondary);
}

/* ---- 底部导航 ---- */
.rest-footer-nav {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  justify-content: center;
}

.rest-nav-link {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-sm);
  text-decoration: none;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.rest-nav-link:hover {
  background: var(--card-hover-bg);
  border-color: var(--card-hover-border);
  transform: translateY(-1px);
}

.rnl-icon {
  font-size: var(--hf-icon-sm);
  opacity: 0.7;
}

.rnl-text {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  letter-spacing: 0.5px;
}

/* ---- 底部铭文 ---- */
.rest-colophon {
  text-align: center;
  margin-top: var(--hf-s-md);
  position: relative;
  z-index: var(--hf-z-raised);
}

.colophon-ornament {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}

.colophon-text {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  letter-spacing: 3px;
  opacity: 1;
}

/* =============================================================
   响应式
   ============================================================= */
@media (max-width: 860px) {
  .rest-practices-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .rest-tips {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 639px) {
  .rest-practices-grid {
    grid-template-columns: 1fr;
  }
  /* rff-mood-btn 加了 hf-touch-target (min-width: 44px) 后，5 个按钮 + gap 换行 */
  .rff-mood-row {
    flex-wrap: wrap;
  }
  /* reminder-toggle + reminder-del 各 44px，移动端换行 */
  .reminder-item {
    flex-wrap: wrap;
  }
  .reminder-title {
    flex-basis: 100%;
    order: 3;
  }
  /* reminder-add 三元素（两个 input + 按钮）移动端堆叠 */
  .reminder-add {
    flex-wrap: wrap;
  }
  .hf-input-title {
    flex-basis: 100%;
  }
  .rest-tips {
    grid-template-columns: 1fr;
  }
  .rest-overview {
    grid-template-columns: repeat(3, 1fr);
    gap: var(--hf-s-sm);
  }
  .ros-value {
    font-size: var(--hf-f-2xl);
  }
  .rest-form-row {
    flex-direction: column;
  }
}

@media (max-width: 480px) {
  .rest-overview {
    grid-template-columns: 1fr;
    gap: var(--hf-s-xs);
  }
  .rest-overview-stat {
    padding: var(--hf-s-md);
    flex-direction: row;
    justify-content: space-between;
  }
}

/* =============================================================
   漫步功能
   ============================================================= */
.rest-stroll-area {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-md);
}

.rest-stroll-btn {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md) var(--hf-s-3xl);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--success-rgb), .1);
  border: 1px solid rgba(var(--success-rgb), .15);
  color: var(--text-secondary);
  font-size: var(--hf-f-base);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
  letter-spacing: 1px;
}

.rest-stroll-btn:hover:not(:disabled) {
  background: rgba(var(--success-rgb), .2);
  border-color: rgba(var(--success-rgb), .3);
  color: var(--text-primary);
  transform: translateY(-2px);
}

.rest-stroll-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.rest-stroll-icon {
  font-size: var(--hf-icon-md);
  line-height: 1;
}

.rest-stroll-result {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md) var(--hf-s-xl);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  animation: stroll-fade-in var(--hf-motion-xl) var(--hf-ease-base);
}

@keyframes stroll-fade-in {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

.rest-stroll-result-icon {
  font-size: var(--hf-icon-lg);
  line-height: 1;
}

.rest-stroll-result-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
}

.rest-stroll-result-desc {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

/* ---- 植被标识 ---- */
.rpc-vegetation {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(122, 184, 122, 0.06);
  border: 1px solid rgba(122, 184, 122, 0.08);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  align-self: flex-start;
}

.rpc-veg-icon {
  font-size: var(--hf-icon-micro);
  line-height: 1;
}

.rpc-veg-name {
  letter-spacing: 0.3px;
}

/* ---- 季节标识 ---- */
.rest-season-indicator {
  display: flex;
  justify-content: center;
  margin-top: var(--hf-s-sm);
}

.rest-season-badge {
  padding: var(--hf-s-xxs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-micro);
  color: var(--w2-rest-season-badge-fg, var(--accent-text));
  background: rgba(var(--accent-rgb), 0.08);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  letter-spacing: 1px;
  transition: all calc(var(--hf-motion-2xl) + var(--hf-motion-xs)) var(--hf-ease-base);
}

/* ---- H12 定时桌面提醒 ---- */
.reminder-list {
  display: flex; flex-direction: column; gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}
.reminder-item {
  display: flex; align-items: center; gap: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-4);
  transition: all var(--hf-motion-md);
}
.reminder-item.disabled { opacity: 0.4; text-decoration: line-through; }
.reminder-time {
  font-size: var(--hf-f-base); font-weight: var(--hf-fw-semibold); font-variant-numeric: tabular-nums;
  color: var(--accent-text, var(--accent));
  min-width: 42px;
}
.reminder-title { flex: 1; font-size: var(--hf-f-sm); color: var(--text-high, var(--text-primary)); }
.reminder-toggle, .reminder-del {
  background: transparent; border: none; cursor: pointer;
  font-size: var(--hf-f-md); padding: var(--hf-s-xxs) var(--hf-s-xs); border-radius: var(--hf-r-xs);
  transition: background var(--hf-motion-sm);
}
.reminder-toggle:hover, .reminder-del:hover { background: var(--hf-overlay-white-6); }
.reminder-del:hover { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.reminder-empty {
  font-size: var(--hf-f-xs); color: var(--w2-reminder-empty-fg, rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6));
  padding: var(--hf-s-md); text-align: center; font-style: italic;
}
.reminder-add {
  display: flex; gap: var(--hf-s-sm); align-items: center;
}
.hf-input-title {
  flex: 1; padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
  color: var(--text-high, var(--text-primary)); font-size: var(--hf-f-sm);
  font-family: inherit; outline: none;
}
.hf-input-title:focus { border-color: rgba(var(--accent-rgb), 0.85); }
.hf-input-min {
  width: 72px; padding: var(--hf-s-sm) var(--hf-s-sm); border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
  color: var(--text-high, var(--text-primary)); font-size: var(--hf-f-sm);
  font-family: inherit; outline: none; text-align: center;
}
.hf-btn-add {
  padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb, 212,165,116), 0.15);
  border: 1px solid rgba(var(--accent-rgb, 212,165,116), 0.3);
  color: var(--w2-hf-btn-add-fg, var(--accent-text, var(--accent))); font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold);
  font-family: inherit; cursor: pointer; transition: all var(--hf-motion-sm);
}
.hf-btn-add:hover {
  background: rgba(var(--accent-rgb, 212,165,116), 0.25);
  border-color: rgba(var(--accent-rgb, 212,165,116), 0.5);
}


/* W2 第十批-D：浅底提亮/加深（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5 且底色 lum<0.6（深底深字/中灰底深字），
   改用组件级令牌 + 浅底后代选择器调整文字；fallback 取原值 ⇒ 深底渲染不变；
   覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .rest-season-badge { --w2-rest-season-badge-fg: rgb(134, 127, 183); }
[data-bg="light"] .reminder-empty { --w2-reminder-empty-fg: rgb(134, 127, 120); }
[data-bg="light"] .hf-btn-add { --w2-hf-btn-add-fg: rgb(141, 135, 188); }

/* 休憩记录导出：此前只有 .btn-primary 类名没有样式，会退化成原生灰按钮 */
.rest-export-bar { display: flex; justify-content: flex-end; margin-top: var(--hf-s-md); }
.rest-export-bar .btn-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm, 8px);
  min-height: var(--hf-ctrl-btn, 40px);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.32);
  border-radius: var(--hf-r-md, 10px);
  background: var(--accent);
  color: #1a1208;
  font: inherit;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold, 600);
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(var(--accent-rgb), 0.15);
  transition: filter var(--hf-motion-md), transform var(--hf-motion-md);
}
.rest-export-bar .btn-primary:hover { filter: brightness(1.08); transform: translateY(-1px); }
.rest-export-bar .btn-primary:active { transform: translateY(1px) scale(0.98); }
</style>