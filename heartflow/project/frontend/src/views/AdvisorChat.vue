<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance achat">
    <!-- 统一房间壳层：RoomLayout 提供标准化头部——幕僚头像入 #ornament（标题左伴位）、
         姓名即标题、角色为眉标、好感度徽章入 #actions、返回入口入 #breadcrumb -->
    <RoomLayout
      :title="advisorProfile?.name ?? '幕僚对话'"
      :kicker="advisorProfile ? (roleLabel || '幕僚') + ' · 对话' : ''"
      data-enter
    >
      <template #breadcrumb>
        <button class="achat-back-btn" @click="goBack">← 返回</button>
      </template>
      <template #ornament v-if="advisorProfile">
        <div class="achat-avatar" :style="avatarStyle">
          <span class="achat-avatar-icon">{{ roleIcon }}</span>
        </div>
      </template>
      <template #actions v-if="advisorProfile">
        <div class="achat-affinity-badge" :style="affinityBadgeStyle">
          {{ affinityTier }}
        </div>
      </template>

      <!-- 对话区域 -->
      <div class="achat-conversation" ref="chatContainerRef">
        <div v-if="!advisorProfile" class="achat-invalid">
          <span class="achat-invalid-icon">⚠️</span>
          <p class="achat-invalid-title">无效的幕僚 ID</p>
          <p class="achat-invalid-desc">该幕僚不存在或已被移除，无法开始对话。</p>
          <button class="achat-invalid-back" @click="goBack">返回幕僚列表</button>
        </div>
        <EmptyState v-else-if="chatMessages.length === 0" icon="💬" :title="`开始与 ${advisorProfile?.name ?? '幕僚'} 对话`" :glow="false" cta-label="" />
        <!-- 对话分身档案（INCR-08：DeepSeek/Kimi 式分身画像） -->
        <AdvisorChatArchivePanel :advisor-id="advisorId" />
        <div
          v-for="(msg, idx) in chatMessages"
          :key="msg.id"
          class="achat-msg"
          :class="msg.direction === 'advisor_says' ? 'achat-msg--advisor' : 'achat-msg--user'"
          :style="{ '--chat-delay': idx * 0.04 + 's' }"
        >
          <div class="achat-msg-bubble" :class="msg.direction === 'advisor_says' ? 'achat-bubble--advisor' : 'achat-bubble--user'">
            <p class="achat-msg-text">{{ msg.text }}</p>
            <span class="achat-msg-time">{{ fmtTime(msg.at) }}</span>
          </div>
        </div>
      </div>

      <!-- 输入区域 -->
      <div class="achat-input-area">
        <textarea
          v-model="inputText"
          class="achat-input"
          :placeholder="advisorProfile ? '输入消息…' : '请选择有效幕僚后开始对话'"
          rows="2"
          @keydown.enter.exact="handleSend"
          :disabled="sending || !advisorProfile"
        aria-label="输入与幕僚对话的消息" ></textarea>
        <button
          class="achat-send-btn"
          @click="handleSend"
          :disabled="!inputText.trim() || sending || !advisorProfile"
        >
          {{ sending ? '…' : '发送' }}
        </button>
      </div>

      <!-- 性格提示 -->
      <p class="achat-personality-hint" v-if="personalityStyle">
        当前对话风格：{{ personalityStyle }}
      </p>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, nextTick, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAdvisor } from '../resonance/bridges/advisor'
import { ADVISOR_PERSONALITIES, AFFINITY_TIERS } from '../types'
import { useViewEntrance } from '../composables/useViewEntrance'
import AdvisorChatArchivePanel from '../components/AdvisorChatArchivePanel.vue'
import EmptyState from '../components/EmptyState.vue'
import RoomLayout from '../components/RoomLayout.vue'
import { navigateToRoom } from '../composables/useRoomNavigation'

const { entranceRef, entranceClass } = useViewEntrance()
const route = useRoute()
const advisor = useAdvisor()

const advisorId = route.params.id as string
const inputText = ref('')
const sending = ref(false)
const chatContainerRef = ref<HTMLDivElement | null>(null)

// ---- 幕僚信息 ----
const advisorProfile = computed(() => advisor.getAdvisorById(advisorId))
const personalityDef = computed(() => {
  if (!advisorProfile.value) return null
  return ADVISOR_PERSONALITIES.find(p => p.key === advisorProfile.value!.personality) ?? null
})

const roleIcon = computed(() => {
  const icons: Record<string, string> = {
    hermit: '🧘', scholar: '📚', craftsman: '🔨', guardian: '🛡️',
  }
  return icons[advisorProfile.value?.role ?? ''] ?? '🧘'
})

const roleLabel = computed(() => {
  const labels: Record<string, string> = {
    hermit: '隐士', scholar: '学士', craftsman: '匠人', guardian: '守护者',
  }
  return labels[advisorProfile.value?.role ?? ''] ?? ''
})

const personalityStyle = computed(() => {
  return personalityDef.value?.style ?? null
})

const avatarStyle = computed(() => {
  const cs = advisorProfile.value?.customColorScheme ?? personalityDef.value?.colorScheme
  return {
    background: cs ? `${cs.primary}22` : 'rgba(var(--accent-rgb), 0.1)',
    borderColor: cs ? `${cs.primary}44` : 'rgba(var(--accent-rgb), 0.2)',
  }
})

// ---- 好感度 ----
const affinityTier = computed(() => {
  if (!advisorProfile.value) return '--'
  const p = advisorProfile.value
  for (let i = AFFINITY_TIERS.length - 1; i >= 0; i--) {
    const t = AFFINITY_TIERS[i]
    if (p.affinity >= t.threshold && p.totalInteractions >= t.minInteractions) {
      return t.title
    }
  }
  return AFFINITY_TIERS[0].title
})

const affinityBadgeStyle = computed(() => {
  if (!advisorProfile.value) return {}
  const p = advisorProfile.value
  let idx = 0
  for (let i = AFFINITY_TIERS.length - 1; i >= 0; i--) {
    const t = AFFINITY_TIERS[i]
    if (p.affinity >= t.threshold && p.totalInteractions >= t.minInteractions) {
      idx = i
      break
    }
  }
  const bgColors = [
    'rgba(120,120,120,0.2)',
    'rgba(160,160,160,0.2)',
    'rgba(140,120,200,0.2)',
    'rgba(120,100,220,0.25)',
    'rgba(200,160,80,0.25)',
    'rgba(220,180,60,0.3)',
  ]
  const textColors = [
    'rgba(255,255,255,0.35)',
    'rgba(255,255,255,0.45)',
    'rgba(255,255,255,0.55)',
    'rgba(200,180,255,0.75)',
    'rgba(255,220,120,0.85)',
    'rgba(255,200,80,1)',
  ]
  return {
    background: bgColors[idx] ?? bgColors[0],
    color: textColors[idx] ?? textColors[0],
  }
})

// ---- 对话消息 ----
interface ChatMsg {
  id: string
  text: string
  at: string
  direction: 'advisor_says' | 'user_replies'
}

const chatMessages = computed<ChatMsg[]>(() => {
  return advisor.messages
    .filter(m => {
      // 只显示该幕僚相关的消息或用户回复
      return m.direction === 'user_replies' || (m.direction === 'advisor_says' && m.trigger === 'advisor_reply')
    })
    .slice(-50)
    .map(m => ({
      id: m.id,
      text: m.text,
      at: m.at,
      direction: m.direction as 'advisor_says' | 'user_replies',
    }))
})

// 滚动到底部
watch(chatMessages, async () => {
  await nextTick()
  if (chatContainerRef.value) {
    chatContainerRef.value.scrollTop = chatContainerRef.value.scrollHeight
  }
}, { deep: true })

async function handleSend() {
  const text = inputText.value.trim()
  if (!text || sending.value || !advisorProfile.value) return
  sending.value = true
  inputText.value = ''

  try {
    await advisor.reply(advisorId, text)
  } catch {
    // 失败时使用同步回复
    advisor.replySync(advisorId, text)
  } finally {
    sending.value = false
  }
}

function fmtTime(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function goBack() {
  navigateToRoom('advisors')
}
</script>

<style scoped>
/* =============================================================
   幕僚对话 — Warm Amber Theme
   ============================================================= */
.achat {
  max-width: 640px;
  margin: 0 auto;
  min-height: 100%;
  display: flex;
  flex-direction: column;
  background: transparent;
  position: relative;
  overflow: hidden;
}

/* Desktop content width customization: narrow screens keep original 640px, wide screens follow user setting */
@media (min-width: 1024px) {
  .achat { max-width: var(--hf-content-width-wide, 860px); }
}
.achat::before {
  content: '';
  position: absolute;
  top: -40%;
  left: 50%;
  transform: translateX(-50%);
  width: 600px;
  height: 600px;
  background: radial-gradient(circle, rgba(var(--accent-rgb), 0.06) 0%, transparent 70%);
  pointer-events: none;
  z-index: var(--hf-z-base);
}

/* 统一房间壳层接入：保持「定高链」——对话区 flex:1 + overflow-y:auto 内部滚动、
   输入区沉底，.room-layout / .room-layout__body 必须可收缩（flex:1 1 0 + min-height:0）。
   特异性：.achat :deep(x) = (0,3,0) 稳赢 RoomLayout scoped (0,2,0) */
.achat :deep(.room-layout),
.achat :deep(.room-layout__body) {
  flex: 1 1 0;
  min-height: 0;
}

/* ---- 返回按钮（现居 RoomHeader #breadcrumb 位，保留原描边质感） ---- */
.achat-back-btn {
  background: none;
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-xs) var(--hf-s-md);
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.achat-back-btn:hover {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.25);
}

/* ---- 幕僚头像（现居 RoomHeader #ornament 标题左伴位） ---- */
.achat-avatar {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 2px solid;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.achat-avatar-icon {
  font-size: var(--hf-icon-md);
  line-height: 1;
}
/* ---- 好感度徽章（现居 RoomHeader #actions 位） ---- */
.achat-affinity-badge {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
  flex-shrink: 0;
}

/* ---- Conversation Area ---- */
.achat-conversation {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) 0;
  position: relative;
  z-index: var(--hf-z-raised);
  scrollbar-width: thin;
  scrollbar-color: rgba(var(--accent-rgb), 0.1) transparent;
}

/* ---- Invalid ---- */
.achat-invalid {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-6xl) var(--hf-s-xl);
  text-align: center;
}
.achat-invalid-icon {
  font-size: var(--hf-f-5xl);
  opacity: 0.45;
}
.achat-invalid-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--hf-ink-warm-240-232-224-rgb), 0.85);
  margin: 0;
}
.achat-invalid-desc {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  margin: 0;
}
.achat-invalid-back {
  margin-top: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.achat-invalid-back:hover {
  background: rgba(var(--accent-rgb), 0.22);
}


/* ---- Message ---- */
.achat-msg {
  display: flex;
  animation: chat-fade-in var(--hf-motion-xl) var(--hf-ease-base) both;
  animation-delay: var(--chat-delay, 0s);
}
@keyframes chat-fade-in {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}
.achat-msg--advisor {
  justify-content: flex-start;
}
.achat-msg--user {
  justify-content: flex-end;
}

.achat-msg-bubble {
  max-width: 75%;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-lg);
  position: relative;
}
.achat-bubble--advisor {
  background: rgba(var(--accent-rgb), 0.08);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  border-bottom-left-radius: var(--hf-r-xs);
}
.achat-bubble--user {
  background: rgba(var(--accent-rgb), 0.15);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-bottom-right-radius: var(--hf-r-xs);
}

.achat-msg-text {
  font-size: var(--hf-f-base);
  line-height: 1.5;
  color: rgba(var(--hf-ink-warm-240-232-224-rgb),0.9);
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
}
.achat-msg-time {
  display: block;
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.2);
  margin-top: var(--hf-s-xs);
  text-align: right;
}

/* ---- Input Area ---- */
.achat-input-area {
  display: flex;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md) 0;
  position: relative;
  z-index: var(--hf-z-raised);
  flex-shrink: 0;
  border-top: 1px solid rgba(var(--accent-rgb), 0.06);
}
.achat-input {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: rgba(var(--accent-rgb), 0.03);
  color: rgba(var(--hf-ink-warm-240-232-224-rgb),0.85);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  resize: none;
  transition: border-color var(--hf-motion-md);
}
.achat-input::placeholder {
  color: rgba(var(--accent-text-rgb), 0.2);
}
.achat-input:focus {
  border-color: rgba(var(--accent-rgb), 0.25);
}
.achat-input:disabled {
  opacity: 0.5;
}
.achat-send-btn {
  align-self: flex-end;
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-md);
  border: none;
  background: rgba(var(--accent-rgb), 0.15);
  color: var(--accent-text);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
  white-space: nowrap;
}
.achat-send-btn:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.25);
}
.achat-send-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

/* ---- Personality Hint ---- */
.achat-personality-hint {
  text-align: center;
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.2);
  margin: 0 0 var(--hf-s-md);
  padding: 0;
  position: relative;
  z-index: var(--hf-z-raised);
  flex-shrink: 0;
}

/* ---- Responsive ---- */
@media (max-width: 639px) {
  .achat-msg-bubble { max-width: 85%; }
  .achat-input-area { padding: var(--hf-s-sm) 0; }
}
</style>