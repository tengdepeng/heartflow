<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance vs">
    <!-- 氛围背景层：访客 · 门与足迹 -->
    <div data-enter class="vs-ambient" aria-hidden="true">
      <div class="vs-glow vs-glow--top"></div>
      <div class="vs-glow vs-glow--bottom"></div>
      <div class="vs-door" aria-hidden="true">
        <svg viewBox="0 0 200 400" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g stroke="currentColor" stroke-width="1" opacity="0.04">
            <rect x="40" y="20" width="120" height="360" rx="6" />
            <circle cx="140" cy="210" r="4" fill="currentColor" />
            <line x1="100" y1="20" x2="100" y2="380" />
            <path d="M60 340 q20 -30 40 0 q20 30 40 0" />
          </g>
        </svg>
      </div>
      <div class="vs-node vs-node-1"></div>
      <div class="vs-node vs-node-2"></div>
    </div>

    <!-- Header -->
    <header data-enter class="hf-panel-head vs-header">
      <div class="breadcrumb-row">
        <button class="breadcrumb-link" @click="nav.enterRoom('home-space')">
          <RoomGlyph class="breadcrumb-home-icon" room-id="home-space" fallback="🏠" />
          <span>家</span>
        </button>
        <span class="breadcrumb-sep">›</span>
        <span class="breadcrumb-link current">
          <RoomGlyph class="breadcrumb-icon" room-id="visitor" :fallback="roomData?.icon" />
          <span>{{ roomData?.name }}</span>
        </span>
      </div>
      <div class="header-ornament">
        <span class="orn-line"></span>
        <span class="orn-diamond">✦</span>
        <span class="orn-line"></span>
      </div>
      <h1 class="hf-panel-title vs-title">{{ roomData?.name }}</h1>
      <p class="hf-panel-sub vs-subtitle">{{ roomData?.description }}</p>
      <p class="vs-kicker">一扇门向外：请人进来，也把能力接出去</p>
    </header>

    <!-- 出口闸状态：内外两区常驻共用（宪法第 1 条，用户随时知情） -->
    <div data-enter class="gate-banner" :class="externalConsented ? 'is-open' : 'is-closed'">
      <span class="gate-dot"></span>
      <span class="gate-text">
        出口闸：{{ externalConsented ? '已允许远程 AI 端点' : '仅本地端点放行（默认）' }}
      </span>
    </div>

    <!-- 顶层双区切换 -->
    <div data-enter class="vs-zone-row" role="tablist">
      <button class="vs-zone" :class="{ 'is-on': zone === 'visitor' }" role="tab" :aria-selected="zone === 'visitor'" @click="selectZone('visitor')">🚪 访客视角</button>
      <button class="vs-zone" :class="{ 'is-on': zone === 'outbound' }" role="tab" :aria-selected="zone === 'outbound'" @click="selectZone('outbound')">⇄ 外部能力</button>
    </div>

    <!-- ============ 访客视角区 ============ -->
    <div v-show="zone === 'visitor'" class="vs-zone-body">
    <!-- 概览统计 -->
    <section data-enter class="vs-section">
      <div class="vs-overview">
        <div class="vs-ov-card">
          <span class="vs-ov-value">{{ stats.totalSessions }}</span>
          <span class="vs-ov-label">会话</span>
        </div>
        <div class="vs-ov-card">
          <span class="vs-ov-value">{{ stats.activeSessions }}</span>
          <span class="vs-ov-label">活跃</span>
        </div>
        <div class="vs-ov-card">
          <span class="vs-ov-value">{{ stats.totalVisits }}</span>
          <span class="vs-ov-label">访问</span>
        </div>
        <div class="vs-ov-card">
          <span class="vs-ov-value">{{ stats.uniqueVisitors }}</span>
          <span class="vs-ov-label">独立访客</span>
        </div>
      </div>
    </section>

    <!-- 访客·桥接总览（INCR-387 补挂载孤儿桥接面板 VisitorBridgePanel：useVisitorBridge 聚合 summary 门禁概览 活跃会话/会话累计/待办邀请/活跃规则/足迹总数/最活跃房间/最近访问 + sessionInfos 活跃会话剩余时间/过期/足迹数, Visitor.vue 原仅直引 useVisitor 引擎+原始列表+4 项基础计数, 桥接层驾驶舱聚合面零呈现, 真缺口） -->
    <VisitorBridgePanel />

    <!-- 访客会话 -->
    <section data-enter class="vs-section">
      <h3 class="vs-section-title">🪪 访客会话</h3>
      <div class="vs-add">
        <input v-model="sessionForm.name" class="vs-input" placeholder="访客名称" aria-label="访客名称" />
        <select v-model="sessionForm.role" class="vs-select" aria-label="访客角色" >
          <option v-for="(label, role) in VISITOR_ROLE_LABELS" :key="role" :value="role">{{ roleIcon(role) }} {{ label }}</option>
        </select>
        <input v-model.number="sessionForm.duration" class="vs-input vs-num" type="number" min="1" max="720" placeholder="时长(时)" aria-label="时长(时)" />
        <button class="hf-btn" :disabled="!sessionForm.name.trim()" @click="createSession">创建会话</button>
      </div>
      <VisitorRoomPicker v-model="sessionForm.allowedRooms" />
      <div v-if="visitor.sessions.value.length" class="vs-list">
        <div v-for="s in visitor.sessions.value" :key="s.id" class="vs-item" :class="{ inactive: !s.active }">
          <div class="vs-item-head">
            <span class="vs-item-avatar">{{ roleIcon(s.role) }}</span>
            <span class="vs-item-name">{{ s.name }}</span>
            <span class="vs-item-role">{{ VISITOR_ROLE_LABELS[s.role] }}</span>
            <span class="vs-item-key" :title="s.accessKey">{{ s.accessKey.slice(0, 8) }}…</span>
            <span class="vs-item-state" :class="{ off: !s.active }">{{ s.active ? '活跃' : '停用' }}</span>
          </div>
          <div class="vs-item-meta">
            <span>访问 {{ s.visitCount }} 次</span>
            <span>· 过期 {{ fmtDate(s.expiresAt) }}</span>
            <span v-if="s.allowedRooms.length">· 可访问 {{ s.allowedRooms.length }} 房</span>
          </div>
          <div class="vs-item-ctrl">
            <button v-if="s.active" class="hf-btn hf-btn--ghost" @click="deactivate(s.id)">停用</button>
            <button class="hf-btn hf-btn--danger" @click="remove(s.id)">删除</button>
          </div>
        </div>
      </div>
      <EmptyState v-else icon="💬" title="还没有访客会话。" hint="创建一个，分享访问密钥。" :glow="false" cta-label="" />
    </section>

    <!-- 邀请码 -->
    <section data-enter class="vs-section">
      <h3 class="vs-section-title">📨 邀请码</h3>
      <div class="vs-add">
        <select v-model="inviteForm.role" class="vs-select" aria-label="邀请码角色" >
          <option v-for="(label, role) in VISITOR_ROLE_LABELS" :key="role" :value="role">{{ roleIcon(role) }} {{ label }}</option>
        </select>
        <label class="vs-check"><input v-model="inviteForm.oneTime" type="checkbox" /> 一次性</label>
        <button class="hf-btn" @click="createInvite">生成邀请码</button>
      </div>
      <VisitorRoomPicker v-model="inviteForm.allowedRooms" />
      <div v-if="visitor.invitations.value.length" class="vs-list">
        <div v-for="i in visitor.invitations.value" :key="i.id" class="vs-item" :class="{ inactive: !i.valid }">
          <div class="vs-item-head">
            <span class="vs-item-avatar">{{ roleIcon(i.role) }}</span>
            <span class="vs-item-code">{{ i.code }}</span>
            <span class="vs-item-role">{{ VISITOR_ROLE_LABELS[i.role] }}</span>
            <span class="vs-item-state" :class="{ off: !i.valid }">{{ i.valid ? '有效' : '已失效' }}</span>
          </div>
          <div class="vs-item-meta">
            <span>使用 {{ i.usedCount }}/{{ i.maxUses }}</span>
            <span>· 过期 {{ fmtDate(i.expiresAt) }}</span>
          </div>
          <div class="vs-item-ctrl">
            <button v-if="i.valid" class="hf-btn hf-btn--ghost" @click="revoke(i.id)">撤销</button>
          </div>
        </div>
      </div>
      <EmptyState v-else icon="✉️" title="还没有邀请码。" hint="生成一个，分享给想邀请的人。" :glow="false" cta-label="" />
    </section>

    <!-- 访问控制 -->
    <section data-enter class="vs-section">
      <h3 class="vs-section-title">🛡 访问控制</h3>
      <div class="vs-add">
        <input v-model="ruleForm.name" class="vs-input" placeholder="规则名称" aria-label="规则名称" />
        <select v-model="ruleForm.targetRoom" class="vs-select" aria-label="访问规则目标房间" >
          <option v-for="r in rooms" :key="r.id" :value="r.id">{{ r.name }}</option>
        </select>
        <select v-model="ruleForm.minRole" class="vs-select" aria-label="访问规则最低角色" >
          <option v-for="(label, role) in VISITOR_ROLE_LABELS" :key="role" :value="role">{{ label }}</option>
        </select>
        <button class="hf-btn" :disabled="!ruleForm.name.trim()" @click="addRule">添加规则</button>
      </div>
      <div v-if="visitor.rules.value.length" class="vs-list">
        <div v-for="r in visitor.rules.value" :key="r.id" class="vs-item" :class="{ inactive: !r.enabled }">
          <div class="vs-item-head">
            <span class="vs-item-name">{{ r.name }}</span>
            <span class="vs-item-role">{{ roomName(r.targetRoom) }}</span>
            <span class="vs-item-role">≥ {{ VISITOR_ROLE_LABELS[r.minRole] }}</span>
            <span class="vs-item-state" :class="{ off: !r.enabled }">{{ r.enabled ? '启用' : '停用' }}</span>
          </div>
          <div class="vs-item-ctrl">
            <button class="hf-btn hf-btn--ghost" @click="toggleRule(r.id)">{{ r.enabled ? '停用' : '启用' }}</button>
            <button class="hf-btn hf-btn--danger" @click="removeRule(r.id)">删除</button>
          </div>
        </div>
      </div>
      <EmptyState v-else icon="🚪" title="还没有访问规则。" hint="添加规则，控制访客能进入哪些空间。" :glow="false" cta-label="" />
    </section>

    <!-- 访客足迹 -->
    <section data-enter class="vs-section">
      <h3 class="vs-section-title">👣 访客足迹</h3>
      <div v-if="stats.recentFootprints.length" class="vs-footprints">
        <div v-for="f in stats.recentFootprints" :key="f.id" class="vs-fp">
          <span class="vs-fp-icon">{{ actionIcon(f.action) }}</span>
          <span class="vs-fp-name">{{ f.visitorName }}</span>
          <span class="vs-fp-room">{{ roomName(f.roomId) }}</span>
          <span class="vs-fp-action">{{ actionLabel(f.action) }}</span>
          <span class="vs-fp-time">{{ fmtTime(f.timestamp) }}</span>
        </div>
      </div>
      <EmptyState v-else icon="👣" title="还没有访客足迹。" :glow="false" cta-label="" />
    </section>
    </div>

    <!-- ============ 外部能力区（原外链房 5 分区） ============ -->
    <div v-show="zone === 'outbound'" class="vs-zone-body">
      <div class="vs-out-tabs" role="tablist">
        <button
          v-for="s in OUT_SECTIONS"
          :key="s.id"
          class="vs-out-tab"
          :class="{ 'is-on': outActive === s.id }"
          role="tab"
          :aria-selected="outActive === s.id"
          @click="selectOut(s.id)"
        >{{ s.label }}</button>
      </div>
      <section data-enter class="vs-section vs-out-panel">
        <AIModelSettings v-if="outActive === 'ai'" />
        <SkillChannel v-else-if="outActive === 'skill'" />
        <CloudSync v-else-if="outActive === 'sync'" />
        <PromptTemplates v-else-if="outActive === 'prompt'" />
        <RankChannel v-else-if="outActive === 'rank'" />
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import RoomGlyph from '../components/RoomGlyph.vue'
import { ref, computed, onMounted } from 'vue'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useRoomNavigation } from '../composables/useRoomNavigation'
import { useVisitor } from '../modules/visitor'
import { VISITOR_ROLE_LABELS } from '../modules/visitor'
import type { VisitorRole } from '../modules/visitor'
import VisitorBridgePanel from '../components/VisitorBridgePanel.vue'
import EmptyState from '../components/EmptyState.vue'
import VisitorRoomPicker from '../components/VisitorRoomPicker.vue'
import { getAllRooms, getRoom } from '../engine/room-graph'
// 内外厅 = 访客视角 + 外部能力（A 批合并：原 visitor + external 两房）
import { storage } from '../engine/storage'
import { useExternalAIConsent } from '../engine/ai/external-gate'
import AIModelSettings from '../components/external-room/AIModelSettings.vue'
import PromptTemplates from '../components/external-room/PromptTemplates.vue'
import CloudSync from '../components/external-room/CloudSync.vue'
import RankChannel from '../components/external-room/RankChannel.vue'
import SkillChannel from '../components/external-room/SkillChannel.vue'

const { entranceClass, entranceRef } = useViewEntrance()
const nav = useRoomNavigation()
const roomData = computed(() => getRoom('exchange'))

// ---- 顶层双区：访客视角 / 外部能力 ----
type HallZone = 'visitor' | 'outbound'
const HALL_ZONE_KEY = 'exchange:zone'
const storedZone = storage.getKV<string>(HALL_ZONE_KEY, 'visitor')
const zone = ref<HallZone>(storedZone === 'outbound' ? 'outbound' : 'visitor')
function selectZone(z: HallZone): void {
  zone.value = z
  storage.setKV(HALL_ZONE_KEY, z)
}

// ---- 外部能力子分区（原外链房 5 分区，KV 键 external:tab 保持兼容）----
type OutSection = 'ai' | 'skill' | 'sync' | 'prompt' | 'rank'
const OUT_TAB_KEY = 'external:tab'
const OUT_VALID: OutSection[] = ['ai', 'skill', 'sync', 'prompt', 'rank']
const storedOut = storage.getKV<string>(OUT_TAB_KEY, 'ai')
const outActive = ref<OutSection>((OUT_VALID as string[]).includes(storedOut) ? (storedOut as OutSection) : 'ai')
function selectOut(id: OutSection): void {
  outActive.value = id
  storage.setKV(OUT_TAB_KEY, id)
}
const OUT_SECTIONS: ReadonlyArray<{ id: OutSection; label: string }> = [
  { id: 'ai', label: 'AI 模型与接口' },
  { id: 'skill', label: '技能 Skill' },
  { id: 'sync', label: '同步盘（本地快照）' },
  { id: 'prompt', label: '写作提示词' },
  { id: 'rank', label: '榜单通道' },
]
const externalConsented = useExternalAIConsent()

const visitor = useVisitor()
const rooms = computed(() => getAllRooms())

const stats = computed(() => visitor.visitorStats.value)

const DEFAULT_VISITOR_ROOMS = ['garden', 'home-space']
const sessionForm = ref({ name: '', role: 'guest' as VisitorRole, duration: 24, allowedRooms: [...DEFAULT_VISITOR_ROOMS] })
const inviteForm = ref({ role: 'friend' as VisitorRole, oneTime: false, allowedRooms: [...DEFAULT_VISITOR_ROOMS] })
const ruleForm = ref({ name: '', targetRoom: 'garden', minRole: 'guest' as VisitorRole })

const ROLE_ICONS: Record<VisitorRole, string> = {
  stranger: '👤',
  guest: '🧑',
  friend: '🤝',
  family: '👨‍👩‍👧',
  collaborator: '🛠',
}
function roleIcon(role: VisitorRole) {
  return ROLE_ICONS[role] ?? '👤'
}

const ACTION_META: Record<string, { label: string; icon: string }> = {
  enter: { label: '进入', icon: '🚪' },
  leave: { label: '离开', icon: '🚶' },
  view: { label: '查看', icon: '👁' },
  interact: { label: '互动', icon: '💬' },
  export: { label: '导出', icon: '📤' },
}
function actionLabel(a: string) {
  return ACTION_META[a]?.label ?? a
}
function actionIcon(a: string) {
  return ACTION_META[a]?.icon ?? '·'
}

function roomName(id: string) {
  return getAllRooms().find(r => r.id === id)?.name ?? id
}
function fmtDate(iso: string) {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()}`
}
function fmtTime(iso: string) {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function createSession() {
  if (!sessionForm.value.name.trim()) return
  visitor.createSession(sessionForm.value.name.trim(), sessionForm.value.role, [...sessionForm.value.allowedRooms], sessionForm.value.duration)
  sessionForm.value.name = ''
  sessionForm.value.allowedRooms = [...DEFAULT_VISITOR_ROOMS]
}
function deactivate(id: string) {
  visitor.deactivateSession(id)
}
function remove(id: string) {
  visitor.removeSession(id)
}
function createInvite() {
  visitor.createInvitation(inviteForm.value.role, [...inviteForm.value.allowedRooms], {
    oneTime: inviteForm.value.oneTime,
    maxUses: inviteForm.value.oneTime ? 1 : 5,
    expiresInHours: 72,
  })
}
function revoke(id: string) {
  visitor.revokeInvitation(id)
}
function addRule() {
  if (!ruleForm.value.name.trim()) return
  visitor.addRule({
    name: ruleForm.value.name.trim(),
    targetRoom: ruleForm.value.targetRoom,
    minRole: ruleForm.value.minRole,
    enabled: true,
  })
  ruleForm.value.name = ''
}
function toggleRule(id: string) {
  visitor.toggleRule(id)
}
function removeRule(id: string) {
  visitor.removeRule(id)
}

onMounted(() => {
  visitor.cleanup()
})
</script>

<style scoped>
.vs { position: relative; max-width: 860px; margin: 0 auto; padding: var(--hf-s-2xl) var(--hf-s-xl) var(--hf-s-6xl); }
.vs-ambient { position: fixed; inset: 0; z-index: var(--hf-z-base); pointer-events: none; overflow: hidden; }
.vs-glow { position: absolute; border-radius: 50%; filter: blur(90px); opacity: 0.14; }
.vs-glow--top { width: 420px; height: 420px; top: -120px; right: -80px; background: #7a9ab8; }
.vs-glow--bottom { width: 380px; height: 380px; bottom: -100px; left: -80px; background: #c9a063; }
.vs-door { position: absolute; right: 6%; top: 12%; opacity: 0.5; }
.vs-node { position: absolute; width: 5px; height: 5px; border-radius: 50%; background: currentColor; opacity: 0.12; }
.vs-node-1 { top: 30%; left: 12%; }
.vs-node-2 { bottom: 22%; right: 14%; }

.vs-header { position: relative; z-index: var(--hf-z-raised); text-align: center; margin-bottom: var(--hf-s-2xl); }
.vs-title { font-size: var(--hf-f-2xl); letter-spacing: 4px; color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); margin: var(--hf-s-sm) 0 var(--hf-s-xs); }
.vs-subtitle { font-size: var(--hf-f-sm); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); margin: 0 0 var(--hf-s-xs); }
.vs-kicker { font-size: var(--hf-f-xs); letter-spacing: 2px; color: rgba(var(--accent-text-rgb), 0.85); margin: 0; } /* W2: accent 3.85 -> accent-text; light stays deep-indigo */

/* 出口闸常驻（内外两区共用） */
.gate-banner { position: relative; z-index: var(--hf-z-raised); display: flex; align-items: center; justify-content: center; gap: var(--hf-s-sm); margin: 0 0 var(--hf-s-md); padding: var(--hf-s-xs) var(--hf-s-lg); border-radius: var(--hf-r-pill); font-size: var(--hf-f-xs); border: 1px solid var(--hf-overlay-white-7); background: var(--hf-overlay-white-2); }
.gate-dot { width: 7px; height: 7px; border-radius: 50%; flex: none; }
.gate-banner.is-closed .gate-dot { background: #7fd0bb; }
.gate-banner.is-open .gate-dot { background: #e0a06a; }
.gate-text { opacity: 0.75; }

/* 顶层双区切换 */
.vs-zone-row { position: relative; z-index: var(--hf-z-raised); display: flex; justify-content: center; gap: var(--hf-s-sm); flex-wrap: wrap; margin: 0 0 var(--hf-s-xl); }
.vs-zone { padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-pill); font-size: var(--hf-f-sm); cursor: pointer; color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); background: var(--hf-overlay-white-2); border: 1px solid var(--hf-overlay-white-6); transition: border-color var(--hf-motion-md) var(--hf-ease-base), background var(--hf-motion-md) var(--hf-ease-base); }
.vs-zone:hover { border-color: rgba(var(--accent-rgb), 0.3); }
.vs-zone.is-on { border-color: rgba(var(--accent-rgb), 0.85); background: rgba(var(--accent-rgb), 0.12); }

/* 外部能力子分区 */
.vs-out-tabs { position: relative; z-index: var(--hf-z-raised); display: flex; gap: var(--hf-s-sm); flex-wrap: wrap; margin: 0 0 var(--hf-s-lg); }
.vs-out-tab { position: relative; padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-md); font-size: var(--hf-f-sm); cursor: pointer; color: var(--text-primary); background: var(--hf-overlay-white-2); border: 1px solid var(--hf-overlay-white-6); transition: border-color var(--hf-motion-md) var(--hf-ease-base), background var(--hf-motion-md) var(--hf-ease-base); }
.vs-out-tab:hover { border-color: rgba(var(--accent-rgb), 0.3); }
.vs-out-tab.is-on { border-color: rgba(var(--accent-rgb), 0.85); background: rgba(var(--accent-rgb), 0.12); }
.vs-out-panel { min-height: 240px; }

.vs-section { position: relative; z-index: var(--hf-z-raised); margin-bottom: var(--hf-s-xl); padding: var(--hf-s-lg) var(--hf-s-xl); border-radius: var(--hf-r-lg); background: var(--card-bg, rgba(18, 14, 11, 0.6)); border: 1px solid var(--border, rgba(255, 255, 255, 0.08)); }
.vs-section-title { font-size: var(--hf-f-sm); letter-spacing: 2px; color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); margin: 0 0 var(--hf-s-md); }

.vs-overview { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--hf-s-sm); }
.vs-ov-card { display: flex; flex-direction: column; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-md) var(--hf-s-sm); border-radius: var(--hf-r-md); background: var(--bg-surface); }
.vs-ov-value { font-size: var(--hf-f-xl); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.vs-ov-label { font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }

.vs-add { display: flex; gap: var(--hf-s-sm); align-items: center; margin-bottom: var(--hf-s-md); flex-wrap: wrap; }
.vs-input { flex: 1; min-width: 120px; padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-size: var(--hf-f-xs); font-family: inherit; outline: none; }
.vs-input:focus { border-color: rgba(var(--accent-rgb), 0.85); }
.vs-input::placeholder { color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.35); }
.vs-num { max-width: 90px; }
.vs-select { padding: var(--hf-s-sm) var(--hf-s-sm); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1); background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); font-size: var(--hf-f-xs); font-family: inherit; outline: none; }
.vs-check { display: flex; align-items: center; gap: var(--hf-s-xs); font-size: var(--hf-f-xs); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }
.vs-btn { padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.3); background: rgba(var(--accent-rgb), 0.1); color: var(--accent-text, var(--accent)); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); } /* W2: accent 3.94 -> accent-text; light stays deep-indigo */
.vs-btn:hover:not(:disabled) { background: rgba(var(--accent-rgb), 0.18); border-color: rgba(var(--accent-rgb), 0.85); }
.vs-btn:disabled { opacity: 0.35; cursor: not-allowed; }
.vs-btn--ghost { background: transparent; border-color: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.15); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.6); }
.vs-btn--ghost:hover { border-color: rgba(var(--accent-rgb), 0.85); color: var(--accent); background: rgba(var(--accent-rgb), 0.08); }
.vs-btn--danger { background: transparent; border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.35); color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.vs-btn--danger:hover { background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.1); border-color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }

.vs-list { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.vs-item { padding: var(--hf-s-md) var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); }
.vs-item.inactive { opacity: 0.55; }
.vs-item-head { display: flex; align-items: center; gap: var(--hf-s-sm); flex-wrap: wrap; margin-bottom: var(--hf-s-xs); }
.vs-item-avatar { font-size: var(--hf-f-base); }
.vs-item-name { font-size: var(--hf-f-sm); font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.vs-item-role { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(var(--accent-rgb), 0.12); color: rgba(var(--accent-rgb), 0.85); }
.vs-item-key { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.4); font-family: monospace; }
.vs-item-code { font-size: var(--hf-f-xs); font-weight: var(--hf-fw-semibold); color: var(--warning); font-family: monospace; letter-spacing: 0.5px; }
.vs-item-state { font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }
.vs-item-state.off { background: rgba(148,163,184,0.12); color: #94a3b8; }
.vs-item-meta { font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.45); margin-bottom: var(--hf-s-sm); }
.vs-item-ctrl { display: flex; gap: var(--hf-s-xs); }

.vs-footprints { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.vs-fp { display: flex; align-items: center; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-sm); border-radius: var(--hf-r-sm); background: var(--bg-surface); font-size: var(--hf-f-xs); }
.vs-fp-icon { font-size: var(--hf-icon-micro); }
.vs-fp-name { font-weight: var(--hf-fw-semibold); color: var(--text-high, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.88)); }
.vs-fp-room { color: rgba(var(--accent-rgb), 0.85); }
.vs-fp-action { color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.5); }
.vs-fp-time { margin-left: auto; font-size: var(--hf-f-micro); color: rgba(var(--hf-ink-warm-232-221-208-rgb), 0.35); }

/* 已迁共享 EmptyState */

@media (max-width: 639px) {
  .vs { padding: var(--hf-s-xl) var(--hf-s-md) var(--hf-s-5xl); }
  .vs-overview { grid-template-columns: repeat(2, 1fr); }
  .vs-add { flex-direction: column; align-items: stretch; }
  .vs-num { max-width: none; }
}
/* W2 E�vs-ov-label �� �0.45 �E� 1.13 � � */
[data-bg="light"] .vs-ov-label { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
</style>