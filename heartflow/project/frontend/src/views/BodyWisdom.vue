<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance bw">
    <RoomLayout
      :headless="shellProps.embedded"
      title="藏象阁"
      kicker="身体是智慧的殿堂"
      data-enter
    >
      <template #meta>

    <div data-enter class="bw-overview">
      <div class="bw-overview-card">
        <span class="bw-overview-num">{{ meridianLogs.length }}</span>
        <span class="bw-overview-label">经络记录</span>
      </div>
      <div class="bw-overview-card">
        <span class="bw-overview-num">{{ wisdomLogs.length }}</span>
        <span class="bw-overview-label">心境记录</span>
      </div>
      <div class="bw-overview-card">
        <span class="bw-overview-num">{{ readingLogs.length }}</span>
        <span class="bw-overview-label">阅读记录</span>
      </div>
    </div>

      </template>

    <div data-enter class="bw-tabs">
      <button :class="['bw-tab',{active:tab==='body'}]" @click="tab='body'">身体层</button>
      <button :class="['bw-tab',{active:tab==='sense'}]" @click="tab='sense'">感知层</button>
      <button :class="['bw-tab',{active:tab==='sutra'}]" @click="tab='sutra'">护持层</button>
      <button :class="['bw-tab',{active:tab==='four-diagnosis'}]" @click="tab='four-diagnosis'">四诊合参</button>
    </div>

    <!-- ===== 身体层 ===== -->
    <div data-enter v-if="tab==='body'">
      <section>
        <h3>🕐 子午流注钟</h3>
        <div class="bw-meridian-clock">
          <div v-for="m in meridians" :key="m.hour" class="bw-mer-row" :class="{active:currentHour===m.hour}">
            <span class="bw-mer-time">{{String(m.hour).padStart(2,'0')}}:00</span>
            <span class="bw-mer-organ">{{m.organ}}</span>
            <span class="bw-mer-name">{{m.name}}</span>
            <div class="bw-mer-feelings">
              <button
                v-for="f in feelings"
                :key="f.value"
                class="bw-feeling-btn"
                :class="{selected:getMeridianFeeling(m.hour)===f.value}"
                @click="recordMeridianFeeling(m,f.value)"
                :title="f.label"
              >{{f.icon}}</button>
            </div>
          </div>
        </div>
      </section>
      <section v-if="meridianSummary.today>0">
        <h3>📊 今日记录</h3>
        <div class="bw-summary-card">
          <div class="bw-summary-item"><span class="bw-summary-label">已记录</span><span class="bw-summary-val">{{meridianSummary.today}} 条</span></div>
          <div class="bw-summary-item"><span class="bw-summary-label">好</span><span class="bw-summary-val good">{{meridianSummary.good}}</span></div>
          <div class="bw-summary-item"><span class="bw-summary-label">一般</span><span class="bw-summary-val ok">{{meridianSummary.ok}}</span></div>
          <div class="bw-summary-item"><span class="bw-summary-label">不适</span><span class="bw-summary-val bad">{{meridianSummary.bad}}</span></div>
        </div>
      </section>
      <section data-enter>
        <h3>🪷 被动意象</h3>
        <div class="bw-imagery-list">
          <div v-for="s in passiveImagery" :key="s.key" class="bw-imagery-chip">
            <div class="bw-imagery-head">
              <span class="bw-imagery-key">{{ s.key }}</span>
              <span class="bw-imagery-val">{{ s.intensity }}</span>
            </div>
            <p class="bw-imagery-summary">{{ s.summary }}</p>
            <div class="bw-imagery-bar"><span class="bw-imagery-fill" :style="{ width: s.intensity + '%' }"></span></div>
          </div>
        </div>
        <p class="bw-hint">被动聚合本地日志，仅作意象呈现，不作诊断或建议。</p>
      </section>
      <section v-if="bodyNotes.length">
        <h3>📝 身体层笔记</h3>
        <div v-for="(n,i) in bodyNotes.slice(0,5)" :key="i" class="bw-note-item">{{n}}</div>
      </section>
      <button class="bw-note-btn" @click="openNote('body')">✎ 记一笔</button>
      <!-- 体质问卷 · 中医体质画像（body-wisdom/constitution 引擎：问卷→分析→雷达/画像，INCR-208） -->
      <ConstitutionPanel />
      <!-- 体质趋势（constitution-trend 模块，原已实现但未挂载） -->
      <ConstitutionTrendPanel />
      <!-- 节气养生（solar-term 模块） -->
      <SolarTermPanel />
      <!-- 五运六气精确推算（five-movements 引擎，默认关；只呈现历法推算事实，非诊断/处方） -->
      <FiveMovementsPanel />
      <!-- 中医知识库 T5（内置 0 条，用户自备有来源条目导入；不编造药效/处方） -->
      <TcmKnowledgePanel />
      <!-- 今日历面 · 传统时序（B2 联动：与上方节气养生对照当日七曜/二十八宿） -->
      <DailyAlmanacChip margin="var(--hf-s-2xl) auto" />
      <!-- 药膳食谱（medicinal-diet 模块） -->
      <MedicinalDietPanel />
      <!-- 健康档案（health-analysis 引擎） -->
      <HealthArchivePanel :meridian-logs="meridianLogs" :wisdom-logs="wisdomLogs" />
      <!-- 经络自检（meridian-check 引擎，自包含，INCR-179） -->
      <MeridianCheckPanel :records="meridianRecords" />
      <!-- 经络可视化（meridian-visualization 引擎，INCR-180） -->
      <MeridianVisualizationPanel :records="meridianRecords" />
      <!-- 健康分析 · 藏象体检单（health-analysis 引擎，INCR-188） -->
      <HealthAnalysisPanel :meridians="meridianRecords" :moods="moodRecords" />
      <!-- 经络穴位典籍 · 子午流注/穴位检索/收藏/经典/歌诀（wisdom/tcm 引擎，INCR-217） -->
      <TcmPanel />
      <!-- 指标趋势档案 · 睡眠/运动趋势/关联/预警（body/metric-trends 引擎，INCR-219） -->
      <MetricTrendsPanel :logs="health.bodyLogs.value" />
      <!-- AI 拍照引导取景 · 三诊取景引导 + 本地画质评估（photo-guide 引擎，INCR-506） -->
      <GuidedCapturePanel />
    </div>

    <!-- ===== 感知层 ===== -->
    <div data-enter v-if="tab==='sense'">
      <section>
        <h3>🔮 问境角落</h3>
        <p class="bw-hint">不是问"我会怎么样"，而是"我现在在哪里"。</p>
        <div class="bw-divine-btns">
          <button @click="divine('tarot')" class="bw-divine-btn">🃏 抽三张塔罗</button>
          <button @click="divine('iching')" class="bw-divine-btn">☯ 六爻起卦</button>
        </div>
        <div v-if="divineResult" class="bw-answer-card"><p>{{ divineResult }}</p></div>
      </section>
      <section>
        <h3>💭 今日心境</h3>
        <div class="bw-mood-btns">
          <button
            v-for="m in moods"
            :key="m.value"
            class="bw-mood-btn"
            :class="{selected:moodSelected===m.value}"
            @click="selectMood(m.value)"
          >{{m.emoji}}<span class="bw-mood-label">{{m.label}}</span></button>
        </div>
        <textarea v-model="todayInsight" class="bw-text-input" placeholder="写下此刻的感悟…" rows="3" aria-label="写下此刻的感悟" ></textarea>
        <button class="bw-save-btn" @click="saveWisdomLog">记录今日</button>
      </section>
      <section v-if="wisdomLogs.length">
        <h3>📜 近期心境记录</h3>
        <div v-for="(log,i) in wisdomLogs.slice(0,10)" :key="i" class="bw-history-item">
          <div class="bw-history-header">
            <span class="bw-history-mood">{{moodEmoji(log.mood || '')}}</span>
            <span class="bw-history-time">{{formatTime(log.at)}}</span>
          </div>
          <p v-if="log.insight" class="bw-history-insight">{{log.insight}}</p>
        </div>
      </section>
      <section v-if="senseNotes.length">
        <h3>📝 感知层笔记</h3>
        <div v-for="(n,i) in senseNotes.slice(0,5)" :key="i" class="bw-note-item">{{n}}</div>
      </section>
      <button class="bw-note-btn" @click="openNote('sense')">✎ 记一笔</button>
    </div>

    <!-- ===== 护持层 ===== -->
    <div data-enter v-if="tab==='sutra'">
      <section>
        <h3>📿 藏经角落</h3>
        <p class="bw-hint">经文阅读 · 静坐引导 · 能量音乐</p>
        <div class="bw-sutra-list">
          <div v-for="s in sutras" :key="s" class="bw-sutra-card" :class="{'bw-reading':readingSutra===s}" role="button" tabindex="0" :aria-expanded="readingSutra===s" :aria-label="'展开或收起经文 ' + s" @click="toggleReading(s)" @keydown.enter.prevent="toggleReading(s)" @keydown.space.prevent="toggleReading(s)">
            <span>{{s}}</span>
            <span v-if="readingSutra===s" class="bw-sutra-timer">{{elapsedTime}}</span>
            <span v-else-if="sutraReadCount(s)>0" class="bw-sutra-read-count">已读 {{sutraReadCount(s)}} 次</span>
          </div>
        </div>
        <div v-if="activeSutra" class="bw-answer-card"><p class="bw-sutra-text">{{ sutraContent }}</p></div>
        <div v-if="activeSutra" class="bw-excerpt-area">
          <textarea v-model="excerptText" class="bw-text-input" placeholder="记录摘录或感悟…" rows="2" aria-label="记录摘录或感悟" ></textarea>
          <button class="bw-save-btn" @click="saveExcerpt">保存摘录</button>
        </div>
      </section>
      <section v-if="readingLogs.length">
        <h3>📖 阅读记录</h3>
        <div v-for="(log,i) in readingLogs.slice(0,10)" :key="i" class="bw-history-item">
          <div class="bw-history-header">
            <span class="bw-history-sutra">{{log.sutraName}}</span>
            <span class="bw-history-time">{{formatTime(log.at)}} · {{log.duration}}秒</span>
          </div>
          <p v-if="log.excerpt" class="bw-history-insight">{{log.excerpt}}</p>
        </div>
      </section>
      <section v-if="sutraNotes.length">
        <h3>📝 护持层笔记</h3>
        <div v-for="(n,i) in sutraNotes.slice(0,5)" :key="i" class="bw-note-item">{{n}}</div>
      </section>
      <button class="bw-note-btn" @click="openNote('sutra')">✎ 记一笔</button>
      <!-- 经书注解（body-wisdom/five-movements 模块，INCR-249 补挂载孤儿组件 SutraAnnotationPanel：
           零 props 自包含，引擎 useSutraAnnotations 视图层唯一，在护持层补齐注解/消化/冥想引导 -->
      <SutraAnnotationPanel />
    </div>

    <!-- ===== 四诊合参（统一入口：四诊记录 + 体质记录 + 十二时辰养生 + 历史回溯） ===== -->
    <div data-enter v-if="tab==='four-diagnosis'">
      <FourDiagnosisPanel />
    </div>

    <!-- ===== 笔记弹窗 ===== -->
    <div data-enter v-if="noteTarget" class="bw-note-overlay" @click.self="closeNote">
      <div class="bw-note-dialog">
        <h4 class="bw-note-dialog-title">{{noteTarget==='body'?'身体层':noteTarget==='sense'?'感知层':'护持层'}} · 笔记</h4>
        <textarea v-model="noteText" class="bw-text-input" placeholder="写下你的想法…" rows="4" aria-label="写下你的想法" ></textarea>
        <div class="bw-note-actions">
          <button class="bw-save-btn" @click="saveNote">保存</button>
          <button class="bw-cancel-btn" @click="closeNote">取消</button>
        </div>
      </div>
    </div>
  </RoomLayout>
  </div>
</template>

<script setup lang="ts">
const shellProps = defineProps<{ embedded?: boolean }>()
import RoomLayout from '../components/RoomLayout.vue'
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useHealth } from '../resonance/bridges/health'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { useCurrentHour } from '../composables/use-current-hour'
import { derivePassiveHealthImagery } from '../modules/body-wisdom/passive-health-imagery'
import ConstitutionTrendPanel from '../components/ConstitutionTrendPanel.vue'
import ConstitutionPanel from '../components/ConstitutionPanel.vue'
import SolarTermPanel from '../components/body-wisdom/SolarTermPanel.vue'
import FiveMovementsPanel from '../components/body-wisdom/FiveMovementsPanel.vue'
import TcmKnowledgePanel from '../components/body-wisdom/TcmKnowledgePanel.vue'
import MedicinalDietPanel from '../components/body-wisdom/MedicinalDietPanel.vue'
import HealthArchivePanel from '../components/HealthArchivePanel.vue'
import MeridianCheckPanel from '../components/MeridianCheckPanel.vue'
import MeridianVisualizationPanel from '../components/MeridianVisualizationPanel.vue'
import HealthAnalysisPanel from '../components/HealthAnalysisPanel.vue'
import TcmPanel from '../components/TcmPanel.vue'
import MetricTrendsPanel from '../components/MetricTrendsPanel.vue'
import SutraAnnotationPanel from '../components/SutraAnnotationPanel.vue'
import GuidedCapturePanel from '../components/GuidedCapturePanel.vue'
import DailyAlmanacChip from '../components/DailyAlmanacChip.vue'
import { MERIDIAN_HOURS, MERIDIAN_FULL_NAMES, getSutraContent } from '../modules/body-wisdom'
import type { MeridianRecord, MoodRecord } from '../modules/body-wisdom'
import { getLocalDateKey } from '../utils/time'
import FourDiagnosisPanel from '../components/FourDiagnosisPanel.vue'
import { consumeFourDiagnosisFocus } from '../composables/useFourDiagnosis'

const health = useHealth()
const { meridianLogs, wisdomLogs, readingLogs, bodyNotes, senseNotes, sutraNotes } = health

const { entranceRef, entranceClass } = useViewEntrance()

const tab = ref('body')
const currentHour = useCurrentHour()
const meridians = MERIDIAN_HOURS.map((m) => ({
  hour: m.hour,
  organ: m.organ,
  name: MERIDIAN_FULL_NAMES[m.meridian],
}))

// ========================
// 身体层 - 子午流注钟
// ========================
const feelings = [
  {value:'good',label:'好',icon:'✓'},
  {value:'ok',label:'一般',icon:'○'},
  {value:'bad',label:'不适',icon:'✗'},
]

function getMeridianFeeling(hour:number):string|undefined {
  return health.getMeridianFeeling(hour)
}

function recordMeridianFeeling(m:typeof meridians[0],feeling:string) {
  health.recordMeridianFeeling(m.hour, feeling, { organ: m.organ, name: m.name })
}

const meridianSummary = computed(()=>{
  const today = getLocalDateKey()
  const logs = meridianLogs.value.filter(l=>l.date===today)
  return {
    today:logs.length,
    good:logs.filter(l=>l.feeling==='good').length,
    ok:logs.filter(l=>l.feeling==='ok').length,
    bad:logs.filter(l=>l.feeling==='bad').length,
  }
})

// 经络自检数据源：子午流注记录（hf:meridian_logs）→ 模块 MeridianRecord 契约
const meridianRecords = computed<MeridianRecord[]>(() =>
  meridianLogs.value.map(l => {
    const mh = MERIDIAN_HOURS.find(m => m.hour === l.hour)
    const feeling = l.feeling === 'good' || l.feeling === 'ok' || l.feeling === 'bad' ? l.feeling : 'ok'
    return {
      id: `ml_${l.at}_${l.hour}`,
      meridian: mh?.meridian ?? 'liver',
      feeling,
      recordedAt: l.at ?? '',
      hour: l.hour,
    }
  }),
)

// 情绪记录数据源：问境日志（hf:wisdom_logs）→ 模块 MoodRecord 契约（白名单收窄）
const MOOD_WHITELIST = ['calm', 'anxious', 'sad', 'happy', 'angry', 'fearful'] as const
const moodRecords = computed<MoodRecord[]>(() =>
  wisdomLogs.value
    .filter(l => l.mood && (MOOD_WHITELIST as readonly string[]).includes(l.mood))
    .map(l => ({
      id: `ml_${l.at}`,
      mood: l.mood as MoodRecord['mood'],
      insight: l.insight ?? '',
      recordedAt: l.at ?? '',
    })),
)

// ========================
// 被动健康意象（#86 · 本地聚合，中性呈现，不评判）
// ========================
const passiveImagery = computed(() => derivePassiveHealthImagery({
  bodyLogs: health.bodyLogs.value,
  meridianLogs: health.meridianLogs.value,
}))

// ========================
// 感知层 - 问境角落
// ========================
const divineResult = ref('')
function divine(type:string){
  if(type==='tarot'){
    const cards=['愚者·新的开始','隐者·内省','星星·希望','月亮·潜意识','太阳·喜悦']
    divineResult.value=`${cards[Math.floor(Math.random()*cards.length)]} | ${cards[Math.floor(Math.random()*cards.length)]} | ${cards[Math.floor(Math.random()*cards.length)]}\n\n这只是映照。你从中看到了什么？`
  }else{
    divineResult.value=`乾卦·元亨利贞\n\n天行健，君子以自强不息。\n\n此刻的你，正在哪个"位"上？时机合不合适？`
  }
}

const moods = [
  {value:'calm',label:'平静',emoji:'😌'},
  {value:'curious',label:'好奇',emoji:'🤔'},
  {value:'tired',label:'疲惫',emoji:'😴'},
  {value:'anxious',label:'焦虑',emoji:'😰'},
  {value:'joyful',label:'愉悦',emoji:'😊'},
  {value:'sad',label:'忧伤',emoji:'😢'},
]

const moodEmojiMap:Record<string,string> = {
  calm:'😌',curious:'🤔',tired:'😴',anxious:'😰',joyful:'😊',sad:'😢',
}

const moodSelected = ref('')
const todayInsight = ref('')

function selectMood(value:string) {
  moodSelected.value = moodSelected.value===value?'':value
}

function moodEmoji(mood:string):string {
  return moodEmojiMap[mood]||'💭'
}

function saveWisdomLog() {
  if (!moodSelected.value&&!todayInsight.value.trim()) return
  health.addWisdomLog(todayInsight.value.trim() || moodSelected.value, {
    mood: moodSelected.value,
    insight: todayInsight.value.trim(),
  })
  moodSelected.value = ''
  todayInsight.value = ''
}

// ========================
// 护持层 - 藏经角落
// ========================
const sutras = ['心经','清静经','大学·首章','黄帝内经·上古天真论']
const activeSutra = ref('')
const sutraContent = computed(() => getSutraContent(activeSutra.value))

const readingSutra = ref('')
const readingStart = ref(0)
const elapsedTime = ref('00:00')
let timerInterval:ReturnType<typeof setInterval>|null = null

function toggleReading(s:string) {
  if (readingSutra.value===s) {
    stopReading()
  } else {
    if (readingSutra.value) stopReading()
    startReading(s)
  }
}

function startReading(s:string) {
  readingSutra.value = s
  readingStart.value = Date.now()
  activeSutra.value = s
  timerInterval = setInterval(()=>{
    const elapsed = Math.floor((Date.now()-readingStart.value)/1000)
    elapsedTime.value = `${String(Math.floor(elapsed/60)).padStart(2,'0')}:${String(elapsed%60).padStart(2,'0')}`
  },1000)
}

function stopReading() {
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null }
  const now = Date.now()
  const duration = Math.round((now-readingStart.value)/1000)
  health.addReadingLog(readingSutra.value, '', {
    sutraName: readingSutra.value,
    startTime: new Date(readingStart.value).toISOString(),
    endTime: new Date(now).toISOString(),
    duration,
    excerpt: '',
  })
  readingSutra.value = ''
  elapsedTime.value = '00:00'
}

const excerptText = ref('')

function saveExcerpt() {
  if (!excerptText.value.trim()||!readingLogs.value.length) return
  readingLogs.value[0].excerpt = excerptText.value.trim()
  health.persistReadingLogs()
  excerptText.value = ''
}

function sutraReadCount(s:string):number {
  return readingLogs.value.filter(l=>l.sutraName===s).length
}

// 身体温室「藏象阁·四诊」入口设置的一次性意图：进入即定位四诊合参 tab。
// 纯内存消费，不改 navigateToRoom 行为、不改隐藏房状态、不落盘。
onMounted(() => {
  if (consumeFourDiagnosisFocus()) tab.value = 'four-diagnosis'
})

onUnmounted(()=>{
  if (timerInterval) clearInterval(timerInterval)
})

// ========================
// 笔记功能（各层通用）
// ========================
const noteTarget = ref<'body'|'sense'|'sutra'|null>(null)
const noteText = ref('')

function openNote(target:'body'|'sense'|'sutra') {
  noteTarget.value = target
  noteText.value = ''
}

function closeNote() {
  noteTarget.value = null
  noteText.value = ''
}
useEscapeDismiss(() => noteTarget.value !== null, closeNote)

function saveNote() {
  if (!noteTarget.value||!noteText.value.trim()) return
  const noteContent = noteText.value.trim()+' · '+new Date().toLocaleString('zh-CN')
  if (noteTarget.value === 'body') health.addBodyNote(noteContent)
  else if (noteTarget.value === 'sense') health.addSenseNote(noteContent)
  else if (noteTarget.value === 'sutra') health.addSutraNote(noteContent)
  closeNote()
}

// ========================
// 工具函数
// ========================
function formatTime(iso:string):string {
  const d = new Date(iso)
  return `${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`
}
</script>

<style scoped>
.bw {
  --accent: var(--accent);
  --accent-dim: rgba(var(--accent-rgb), 0.15);
  --accent-border: rgba(var(--accent-rgb), 0.3);
  --accent-glow: rgba(var(--accent-rgb), 0.04);
  /* W2 第23批：本块原将 --text-primary 赋为 var(--bg-elevated)（「背景令牌当文字色」反模式），
     并把 --text-secondary/--text-muted 写死成 rgba(255,255,255,*)（白字不随主题翻转）。
     自定义属性沿 DOM 继承 ⇒ 这三行污染了本视图内所有后代面板（ConstitutionPanel / TcmPanel 等）：
     深底变暗字（cp-q-text 1.08）、浅底变白字（1.8），大量文字几近不可读。
     现已移除，使其回落到 deriveVars / LIGHT_FLIP 的主题化且已 WCAG 调校值。
     ⚠️ 勿再在此重定义 --text-* 语义文字令牌（它们是全站共享契约）。 */
  --card-bg: var(--card-bg);
  --card-border: rgba(var(--accent-rgb), 0.08);
  position: relative;
  max-width: var(--hf-content-width, 600px);
  margin: 0 auto;
  min-height: 100%;
  background: transparent;
  overflow: hidden;
}

/* Desktop content width customization: narrow screens keep original 600px, wide screens follow user setting */
@media (min-width: 1024px) {
  .bw { max-width: var(--hf-content-width-wide, 860px); }
}
  .bw :deep(.room-layout){position:relative;z-index: var(--hf-z-raised)}
.bw::before {
  content: '';
  position: absolute;
  top: -120px;
  left: 50%;
  transform: translateX(-50%);
  width: 400px;
  height: 400px;
  background: radial-gradient(ellipse, rgba(var(--accent-rgb), 0.06) 0%, transparent 70%);
  pointer-events: none;
}
.bw::after {
  content: '';
  position: absolute;
  bottom: -80px;
  right: -60px;
  width: 300px;
  height: 300px;
  background: radial-gradient(ellipse, rgba(var(--accent-rgb), 0.04) 0%, transparent 70%);
  pointer-events: none;
}

/* 头部装饰 */
.header-ornament {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-sm);
}
.orn-line {
  display: block;
  width: 48px;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(var(--accent-rgb), 0.4), transparent);
}
.orn-diamond {
  font-size: var(--hf-f-xs);
  color: var(--accent);
  opacity: 0.6;
}
.header-kicker {
  text-align: center;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-rgb), 0.85);
  letter-spacing: 3px;
  margin: 0 0 var(--hf-s-xs);
}
.bw-title {
  text-align: center;
  font-size: var(--hf-f-2xl);
  font-weight: var(--hf-fw-medium);
  letter-spacing: 4px;
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.9);
  margin: 0 0 var(--hf-s-2xl);
}

/* 概览卡片 */
.bw-overview {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-2xl);
}
.bw-overview-card {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-md) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
}
.bw-overview-num {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-medium);
  color: var(--accent);
  font-variant-numeric: tabular-nums;
}
.bw-overview-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.52);
}

/* 标签页 */
.bw-tabs {
  display: flex;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-2xl);
  justify-content: center;
}
.bw-tab {
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
  background: transparent;
  color: var(--text-dim);
  font-size: var(--hf-f-sm);
  cursor: pointer;
  font-family: inherit;
  transition: all var(--hf-motion-lg);
}
.bw-tab:hover {
  color: var(--hf-surface);
  border-color: rgba(var(--accent-rgb), 0.15);
}
.bw-tab.active {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.3);
  color: var(--accent);
}

section { margin-bottom: var(--hf-s-2xl); }

section h3 {
  font-size: var(--hf-f-base);
  opacity: 0.7;
  margin-bottom: var(--hf-s-sm);
  color: var(--text-primary);
}

/* 子午流注钟 */
.bw-meridian-clock { font-size: var(--hf-f-xs); }
.bw-mer-row {
  display: flex;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  align-items: center;
  transition: background var(--hf-motion-md);
}
.bw-mer-row.active {
  background: rgba(var(--accent-rgb), 0.08);
}
.bw-mer-time { width: 40px; flex-shrink: 0; color: var(--text-secondary); }
.bw-mer-organ { font-weight: var(--hf-fw-semibold); width: 40px; flex-shrink: 0; color: var(--text-primary); }
.bw-mer-name { flex-shrink: 0; color: var(--text-secondary); }
.bw-mer-feelings { display: flex; gap: var(--hf-s-xxs); margin-left: auto; }
.bw-feeling-btn {
  width: 22px; height: 22px; border-radius: 50%;
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02);
  color: var(--text-dim);
  font-size: var(--hf-f-micro); cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  transition: all var(--hf-motion-md); font-family: inherit; padding: 0; line-height: 1;

  min-height: var(--hf-ctrl-mini);
  min-width: 24px;
}
.bw-feeling-btn:hover { color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.5); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); }
.bw-feeling-btn.selected {
  background: rgba(var(--accent-rgb), 0.15);
  border-color: rgba(var(--accent-rgb), 0.3);
  color: var(--accent);
}

/* 今日汇总卡片 */
.bw-summary-card {
  display: flex;
  gap: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
}
.bw-summary-item { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs); }
.bw-summary-label { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.bw-summary-val { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.55); }
.bw-summary-val.good { color: #7ecf7e; }
.bw-summary-val.ok { color: #d4b872; }
.bw-summary-val.bad { color: #cf7e7e; }

/* 心境按钮 */
.bw-mood-btns { display: flex; flex-wrap: wrap; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-sm); }
.bw-mood-btn {
  display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02);
  color: var(--text-dim);
  font-size: var(--hf-f-xl); cursor: pointer;
  transition: all var(--hf-motion-md); font-family: inherit; min-width: 56px;
}
.bw-mood-btn:hover { background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); color: var(--card-bg); }
.bw-mood-btn.selected {
  background: rgba(var(--accent-rgb), 0.1);
  border-color: var(--accent);
  color: var(--accent);
}
.bw-mood-label { font-size: var(--hf-f-xs); }

/* 通用输入 */
.bw-text-input {
  width: 100%; padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02);
  color: var(--text-primary);
  font-size: var(--hf-f-sm); font-family: inherit; resize: vertical;
  box-sizing: border-box; transition: border-color var(--hf-motion-md); line-height: 1.6;
}
.bw-text-input:focus { outline: none; border-color: rgba(var(--accent-rgb), 0.3); }
.bw-text-input::placeholder { color: var(--text-dim); }

/* 保存按钮 */
.bw-save-btn {
  padding: var(--hf-s-xs) var(--hf-s-lg); border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent);
  font-size: var(--hf-f-xs); cursor: pointer; font-family: inherit;
  transition: all var(--hf-motion-md); margin-top: var(--hf-s-xs);
}
.bw-save-btn:hover { background: rgba(var(--accent-rgb), 0.2); }

/* 取消按钮 */
.bw-cancel-btn {
  padding: var(--hf-s-xs) var(--hf-s-lg); border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
  background: transparent;
  color: var(--text-dim);
  font-size: var(--hf-f-xs); cursor: pointer; font-family: inherit;
  transition: all var(--hf-motion-md); margin-top: var(--hf-s-xs);
}
.bw-cancel-btn:hover { color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.55); }

/* 历史记录 */
.bw-history-item {
  padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  margin-bottom: var(--hf-s-xs);
}
.bw-history-header { display: flex; align-items: center; gap: var(--hf-s-sm); margin-bottom: var(--hf-s-xxs); }
.bw-history-mood { font-size: var(--hf-f-lg); }
.bw-history-time { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.bw-history-sutra { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-medium); color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.55); }
.bw-history-insight { font-size: var(--hf-f-xs); color: var(--text-dim); line-height: 1.5; margin: var(--hf-s-xs) 0 0; }

/* 护持层 - 经书卡片 */
.bw-sutra-list { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.bw-sutra-card {
  display: flex; justify-content: space-between; align-items: center;
  padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-left: 3px solid transparent;
  cursor: pointer; font-size: var(--hf-f-sm);
  transition: all var(--hf-motion-md); color: var(--text-primary);
}
.bw-sutra-card:hover {
  background: var(--bg-card);
  border-left-color: rgba(var(--accent-rgb), 0.3);
}
.bw-sutra-card:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
  border-left-color: rgba(var(--accent-rgb), 0.85);
}
.bw-sutra-card.bw-reading {
  background: rgba(var(--accent-rgb), 0.06);
  border-color: rgba(var(--accent-rgb), 0.15);
  border-left-color: var(--accent);
}
.bw-sutra-timer {
  font-size: var(--hf-f-xs); color: var(--accent);
  font-variant-numeric: tabular-nums;
}
.bw-sutra-read-count { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.bw-sutra-text { font-style: italic; line-height: 1.8 !important; color: var(--text-primary); }
.bw-excerpt-area { margin-top: var(--hf-s-sm); }

/* 笔记按钮 */
.bw-note-btn {
  display: block; width: 100%; padding: var(--hf-s-sm); border-radius: var(--hf-r-sm);
  border: 1px dashed rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06);
  background: transparent;
  color: var(--text-dim);
  font-size: var(--hf-f-xs); cursor: pointer; font-family: inherit;
  transition: all var(--hf-motion-md); margin-top: var(--hf-s-xs);
}
.bw-note-btn:hover { color: var(--text-dim); border-color: rgba(var(--accent-rgb), 0.15); }

/* 笔记列表项 */
.bw-note-item {
  font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.5);
  padding: var(--hf-s-xs) 0; border-bottom: 1px solid var(--bg-surface);
  line-height: 1.5;
}

/* 笔记弹窗 */
.bw-note-overlay {
  position: fixed; inset: 0;
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(8px);
  display: flex; align-items: center; justify-content: center; z-index: var(--hf-z-panel);
}
.bw-note-dialog {
  width: 360px; max-width: 90vw; padding: var(--hf-s-xl); border-radius: var(--hf-r-md);
  background: var(--bg-deep);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
}
.bw-note-dialog-title {
  font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); margin: 0 0 var(--hf-s-md);
  color: rgba(var(--accent-rgb), 0.85);
}
.bw-note-actions { display: flex; gap: var(--hf-s-sm); justify-content: flex-end; }

/* 通用 */
.bw-hint { font-size: var(--hf-f-xs); color: var(--text-secondary); margin-bottom: var(--hf-s-sm); }
.bw-divine-btns { display: flex; gap: var(--hf-s-sm); }
.bw-divine-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.02);
  color: var(--text-secondary);
  font-size: var(--hf-f-sm); cursor: pointer; font-family: inherit; transition: all var(--hf-motion-md);
}
.bw-divine-btn:hover { background: rgba(var(--accent-rgb), 0.06); color: var(--accent); }
.bw-answer-card {
  padding: var(--hf-s-md); border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  margin-top: var(--hf-s-sm); white-space: pre-line;
}
.bw-answer-card p { font-size: var(--hf-f-sm); line-height: 1.7; margin: 0; color: var(--text-primary); }
.bw-empty { font-size: var(--hf-f-sm); color: var(--text-dim); padding: var(--hf-s-sm) 0; }

/* 被动意象（#86） */
.bw-imagery-list { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.bw-imagery-chip {
  padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid var(--card-border);
}
.bw-imagery-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--hf-s-xs); }
.bw-imagery-key { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-medium); color: var(--accent); }
.bw-imagery-val { font-size: var(--hf-f-xs); color: var(--text-dim); font-variant-numeric: tabular-nums; }
.bw-imagery-summary { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.5); line-height: 1.6; margin: 0 0 var(--hf-s-sm); }
.bw-imagery-bar { height: 4px; border-radius: var(--hf-r-hair); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06); overflow: hidden; }
.bw-imagery-fill { display: block; height: 100%; border-radius: var(--hf-r-hair); background: rgba(var(--accent-rgb), 0.5); transition: width var(--hf-motion-2xl) var(--hf-ease-base); }

/* === Entrance Animation === */
@keyframes fade-slide-up {
  from { opacity: 0; transform: translateY(24px); }
  to   { opacity: 1; transform: translateY(0); }
}

/* === Responsive === */
@media (max-width: 860px) {
  .bw { padding: 0; }
  .bw-overview { gap: var(--hf-s-sm); }
  .bw-mood-btns { grid-template-columns: 1fr; }
}

@media (max-width: 639px) {
  .bw { padding: 0; }
  .bw-overview { flex-direction: column; }
}

@media (max-width: 480px) {
  .bw { padding: 0; }
  .bw-overview { flex-direction: column; gap: var(--hf-s-xs); }
  .bw-mood-btns { gap: var(--hf-s-xs); }
}
/* ── W2 第23批：浅底适配（深底值守恒版） ──────────────────────────────
   下列类在深底用写死白字 rgba(255,255,255,0.5~0.9)，深底本已达标（≈5~15:1）
   ⇒ base 值原样保留，不动深底。但白色不随主题翻转 ⇒ 浅底近白字压浅卡
   （bw-title/overview-label 等实测 1.02~1.18）⇒ 此处仅 [data-bg="light"] 翻深墨。 */
[data-bg="light"] .bw-title,
[data-bg="light"] .bw-overview-label,
[data-bg="light"] .bw-summary-val,
[data-bg="light"] .bw-history-sutra,
[data-bg="light"] .bw-note-item,
[data-bg="light"] .bw-imagery-summary,
[data-bg="light"] .bw-feeling-btn:hover,
[data-bg="light"] .bw-cancel-btn:hover { color: var(--text-primary); }
</style>