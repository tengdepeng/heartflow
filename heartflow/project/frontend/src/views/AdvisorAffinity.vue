<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance af">
    <!-- 统一房间壳层：RoomLayout 提供标准化头部（标题/眉标/装饰菱形），
         取代原 bespoke .af-header；返回入口入 #breadcrumb、概览统计入 #meta 子头位 -->
    <RoomLayout
      :headless="shellProps.embedded"
      title="好感度"
      kicker="与幕僚的羁绊"
      subtitle="好感值由互动自然产生，本页记录互动与备注，不直接改数值"
      :ornament="true"
      data-enter
    >
      <template #breadcrumb>
        <button class="hf-btn af-btn-back" @click="navigateToRoom('advisors')">← 返回幕僚大厅</button>
      </template>
      <template #meta>
        <!-- Overview cards -->
        <div class="af-overview">
          <div class="af-card af-overview-card">
            <div class="af-stat-value">{{ advisors.length }}</div>
            <div class="af-stat-label">幕僚总数</div>
          </div>
          <div class="af-card af-overview-card">
            <div class="af-stat-value">{{ advisors.filter(a => tierInfo(a.id).index >= 5).length }}</div>
            <div class="af-stat-label">最高羁绊</div>
          </div>
          <div class="af-card af-overview-card">
            <div class="af-stat-value">{{ advisors.reduce((sum, a) => sum + Math.round(tierInfo(a.id).affinity), 0) }}</div>
            <div class="af-stat-label">总好感度</div>
          </div>
        </div>
        <p class="af-readonly-note" data-test="affinity-readonly-note">好感值由互动自然产生，本页记录互动与备注，不直接改数值</p>
      </template>

      <!-- INCR-443：好感度层级分布 -->
      <div v-if="advisors.length" class="af-dist" data-test="affinity-tier-dist">
        <div
          v-for="t in tierDistribution"
          :key="t.index"
          class="af-dist-seg"
          :class="{ 'af-dist-empty': t.count === 0 }"
          :style="{ background: t.color, color: t.textColor }"
          :title="`${t.title}：${t.count} 位`"
        >
          <span v-if="t.count > 0" class="af-dist-n">{{ t.count }}</span>
          <span class="af-dist-label">{{ t.title }}</span>
        </div>
      </div>

      <!-- Advisor grid -->
      <div v-if="advisors.length" class="af-grid">
        <div
          v-for="a in advisors"
          :key="a.id"
          class="af-card"
          :class="{ bonded: tierInfo(a.id).index >= 5 }"
        >
          <div class="af-card-hd">
            <div class="af-avatar" :style="avatarStyle(a)">
              <span class="af-card-icon">{{ roleIcon(a.role) }}</span>
            </div>
            <div class="af-card-meta">
              <span class="af-name">{{ a.name }}</span>
              <span class="af-role">{{ roleLabel(a.role) }}</span>
              <span class="af-card-pers">{{ personalityLabel(a.personality) }}</span>
            </div>
            <div class="af-card-tier" :style="tierBadgeStyle(tierInfo(a.id).index)">
              {{ tierInfo(a.id).title }}
            </div>
          </div>

          <div class="af-card-progress">
            <div class="af-card-tier-label">
              <span class="af-card-tier-cur">{{ tierInfo(a.id).title }}</span>
              <span class="af-card-tier-nxt" v-if="nextTier(a.id)">→ {{ nextTier(a.id)!.title }}</span>
            </div>
            <div class="af-bar">
              <div class="af-fill" :style="progressStyle(tierInfo(a.id).affinity)" />
            </div>
            <div class="af-card-stats">
              <span class="af-stat">好感度 {{ Math.round(tierInfo(a.id).affinity) }} / 100</span>
              <span class="af-stat">交互 {{ tierInfo(a.id).interactions }} 次</span>
            </div>

            <div class="af-card-meta-row" data-test="affinity-journey">
              <span class="af-meta">🕊 最近 {{ fmtAgo(a.lastActiveAt) }}</span>
              <span class="af-meta">🌱 {{ bondedDays(a.createdAt) }}</span>
              <span class="af-meta">👁 见证 {{ witnessCount(a) }}</span>
              <span class="af-meta" v-if="milestoneCount(a) > 0">✦ 里程碑 {{ milestoneCount(a) }}</span>
            </div>
          </div>

          <!-- 轻量写闭环：只记互动 / 仪式 / 备注，均不提供 affinity 数值输入 -->
          <div class="af-write-row" :data-test="`affinity-write-${a.id}`">
            <button type="button" class="af-write-btn" data-test="record-interaction" @click="onRecordInteraction(a.id)">记录一次互动</button>
            <button type="button" class="af-write-btn" data-test="ritual" @click="onRitual(a.id)">仪式动作</button>
          </div>
          <div class="af-note-block">
            <label class="af-note-label" :for="`af-note-${a.id}`">本月备注（{{ currentMonth }}）</label>
            <input
              :id="`af-note-${a.id}`"
              v-model="noteDrafts[a.id]"
              class="af-note-input"
              data-test="note-input"
              type="text"
              placeholder="只记本月，不写入见证"
            aria-label="只记本月，不写入见证" />
            <button type="button" class="af-write-btn" data-test="save-note" @click="onSaveNote(a.id)">保存备注</button>
            <p v-if="noteFor(a)" class="af-note-current" data-test="monthly-note">{{ noteFor(a)!.text }}</p>
          </div>

          <div v-if="tierInfo(a.id).index >= 5" class="af-card-bonded">
            羁绊 · 心意相通
          </div>
        </div>
      </div>

      <!-- Empty state -->
      <EmptyState v-else icon="🏛" title="暂无幕僚数据" hint="请在幕僚大厅创建幕僚后查看好感度" :glow="false" cta-label="" />

      <!-- INCR-443：见证之光 -->
      <div v-if="recentWitnesses.length" class="af-section" data-test="affinity-witness">
        <div class="af-section-hd">
          <span class="orn-diamond">✦</span>
          <h2 class="af-section-title">见证之光</h2>
          <span class="af-section-sub">幕僚与你共同见证的瞬间</span>
        </div>
        <div class="af-witness-list">
          <div v-for="w in recentWitnesses" :key="w.advisorId + w.at" class="af-witness-item">
            <span class="af-witness-who">{{ w.advisorName }}</span>
            <span class="af-witness-tag">{{ w.eventType }}</span>
            <span class="af-witness-time">{{ fmtAgo(w.at) }}</span>
          </div>
        </div>
      </div>

      <!-- INCR-443：好感里程碑时间线 -->
      <div v-if="milestoneTimeline.length" class="af-section" data-test="affinity-milestones">
        <div class="af-section-hd">
          <span class="orn-diamond">✦</span>
          <h2 class="af-section-title">好感里程碑</h2>
          <span class="af-section-sub">羁绊层级的每一级跨越</span>
        </div>
        <div class="af-timeline">
          <div v-for="m in milestoneTimeline" :key="m.advisorName + m.reachedAt" class="af-tl-item">
            <span class="af-tl-dot" :style="{ background: tierBadgeStyle(m.tier).background }" />
            <span class="af-tl-who">{{ m.advisorName }}</span>
            <span class="af-tl-tier">{{ m.title }}</span>
            <span class="af-tl-time">{{ fmtDate(m.reachedAt) }}</span>
          </div>
        </div>
      </div>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
const shellProps = defineProps<{ embedded?: boolean }>()
import { computed, reactive, ref } from 'vue'
import { useAdvisor } from '../resonance/bridges/advisor'
import { ADVISOR_ROLES, ADVISOR_PERSONALITIES, AFFINITY_TIERS } from '../types'
import type { AdvisorProfile } from '../types'
import { getLocalDateKey } from '../utils/time'
import { useViewEntrance } from '../composables/useViewEntrance'
import EmptyState from '../components/EmptyState.vue'
import RoomLayout from '../components/RoomLayout.vue'
import { navigateToRoom } from '../composables/useRoomNavigation'

const { entranceRef, entranceClass } = useViewEntrance()
const advisor = useAdvisor()

// 写操作后重算派生统计：真实 store 的 refreshAdvisors 会换掉 advisors ref，
// 这里再显式递增本地版本号，确保薄 mock / storage 引用未变时也能即时回显。
const writeRevision = ref(0)
const advisors = computed(() => {
  void writeRevision.value
  // 返回新数组身份：写后即使 storage 里是同一份对象引用，也能驱动模板重渲染
  return [...(advisor.advisors ?? [])]
})

// ---- 轻量写闭环：备注只存当月，旧月数据保留但不显示 ----
interface NoteValue { month: string; text: string; updatedAt: string }
const currentMonth = getLocalDateKey().slice(0, 7)
const noteDrafts = reactive<Record<string, string>>({})
const savedNotes = reactive<Record<string, NoteValue>>({})

function noteFor(a: AdvisorProfile): NoteValue | null {
  const local = savedNotes[a.id]
  if (local?.month === currentMonth) return local
  const persisted = a.monthlyNote
  return persisted?.month === currentMonth ? persisted : null
}

function afterWrite(): void {
  advisor.refreshAdvisors?.()
  writeRevision.value++
}

/** 安静登记一次互动：走 store 既有折算公式，本页不直接改 affinity 数值。 */
function onRecordInteraction(id: string): void {
  advisor.recordInteraction?.(id, 'interact')
  afterWrite()
}

/** 仪式动作：只写 witnessLog（eventType='ritual'），不改好感和交互次数。 */
function onRitual(id: string): void {
  advisor.witness?.(id, 'ritual')
  afterWrite()
}

/** 保存本月备注：复用 store 持久化，不进 witnessLog。 */
function onSaveNote(id: string): void {
  const text = noteDrafts[id] ?? ''
  const note: NoteValue = { month: currentMonth, text, updatedAt: new Date().toISOString() }
  advisor.updateAdvisorProfile?.(id, { monthlyNote: note })
  savedNotes[id] = note
  afterWrite()
}

// ---- INCR-443：好感度层级分布（复用 tierInfo） ----
const tierDistribution = computed(() => {
  const counts = AFFINITY_TIERS.map(() => 0)
  for (const a of advisors.value) {
    const idx = tierInfo(a.id).index
    if (idx >= 0 && idx < counts.length) counts[idx]++
  }
  return AFFINITY_TIERS.map((t, i) => ({
    index: i,
    title: t.title,
    count: counts[i],
    color: tierBadgeStyle(i).background,
    textColor: tierBadgeStyle(i).color,
  }))
})

// ---- INCR-443：见证之光（聚合近期见证） ----
const recentWitnesses = computed(() => {
  const items: { advisorId: string; advisorName: string; eventType: string; at: string }[] = []
  for (const a of advisors.value) {
    for (const w of a.witnessLog ?? []) {
      items.push({ advisorId: a.id, advisorName: a.name, eventType: w.eventType, at: w.at })
    }
  }
  items.sort((x, y) => new Date(y.at).getTime() - new Date(x.at).getTime())
  return items.slice(0, 12)
})

// ---- INCR-443：好感里程碑时间线（聚合各幕僚层级达成） ----
const milestoneTimeline = computed(() => {
  const items: { advisorName: string; tier: number; title: string; reachedAt: string }[] = []
  for (const a of advisors.value) {
    for (const m of a.affinityMilestones ?? []) {
      items.push({ advisorName: a.name, tier: m.tier, title: m.title, reachedAt: m.reachedAt })
    }
  }
  items.sort((x, y) => new Date(y.reachedAt).getTime() - new Date(x.reachedAt).getTime())
  return items.slice(0, 12)
})

// ---- INCR-443：工具函数 ----
function fmtAgo(iso: string | null | undefined): string {
  if (!iso) return '尚未互动'
  const diff = Date.now() - new Date(iso).getTime()
  if (diff < 0) return '即将'
  const day = Math.floor(diff / 86400000)
  if (day <= 0) {
    const hr = Math.floor(diff / 3600000)
    return hr <= 0 ? '刚刚' : `约 ${hr} 小时前`
  }
  if (day === 1) return '昨天'
  if (day < 30) return `${day} 天前`
  const mo = Math.floor(day / 30)
  return `${mo} 个月前`
}

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

function bondedDays(iso: string | null | undefined): string {
  if (!iso) return '新生'
  const day = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)
  if (day <= 0) return '今日结契'
  return `相识 ${day} 天`
}

function witnessCount(a: AdvisorProfile): number {
  return a.witnessLog?.length ?? 0
}

function milestoneCount(a: AdvisorProfile): number {
  return a.affinityMilestones?.length ?? 0
}

function roleIcon(role: string): string {
  const def = ADVISOR_ROLES.find(r => r.key === role)
  return def?.icon ?? '🧘'
}

function roleLabel(role: string): string {
  const def = ADVISOR_ROLES.find(r => r.key === role)
  return def?.label ?? role
}

function personalityLabel(key: string): string {
  const def = ADVISOR_PERSONALITIES.find(p => p.key === key)
  return def?.label ?? key
}

function avatarStyle(a: AdvisorProfile): Record<string, string> {
  const personality = ADVISOR_PERSONALITIES.find(p => p.key === a.personality)
  const cs = a.customColorScheme ?? personality?.colorScheme
  return {
    background: cs ? `${cs.primary}22` : 'rgba(255,255,255,0.05)',
    borderColor: cs ? `${cs.primary}44` : 'rgba(255,255,255,0.1)',
  }
}

function tierInfo(advisorId: string) {
  const a = advisors.value.find(x => x.id === advisorId)
  const affinity = a?.affinity ?? 0
  const interactions = a?.totalInteractions ?? 0
  let idx = 0
  for (let i = AFFINITY_TIERS.length - 1; i >= 0; i--) {
    const t = AFFINITY_TIERS[i]
    if (affinity >= t.threshold && interactions >= t.minInteractions) {
      idx = i
      break
    }
  }
  return { title: AFFINITY_TIERS[idx].title, affinity, interactions, index: idx }
}

function nextTier(advisorId: string): { title: string; threshold: number } | null {
  const info = tierInfo(advisorId)
  if (info.index >= AFFINITY_TIERS.length - 1) return null
  const next = AFFINITY_TIERS[info.index + 1]
  return { title: next.title, threshold: next.threshold }
}

function tierBadgeStyle(index: number): Record<string, string> {
  const colors = [
    'rgba(120,120,120,0.3)',  // 陌路
    'rgba(160,160,160,0.3)',  // 相识
    'rgba(140,120,200,0.3)',  // 熟稔
    'rgba(120,100,220,0.35)', // 信赖
    'rgba(200,160,80,0.35)',  // 知己
    'rgba(220,180,60,0.4)',   // 羁绊
  ]
  // W2: foreground decoupled to theme-aware CSS vars (deep/light flip in .af root)
  const idx = index >= 0 && index < colors.length ? index : 0
  return {
    background: colors[idx],
    color: `var(--af-tier-fg-${idx})`,
  }
}

function progressStyle(affinity: number): Record<string, string> {
  const pct = Math.min(100, Math.max(0, affinity))
  // 渐变色: 灰 -> 紫 -> 金
  const ratio = pct / 100
  let gradient: string
  if (ratio < 0.5) {
    // 灰到紫
    const t = ratio * 2
    gradient = `linear-gradient(90deg, #666 ${(1-t)*100}%, #8b6aaa ${t*100}%)`
  } else {
    // 紫到金
    const t = (ratio - 0.5) * 2
    gradient = `linear-gradient(90deg, #8b6aaa ${(1-t)*100}%, #f0c040 ${t*100}%)`
  }
  return {
    width: `${pct}%`,
    background: gradient,
  }
}
</script>

<style scoped>
/* ================================
   Warm Amber Theme — AdvisorAffinity
   ================================ */

/* W2: tier foreground tokens - deep default, light override below */
.af {
  --af-tier-fg-0: rgba(255,255,255,0.9);
  --af-tier-fg-1: rgba(255,255,255,0.9);
  --af-tier-fg-2: rgba(220,205,255,0.9);
  --af-tier-fg-3: rgba(220,205,255,0.9);
  --af-tier-fg-4: rgba(255,220,140,0.9);
  --af-tier-fg-5: rgba(255,210,120,0.9);
}

[data-bg="light"] .af {
  --af-tier-fg-0: rgba(31,27,22,0.85);
  --af-tier-fg-1: rgba(31,27,22,0.85);
  --af-tier-fg-2: rgba(46,38,64,0.85);
  --af-tier-fg-3: rgba(46,38,64,0.85);
  --af-tier-fg-4: rgba(100,66,10,0.9);
  --af-tier-fg-5: rgba(100,66,10,0.9);
}

/* ---- Page container ---- */
.af {
  max-width: var(--hf-content-width, 600px);
  margin: 0 auto;
  padding: var(--hf-s-4xl) var(--hf-s-3xl) 80px;
  min-height: 100%;
  background: transparent;
  position: relative;
  overflow: hidden;
}

/* Desktop content width customization: narrow screens keep original 600px, wide screens follow user setting */
/* Must come after the base .af rule: same specificity, later wins. */
@media (min-width: 1024px) {
  .af { max-width: var(--hf-content-width-wide, 860px); }
}

/* Ambient glow — top */
.af::before {
  content: '';
  position: fixed;
  top: -30%;
  left: 50%;
  transform: translateX(-50%);
  width: 600px;
  height: 400px;
  background: radial-gradient(
    ellipse,
    rgba(var(--accent-rgb), 0.08) 0%,
    transparent 70%
  );
  pointer-events: none;
  z-index: var(--hf-z-base);
}

/* Ambient glow — bottom */
.af::after {
  content: '';
  position: fixed;
  bottom: -20%;
  left: 50%;
  transform: translateX(-50%);
  width: 500px;
  height: 300px;
  background: radial-gradient(
    ellipse,
    rgba(var(--accent-rgb), 0.05) 0%,
    transparent 70%
  );
  pointer-events: none;
  z-index: var(--hf-z-base);
}

/* ---- 返回按钮（现居 RoomHeader #breadcrumb 位，与幕僚三房同款小描边） ---- */
.af-btn-back {
  display: inline-block;
  width: auto;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: none;
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
  text-align: center;
  position: relative;
  z-index: var(--hf-z-raised);
}

.af-btn-back:hover {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.25);
}

/* ---- Overview cards（现居 RoomHeader #meta 子头位） ---- */
.af-overview {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-md);
  position: relative;
  z-index: var(--hf-z-raised);
}

.af-overview-card {
  padding: var(--hf-s-lg) var(--hf-s-md);
  text-align: center;
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  transition: border-color var(--hf-motion-xl), background var(--hf-motion-xl);
}

.af-overview-card:hover {
  border-color: rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.07);
}

.af-stat-value {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-bold);
  color: var(--accent-text);
  line-height: 1.2;
}

.af-stat-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  margin-top: var(--hf-s-xs);
  letter-spacing: 1px;
}

/* ---- Grid ---- */
.af-grid {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
  margin-bottom: var(--hf-s-2xl);
  position: relative;
  z-index: var(--hf-z-raised);
}

/* ---- Card ---- */
.af-card {
  padding: var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--accent-rgb), 0.03);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  transition: all var(--hf-motion-xl);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
  position: relative;
  z-index: var(--hf-z-raised);
}

.af-card:hover {
  background: rgba(var(--accent-rgb), 0.06);
  border-color: rgba(var(--accent-rgb), 0.15);
}

.af-card.bonded {
  border-color: rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.06);
}

/* ---- Card header ---- */
.af-card-hd {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
}

.af-avatar {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  border: 2px solid;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.af-card-icon {
  font-size: var(--hf-icon-md);
}

.af-card-meta {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.af-name {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}

.af-role {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.af-card-pers {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.af-card-tier {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-badge);
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  white-space: nowrap;
}

/* ---- Progress section ---- */
.af-card-progress {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.af-card-tier-label {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}

.af-card-tier-cur {
  color: rgba(var(--accent-text-rgb), 0.85);
  font-weight: var(--hf-fw-medium);
}

.af-card-tier-nxt {
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
}

.af-bar {
  width: 100%;
  height: 8px;
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.08);
  overflow: hidden;
}

.af-fill {
  height: 100%;
  border-radius: var(--hf-r-xs);
  transition: width calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base), background calc(var(--hf-motion-2xl) + 100ms) var(--hf-ease-base);
}

.af-card-stats {
  display: flex;
  justify-content: space-between;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

/* ---- Bonded badge ---- */
.af-card-bonded {
  text-align: center;
  padding: var(--hf-s-xs) 0;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  border-top: 1px solid rgba(var(--accent-rgb), 0.15);
  letter-spacing: 1px;
}


/* ---- INCR-443：层级分布条 ---- */
.af-dist {
  display: flex;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-2xl);
  position: relative;
  z-index: var(--hf-z-raised);
}
.af-dist-seg {
  flex: 1;
  min-height: 56px;
  border-radius: var(--hf-r-md);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-xxs);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  transition: transform var(--hf-motion-md), border-color var(--hf-motion-md);
}
.af-dist-seg:hover {
  transform: translateY(-2px);
  border-color: rgba(var(--accent-rgb), 0.25);
}
/* W2: no opacity dilution - empty seg distinguished by count label absence + tier bg */
.af-dist-seg.af-dist-empty { opacity: 1; }
.af-dist-n { font-size: var(--hf-f-lg); font-weight: var(--hf-fw-bold); }
.af-dist-label { font-size: var(--hf-f-micro); letter-spacing: 1px; opacity: 1; }

/* ---- INCR-443：每卡旅程元数据 ---- */
.af-card-meta-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  position: relative;
  z-index: var(--hf-z-raised);
}
.af-meta {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  border-radius: var(--hf-r-badge);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
}

/* ---- INCR-443：区块通用 ---- */
.af-section {
  margin-bottom: var(--hf-s-2xl);
  position: relative;
  z-index: var(--hf-z-raised);
}
.af-section-hd {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-lg);
}
/* 小节头装饰菱（与房间头菱形同源，房间头已由 RoomHeader 供给） */
.orn-diamond {
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  opacity: 0.7;
}
.af-section-title {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 2px;
  color: var(--accent-text);
}
.af-section-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 1px;
}

/* ---- INCR-443：见证之光 ---- */
.af-witness-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.af-witness-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.03);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.af-witness-who {
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
  flex-shrink: 0;
}
.af-witness-tag {
  flex: 1;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.af-witness-time {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  flex-shrink: 0;
}

/* ---- INCR-443：里程碑时间线 ---- */
.af-timeline {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.af-tl-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.03);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.af-tl-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
  box-shadow: 0 0 8px currentColor;
}
.af-tl-who { font-size:var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: var(--text-primary); flex-shrink: 0; }
.af-tl-tier { font-size: var(--hf-f-sm); color: var(--accent); flex-shrink: 0; }
.af-tl-time { font-size: var(--hf-f-xs); color: rgba(var(--accent-rgb), 0.85); margin-left: auto; flex-shrink: 0; }

/* ---- 只读边界文案 + 轻量写闭环（均不输入 affinity 数值） ---- */
.af-readonly-note {
  margin: var(--hf-s-md) 0 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 0.5px;
}

.af-write-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
}

.af-write-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.06);
  color: var(--accent-text);
  font-family: inherit;
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: background var(--hf-motion-md), border-color var(--hf-motion-md);
}
.af-write-btn:hover {
  background: rgba(var(--accent-rgb), 0.12);
  border-color: rgba(var(--accent-rgb), 0.35);
}

.af-note-block {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hf-s-sm);
}
.af-note-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}
.af-note-input {
  flex: 1 1 180px;
  min-width: 0;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.16);
  background: rgba(var(--accent-rgb), 0.04);
  color: var(--text-primary);
  font-family: inherit;
  font-size: var(--hf-f-xs);
}
.af-note-current {
  flex-basis: 100%;
  margin: 0;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.05);
  font-size: var(--hf-f-xs);
  color: var(--text-primary);
  white-space: pre-wrap;
}

/* === Entrance Animation === */
@keyframes fade-slide-up {
  from { opacity: 0; transform: translateY(24px); }
  to   { opacity: 1; transform: translateY(0); }
}

@media (max-width: 860px) {
  .af { padding: var(--hf-s-3xl) var(--hf-s-xl) var(--hf-s-6xl); }
  .af-overview { grid-template-columns: repeat(2, 1fr); gap: var(--hf-s-sm); }
}

@media (max-width: 639px) {
  .af { padding: var(--hf-s-2xl) var(--hf-s-md) var(--hf-s-5xl); }
  .af-overview { grid-template-columns: 1fr; gap: var(--hf-s-sm); }
  .af-card-progress { gap: var(--hf-s-xs); }
  .af-card-stats { flex-direction: column; gap: var(--hf-s-xxs); }
}
</style>