<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance asm">
    <!-- 统一房间头 + 统一内容区（RoomLayout） -->
    <RoomLayout title="众生象" kicker="众生皆我 · 我皆众生" align="center" size="hero" content-first data-enter>
      <template #actions>
        <button type="button" data-test="link-word-mirror" @click="navigateToRoom('word-mirror')">→ 字镜阁</button>
      </template>
      <template #meta>
        <p class="asm-positioning" data-test="positioning">众生象 = 多面归档；字镜阁 = 文字表达反思；镜我 = 年度对话 / 见证。</p>
      </template>

    <!-- 时间范围切换 -->
    <div data-enter class="asm-time-range">
      <button v-for="opt in timeRangeOptions" :key="opt.value" :class="['tr-btn', 'hf-press', { active: timeRange === opt.value }]" @click="timeRange = opt.value">
        {{ opt.label }}
      </button>
    </div>

    <!-- 概览卡片 -->
    <div data-enter class="asm-overview-cards" :class="{ 'asm-overview-cards--empty': !hasAnyStats }">
      <div class="asm-overview-card">
        <span class="asm-overview-num">{{ totalMinutes }}</span>
        <span class="asm-overview-label">总专注时长 (分钟)</span>
      </div>
      <div class="asm-overview-card">
        <span class="asm-overview-num">{{ todayMinutes }}</span>
        <span class="asm-overview-label">今日专注 (分钟)</span>
      </div>
      <div class="asm-overview-card">
        <span class="asm-overview-num">{{ stats.sessions }}</span>
        <span class="asm-overview-label">专注次数</span>
      </div>
      <span v-if="!hasAnyStats" class="overview-empty">尚无专注数据 · 去首页开始一次专注</span>
    </div>

    <!-- 意图场景卡 -->
    <section data-enter class="asm-intent-section">
      <h3>此刻想做什么</h3>
      <MirrorSceneCards @launch="handleIntentLaunch" />
    </section>

    <!-- 工具卡 / 百宝袋（F5 意图工具卡：超级自定义，可增删） -->
    <section data-enter class="asm-toolcards-section">
      <div class="asm-toolcards-head">
        <h3>百宝袋</h3>
        <button class="asm-edit-toggle" :class="{ active: editMode }" @click="editMode = !editMode">
          {{ editMode ? '完成' : '编辑' }}
        </button>
      </div>
      <div class="asm-toolcards-grid">
        <button
          v-for="card in toolCards"
          :key="card.id"
          class="asm-toolcard hf-press"
          :class="{ editing: editMode }"
          :title="card.description"
          @click="onToolCardClick(card)"
        >
          <span class="asm-toolcard-icon">{{ card.icon }}</span>
          <span class="asm-toolcard-label">{{ card.label }}</span>
          <span v-if="editMode" class="asm-toolcard-remove" role="button" tabindex="0" :aria-label="'移除卡片 ' + card.label" @click.stop="removeToolCard(card.id)" @keydown.enter.prevent.stop="removeToolCard(card.id)" @keydown.space.prevent.stop="removeToolCard(card.id)">✕</span>
        </button>
      </div>
      <div v-if="editMode" class="asm-toolcards-add">
        <select v-model="newCategory" class="asm-toolcard-select" aria-label="选择要添加的工具卡片" >
          <option v-for="opt in availableCategories" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
        <button class="asm-toolcard-add-btn" :disabled="!availableCategories.length" @click="onAddToolCard">
          {{ availableCategories.length ? '添加卡片' : '已全部添加' }}
        </button>
      </div>
    </section>

    <!-- 镜面粒子 -->
    <div class="asm-mirror-frame" @click="ripple()">
      <div class="asm-mirror-surface" :class="{ rippling: isRippling }">
        <div class="asm-mirror-particles">
          <span v-for="i in 60" :key="i" class="asm-mp" :style="particleStyle(i)" />
        </div>
        <p class="asm-mirror-label">{{ mirrorMessage }}</p>
      </div>
    </div>

    <!-- 众生统计数据 -->
    <section class="asm-stats-row">
      <div class="asm-stat-item">
        <span class="asm-stat-value">{{ stats.sessions }}</span>
        <span class="asm-stat-label">专注</span>
      </div>
      <div class="asm-stat-item">
        <span class="asm-stat-value">{{ stats.notes }}</span>
        <span class="asm-stat-label">笔记</span>
      </div>
      <div class="asm-stat-item">
        <span class="asm-stat-value">{{ stats.emotions }}</span>
        <span class="asm-stat-label">情绪</span>
      </div>
      <div class="asm-stat-item">
        <span class="asm-stat-value">{{ stats.relations }}</span>
        <span class="asm-stat-label">羁绊</span>
      </div>
      <div class="asm-stat-item">
        <span class="asm-stat-value">{{ stats.anchors }}</span>
        <span class="asm-stat-label">心锚</span>
      </div>
      <div class="asm-stat-item">
        <span class="asm-stat-value">{{ stats.goals }}</span>
        <span class="asm-stat-label">目标</span>
      </div>
    </section>

    <!-- 不同房间的镜像 -->
    <section><h3>不同房间的镜像</h3>
      <div class="asm-rooms">
        <div v-for="r in roomMirrors" :key="r.room" class="asm-room-card hf-press hf-lift" :class="{ active: activeRoom?.room === r.room }" role="button" tabindex="0" :aria-label="'查看 ' + r.room + ' 房间的镜像'" @click="selectRoom(r)" @keydown.enter.prevent="selectRoom(r)" @keydown.space.prevent="selectRoom(r)">
          <span class="asm-room-icon">{{ r.icon }}</span>
          <div class="asm-room-body">
            <strong>{{ r.room }}</strong>
            <p>{{ r.desc }}</p>
          </div>
          <span class="asm-room-value">{{ r.value }}</span>
        </div>
      </div>
    </section>

    <!-- 镜像回响 -->
    <div v-if="activeRoom" class="asm-insight-card">
      <h4>{{ activeRoom.room }}</h4>
      <p>{{ roomInsight }}</p>
      <div v-if="activeRoom.detail" class="asm-detail-list">
        <div v-for="(d, i) in activeRoom.detail" :key="i" class="asm-detail-item">
          <span class="asm-detail-label">{{ d.label }}</span>
          <span class="asm-detail-value">{{ d.value }}</span>
        </div>
      </div>
      <div class="asm-insight-actions">
        <button class="asm-link-btn" @click="navigateToWisdom()">→ 去知微阁回看</button>
        <button class="asm-link-btn" @click="navigateToMirror">→ 与镜我对话</button>
      </div>
      <span class="asm-freshness">数据更新: {{ freshnessLabel }}</span>
    </div>

    <!-- 自我对话 -->
    <section class="asm-talk-area">
      <h3>自我对话</h3>
      <textarea v-model="talkText" placeholder="写下此刻想对自己说的话…" class="asm-talk-input" rows="2" aria-label="写下此刻想对自己说的话" />
      <button @click="saveTalk" class="asm-talk-btn" :disabled="!talkText.trim()">记录</button>
      <div v-if="talks.length" class="asm-talk-list">
        <div v-for="t in talks" :key="t.id" class="asm-talk-item">
          <p class="asm-talk-text">{{ t.text }}</p>
          <div class="asm-talk-meta">
            <span class="asm-talk-time">{{ fmt(t.at) }}</span>
            <span v-if="t.roomContext" class="asm-talk-context">来自: {{ t.roomContext }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- 对话主题洞察（INCR-234 补挂载孤儿组件 TopicClusteringPanel：纯 props 驱动，同源 talks 注入） -->
    <TopicClusteringPanel :talks="talks" />

    <!-- 人格建模（INCR-236 补挂载孤儿组件 PersonalityModelPanel：风格/价值观/轨迹/报告/预测，同源 talks 注入） -->
    <PersonalityModelPanel :dialogues="talksAsDialogues" :talks="talks" />

    <!-- 意图反馈学习（INCR-244 补挂载孤儿组件 IntentFeedbackPanel：镜我对话意图学习——反馈总数/修正率/关键词权重/最近反馈，消费 modules/mirror 引擎 useIntentFeedbackLearning，零 props 直驱） -->
    <IntentFeedbackPanel />

    <p class="asm-quote">"我看到了。我接受了。这些全都是我。"</p>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useStatsStore } from '../stores'
import { useSelfTalks } from '../modules/self'
import MirrorSceneCards from '../components/MirrorSceneCards.vue'
import TopicClusteringPanel from '../components/TopicClusteringPanel.vue'
import PersonalityModelPanel from '../components/PersonalityModelPanel.vue'
import IntentFeedbackPanel from '../components/IntentFeedbackPanel.vue'
import RoomLayout from '../components/RoomLayout.vue'
import { useTimer } from '../resonance/bridges/timer'
import { getIntentRoute, isDirectAction } from '../modules/mirror/intent-launch'
import { useMirrorToolCards, type MirrorToolCard } from '../modules/mirror'
import { INTENT_INFO } from '../modules/mirror'
import type { IntentCategory } from '../modules/mirror/types'
import type { DialogueEntry } from '../modules/mirror'
import { navigateToRoom } from '../composables/useRoomNavigation'

const { entranceRef, entranceClass } = useViewEntrance()
const statsStore = useStatsStore()
const router = useRouter()
const { mirrorStats: stats, completedSessions: allSessions, totalFocusMinutes: totalMinutes, todayFocusMinutes: todayMinutes, streakDays, emotionByType, relations } = storeToRefs(statsStore)
const { talks, loadTalks, addTalk } = useSelfTalks()
// 手机端零值统计降为一行引导；桌面仍显示原始统计，数据口径不变
const hasAnyStats = computed(() => (stats.value?.sessions ?? 0) > 0)
const talksAsDialogues = computed<DialogueEntry[]>(() =>
  talks.value.map((t) => ({ id: t.id, role: 'user' as const, text: t.text, timestamp: new Date(t.at).getTime() })),
)
const talkText = ref('')
const activeRoom = ref<{ room: string; icon: string; desc: string; value: string; detail?: { label: string; value: string }[] } | null>(null)
const isRippling = ref(false)
const timeRange = ref<'all' | '7d' | '30d' | '90d'>('all')
const dataFreshness = ref<string>(new Date().toISOString())

const timeRangeOptions = [
  { label: '全部', value: 'all' as const },
  { label: '7天', value: '7d' as const },
  { label: '30天', value: '30d' as const },
  { label: '90天', value: '90d' as const },
]

const freshnessLabel = computed(() => {
  const d = new Date(dataFreshness.value)
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
})

const roomMirrors = computed(() => [
  { room: '时间长廊', icon: '◈', desc: '走到三年前的自己面前', value: `${stats.value.sessions} 次` },
  { room: '情绪花房', icon: '🌷', desc: '所有情绪状态并列', value: `${stats.value.emotions} 条` },
  { room: '羁绊之厅', icon: '👥', desc: '在每个人面前呈现的镜像', value: `${stats.value.relations} 人` },
  { room: '蜕变回廊', icon: '🦋', desc: '蜕变前后的自己', value: `${totalMinutes.value} 分钟` },
  { room: '留光阁', icon: '☆', desc: '你许下的愿望和方向', value: `${stats.value.goals} 个` },
  { room: '逐日心锚', icon: '⚓', desc: '每天锚定的点滴', value: `${stats.value.anchors} 条` },
])

function selectRoom(r: typeof roomMirrors.value[0]) {
  const detail = getRoomDetail(r.room)
  activeRoom.value = { ...r, detail }
  dataFreshness.value = new Date().toISOString()
}

function getRoomDetail(room: string): { label: string; value: string }[] | undefined {
  switch (room) {
    case '时间长廊':
      return [
        { label: '总专注次数', value: String(allSessions.value.length) },
        { label: '总专注时长', value: `${totalMinutes.value} 分钟` },
        { label: '今日专注', value: `${todayMinutes.value} 分钟` },
        { label: '最长连续天数', value: `${streakDays.value} 天` },
      ]
    case '情绪花房':
      return [
        { label: '轻快', value: String(emotionByType.value['happy'] || 0) },
        { label: '平静', value: String(emotionByType.value['calm'] || 0) },
        { label: '低落', value: String(emotionByType.value['sad'] || 0) },
        { label: '紧绷', value: String(emotionByType.value['anxious'] || 0) },
        { label: '烦躁', value: String(emotionByType.value['angry'] || 0) },
      ]
    case '羁绊之厅':
      return relations.value.slice(0, 5).map(p => ({
        label: p.name,
        value: p.relation === 'family' ? '家人' : p.relation === 'lover' ? '伴侣' : p.relation === 'friend' ? '朋友' : '其他',
      }))
    default:
      return undefined
  }
}

const roomInsight = computed(() => activeRoom.value?.desc || '点击上面一个镜像查看详情')

// 导航联动
function navigateToWisdom() {
  router.push('/wisdom')
}

function navigateToMirror() {
  router.push('/mirror-self')
}

// 意图场景卡分发：专注直达计时器，其余导航至对应房间
function handleIntentLaunch(category: IntentCategory) {
  if (isDirectAction(category)) {
    const timer = useTimer()
    if (timer.isFocusing || timer.isPaused) timer.interrupt()
    timer.setMode('focus', 25)
    timer.start()
    return
  }
  const route = getIntentRoute(category)
  if (route) router.push(route)
}

// ---- 工具卡 / 百宝袋（F5） ----
const { cards: toolCards, addCard: addToolCard, removeCard: removeToolCard } = useMirrorToolCards()
const editMode = ref(false)
const newCategory = ref<IntentCategory>('note')

// 编辑模式下尚未添加过的意图，供下拉选择
const availableCategories = computed(() => {
  const used = new Set(toolCards.value.map((c) => c.category))
  return (Object.keys(INTENT_INFO) as IntentCategory[])
    .filter((c) => c !== 'unknown' && !used.has(c))
    .map((c) => ({ value: c, label: INTENT_INFO[c].label }))
})

// 点击卡片：非编辑模式下发射其意图（复用 handleIntentLaunch）
function onToolCardClick(card: MirrorToolCard) {
  if (editMode.value) return
  handleIntentLaunch(card.category)
}

// 编辑模式下新增一张自定义卡
function onAddToolCard() {
  const c = newCategory.value
  const meta = INTENT_INFO[c]
  if (!meta) return
  addToolCard({ category: c, label: meta.label, icon: meta.icon, description: meta.description })
  if (availableCategories.value.length) newCategory.value = availableCategories.value[0].value
}

const mirrorMessage = computed(() => {
  const msgs = ['触碰镜面', '看见不同的自己', '你在这里', '每一面都是你']
  return msgs[Math.floor(Math.random() * msgs.length)]
})

function ripple() {
  isRippling.value = true
  setTimeout(() => { isRippling.value = false }, 600)
}

function particleStyle(i: number) {
  const hue = 200 + Math.sin(i) * 30
  const size = 2 + Math.sin(i * 2.3) * 1.5
  return {
    left: `${20 + Math.sin(i * 1.7) * 35 + 50}%`,
    top: `${20 + Math.cos(i * 1.9) * 35 + 50}%`,
    width: `${size}px`,
    height: `${size}px`,
    background: `hsl(${hue},60%,${50 + Math.sin(i) * 20}%)`,
    opacity: 0.3 + Math.sin(i * 3.1) * 0.2,
    animationDelay: `${i * 0.1}s`,
  }
}

function saveTalk() {
  if (!talkText.value.trim()) return
  addTalk(talkText.value, activeRoom.value?.room || null)
  talkText.value = ''
}

function fmt(iso: string) {
  if (!iso) return ''
  const d = new Date(iso)
  const now = new Date()
  const diff = now.getTime() - d.getTime()
  if (diff < 60000) return '刚刚'
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

onMounted(() => { loadTalks() })
</script>

<style scoped>
/* =============================================
   深夜食堂 · 暖琥珀
   众生象 — 所我皆众生象
   ============================================= */

.asm {
  position: relative;
  max-width: var(--hf-content-width, 600px);
  margin: 0 auto;
  /* 左右/顶部内边距交给 RoomLayout 统一内容区，根仅保留底部浮层避让 */
  padding: 0 0 var(--hf-bottom-safe, 80px);
  min-height: 100%;
  overflow-y: auto;
  background: transparent;
}

/* Desktop content width customization: narrow screens keep original 600px, wide screens follow user setting */
@media (min-width: 1024px) {
  .asm { max-width: var(--hf-content-width-wide, 860px); }
}

.asm::before,
.asm::after {
  content: '';
  position: fixed;
  top: 0;
  width: 220px;
  height: 100dvh;
  pointer-events: none;
  z-index: var(--hf-z-base);
}

.asm::before {
  left: 0;
  background: radial-gradient(ellipse at left center, rgba(var(--accent-rgb), 0.05), transparent 70%);
}

.asm::after {
  right: 0;
  background: radial-gradient(ellipse at right center, rgba(var(--accent-rgb), 0.05), transparent 70%);
}

/* ---- 时间范围切换 ---- */
.asm-time-range {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  justify-content: center;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-xl);
}
.tr-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}
.tr-btn:hover {
  border-color: rgba(var(--accent-rgb), 0.2);
  color: var(--text-high);
}
.tr-btn.active {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.25);
  color: var(--accent-text);
}

/* ---- 概览卡片 ---- */
.asm-overview-cards {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  justify-content: center;
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-xl);
}

.asm-overview-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  min-width: 72px;
  flex: 1;
}

.asm-overview-num {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  line-height: 1.2;
}

.asm-overview-label {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.9);
  letter-spacing: 1px;
  white-space: nowrap;
}

/* ---- 意图场景卡 ---- */
.asm-intent-section {
  position: relative;
  z-index: var(--hf-z-raised);
  margin-bottom: var(--hf-s-2xl);
}

/* ---- 工具卡 / 百宝袋 ---- */
.asm-toolcards-section {
  position: relative;
  z-index: var(--hf-z-raised);
  margin-bottom: var(--hf-s-2xl);
}

.asm-toolcards-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-sm);
}

.asm-edit-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xxs) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}
.asm-edit-toggle:hover {
  border-color: rgba(var(--accent-rgb), 0.25);
  color: var(--text-high);
}
.asm-edit-toggle.active {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.3);
  color: var(--accent-text);
}

.asm-toolcards-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hf-s-sm);
}

.asm-toolcard {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-md) var(--hf-s-xs);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  cursor: pointer;
  font-family: inherit;
  transition: all var(--hf-motion-md);
}
.asm-toolcard:hover {
  background: var(--bg-card);
  border-color: rgba(var(--accent-rgb), 0.18);
  transform: translateY(-2px);
}
.asm-toolcard.editing {
  cursor: default;
}
.asm-toolcard.editing:hover {
  transform: none;
}

.asm-toolcard-icon {
  font-size: var(--hf-icon-md);
  line-height: 1;
}

.asm-toolcard-label {
  font-size: var(--hf-f-xs);
  color: var(--text-high);
}

.asm-toolcard-remove {
  position: absolute;
  top: -6px;
  right: -6px;
  width: 18px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: rgba(var(--bg-card-rgb), 0.9);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  color: var(--text-medium);
  font-size: var(--hf-f-micro);
  cursor: pointer;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
  min-width: 24px;
}
.asm-toolcard-remove:hover {
  background: rgba(var(--accent-rgb), 0.15);
  color: var(--accent-text);
}
.asm-toolcard-remove:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
  border-radius: 50%;
}

.asm-toolcards-add {
  display: flex;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-sm);
}

.asm-toolcard-select {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: rgba(var(--bg-card-rgb), 0.5);
  color: var(--text-high);
  font-family: inherit;
  font-size: var(--hf-f-sm);
  outline: none;
}
.asm-toolcard-select:focus {
  border-color: rgba(var(--accent-rgb), 0.25);
}

.asm-toolcard-add-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
  white-space: nowrap;
}
.asm-toolcard-add-btn:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.15);
  border-color: rgba(var(--accent-rgb), 0.3);
}
.asm-toolcard-add-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* ---- 镜面粒子 ---- */
.asm-mirror-frame {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  justify-content: center;
  margin-bottom: var(--hf-s-2xl);
  cursor: pointer;
}

.asm-mirror-surface {
  width: 200px;
  height: 200px;
  border-radius: 50%;
  background: radial-gradient(ellipse, rgba(var(--accent-rgb), 0.04), transparent);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--hf-motion-xl);
}

.asm-mirror-surface:hover {
  border-color: rgba(var(--accent-rgb), 0.15);
}

.asm-mirror-surface.rippling {
  animation: asm-ripple var(--hf-motion-3xl) var(--hf-ease-out);
}

@keyframes asm-ripple {
  0% { box-shadow: 0 0 0 0 rgba(var(--accent-rgb), 0.3); }
  100% { box-shadow: 0 0 0 30px rgba(var(--accent-rgb), 0); }
}

.asm-mirror-particles {
  position: absolute;
  inset: 0;
}

.asm-mp {
  position: absolute;
  border-radius: 50%;
  animation: asm-float-particle 4s var(--hf-ease-in-out) infinite;
}

@keyframes asm-float-particle {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-6px); }
}

.asm-mirror-label {
  font-size: var(--hf-f-xs);
  opacity: 0.65;
  z-index: var(--hf-z-raised);
}

/* ---- 众生统计数据 ---- */
.asm-stats-row {
  position: relative;
  z-index: var(--hf-z-raised);
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-2xl);
}

.asm-stat-item {
  text-align: center;
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.asm-stat-value {
  display: block;
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text);
}

.asm-stat-label {
  font-size: var(--hf-f-xs);
  /* W2 第46批：alpha 0.35 ⇒ 深底 1.90 / 浅底 2.14；提到 0.85（实测深 5.05 / 浅 9.42）。
     accent-text-rgb 浅底自动翻深墨 ⇒ 双主题同向提升，无需浅底覆写。 */
  color: rgba(var(--accent-text-rgb), 0.85);
  margin-top: var(--hf-s-xxs);
  display: block;
}

section h3 {
  position: relative;
  z-index: var(--hf-z-raised);
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  opacity: 0.7;
  margin-bottom: var(--hf-s-sm);
}

/* ---- 不同房间的镜像 ---- */
.asm-rooms {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-lg);
}

.asm-room-card {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  border-left: 2px solid rgba(var(--accent-rgb), 0.15);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.asm-room-card:hover {
  background: var(--bg-card);
  border-color: rgba(var(--accent-rgb), 0.15);
}
.asm-room-card:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
  border-color: rgba(var(--accent-rgb), 0.3);
}

.asm-room-card.active {
  background: rgba(var(--accent-rgb), 0.08);
  border-color: rgba(var(--accent-rgb), 0.2);
  border-left-color: var(--accent);
}

.asm-room-icon {
  font-size: var(--hf-icon-md);
}

.asm-room-body {
  flex: 1;
}

.asm-room-body strong {
  font-size: var(--hf-f-base);
  display: block;
  color: var(--text-high);
}

.asm-room-body p {
  font-size: var(--hf-f-xs);
  opacity: 0.85;
  margin: var(--hf-s-xxs) 0 0;
  color: var(--text-medium);
}

.asm-room-value {
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
  /* W2 第46批：opacity 0.6 ⇒ 深底 3.23；提到 0.85（实测 5.28）。 */
  opacity: 0.85;
}

/* ---- 镜像回响 (Insight Card) ---- */
.asm-insight-card {
  position: relative;
  z-index: var(--hf-z-raised);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  margin-bottom: var(--hf-s-2xl);
}

.asm-insight-card h4 {
  font-size: var(--hf-f-base);
  margin-bottom: var(--hf-s-sm);
  color: var(--accent-text);
}

.asm-insight-card p {
  font-size: var(--hf-f-sm);
  line-height: 1.7;
  color: rgba(var(--text-primary-rgb), 0.78);
  white-space: pre-line;
}

.asm-detail-list {
  margin-top: var(--hf-s-md);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.asm-detail-item {
  display: flex;
  justify-content: space-between;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--bg-card-rgb), 0.5);
  font-size: var(--hf-f-xs);
}

.asm-detail-label {
  color: var(--text-medium);
}

.asm-detail-value {
  color: var(--text-high);
}

.asm-insight-actions {
  display: flex;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
}
.asm-link-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: rgba(var(--accent-rgb), 0.06);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.asm-link-btn:hover {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.25);
}
.asm-freshness {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.25);
  display: block;
  margin-top: var(--hf-s-sm);
}

/* ---- 自我对话 ---- */
.asm-talk-area {
  position: relative;
  z-index: var(--hf-z-raised);
  margin-bottom: var(--hf-s-2xl);
}

.asm-talk-input {
  width: 100%;
  padding: var(--hf-s-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-md);
  background: rgba(var(--bg-card-rgb), 0.5);
  color: var(--text-high);
  font-family: inherit;
  font-size: var(--hf-f-sm);
  outline: none;
  resize: vertical;
  margin-bottom: var(--hf-s-sm);
  transition: border-color var(--hf-motion-lg);
}

.asm-talk-input::placeholder {
  color: var(--text-secondary);
}

.asm-talk-input:focus {
  border-color: rgba(var(--accent-rgb), 0.25);
}

.asm-talk-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.asm-talk-btn:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.15);
  border-color: rgba(var(--accent-rgb), 0.3);
}

.asm-talk-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.asm-talk-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
}

.asm-talk-item {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  border-left: 2px solid rgba(var(--accent-rgb), 0.2);
}

.asm-talk-text {
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  color: rgba(var(--text-primary-rgb), 0.78);
  margin: 0;
}

.asm-talk-meta {
  display: flex;
  gap: var(--hf-s-md);
  margin-top: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
}

.asm-talk-time {
  color: var(--text-low);
}

.asm-talk-context {
  color: rgba(var(--accent-text-rgb), 0.85);
}

/* ---- 引用 ---- */
.asm-quote {
  position: relative;
  z-index: var(--hf-z-raised);
  text-align: center;
  font-size: var(--hf-f-sm);
  font-style: italic;
  color: rgba(var(--accent-text-rgb), 0.85); /* W2: deep 0.3 1.65 -> 0.85; light override below unchanged */
  margin-top: var(--hf-s-2xl);
}

/* ---- 空状态 ---- */
.asm-empty-hint {
  text-align: center;
  padding: var(--hf-s-4xl) 0;
  color: var(--text-faint);
  font-size: var(--hf-f-sm);
}

/* ---- 滚动条 ---- */
.asm::-webkit-scrollbar {
  width: 4px;
}

.asm::-webkit-scrollbar-track {
  background: transparent;
}

.asm::-webkit-scrollbar-thumb {
  background: rgba(var(--accent-rgb), 0.1);
  border-radius: var(--hf-r-hair);
}

/* === Entrance Animation === */
@keyframes fade-slide-up {
  from { opacity: 0; transform: translateY(24px); }
  to   { opacity: 1; transform: translateY(0); }
}

/* === Responsive === */
@media (max-width: 860px) {
  .asm { padding: 0 0 var(--hf-s-6xl); }
  .asm-overview-cards { gap: var(--hf-s-sm); }
  .asm-stats-row { grid-template-columns: 1fr; }
}

@media (max-width: 640px) {
  .asm { padding: 0 0 var(--hf-s-5xl); }
  .asm-overview-cards { flex-direction: column; }
  .asm-insight-actions { flex-direction: column; }
}

@media (max-width: 480px) {
  .asm-stats-row { grid-template-columns: repeat(2, 1fr); gap: var(--hf-s-xs); }
  .asm-overview-num { font-size: var(--hf-f-4xl); }
}

/* W2 all-selves 浅底清零：11 条真源在本视图（scope map 误挂 IntentFeedbackPanel.vue——该文件只有 ifp-* 类）。
   深靛 α0.35/0.3 压浅底 2.14/1.88 ⇒ 深紫 0.9（10.93）；asm-mirror-label opacity 0.45、
   .asm-room-body p opacity 0.5 为稀释型（换色无效）⇒ 深墨 0.9 + opacity:1。深底 base 不动。 */
[data-bg="light"] .asm-overview-label,
[data-bg="light"] .asm-quote { color: rgba(var(--hf-ink-azure-32-20-123-rgb), 0.9); }
[data-bg="light"] .asm-mirror-label,
[data-bg="light"] .asm-room-body p { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); opacity: 1; }

/* 手机首屏 IA：零值统计降为一行引导（桌面零变化） */
.overview-empty { display: none; }
@media (max-width: 639px) {
  .overview-cards--empty .overview-card,
  .asm-overview-cards--empty .asm-overview-card,
  .stats-row--empty .stat-card,
  .stats-row--empty .stat-item { display: none; }
  .overview-empty {
    display: block;
    width: 100%;
    text-align: center;
    font-size: var(--hf-f-xs);
    color: var(--accent-text);
  }
}
</style>