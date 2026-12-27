<template>
  <div class="sanctuary view-entrance" :class="entranceClass" @contextmenu.prevent>
    <!-- ============ Ambient atmosphere layers ============ -->
    <div class="ambient-vignette" aria-hidden="true"></div>
    <div class="ambient-warm-light" aria-hidden="true"></div>
    <div class="ambient-wall-texture" aria-hidden="true"></div>

    <!-- ============ 0. 退出按钮 ============ -->
    <button class="exit-btn" @click="exitSanctuary" title="退出安全岛" aria-label="退出安全岛">
      <span class="exit-btn-icon">←</span>
      <span class="exit-btn-label">退出</span>
    </button>

    <!-- ============ 0.5 桌面静默覆盖开关 ============ -->
    <section class="desktop-overlay-card" aria-label="桌面静默覆盖">
      <div class="doc-row">
        <div class="doc-text">
          <span class="doc-title">桌面静默覆盖</span>
          <span class="doc-desc">{{ overlayToggleDesc }}</span>
        </div>
        <button
          class="doc-toggle"
          :class="{ 'doc-toggle--on': isActive, 'doc-toggle--disabled': !isAllowed }"
          :disabled="!isAllowed"
          :title="isAllowed ? '切换桌面静默覆盖' : '安全岛开启且为桌面端时可用'"
          @click="onToggleDesktopOverlay"
          role="switch"
          :aria-checked="isActive"
        >
          <span class="doc-knob" />
        </button>
      </div>
      <div class="doc-row doc-row--sub">
        <div class="doc-text">
          <span class="doc-title">仅锁屏时显示</span>
          <span class="doc-desc">{{ lockModeDesc }}</span>
        </div>
        <button
          class="doc-toggle"
          :class="{ 'doc-toggle--on': lockModeWantsOverlay, 'doc-toggle--disabled': !isAllowed }"
          :disabled="!isAllowed"
          :title="isAllowed ? '切换仅锁屏显示' : '安全岛开启且为桌面端时可用'"
          @click="onToggleLockMode"
          role="switch"
          :aria-checked="lockModeWantsOverlay"
        >
          <span class="doc-knob" />
        </button>
      </div>
      <div class="doc-row doc-row--form">
        <div class="doc-text">
          <span class="doc-title">覆盖形态</span>
          <span class="doc-desc">静默陪伴的视觉形态（仅外观，不改门控）</span>
        </div>
        <div class="form-seg" role="radiogroup" aria-label="覆盖形态">
          <button
            v-for="f in overlayForms"
            :key="f.id"
            class="form-seg__item hf-press"
            :class="{ 'form-seg__item--on': overlayForm === f.id }"
            :disabled="!isAllowed"
            :title="f.desc"
            role="radio"
            :aria-checked="overlayForm === f.id"
            @click="onSelectForm(f.id)"
          >
            <span class="form-seg__dot" :style="{ background: f.glow }" />
            <span class="form-seg__label">{{ f.label }}</span>
          </button>
        </div>
      </div>
      <div class="doc-row doc-row--content">
        <div class="doc-text">
          <span class="doc-title">报点</span>
          <span class="doc-desc">中心呼吸光点</span>
        </div>
        <button
          class="doc-toggle"
          :class="{ 'doc-toggle--on': showBeacon, 'doc-toggle--disabled': !isAllowed }"
          :disabled="!isAllowed"
          :title="isAllowed ? '切换中心呼吸光点' : '安全岛开启后可用'"
          @click="onToggleBeacon"
          role="switch"
          :aria-checked="showBeacon"
        >
          <span class="doc-knob" />
        </button>
      </div>
      <div class="doc-row doc-row--content">
        <div class="doc-text">
          <span class="doc-title">落款</span>
          <span class="doc-desc">底部静/息/廊字样</span>
        </div>
        <button
          class="doc-toggle"
          :class="{ 'doc-toggle--on': showHint, 'doc-toggle--disabled': !isAllowed }"
          :disabled="!isAllowed"
          :title="isAllowed ? '切换底部落款' : '安全岛开启后可用'"
          @click="onToggleHint"
          role="switch"
          :aria-checked="showHint"
        >
          <span class="doc-knob" />
        </button>
      </div>
      <div class="doc-row doc-row--content doc-row--intensity">
        <div class="doc-text">
          <span class="doc-title">辉光强度</span>
          <span class="doc-desc">{{ glowIntensity.toFixed(1) }}</span>
        </div>
        <input
          class="doc-range"
          type="range"
          min="0"
          max="2"
          step="0.1"
          :value="glowIntensity"
          :disabled="!isAllowed"
          @input="onIntensityInput"
          @change="onIntensityChange"
          aria-label="辉光强度"
        />
      </div>
      <p v-if="lastError" class="doc-error">{{ lastError }}</p>
    </section>

    <!-- 从「想写点什么」走了放下这条路：复述边界，不替用户保存 -->
    <div class="sanctuary-intent-hint">
      <IntentBoundaryHint :intent="writingIntent" />
    </div>

    <!-- ============ 1. 统计概览行 ============ -->
    <section class="stats-overview" data-enter aria-label="安全岛统计概览">
      <div class="stat-item">
        <span class="stat-value">{{ stats.totalVisits }}</span>
        <span class="stat-label">总访问</span>
      </div>
      <div class="stat-item">
        <span class="stat-value">{{ stats.weeklyVisits }}</span>
        <span class="stat-label">本周访问</span>
      </div>
      <div class="stat-item">
        <span class="stat-value">{{ stats.totalMinutes }}</span>
        <span class="stat-label">总停留(分钟)</span>
      </div>
      <div class="stat-item">
        <span class="stat-value">{{ stats.totalNotes }}</span>
        <span class="stat-label">释放便签</span>
      </div>
    </section>

    <!-- 安全岛档案（INCR-19）档案概览/驻足节奏/深研修习/温和洞察 -->
    <SanctuaryArchivePanel :logs="logs" :notes="notes" />

    <!-- ============ 2. 呼吸引导（原有） ============ -->
    <div class="breath-guide" data-enter>
      <div
        class="breath-orb"
        :class="{ holding: isHolding }"
        @pointerdown="startHold"
        @pointerup="cancelHold"
        @pointerleave="cancelHold"
        @touchstart.prevent="startHold"
        @touchend.prevent="cancelHold"
      >
        <div class="orb-core" />
        <div class="orb-glow" />
        <div class="orb-ring" />
        <div class="orb-heart" v-if="isHolding">&#9829;</div>
      </div>
    </div>

    <!-- ============ 2.5 安全岛·中枢总览（INCR-389 补挂载孤儿桥接面板 SanctuaryBridgePanel：useSanctuaryBridge 聚合 激活态 sanctuaryState/触发配置 triggerConfig/会话统计 sessionStats/使用建议 recommendations/激活历史 activationHistory 的 安全岛激活中枢态, Sanctuary.vue 原仅直引 useSanctuary+useDesktopSilentOverlay 专项引擎+SanctuaryArchivePanel 档案面板, 桥接层中枢聚合面零呈现, 真缺口） ============ -->
    <SanctuaryBridgePanel />

    <!-- ============ 3. 呼吸练习统计 ============ -->
    <section class="breath-stats" aria-label="呼吸练习统计" v-if="sessionBreathCount > 0">
      <span class="breath-stats-text">呼吸练习 &#183; {{ sessionBreathCount }} 次</span>
    </section>

    <!-- ============ 4. 安全岛状态摘要 ============ -->
    <section class="session-summary" aria-label="当前 session 摘要" v-if="sessionDuration > 0">
      <div class="summary-item">
        <span class="summary-label">本次停留</span>
        <span class="summary-value">{{ formatDuration(sessionDuration) }}</span>
      </div>
      <div class="summary-item" v-if="sessionBreathCount > 0">
        <span class="summary-label">呼吸练习</span>
        <span class="summary-value">{{ sessionBreathCount }} 次</span>
      </div>
      <div class="summary-item" v-if="sessionNotesReleased > 0">
        <span class="summary-label">释放便签</span>
        <span class="summary-value">{{ sessionNotesReleased }} 条</span>
      </div>
    </section>

    <!-- ============ 5. 退出条（原有） ============ -->
    <div v-if="isHolding" class="exit-bar-wrap">
      <div class="exit-bar" :class="{ 'exit-bar--active': isHolding }" />
      <span class="exit-hint">长按片刻，回到前页</span>
    </div>

    <!-- ============ 6. 释放便签（原有） ============ -->
    <Transition name="note-fade">
      <div v-if="showNote" class="release-note">
        <textarea
          ref="noteInputRef"
          v-model="releaseText"
          class="release-textarea"
          placeholder="如果想释放一点什么，可以留在这里&#8230;"
          rows="4"
          autofocus
        aria-label="如果想释放一点什么，可以留在这里" />
        <div class="release-actions">
          <button class="release-btn dissolve-btn" @click="dissolveNote">缓缓放下</button>
          <button class="release-btn keep-btn" @click="keepNote">留在这里</button>
        </div>
      </div>
    </Transition>
    <p class="hf-sr-only" role="status" aria-live="polite" data-test="release-announce">{{ releaseAnnounce }}</p>

    <!-- ============ 7. 已留便签（原有） ============ -->
    <TransitionGroup
      v-if="notes.length > 0"
      name="kept-note-fade"
      tag="section"
      class="kept-notes"
      aria-label="已留在这里的便签"
    >
      <article v-for="note in notes" :key="note.id" class="kept-note-card">
        <p class="kept-note-text">{{ note.text }}</p>
        <span class="kept-note-time">{{ formatNoteTime(note.at) }}</span>
      </article>
    </TransitionGroup>

    <!-- ============ 8. 便签管理 ============ -->
    <section class="note-management" aria-label="便签管理" v-if="notes.length > 0">
      <span class="note-count">便签 &#183; {{ notes.length }} 条</span>
      <button class="clear-notes-btn" @click="confirmClearNotes">清空便签</button>

      <!-- 清空确认弹窗 -->
      <Transition name="confirm-fade">
        <div v-if="showClearConfirm" class="confirm-overlay" @click.self="showClearConfirm = false">
          <div class="confirm-dialog" role="dialog" aria-modal="true" aria-label="清空便签确认">
            <p class="confirm-text">确定清空所有便签吗？</p>
            <p class="confirm-hint">此操作不可撤销</p>
            <div class="confirm-actions">
              <button class="confirm-btn confirm-cancel" @click="showClearConfirm = false">取消</button>
              <button class="confirm-btn confirm-ok" @click="clearNotes">确认清空</button>
            </div>
          </div>
        </div>
      </Transition>
    </section>

    <!-- ============ 9. 访问记录 ============ -->
    <section class="visit-records" aria-label="访问记录" v-if="logs.length > 0">
      <h3 class="visit-records-title">访问记录</h3>
      <div class="visit-records-list">
        <div
          v-for="log in logs.slice(0, 20)"
          :key="log.id"
          class="visit-record-item hf-press"
          :class="{ 'visit-record-item--current': log.id === currentLogId }"
        >
          <span class="visit-record-time">{{ formatVisitTime(log.enterAt) }}</span>
          <span class="visit-record-duration">{{ formatDuration(log.durationSec) }}</span>
          <button
            class="visit-record-delete"
            @click="deleteVisitLog(log.id)"
            :disabled="log.id === currentLogId"
            :title="log.id === currentLogId ? '当前 session 无法删除' : '删除此记录'"
          >
            &#10005;
          </button>
        </div>
      </div>
    </section>

    <!-- ============ 10. 便签触发按钮（原有） ============ -->
    <button v-if="!showNote" class="note-trigger" aria-label="打开释放便签" @click="showNote = true">&#183;</button>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useRuntimeState } from '../resonance/bridges/runtime'
import { useSanctuary } from '../modules/sanctuary'
import { useSanctuaryOverlayControls } from '../modules/sanctuary/use-sanctuary-overlay-controls'
import SanctuaryArchivePanel from '../components/SanctuaryArchivePanel.vue'
import SanctuaryBridgePanel from '../components/SanctuaryBridgePanel.vue'
import IntentBoundaryHint from '../components/IntentBoundaryHint.vue'
import { readIntentFromQuery } from '../modules/writing-intent'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'
import { navigateToRoom } from '../composables/useRoomNavigation'

const { entranceClass } = useViewEntrance()

const router = useRouter()
const route = useRoute()
const runtime = useRuntimeState()
const sanctuaryScrollLocked = ref(false)
// 背景滚动锁：走全站共享引用计数 composable（替代直接改写 body.style）
useBodyScrollLock(sanctuaryScrollLocked)

// 只有从「想写点什么」选了放下这条路才出现；无参 / 非法参数不出现、不展开便签。
const writingIntent = computed(() => {
  const id = readIntentFromQuery(route.query)
  return id === 'release' ? id : null
})

// 安全岛便签与访问记录：持久化已下沉至 useSanctuary()
const { notes, logs, loadNotes, addNote, clearNotes: clearAllNotes, loadLogs, createLog, updateLog, removeLog } = useSanctuary()

// 桌面静默覆盖 UI 控制簇（useSanctuaryOverlayControls 内仍调用 useDesktopSilentOverlay 单一实例）
const {
  isAllowed, isActive, lastError,
  lockModeWantsOverlay, overlayForm, overlayForms,
  showBeacon, showHint, glowIntensity,
  overlayToggleDesc, lockModeDesc,
  onToggleDesktopOverlay, onToggleLockMode, onSelectForm,
  onToggleBeacon, onToggleHint, onIntensityInput, onIntensityChange,
} = useSanctuaryOverlayControls()

// ============================================================
// 呼吸练习统计（在 startHold 前声明）
// ============================================================
const sessionBreathCount = ref(0)
const sessionNotesReleased = ref(0)

// ============================================================
// 原有呼吸球逻辑
// ============================================================
const EXIT_DURATION = 3000
const isHolding = ref(false)
let exitTimer: ReturnType<typeof setTimeout> | null = null

function exitSanctuary() {
  cancelHold()
  runtime.exitSanctuary()
  if (window.history.length > 1) router.back()
  else navigateToRoom('home')
}

function startHold() {
  if (showNote.value || isHolding.value) return
  isHolding.value = true
  sessionBreathCount.value++
  exitTimer = setTimeout(() => {
    exitSanctuary()
  }, EXIT_DURATION)
}

function cancelHold() {
  isHolding.value = false
  if (exitTimer) {
    clearTimeout(exitTimer)
    exitTimer = null
  }
}

// ============================================================
// 原有便签逻辑
// ============================================================
const showNote = ref(false)
const releaseText = ref('')
const noteInputRef = ref<HTMLTextAreaElement | null>(null)

// 便签（释放便签）的加载/持久化已下沉至 useSanctuary()
// 视图仅消费 notes / addNote / clearNotes

function formatNoteTime(iso: string) {
  const date = new Date(iso)
  return `${date.getMonth() + 1}月${date.getDate()}日 ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

const releaseAnnounce = ref('')

async function dissolveNote() {
  const finish = (announce: string) => {
    showNote.value = false
    releaseText.value = ''
    releaseAnnounce.value = announce
  }
  // 减少动效：跳过淡出，立即销毁并播报（设计稿 reduced-motion 验收点落地）。
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (reduceMotion) {
    finish('已放下，内容已立即销毁，未保存。')
    return
  }
  const el = document.querySelector('.release-note') as HTMLElement | null
  if (el) {
    el.style.transition = 'all 1.5s ease-out'
    el.style.opacity = '0'
    el.style.filter = 'blur(12px)'
    el.style.transform = 'translateY(40px)'
  }
  setTimeout(() => finish('已放下，内容已销毁，未保存。'), 1500)
}

function keepNote() {
  const text = releaseText.value.trim()
  if (text) {
    addNote(text)
    sessionNotesReleased.value++
  }
  showNote.value = false
  releaseText.value = ''
}

// ============================================================
// 访问记录与统计（存储 key: hf:sanctuary_logs）
// ============================================================
// 访问记录的加载/持久化已下沉至 useSanctuary()
// 视图保留会话态（currentLogId / 呼吸与便签计数），经 createLog/updateLog/removeLog 写回

const currentLogId = ref('')

function createSessionLog() {
  const log = createLog()
  currentLogId.value = log.id
}

function updateSessionLog() {
  if (!currentLogId.value) return
  const idx = logs.value.findIndex((l) => l.id === currentLogId.value)
  if (idx === -1) return
  const now = Date.now()
  const start = new Date(logs.value[idx].enterAt).getTime()
  updateLog(currentLogId.value, {
    exitAt: new Date().toISOString(),
    durationSec: Math.floor((now - start) / 1000),
    breathCount: sessionBreathCount.value,
    notesReleased: sessionNotesReleased.value,
  })
}

function deleteVisitLog(id: string) {
  removeLog(id)
}

function formatVisitTime(iso: string) {
  const date = new Date(iso)
  const month = date.getMonth() + 1
  const day = date.getDate()
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${month}月${day}日 ${hours}:${minutes}`
}

// 计算统计概览
const stats = computed(() => {
  const allLogs = logs.value
  const totalVisits = allLogs.length

  // 最近 7 天
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
  const weeklyVisits = allLogs.filter((l) => new Date(l.enterAt).getTime() > weekAgo).length

  // 总停留分钟数
  const totalMinutes = Math.round(allLogs.reduce((sum, l) => sum + l.durationSec, 0) / 60)

  // 总释放便签数
  const totalNotes = allLogs.reduce((sum, l) => sum + l.notesReleased, 0)

  return { totalVisits, weeklyVisits, totalMinutes, totalNotes }
})

// ============================================================
// 安全岛状态摘要
// ============================================================
const sessionStartTime = ref(0)
const sessionDuration = ref(0)
let sessionTimerInterval: ReturnType<typeof setInterval> | null = null

function formatDuration(sec: number): string {
  if (sec < 60) return `${sec}秒`
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return s > 0 ? `${m}分${s}秒` : `${m}分钟`
}

// ============================================================
// 便签管理
// ============================================================
const showClearConfirm = ref(false)

// Esc 关闭契约：清空便签确认（Esc = 取消，绝不触发清空）
useEscapeDismiss(() => showClearConfirm.value, () => { showClearConfirm.value = false })

function confirmClearNotes() {
  showClearConfirm.value = true
}

function clearNotes() {
  clearAllNotes()
  showClearConfirm.value = false
}

// ============================================================
// 生命周期
// ============================================================
function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    exitSanctuary()
  }
}

onMounted(() => {
  runtime.enterSanctuary()
  // 宪法死开关：安全岛功能被禁用时即便导航到本视图也不真正进入，立即返回首页，
  // 避免展示一个未激活的「空壳」安全岛。
  if (!runtime.isSanctuaryActive.value) {
    router.replace('/')
    return
  }
  loadNotes()
  loadLogs()
  createSessionLog()
  // 选了「写完就放下」的用户：直接展开释放便签，但仍由他决定消散还是留下。
  if (writingIntent.value === 'release') {
    releaseAnnounce.value = ''
    showNote.value = true
  }

  sessionStartTime.value = Date.now()
  sessionTimerInterval = setInterval(() => {
    sessionDuration.value = Math.floor((Date.now() - sessionStartTime.value) / 1000)
  }, 1000)

  sanctuaryScrollLocked.value = true
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  cancelHold()
  updateSessionLog()
  runtime.exitSanctuary()
  sanctuaryScrollLocked.value = false
  window.removeEventListener('keydown', handleKeydown)
  if (sessionTimerInterval) {
    clearInterval(sessionTimerInterval)
    sessionTimerInterval = null
  }
})
</script>

<style scoped>
/* ================================================================
   安全岛 - 视觉语言：深夜温暖房间 · 庇护所 · 暖琥珀色包裹
   CSS 变量
   ================================================================ */
.sanctuary {
  --accent: var(--accent);
  --accent-light: #e8c8a8;
  --accent-dark: #a08060;
  --bg-deep: #0d0a08;
  --bg-warm: #120e0a;
  --text-primary: rgba(220, 200, 180, 0.8);
  --text-secondary: rgba(200, 180, 160, 0.85);
  --text-muted: rgba(160, 130, 100, 0.9);
  --glow-soft: 0 0 20px rgba(var(--accent-rgb), 0.12);
  --glow-medium: 0 0 40px rgba(var(--accent-rgb), 0.18);
  --glow-strong: 0 0 60px rgba(var(--accent-rgb), 0.25);
  --border-subtle: rgba(var(--accent-rgb), 0.1);
  --border-visible: rgba(var(--accent-rgb), 0.2);
  --border-strong: rgba(var(--accent-rgb), 0.35);

  position: fixed;
  inset: 0;
  z-index: var(--hf-z-overlay);
  background: transparent;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  user-select: none;
}

/* ================================================================
   环境氛围层
   ================================================================ */

/* --- 暗角 vignette：四周向中心渐暗，形成"被包裹"感 --- */
.ambient-vignette {
  position: absolute;
  inset: 0;
  z-index: var(--hf-z-base);
  pointer-events: none;
  background: radial-gradient(
    ellipse 80% 70% at 50% 50%,
    transparent 0%,
    rgba(5, 3, 2, 0.3) 40%,
    rgba(5, 3, 2, 0.55) 65%,
    rgba(3, 2, 1, 0.8) 85%,
    rgba(var(--hf-black-rgb), 0.95) 100%
  );
}

/* --- 暖色中心光晕：深夜房间的一盏灯 --- */
.ambient-warm-light {
  position: absolute;
  inset: 0;
  z-index: var(--hf-z-base);
  pointer-events: none;
  background: radial-gradient(
    ellipse 60% 55% at 50% 48%,
    rgba(var(--accent-rgb), 0.06) 0%,
    rgba(var(--accent-rgb), 0.03) 25%,
    rgba(180, 140, 100, 0.015) 50%,
    transparent 75%
  );
  animation: ambient-light-pulse 8s var(--hf-ease-in-out) infinite;
}

/* --- 墙壁微光纹理 --- */
.ambient-wall-texture {
  position: absolute;
  inset: 0;
  z-index: var(--hf-z-base);
  pointer-events: none;
  opacity: 0.25;
  background-image:
    /* 水平微纹理 */ repeating-linear-gradient(
      0deg,
      transparent,
      transparent 2px,
      rgba(var(--accent-rgb), 0.004) 2px,
      rgba(var(--accent-rgb), 0.004) 4px
    ),
    /* 垂直微纹理 */ repeating-linear-gradient(
      90deg,
      transparent,
      transparent 4px,
      rgba(var(--accent-rgb), 0.003) 4px,
      rgba(var(--accent-rgb), 0.003) 6px
    ),
    /* 大范围墙面斑驳 */ repeating-radial-gradient(
      circle at 20% 30%,
      transparent 0,
      transparent 30px,
      rgba(var(--accent-rgb), 0.008) 30px,
      rgba(var(--accent-rgb), 0.008) 31px
    ),
    repeating-radial-gradient(
      circle at 80% 70%,
      transparent 0,
      transparent 50px,
      rgba(var(--accent-rgb), 0.006) 50px,
      rgba(var(--accent-rgb), 0.006) 51px
    );
}

/* ================================================================
   0. 退出按钮 - 柔和温暖
   ================================================================ */
.exit-btn {
  position: fixed;
  top: 28px;
  right: 28px;
  z-index: calc(var(--hf-z-local) + 40);
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border: 1px solid var(--border-subtle);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--bg-deepest-rgb), 0.55);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  color: var(--text-secondary);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-2xl) var(--hf-ease-base);
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.3);
}

.exit-btn:hover {
  background: rgba(var(--accent-rgb), 0.08);
  border-color: var(--border-visible);
  color: var(--text-secondary);
  box-shadow: 0 2px 20px rgba(var(--accent-rgb), 0.06), var(--glow-soft);
}

.exit-btn-icon {
  font-size: var(--hf-icon-micro);
  transition: transform var(--hf-motion-xl) var(--hf-ease-base);
}

.exit-btn:hover .exit-btn-icon {
  transform: translateX(-2px);
}

/* ================================================================
   0.5 桌面静默覆盖开关
   ================================================================ */
.desktop-overlay-card {
  position: fixed;
  top: 28px;
  left: 28px;
  z-index: calc(var(--hf-z-local) + 40);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md) var(--hf-s-lg);
  width: 240px;
  border-radius: var(--hf-r-lg);
  border: 1px solid var(--border-subtle);
  background: rgba(var(--bg-deepest-rgb), 0.55);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.3);
  transition: border-color var(--hf-motion-2xl) var(--hf-ease-base), box-shadow var(--hf-motion-2xl) var(--hf-ease-base);
}

.desktop-overlay-card:hover {
  border-color: var(--border-visible);
  box-shadow: 0 2px 20px rgba(var(--accent-rgb), 0.06), var(--glow-soft);
}

.doc-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-md);
}

.doc-row--sub {
  margin-top: var(--hf-s-xs);
  padding-top: var(--hf-s-md);
  border-top: 1px solid var(--border-subtle);
}

.doc-row--form {
  margin-top: var(--hf-s-xs);
  padding-top: var(--hf-s-md);
  border-top: 1px solid var(--border-subtle);
  flex-wrap: wrap;
}

.doc-row--content {
  margin-top: var(--hf-s-xs);
  padding-top: var(--hf-s-md);
  border-top: 1px solid var(--border-subtle);
}

.doc-row--intensity {
  align-items: center;
}

.doc-range {
  flex-shrink: 0;
  width: 110px;
  height: 4px;
  -webkit-appearance: none;
  appearance: none;
  background: rgba(var(--accent-rgb), 0.15);
  border-radius: var(--hf-r-pill);
  outline: none;
  cursor: pointer;
}

.doc-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--accent-light);
  box-shadow: 0 0 8px rgba(var(--accent-rgb), 0.4);
}

.doc-range::-moz-range-thumb {
  width: 14px;
  height: 14px;
  border: none;
  border-radius: 50%;
  background: var(--accent-light);
  box-shadow: 0 0 8px rgba(var(--accent-rgb), 0.4);
}

.doc-range:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.form-seg {
  display: flex;
  gap: var(--hf-s-xs);
  width: 100%;
  margin-top: var(--hf-s-sm);
}

.form-seg__item {
  flex: 1 1 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xs) var(--hf-s-xs);
  font-size: var(--hf-f-micro);
  color: var(--text-muted);
  background: rgba(var(--accent-rgb), 0.05);
  border: 1px solid var(--border-subtle);
  border-radius: var(--hf-r-sm);
  cursor: pointer;
  transition: border-color var(--hf-motion-xl) var(--hf-ease-base), background var(--hf-motion-xl) var(--hf-ease-base), color var(--hf-motion-xl) var(--hf-ease-base), transform calc(calc(var(--hf-motion-sm) + 10ms) / var(--hf-animate-speed, 1)) var(--hf-ease-smooth);
}

.form-seg__item:hover:not(:disabled) {
  border-color: var(--border-visible);
  color: var(--text-secondary);
}

.form-seg__item--on {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--text-secondary);
}

.form-seg__item:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.form-seg__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  box-shadow: 0 0 6px currentColor;
  flex-shrink: 0;
}

.form-seg__label {
  white-space: nowrap;
}

.doc-text {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  min-width: 0;
}

.doc-title {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  letter-spacing: 1px;
}

.doc-desc {
  font-size: var(--hf-f-micro);
  color: var(--text-muted);
  line-height: 1.4;
}

.doc-toggle {
  flex-shrink: 0;
  position: relative;
  width: 42px;
  height: 24px;
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--border-subtle);
  background: rgba(var(--accent-rgb), 0.06);
  cursor: pointer;
  padding: 0;
  transition: all var(--hf-motion-xl) var(--hf-ease-base);
}

.doc-toggle--disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.doc-toggle--on {
  background: rgba(var(--accent-rgb), 0.25);
  border-color: var(--border-visible);
}

.doc-knob {
  position: absolute;
  top: 50%;
  left: 3px;
  transform: translateY(-50%);
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--text-secondary);
  transition: all var(--hf-motion-xl) var(--hf-ease-base);
}

.doc-toggle--on .doc-knob {
  left: 21px;
  background: var(--accent-light);
  box-shadow: 0 0 10px rgba(var(--accent-rgb), 0.4);
}

.doc-error {
  font-size: var(--hf-f-micro);
  color: rgba(var(--hf-ink-warm-200-120-100-rgb), 0.6);
  margin: 0;
}

/* 从分流器来时的边界提示：浮在统计行上方，不挤动呼吸球 */
.sanctuary-intent-hint {
  position: fixed;
  top: calc(var(--hf-s-3xl) + 58px);
  left: 50%;
  transform: translateX(-50%);
  width: min(720px, calc(100vw - 48px));
  z-index: calc(var(--hf-z-local) + 10);
}

@media (max-width: 639px) {
  .sanctuary-intent-hint {
    top: calc(var(--hf-s-5xl) + 76px);
    width: calc(100vw - 24px);
  }
}

/* ================================================================
   1. 统计概览行 - 发光边框 + 悬浮效果
   ================================================================ */
.stats-overview {
  position: fixed;
  top: var(--hf-s-3xl);
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  gap: var(--hf-s-3xl);
  z-index: var(--hf-z-local);
}

.stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  border: 1px solid var(--border-subtle);
  background: rgba(13, 10, 8, 0.4);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  transition: all var(--hf-motion-2xl) var(--hf-ease-base);
  cursor: default;
  position: relative;
  overflow: hidden;
}

/* 统计卡片顶部微光 */
.stat-item::before {
  content: '';
  position: absolute;
  top: -1px;
  left: 20%;
  right: 20%;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(var(--accent-rgb), 0.2),
    transparent
  );
  opacity: 0;
  transition: opacity var(--hf-motion-3xl) var(--hf-ease-base);
}

.stat-item:hover {
  border-color: var(--border-visible);
  background: rgba(20, 15, 12, 0.5);
  transform: translateY(-2px);
  box-shadow: var(--hf-shadow-lg), var(--glow-soft);
}

.stat-item:hover::before {
  opacity: 1;
}

.stat-value {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-light);
  color: var(--text-secondary);
  letter-spacing: 1px;
  transition: color var(--hf-motion-2xl) var(--hf-ease-base), text-shadow var(--hf-motion-2xl) var(--hf-ease-base);
}

.stat-item:hover .stat-value {
  color: var(--accent-light);
  text-shadow: 0 0 12px rgba(var(--accent-rgb), 0.15);
}

.stat-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  letter-spacing: 1px;
  text-transform: uppercase;
  transition: color var(--hf-motion-2xl) var(--hf-ease-base);
}

.stat-item:hover .stat-label {
  color: rgba(var(--accent-text-rgb), 0.85);
}

/* ================================================================
   2. 呼吸引导 - 增强发光 · 心跳 · 旋转环
   ================================================================ */
.breath-guide {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-3xl);
  z-index: calc(var(--hf-z-local) - 5);
}

.breath-orb {
  position: relative;
  width: 80px;
  height: 80px;
  cursor: pointer;
  touch-action: none;
}

/* --- orb-core: 多层发光核心 --- */
.orb-core {
  position: absolute;
  inset: 22%;
  border-radius: 50%;
  background: radial-gradient(
    circle at 42% 38%,
    rgba(232, 200, 168, 0.5) 0%,
    rgba(var(--accent-rgb), 0.35) 30%,
    rgba(160, 120, 80, 0.15) 70%,
    transparent 100%
  );
  box-shadow:
    0 0 15px rgba(var(--accent-rgb), 0.08),
    inset 0 0 20px rgba(var(--accent-rgb), 0.04);
  transition: transform var(--hf-motion-xl), background var(--hf-motion-3xl), box-shadow var(--hf-motion-3xl);
  animation: sanctuary-core 6s var(--hf-ease-in-out) infinite;
}

/* orb-core 伪元素：额外内层光晕 */
.orb-core::before {
  content: '';
  position: absolute;
  inset: 15%;
  border-radius: 50%;
  background: radial-gradient(
    circle at 45% 40%,
    rgba(232, 200, 168, 0.3) 0%,
    transparent 70%
  );
  animation: orb-inner-pulse 3s var(--hf-ease-in-out) infinite;
}

/* orb-core 伪元素：外发光层 */
.orb-core::after {
  content: '';
  position: absolute;
  inset: -30%;
  border-radius: 50%;
  background: radial-gradient(
    circle at 50% 50%,
    rgba(var(--accent-rgb), 0.06) 0%,
    transparent 70%
  );
}
.orb-core::after,
.orb-glow {
  animation: sanctuary-glow 6s var(--hf-ease-in-out) infinite;
}

.breath-orb.holding .orb-core {
  background: radial-gradient(
    circle at 42% 38%,
    rgba(240, 215, 190, 0.6) 0%,
    rgba(var(--accent-rgb), 0.45) 30%,
    rgba(180, 140, 100, 0.25) 70%,
    transparent 100%
  );
  box-shadow:
    0 0 30px rgba(var(--accent-rgb), 0.15),
    0 0 60px rgba(var(--accent-rgb), 0.08),
    inset 0 0 30px rgba(var(--accent-rgb), 0.08);
}

/* --- orb-glow: 扩大光晕，呼吸动画 --- */
.orb-glow {
  position: absolute;
  inset: -60%;
  border-radius: 50%;
  background: radial-gradient(
    circle at 50% 50%,
    rgba(var(--accent-rgb), 0.06) 0%,
    rgba(var(--accent-rgb), 0.03) 30%,
    transparent 70%
  );
  filter: blur(4px);
}

.breath-orb.holding .orb-glow {
  background: radial-gradient(
    circle at 50% 50%,
    rgba(var(--accent-rgb), 0.12) 0%,
    rgba(var(--accent-rgb), 0.06) 30%,
    transparent 70%
  );
}

/* --- orb-ring: 旋转光环 --- */
.orb-ring {
  position: absolute;
  inset: -20%;
  border-radius: 50%;
  border: 0.5px solid rgba(var(--accent-rgb), 0.1);
  box-shadow:
    0 0 8px rgba(var(--accent-rgb), 0.04),
    inset 0 0 8px rgba(var(--accent-rgb), 0.02);
  animation: orb-ring-rotate 20s var(--hf-ease-linear) infinite;
}

/* orb-ring 第二个环（伪元素） */
.orb-ring::before {
  content: '';
  position: absolute;
  inset: -8%;
  border-radius: 50%;
  border: 0.5px solid rgba(var(--accent-rgb), 0.06);
  animation: orb-ring-rotate 15s var(--hf-ease-linear) infinite reverse;
}

.breath-orb.holding .orb-ring {
  border-color: rgba(var(--accent-rgb), 0.2);
  box-shadow:
    0 0 12px rgba(var(--accent-rgb), 0.08),
    inset 0 0 12px rgba(var(--accent-rgb), 0.04);
}

/* --- orb-heart: 温暖心跳 --- */
.orb-heart {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hf-f-xl);
  color: rgba(var(--accent-text-rgb), 0.85);
  text-shadow: 0 0 12px rgba(var(--accent-rgb), 0.2);
  animation: heart-beat calc(var(--hf-motion-3xl) + 200ms) var(--hf-ease-in-out) infinite;
  z-index: calc(var(--hf-z-local) - 8);
}

/* ================================================================
   3. 呼吸练习统计
   ================================================================ */
.breath-stats {
  margin-top: var(--hf-s-2xl);
  text-align: center;
  z-index: calc(var(--hf-z-local) - 5);
}

.breath-stats-text {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  letter-spacing: 2px;
}

/* ================================================================
   4. 安全岛状态摘要
   ================================================================ */
.session-summary {
  margin-top: var(--hf-s-lg);
  display: flex;
  gap: var(--hf-s-2xl);
  align-items: center;
  z-index: calc(var(--hf-z-local) - 5);
}

.summary-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
}

.summary-label {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  letter-spacing: 1px;
}

.summary-value {
  font-size: var(--hf-f-sm);
  color: var(--text-secondary);
  font-weight: var(--hf-fw-light);
}

/* ================================================================
   5. 退出条
   ================================================================ */
.exit-bar-wrap {
  position: fixed;
  bottom: 60px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-sm);
  z-index: calc(var(--hf-z-local) - 5);
}

.exit-bar {
  height: 2px;
  background: linear-gradient(90deg, transparent, var(--accent), transparent);
  border-radius: var(--hf-r-hair);
  min-width: 4px;
  max-width: 200px;
  width: 0;
  box-shadow: 0 0 6px rgba(var(--accent-rgb), 0.15);
}

.exit-bar--active {
  animation: exit-progress 3s var(--hf-ease-linear) forwards;
}

@keyframes exit-progress {
  from { width: 0; }
  to { width: 200px; }
}

.exit-hint {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

/* ================================================================
   6. 释放便签
   ================================================================ */
.note-trigger {
  position: fixed;
  bottom: 30px;
  /* P1 修复：原 bottom:28 right:28 与右下角「访问记录」面板首条删除钮（visit-record-delete）争角互压，
     删除钮被遮不可点。改到屏幕底部居中（与释放便签编辑器同锚点、语义一致），彻底避开记录面板。
     居中用 margin-left 而非 transform，避免与 hover 的 transform:scale 冲突。 */
  left: 50%;
  margin-left: -18px;
  width: 36px;
  height: 36px;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--hf-f-xl);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--hf-motion-2xl) var(--hf-ease-base);
  border-radius: 50%;
  z-index: calc(var(--hf-z-local) - 5);
}

.note-trigger:hover {
  color: var(--accent-text);
  text-shadow: 0 0 12px rgba(var(--accent-rgb), 0.2);
  transform: scale(1.15);
}

.release-note {
  position: fixed;
  bottom: 100px;
  left: 50%;
  transform: translateX(-50%);
  width: 320px;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  z-index: var(--hf-z-local);
}

.release-textarea {
  width: 100%;
  padding: var(--hf-s-lg);
  border: 1px solid var(--border-subtle);
  border-radius: var(--hf-r-lg);
  background: rgba(13, 10, 8, 0.85);
  color: var(--text-primary);
  font-size: var(--hf-f-base);
  font-family: inherit;
  line-height: 1.6;
  resize: none;
  outline: none;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.3);
  transition: border-color var(--hf-motion-2xl) var(--hf-ease-base), box-shadow var(--hf-motion-2xl) var(--hf-ease-base);
}

.release-textarea:focus {
  border-color: var(--border-visible);
  box-shadow: 0 4px 32px rgba(0, 0, 0, 0.35), var(--glow-soft);
}

.release-textarea::placeholder {
  color: rgba(var(--hf-ink-warm-160-130-100-rgb), 0.25);
}

.release-actions {
  display: flex;
  gap: var(--hf-s-sm);
  justify-content: flex-end;
}

.release-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-badge);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  border: 1px solid;
  font-family: inherit;
  transition: all var(--hf-motion-xl) var(--hf-ease-base);
}

.dissolve-btn {
  background: transparent;
  border-color: var(--border-subtle);
  color: var(--text-secondary);
}

.dissolve-btn:hover {
  border-color: var(--border-visible);
  color: var(--text-secondary);
  background: rgba(var(--accent-rgb), 0.04);
}

.keep-btn {
  background: rgba(var(--accent-rgb), 0.08);
  border-color: var(--border-visible);
  color: var(--accent-dark);
}

.keep-btn:hover {
  background: rgba(var(--accent-rgb), 0.15);
  border-color: var(--border-strong);
  color: var(--accent-light);
  box-shadow: var(--glow-soft);
}

/* ================================================================
   7. 已留便签 - 纸片质感 · 边缘发光
   ================================================================ */
.kept-notes {
  position: fixed;
  left: calc(var(--sidebar-w, 220px) + 24px);
  bottom: var(--hf-s-2xl);
  width: min(320px, calc(100vw - 96px));
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  z-index: calc(var(--hf-z-local) - 5);
  pointer-events: none;
}

.kept-note-card {
  position: relative;
  padding: var(--hf-s-lg) var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  border: 1px solid var(--border-subtle);
  background: linear-gradient(
    165deg,
    rgba(30, 22, 16, 0.92) 0%,
    rgba(18, 14, 10, 0.95) 50%,
    rgba(13, 10, 8, 0.97) 100%
  );
  box-shadow:
    0 18px 48px rgba(var(--hf-black-rgb), 0.28),
    0 0 12px rgba(var(--accent-rgb), 0.03);
  pointer-events: auto;
  overflow: hidden;
  animation: note-card-appear var(--hf-motion-3xl) var(--hf-ease-out);
}

/* 纸片顶部边缘微光 */
.kept-note-card::before {
  content: '';
  position: absolute;
  top: 0;
  left: 10%;
  right: 10%;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(var(--accent-rgb), 0.12),
    transparent
  );
}

/* 纸片纹理 overlay */
.kept-note-card::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: var(--hf-r-lg);
  pointer-events: none;
  background-image: repeating-linear-gradient(
    0deg,
    transparent,
    transparent 3px,
    rgba(var(--accent-rgb), 0.005) 3px,
    rgba(var(--accent-rgb), 0.005) 4px
  );
  opacity: 0.3;
}

.kept-note-card:hover {
  border-color: var(--border-visible);
  box-shadow:
    0 20px 56px rgba(var(--hf-black-rgb), 0.32),
    0 0 20px rgba(var(--accent-rgb), 0.05);
}

.kept-note-text {
  position: relative;
  z-index: var(--hf-z-raised);
  font-size: var(--hf-f-sm);
  line-height: 1.7;
  color: var(--text-primary);
  white-space: pre-wrap;
  word-break: break-word;
}

.kept-note-time {
  display: block;
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  position: relative;
  z-index: var(--hf-z-raised);
}

/* ================================================================
   8. 便签管理
   ================================================================ */
.note-management {
  position: fixed;
  left: calc(var(--sidebar-w, 220px) + 24px);
  bottom: calc(80px + env(safe-area-inset-bottom, 0px));
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  z-index: calc(var(--hf-z-local) - 4);
}

/* 移动端：固定浮层避让 56px 底栏，否则被底栏遮住形成割裂 */
@media (max-width: 639px) {
  .kept-notes {
    bottom: calc(56px + 12px + 56px);
  }
  .note-management {
    bottom: calc(56px + 12px);
  }
}

.note-count {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  letter-spacing: 1px;
}

.clear-notes-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xs) var(--hf-s-md);
  border: 0.5px solid var(--border-subtle);
  border-radius: var(--hf-r-md);
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--hf-f-micro);
  cursor: pointer;
  transition: all var(--hf-motion-xl);
  letter-spacing: 1px;
  font-family: inherit;

  min-height: var(--hf-ctrl-mini);
}

.clear-notes-btn:hover {
  border-color: rgba(var(--danger-rgb), .25);
  color: rgba(var(--hf-ink-warm-200-120-100-rgb), 0.5);
}

/* 清空确认弹窗 */
.confirm-overlay {
  position: fixed;
  inset: 0;
  background: rgba(5, 3, 2, 0.65);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: var(--hf-z-panel);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}

.confirm-dialog {
  background: linear-gradient(
    165deg,
    rgba(30, 22, 16, 0.96) 0%,
    rgba(13, 10, 8, 0.98) 100%
  );
  border: 1px solid var(--border-subtle);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-2xl) var(--hf-s-3xl);
  max-height: 86vh;
  overflow-y: auto;
  width: 280px;
  text-align: center;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.4), var(--glow-soft);
}

.confirm-text {
  font-size: var(--hf-f-base);
  color: var(--text-secondary);
  margin: 0 0 var(--hf-s-xs);
}

.confirm-hint {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  margin: 0 0 var(--hf-s-xl);
}

.confirm-actions {
  display: flex;
  gap: var(--hf-s-sm);
  justify-content: center;
}

.confirm-btn {
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-badge);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  border: 1px solid;
  transition: all var(--hf-motion-xl);
  font-family: inherit;
}

.confirm-cancel {
  background: transparent;
  border-color: var(--border-subtle);
  color: var(--text-secondary);
}

.confirm-cancel:hover {
  border-color: var(--border-visible);
  color: var(--text-secondary);
}

.confirm-ok {
  background: rgba(180, 80, 60, 0.1);
  border-color: rgba(180, 80, 60, 0.2);
  color: rgba(var(--hf-ink-warm-200-120-100-rgb), 0.5);
}

.confirm-ok:hover {
  background: rgba(180, 80, 60, 0.2);
  border-color: rgba(180, 80, 60, 0.35);
  color: rgba(220, 140, 120, 0.7);
}

/* ================================================================
   9. 访问记录
   ================================================================ */
.visit-records {
  position: fixed;
  right: var(--hf-s-2xl);
  bottom: var(--hf-s-2xl);
  width: 200px;
  max-height: 40vh;
  display: flex;
  flex-direction: column;
  z-index: calc(var(--hf-z-local) - 5);
  pointer-events: none;
}

.visit-records-title {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  letter-spacing: 2px;
  text-transform: uppercase;
  margin: 0 0 var(--hf-s-sm);
  font-weight: var(--hf-fw-regular);
}

.visit-records-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  overflow-y: auto;
  pointer-events: auto;
  padding-right: var(--hf-s-xs);
}

.visit-records-list::-webkit-scrollbar {
  width: 2px;
}

.visit-records-list::-webkit-scrollbar-track {
  background: transparent;
}

.visit-records-list::-webkit-scrollbar-thumb {
  background: rgba(var(--accent-rgb), 0.08);
  border-radius: var(--hf-r-hair);
}

.visit-record-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--bg-deepest-rgb), 0.3);
  transition: background var(--hf-motion-xl), border-color var(--hf-motion-xl), transform calc(calc(var(--hf-motion-sm) + 10ms) / var(--hf-animate-speed, 1)) var(--hf-ease-smooth);
  border: 0.5px solid transparent;
}

.visit-record-item:hover {
  background: rgba(var(--accent-rgb), 0.04);
  border-color: var(--border-subtle);
}

.visit-record-item--current {
  border-left: 2px solid var(--border-visible);
  background: rgba(var(--accent-rgb), 0.03);
}

.visit-record-time {
  font-size: var(--hf-f-micro);
  color: var(--text-secondary);
  flex-shrink: 0;
}

.visit-record-duration {
  font-size: var(--hf-f-micro);
  color: rgba(200, 180, 160, 0.9);
  flex: 1;
  text-align: right;
}

.visit-record-delete {
  width: 14px;
  height: 14px;
  border: none;
  background: transparent;
  color: rgba(var(--hf-ink-warm-160-130-100-rgb), 0.38);
  font-size: var(--hf-f-micro);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: color var(--hf-motion-xl);
  padding: 0;
  flex-shrink: 0;

  min-height: var(--hf-ctrl-mini);
  min-width: 24px;
}

.visit-record-delete:not(:disabled):hover {
  color: rgba(var(--hf-ink-warm-200-120-100-rgb), 0.5);
}

.visit-record-delete:disabled {
  cursor: not-allowed;
  opacity: 0.3;
}

/* ================================================================
   过渡动画（原有）
   ================================================================ */
.note-fade-enter-active {
  transition: all var(--hf-motion-2xl) var(--hf-ease-out);
}

.note-fade-leave-active {
  transition: all 1.5s var(--hf-ease-out);
}

.note-fade-enter-from {
  opacity: 0;
  transform: translateX(-50%) translateY(20px);
}

.note-fade-leave-to {
  opacity: 0;
  filter: blur(12px);
  transform: translateX(-50%) translateY(40px);
}

.kept-note-fade-enter-active,
.kept-note-fade-leave-active {
  transition: all var(--hf-motion-2xl) var(--hf-ease-base);
}

.kept-note-fade-enter-from,
.kept-note-fade-leave-to {
  opacity: 0;
  transform: translateY(12px);
}

.confirm-fade-enter-active,
.confirm-fade-leave-active {
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.confirm-fade-enter-from,
.confirm-fade-leave-to {
  opacity: 0;
}

.confirm-fade-enter-from .confirm-dialog,
.confirm-fade-leave-to .confirm-dialog {
  transform: scale(0.92);
}

/* ================================================================
   关键帧动画
   ================================================================ */

/* 呼吸核心脉动 */
@keyframes sanctuary-core {
  0%, 100% {
    transform: scale(0.85);
  }
  50% {
    transform: scale(1.1);
  }
}

/* 光晕呼吸 */
@keyframes sanctuary-glow {
  0%, 100% {
    transform: scale(0.8);
    opacity: 0.3;
  }
  50% {
    transform: scale(1.3);
    opacity: 0.7;
  }
}

/* 内层光晕微脉动 */
@keyframes orb-inner-pulse {
  0%, 100% {
    opacity: 0.3;
    transform: scale(0.9);
  }
  50% {
    opacity: 0.6;
    transform: scale(1.15);
  }
}

/* 光环旋转 */
@keyframes orb-ring-rotate {
  0% {
    transform: rotate(0deg);
  }
  100% {
    transform: rotate(360deg);
  }
}

/* 心跳 */
@keyframes heart-beat {
  0%, 100% {
    transform: scale(1);
  }
  15% {
    transform: scale(1.3);
  }
  30% {
    transform: scale(1);
  }
}

/* 环境暖光微脉动 */
@keyframes ambient-light-pulse {
  0%, 100% {
    opacity: 0.6;
  }
  50% {
    opacity: 0.9;
  }
}

/* 便签卡片出现动画 */
@keyframes note-card-appear {
  0% {
    opacity: 0;
    transform: translateY(10px) scale(0.98);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

/* ================================================================
   响应式
   ================================================================ */
@media (max-width: 639px) {
  /* 移动端：安全岛全屏重排 */
  .exit-btn {
    top: var(--hf-s-5xl);
    right: var(--hf-s-md);
    padding: var(--hf-s-xs) var(--hf-s-md);
    font-size: var(--hf-f-xs);
  }

  .exit-btn-icon {
    font-size: var(--hf-icon-micro);
  }

  .exit-btn-label {
    display: none;
  }

  .stats-overview {
    top: var(--hf-s-5xl);
    left: var(--hf-s-md);
    right: var(--hf-s-md);
    transform: none;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--hf-s-xs);
  }

  .stat-item {
    min-width: 0;
    padding: var(--hf-s-xs) var(--hf-s-xxs);
    border-radius: var(--hf-r-md);
  }

  .stat-value {
    font-size: var(--hf-f-base);
  }

  .stat-label {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--hf-f-micro, 10px);
  }

  .breath-orb {
    width: 60px;
    height: 60px;
  }

  .breath-stats {
    margin-top: var(--hf-s-lg);
  }

  .breath-stats-text {
    font-size: var(--hf-f-micro);
  }

  .session-summary {
    gap: var(--hf-s-lg);
    margin-top: var(--hf-s-md);
  }

  .summary-value {
    font-size: var(--hf-f-xs);
  }

  .summary-label {
    font-size: var(--hf-f-micro);
  }

  .exit-bar-wrap {
    bottom: var(--hf-s-5xl);
  }

  .exit-hint {
    font-size: var(--hf-f-micro);
  }

  .note-trigger {
    /* P2 修复：原 bottom:20px 与右下浮岛（bar-back/bar-add）争角互压，被盖不可点。
       上移到底栏竖向占位之上（--nav-safe-bottom≈86px + 安全区），与底栏错开。 */
    bottom: calc(var(--nav-safe-bottom, 86px) + env(safe-area-inset-bottom, 0px));
    left: auto;
    right: var(--hf-s-lg);
    margin-left: 0;
    font-size: var(--hf-f-md);
  }

  .release-note {
    bottom: calc(var(--nav-safe-bottom, 86px) + env(safe-area-inset-bottom, 0px));
    width: calc(100vw - 32px);
  }

  .release-textarea {
    padding: var(--hf-s-md);
    font-size: var(--hf-f-sm);
  }

  .kept-notes {
    left: var(--hf-s-md);
    bottom: var(--hf-s-md);
    width: calc(100vw - 24px);
    max-height: 30vh;
  }

  .kept-note-card {
    padding: var(--hf-s-md) var(--hf-s-md);
    border-radius: var(--hf-r-md);
  }

  .kept-note-text {
    font-size: var(--hf-f-xs);
  }

  .kept-note-time {
    font-size: var(--hf-f-micro);
  }

  .note-management {
    left: var(--hf-s-md);
    bottom: var(--hf-s-6xl);
  }

  .visit-records {
    display: none;
  }

  .desktop-overlay-card {
    top: var(--hf-s-5xl);
    left: var(--hf-s-md);
    right: 52px;
    width: auto;
    padding: var(--hf-s-sm) var(--hf-s-md);
  }

  .doc-title {
    font-size: var(--hf-f-xs);
  }

  .doc-desc {
    font-size: var(--hf-f-micro);
  }
}
/* W2 第45批：.sanctuary 局部文字令牌此前**无浅底覆写**，导致深底暖墨值
   （rgba(200,180,160,.6) / rgba(160,130,100,.4)）在浅底原样生效 ⇒ 浅底 doc-title 1.74 / doc-desc 1.13。
   此处按浅底语义改用全局深墨版；深底取值由上方的局部令牌定义控制，两者互不影响。 */
[data-bg="light"] .sanctuary {
  --text-secondary: rgba(31, 27, 22, 0.85);
  --text-muted: rgba(31, 27, 22, 0.85);
  /* 全局 --bg-deepest-rgb 浅底未翻转（仍 10,8,6）⇒ 卡片底 rgba(10,8,6,0.55) 压浅底成中灰
     rgb(116,114,110)，深墨压中灰仅 3.57（物理无解）。此处局部翻成近白：三处
     rgba(var(--bg-deepest-rgb),α) 自动跟随 ⇒ 浅底卡片底变浅色面板，深墨文字达标；
     深底取值由上方 .sanctuary 定义控制 ⇒ 深底逐像素不变。 */
  --bg-deepest-rgb: 255, 255, 255;
}

/* W2 sanctuary：scope map 把 visit-record-duration 误挂 SanctuaryBridgePanel.vue；
   grep 唯一真源在此文件，模板 text="0秒" 正对失败项。深底 base 不动，
   浅底暖墨 0.45 → 0.9（实测 bg rgb(239,236,235)：2.41 → 7.81） */
[data-bg="light"] .visit-record-duration { color: rgba(var(--hf-ink-warm-62-52-40-rgb), 0.9); }
</style>