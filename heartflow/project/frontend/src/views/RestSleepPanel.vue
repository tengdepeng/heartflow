<template>
  <div class="sleep-panel">
    <!-- ===== 睡眠质量仪表盘 ===== -->
    <section data-enter class="rest-section">
      <h3 class="section-label">睡眠仪表盘</h3>
      <div class="sleep-dashboard" v-if="report.totalDays > 0">
        <div class="sleep-stat-card">
          <span class="ssc-value">{{ Math.floor(report.avgDuration / 60) }}<span class="ssc-unit">h</span> {{ report.avgDuration % 60 }}<span class="ssc-unit">m</span></span>
          <span class="ssc-label">平均时长</span>
        </div>
        <div class="sleep-stat-card">
          <span class="ssc-value">{{ report.avgQuality }}<span class="ssc-unit">/5</span></span>
          <span class="ssc-label">睡眠质量</span>
        </div>
        <div class="sleep-stat-card">
          <span class="ssc-value">{{ report.sleepEfficiency }}<span class="ssc-unit">%</span></span>
          <span class="ssc-label">睡眠效率</span>
        </div>
        <div class="sleep-stat-card">
          <span class="ssc-value">{{ report.consistencyScore }}<span class="ssc-unit">分</span></span>
          <span class="ssc-label">规律性</span>
        </div>
        <div class="sleep-stat-card">
          <span class="ssc-value">{{ chronotypeLabel }}</span>
          <span class="ssc-label">睡眠类型</span>
        </div>
        <div class="sleep-stat-card" v-if="report.sleepDebt > 0">
          <span class="ssc-value ssc-value--warn">{{ Math.floor(report.sleepDebt / 60) }}<span class="ssc-unit">h</span></span>
          <span class="ssc-label">睡眠债务</span>
        </div>
      </div>
      <EmptyState v-else icon="🌙" title="开始记录你的睡眠，至少需要 3 天数据才能生成分析" cta-label="记录今晚睡眠" @cta="showSleepForm = true" :glow="false" />
    </section>

    <!-- ===== 周趋势 ===== -->
    <section v-if="report.weekTrend.length > 0" data-enter class="rest-section">
      <h3 class="section-label">周趋势</h3>
      <div class="sleep-trend">
        <div
          v-for="day in report.weekTrend"
          :key="day.date"
          class="sleep-trend-bar"
        >
          <div class="stb-bar-wrap">
            <div
              class="stb-bar"
              :style="{ height: (day.duration / 600 * 100) + '%' }"
            ></div>
          </div>
          <span class="stb-label">{{ formatDateLabel(day.date) }}</span>
          <span class="stb-hours">{{ Math.floor(day.duration / 60) }}h</span>
        </div>
      </div>
    </section>

    <!-- ===== 睡眠建议 ===== -->
    <section v-if="report.suggestions.length > 0" data-enter class="rest-section">
      <h3 class="section-label">改善建议</h3>
      <div class="sleep-suggestions">
        <div
          v-for="(s, idx) in report.suggestions"
          :key="idx"
          class="sleep-suggestion-card"
        >
          <span class="ssg-icon">{{ idx === 0 && report.suggestions.length === 1 && s.includes('良好') ? '✨' : '💡' }}</span>
          <span class="ssg-text">{{ s }}</span>
        </div>
      </div>
    </section>

    <!-- ===== 睡眠记录表单 ===== -->
    <section data-enter class="rest-section">
      <button
        class="rest-form-toggle"
        @click="showSleepForm = !showSleepForm"
        :class="{ 'rest-form-toggle--active': showSleepForm }"
      >
        <span class="rft-icon">{{ showSleepForm ? '−' : '+' }}</span>
        <span class="rft-text">{{ showSleepForm ? '收起' : '记录睡眠' }}</span>
      </button>
      <div v-if="showSleepForm" class="rest-form">
        <div class="rest-form-row">
          <div class="rest-form-field rest-form-field--half">
            <label class="rff-label">入睡时间</label>
            <input v-model="newSleep.bedtime" type="time" class="rff-input" aria-label="入睡时间" />
          </div>
          <div class="rest-form-field rest-form-field--half">
            <label class="rff-label">起床时间</label>
            <input v-model="newSleep.wakeTime" type="time" class="rff-input" aria-label="起床时间" />
          </div>
        </div>
        <div class="rest-form-row">
          <div class="rest-form-field rest-form-field--half">
            <label class="rff-label">睡眠质量</label>
            <div class="rff-mood-row">
              <button
                v-for="m in 5"
                :key="m"
                class="rff-mood-btn"
                :class="{ 'rff-mood-btn--active': newSleep.quality === m }"
                @click="newSleep.quality = m"
              >{{ m }}</button>
            </div>
          </div>
          <div class="rest-form-field rest-form-field--half">
            <label class="rff-label">入睡耗时（分钟）</label>
            <input v-model.number="newSleep.sleepLatency" type="number" min="0" max="120" class="rff-input" aria-label="入睡耗时（分钟）" />
          </div>
        </div>
        <div class="rest-form-row">
          <div class="rest-form-field rest-form-field--half">
            <label class="rff-label">醒来感受</label>
            <select v-model="newSleep.wakeFeeling" class="rff-select" aria-label="醒来感受" >
              <option value="refreshed">精神饱满</option>
              <option value="ok">一般</option>
              <option value="groggy">昏沉</option>
              <option value="tired">疲惫</option>
            </select>
          </div>
          <div class="rest-form-field rest-form-field--half">
            <label class="rff-label">备注（可选）</label>
            <input v-model="newSleep.note" type="text" class="rff-input" placeholder="如：睡前喝了咖啡..." maxlength="60" aria-label="睡眠备注（可选）" />
          </div>
        </div>
        <div class="rest-form-actions">
          <button class="rfa-btn rfa-btn--primary" @click="addSleepRecord">保存</button>
          <button class="rfa-btn rfa-btn--cancel" @click="showSleepForm = false">取消</button>
        </div>
      </div>
    </section>

    <!-- ===== 近期睡眠记录 ===== -->
    <section data-enter class="rest-section">
      <h3 class="section-label">近期睡眠</h3>
      <div class="sleep-records">
        <div
          v-for="r in sleepQuality.recentRecords.value"
          :key="r.id"
          class="sleep-record-card"
        >
          <div class="src-left">
            <span class="src-date">{{ r.date.slice(5) }}</span>
            <span class="src-time">{{ formatTime(r.bedtime) }} → {{ formatTime(r.wakeTime) }}</span>
          </div>
          <div class="src-right">
            <span class="src-duration">{{ Math.floor(r.duration / 60) }}h{{ r.duration % 60 > 0 ? ' ' + r.duration % 60 + 'm' : '' }}</span>
            <span class="src-quality">{{ '★'.repeat(r.quality) }}{{ '☆'.repeat(5 - r.quality) }}</span>
            <button class="src-delete" @click="sleepQuality.deleteSleepRecord(r.id)" title="删除"><UiIcon name="close" /></button>
          </div>
        </div>
        <EmptyState v-if="sleepQuality.recentRecords.value.length === 0" icon="🌙" title="尚未记录睡眠数据" :glow="false" cta-label="" />
      </div>
    </section>

    <!-- ===== 智能闹钟 ===== -->
    <section data-enter class="rest-section">
      <h3 class="section-label">智能闹钟</h3>
      <div class="sleep-alarms">
        <div
          v-for="alarm in sleepQuality.alarmConfigs.value"
          :key="alarm.id"
          class="sleep-alarm-card"
          :class="{ 'sleep-alarm-card--disabled': !alarm.enabled }"
        >
          <div class="sac-header">
            <span class="sac-icon">{{ alarm.type === 'wake' ? '⏰' : alarm.type === 'nap' ? '😴' : '🔔' }}</span>
            <span class="sac-label">{{ alarm.label }}</span>
            <button
              class="sac-toggle"
              :class="{ 'sac-toggle--on': alarm.enabled }"
              @click="sleepQuality.toggleAlarm(alarm.id)"
            >
              {{ alarm.enabled ? 'ON' : 'OFF' }}
            </button>
          </div>
          <div class="sac-body">
            <span class="sac-time">{{ alarm.targetWakeTime }}</span>
            <span class="sac-meta">{{ alarm.gradualLight > 0 ? '渐亮 ' + alarm.gradualLight + 'min' : '' }} · {{ soundThemeLabel(alarm.soundTheme) }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- ===== 最佳起床时间 ===== -->
    <section data-enter class="rest-section">
      <h3 class="section-label">最佳作息计算器</h3>
      <div class="sleep-calculator">
        <div class="scalc-row">
          <div class="scalc-field">
            <label class="rff-label">计划入睡时间</label>
            <input v-model="calcBedtime" type="time" class="rff-input" @change="updateWakeTimes" aria-label="计划入睡时间" />
          </div>
          <div class="scalc-results" v-if="wakeTimes.length > 0">
            <span class="scalc-label">建议起床时间：</span>
            <div class="scalc-times">
              <span v-for="(wt, i) in wakeTimes" :key="i" class="scalc-time-tag">
                {{ wt.time }} <small>({{ wt.cycles }}周期 / {{ wt.totalSleep }})</small>
              </span>
            </div>
          </div>
        </div>
        <div class="scalc-row">
          <div class="scalc-field">
            <label class="rff-label">目标起床时间</label>
            <input v-model="calcWakeTime" type="time" class="rff-input" @change="updateBedtimes" aria-label="目标起床时间" />
          </div>
          <div class="scalc-results" v-if="bedtimes.length > 0">
            <span class="scalc-label">建议入睡时间：</span>
            <div class="scalc-times">
              <span v-for="(bt, i) in bedtimes" :key="i" class="scalc-time-tag">
                {{ bt.time }} <small>({{ bt.cycles }}周期 / {{ bt.totalSleep }})</small>
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ===== 睡眠卫生检查表 ===== -->
    <section data-enter class="rest-section">
      <h3 class="section-label">
        睡眠卫生
        <span class="shs-score">{{ sleepQuality.calculateHygieneScore() }}分</span>
      </h3>
      <div class="sleep-hygiene">
        <div
          v-for="item in sleepQuality.hygieneItems.value"
          :key="item.id"
          class="shy-item"
          :class="{ 'shy-item--checked': item.checked }"
          role="checkbox"
          tabindex="0"
          :aria-checked="item.checked"
          :aria-label="'切换睡眠卫生项 ' + item.label"
          @click="sleepQuality.toggleHygieneItem(item.id)"
          @keydown.enter.prevent="sleepQuality.toggleHygieneItem(item.id)"
          @keydown.space.prevent="sleepQuality.toggleHygieneItem(item.id)"
        >
          <span class="shy-check">{{ item.checked ? '✓' : '○' }}</span>
          <div class="shy-content">
            <span class="shy-label">{{ item.label }}</span>
            <span class="shy-desc">{{ item.description }}</span>
          </div>
          <span class="shy-impact" :class="'shy-impact--' + item.impact">
            {{ item.impact === 'high' ? '高' : item.impact === 'medium' ? '中' : '低' }}
          </span>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
import { ref, computed, onMounted } from 'vue'
import { useSleepQuality } from '../modules/rest/sleep-quality'
import { getLocalDateKey } from '../utils/time'
import type { SleepRecord } from '../modules/rest/sleep-quality'
import EmptyState from '../components/EmptyState.vue'

const sleepQuality = useSleepQuality()

onMounted(() => {
  sleepQuality.init()
})

// ---- 报告 ----
const report = computed(() => sleepQuality.analyzeSleepQuality(7))

const chronotypeLabel = computed(() => {
  const map: Record<string, string> = {
    early_bird: '早鸟型 🐦',
    night_owl: '夜猫型 🦉',
    balanced: '均衡型 ⚖️',
    irregular: '不规律',
  }
  return map[report.value.chronotype] || '未知'
})

// ---- 睡眠表单 ----
const showSleepForm = ref(false)
const newSleep = ref({
  bedtime: '23:00',
  wakeTime: '07:00',
  quality: 3,
  sleepLatency: 15,
  wakeFeeling: 'ok' as SleepRecord['wakeFeeling'],
  note: '',
})

function addSleepRecord() {
  // ⚠️ 「今天」按本地日历日（跨 UTC 日界时 UTC 会早一天）
  const today = getLocalDateKey()
  const bedtime = `${today}T${newSleep.value.bedtime}:00.000Z`
  const wakeTime = `${today}T${newSleep.value.wakeTime}:00.000Z`

  // 计算时长
  const bedMin = parseTimeToMinutes(newSleep.value.bedtime)
  let wakeMin = parseTimeToMinutes(newSleep.value.wakeTime)
  if (wakeMin <= bedMin) wakeMin += 24 * 60
  const duration = wakeMin - bedMin - newSleep.value.sleepLatency

  sleepQuality.addSleepRecord({
    date: today,
    bedtime,
    wakeTime,
    duration: Math.max(0, duration),
    quality: newSleep.value.quality,
    sleepLatency: newSleep.value.sleepLatency,
    interruptions: 0,
    wakeFeeling: newSleep.value.wakeFeeling,
    note: newSleep.value.note || undefined,
  })

  newSleep.value = { bedtime: '23:00', wakeTime: '07:00', quality: 3, sleepLatency: 15, wakeFeeling: 'ok', note: '' }
  showSleepForm.value = false
}

// ---- 工具函数 ----
function parseTimeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

function formatTime(iso: string): string {
  return iso.split('T')[1]?.slice(0, 5) || '—'
}

function formatDateLabel(date: string): string {
  const d = new Date(date)
  const days = ['日', '一', '二', '三', '四', '五', '六']
  return `${d.getMonth() + 1}/${d.getDate()} 周${days[d.getDay()]}`
}

function soundThemeLabel(theme: string): string {
  const map: Record<string, string> = { nature: '自然', gentle: '柔和', classic: '经典', energy: '活力' }
  return map[theme] || theme
}

// ---- 最佳作息计算器 ----
const calcBedtime = ref('23:00')
const calcWakeTime = ref('07:00')
const wakeTimes = ref<{ time: string; cycles: number; totalSleep: string }[]>([])
const bedtimes = ref<{ time: string; cycles: number; totalSleep: string }[]>([])

function updateWakeTimes() {
  wakeTimes.value = sleepQuality.calculateOptimalWakeTimes(calcBedtime.value)
}

function updateBedtimes() {
  bedtimes.value = sleepQuality.calculateOptimalBedtimes(calcWakeTime.value)
}

onMounted(() => {
  updateWakeTimes()
  updateBedtimes()
})
</script>

<style scoped>
/* 睡眠面板自身的章节节奏：与 Rest.vue .rest 的 section 间距一致 */
.sleep-panel {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-3xl);
}

/* ---- 睡眠记录表单（与 Rest.vue 共用令牌，子组件需自带一份） ---- */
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
  font-family: inherit;
  font-size: var(--hf-f-sm);
  letter-spacing: 1px;
  text-align: left;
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
.rft-text { font-size: var(--hf-f-xs); }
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
.rff-input,
.rff-select {
  padding: var(--hf-s-sm) var(--hf-s-md);
  background: var(--hf-overlay-black-7);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-xs);
  color: var(--text-primary);
  font-family: inherit;
  font-size: var(--hf-f-sm);
  outline: none;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}
.rff-input:focus,
.rff-select:focus { border-color: rgba(122, 184, 122, 0.25); }
.rff-input::placeholder {
  color: var(--text-secondary);
  opacity: 0.5;
}
.rff-select {
  cursor: pointer;
  appearance: none;
  -webkit-appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0,0 L5,6 L10,0' fill='none' stroke='%23d8e8d8' stroke-width='1' opacity='0.4'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 12px center;
  padding-right: var(--hf-s-3xl);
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
  font-family: inherit;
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
  font-family: inherit;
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
@keyframes rest-card-in {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

/* ---- 睡眠仪表盘 ---- */
.sleep-dashboard {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
}

.sleep-stat-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xl) var(--hf-s-md);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-sm);
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.sleep-stat-card:hover {
  background: var(--card-hover-bg);
  border-color: var(--card-hover-border);
}

.ssc-value {
  font-size: var(--hf-f-2xl);
  font-weight: var(--hf-fw-light);
  color: var(--text-primary);
  letter-spacing: 1px;
  line-height: 1;
}

.ssc-value--warn {
  color: #e8a040;
}

.ssc-unit {
  font-size: var(--hf-f-sm);
  opacity: 0.5;
}

.ssc-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  letter-spacing: 1px;
}


.sde-icon {
  font-size: var(--hf-f-6xl);
  opacity: 0.3;
}

.sde-text {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  line-height: 1.5;
}

.sde-btn {
  padding: var(--hf-s-sm) var(--hf-s-xl);
  background: rgba(var(--success-rgb), .1);
  border: 1px solid rgba(var(--success-rgb), .2);
  border-radius: var(--hf-r-xs);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
  font-family: inherit;
  letter-spacing: 0.5px;
}

.sde-btn:hover {
  background: rgba(var(--success-rgb), .2);
  border-color: rgba(var(--success-rgb), .35);
}

/* ---- 周趋势 ---- */
.sleep-trend {
  display: flex;
  align-items: flex-end;
  gap: var(--hf-s-sm);
  height: 120px;
  padding: 0 var(--hf-s-xs);
}

.sleep-trend-bar {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  height: 100%;
}

.stb-bar-wrap {
  flex: 1;
  width: 100%;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

.stb-bar {
  width: 60%;
  max-width: 32px;
  min-height: 4px;
  background: linear-gradient(180deg, var(--accent), rgba(122, 184, 122, 0.3));
  border-radius: var(--hf-r-xs) var(--hf-r-xs) 0 0;
  transition: height calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base);
}

.stb-label {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  white-space: nowrap;
}

.stb-hours {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
}

/* ---- 睡眠建议 ---- */
.sleep-suggestions {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.sleep-suggestion-card {
  display: flex;
  align-items: flex-start;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md) var(--hf-s-lg);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-sm);
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.sleep-suggestion-card:hover {
  background: var(--card-hover-bg);
  border-color: var(--card-hover-border);
}

.ssg-icon {
  font-size: var(--hf-icon-sm);
  flex-shrink: 0;
  margin-top: var(--hf-s-xxs);
}

.ssg-text {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  line-height: 1.5;
}

/* ---- 睡眠记录列表 ---- */
.sleep-records {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.sleep-record-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--hf-s-md) var(--hf-s-lg);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-sm);
  transition: all var(--hf-motion-md) var(--hf-ease-base);
  animation: rest-card-in var(--hf-motion-2xl) var(--hf-ease-base) both;
}

.sleep-record-card:hover {
  background: var(--card-hover-bg);
  border-color: var(--card-hover-border);
}

.src-left {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.src-date {
  font-size: var(--hf-f-sm);
  color: var(--text-primary);
  letter-spacing: 0.5px;
}

.src-time {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

.src-right {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.src-duration {
  font-size: var(--hf-f-sm);
  color: var(--text-secondary);
}

.src-quality {
  font-size: var(--hf-f-xs);
  color: #e8a040;
  letter-spacing: 1px;
}

.src-delete {
  background: none;
  border: none;
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  opacity: 0.4;
  transition: opacity var(--hf-motion-md) var(--hf-ease-base);
}

.src-delete:hover {
  opacity: 1;
  color: #e06060;
}

/* ---- 智能闹钟 ---- */
.sleep-alarms {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.sleep-alarm-card {
  padding: var(--hf-s-lg);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-sm);
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.sleep-alarm-card--disabled {
  opacity: 0.5;
}

.sleep-alarm-card:hover {
  background: var(--card-hover-bg);
  border-color: var(--card-hover-border);
}

.sac-header {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}

.sac-icon {
  font-size: var(--hf-icon-sm);
}

.sac-label {
  flex: 1;
  font-size: var(--hf-f-sm);
  color: var(--text-primary);
  letter-spacing: 0.5px;
}

.sac-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-micro);
  font-family: inherit;
  letter-spacing: 0.5px;
  cursor: pointer;
  background: var(--hf-overlay-black-7);
  border: 1px solid var(--card-border);
  color: var(--text-secondary);
  transition: all var(--hf-motion-md) var(--hf-ease-base);

  min-height: var(--hf-ctrl-mini);
}

.sac-toggle--on {
  background: rgba(122, 184, 122, 0.15);
  border-color: rgba(122, 184, 122, 0.3);
  color: var(--accent-text);
}

.sac-body {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
}

.sac-time {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-light);
  color: var(--text-primary);
  letter-spacing: 1px;
}

.sac-meta {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

/* ---- 最佳作息计算器 ---- */
.sleep-calculator {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
}

.scalc-row {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.scalc-field {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  max-width: 200px;
}

.scalc-results {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.scalc-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  letter-spacing: 0.5px;
}

.scalc-times {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.scalc-time-tag {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  background: rgba(122, 184, 122, 0.08);
  border: 1px solid rgba(122, 184, 122, 0.12);
  border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-xs);
  color: var(--text-primary);
  letter-spacing: 0.5px;
}

.scalc-time-tag small {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
}

/* ---- 睡眠卫生 ---- */
.shs-score {
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
  margin-left: var(--hf-s-sm);
  font-weight: var(--hf-fw-light);
}

.sleep-hygiene {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.shy-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: var(--hf-r-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md) var(--hf-ease-base);
}

.shy-item:hover {
  background: var(--card-hover-bg);
  border-color: var(--card-hover-border);
}

.shy-item:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
  border-color: var(--card-hover-border);
}

.shy-item--checked {
  background: rgba(122, 184, 122, 0.06);
  border-color: rgba(122, 184, 122, 0.15);
}

.shy-check {
  font-size: var(--hf-f-base);
  color: var(--text-secondary);
  flex-shrink: 0;
  width: 18px;
  text-align: center;
}

.shy-item--checked .shy-check {
  color: var(--accent-text);
}

.shy-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}

.shy-label {
  font-size: var(--hf-f-xs);
  color: var(--text-primary);
  letter-spacing: 0.5px;
}

.shy-item--checked .shy-label {
  text-decoration: line-through;
  opacity: 0.6;
}

.shy-desc {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  line-height: 1.3;
}

.shy-impact {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-hair);
  letter-spacing: 0.5px;
  flex-shrink: 0;
}

.shy-impact--high {
  background: rgba(224, 96, 96, 0.1);
  color: #e06060;
}

.shy-impact--medium {
  background: rgba(232, 160, 64, 0.1);
  color: #e8a040;
}

.shy-impact--low {
  background: rgba(122, 184, 122, 0.1);
  color: var(--accent-text);
}

/* ---- 响应式 ---- */
@media (max-width: 639px) {
  .sleep-dashboard {
    grid-template-columns: repeat(2, 1fr);
  }

  .sleep-trend {
    height: 80px;
  }

  .scalc-row {
    flex-direction: column;
  }

  .rff-mood-row {
    flex-wrap: wrap;
  }

  .rest-form-row {
    flex-direction: column;
  }
}
</style>