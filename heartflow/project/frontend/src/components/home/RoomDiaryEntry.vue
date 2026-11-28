<template>
  <section class="room-diary" :class="{ 'room-diary--open': expanded }">
    <!-- 默认收起的低调入口，不抢房间主视觉 -->
    <button
      class="room-diary-toggle hf-press"
      data-test="pd-room-diary-open"
      :aria-expanded="expanded"
      @click="toggle"
    >
      <span class="rd-emoji">✍️</span>
      <span class="rd-title">记日记</span>
      <span class="rd-count">今日此房间已记 {{ todayCount }} 条</span>
      <span class="rd-caret">{{ expanded ? '▾' : '▸' }}</span>
    </button>

    <div v-if="expanded" class="room-diary-body">
      <div class="rd-tabs" role="tablist">
        <button
          class="rd-tab hf-press"
          data-test="rd-tab-photo"
          :class="{ active: activeTab === 'photo' }"
          @click="selectTab('photo')"
        >📷 照片</button>
        <button
          v-if="!hideNote"
          class="rd-tab hf-press"
          data-test="rd-tab-note"
          :class="{ active: activeTab === 'note' }"
          @click="selectTab('note')"
        >📝 笔记</button>
        <button
          class="rd-tab hf-press"
          data-test="rd-tab-journal"
          :class="{ active: activeTab === 'journal' }"
          @click="selectTab('journal')"
        >📔 手札</button>
      </div>

      <div v-if="activeTab === 'photo'" class="rd-panel" data-test="rd-panel-photo">
        <p class="rd-hint">去相册拍一张，把此刻的光与气味一起留下。</p>
        <button class="rd-primary hf-press" data-test="rd-photo-capture" @click="onPhoto">
          📷 去相册拍一张 · {{ roomName }}
        </button>
      </div>

      <div v-else-if="activeTab === 'note' && !hideNote" class="rd-panel" data-test="rd-panel-note">
        <NaturalLanguageCreate compact :active-room-id="roomId" @created="refresh" />
      </div>

      <div v-else-if="activeTab === 'journal'" class="rd-panel" data-test="rd-panel-journal">
        <div class="rd-field">
          <label class="rd-label" :for="`rd-type-${roomId}`">类型</label>
          <select :id="`rd-type-${roomId}`" v-model="journalType" class="rd-select" data-test="rd-journal-type">
            <option v-for="opt in JOURNAL_TYPE_OPTIONS" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>
        </div>
        <div v-if="dailyPromptEnabled" class="rd-daily-prompt" data-test="rd-daily-prompt">
          <span class="rd-prompt-hint">今日提示 · {{ dailyPrompt.hint }}</span>
          <button type="button" class="rd-prompt-apply hf-press" data-test="rd-daily-prompt-apply" @click="applyDailyPrompt">
            套用
          </button>
        </div>
        <label class="rd-label" :for="`rd-content-${roomId}`">正文</label>
        <textarea
          :id="`rd-content-${roomId}`"
          v-model="journalContent"
          class="rd-textarea"
          data-test="rd-journal-content"
          rows="3"
          placeholder="此刻想记下的…"
        ></textarea>
        <SnippetInsertButton compact @insert="onSnippetInsert" />
        <div class="rd-actions">
          <button class="rd-primary hf-press" data-test="rd-journal-save" :disabled="!canSaveJournal" @click="onSaveJournal">
            保存手札
          </button>
          <span v-if="savedHint" class="rd-saved">已收好 ✦</span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import NaturalLanguageCreate from '../NaturalLanguageCreate.vue'
import SnippetInsertButton from '../SnippetInsertButton.vue'
import { getHomeRoom } from '../../modules/home/rooms'
import { requestPhotoCapture } from '../../modules/anchor/photo-diary-bridge'
import { useAnchorJournal, JOURNAL_TYPE_LABELS, type JournalType } from '../../modules/anchor/anchor-journal'
import { dailyPromptFor } from '../../modules/anchor/anchor-journal-templates'
import { useRoomDiaryDailyPrompt } from '../../modules/anchor/anchor-feature-flags'
import { useRoomActivity } from '../../modules/home/useRoomActivity'
import { getLocalDateKey } from '../../utils/time'

const props = defineProps<{ roomId: string }>()

const router = useRouter()
const roomName = computed<string>(() => getHomeRoom(props.roomId)?.name ?? '此房间')
// 书房已有 R3「在此记录」入口，隐藏笔记页签避免重复（设计 §1.1）
const hideNote = computed<boolean>(() => props.roomId === 'study')

const journalStore = useAnchorJournal()
const { roomNotesToday } = useRoomActivity()

const expanded = ref<boolean>(false)
const activeTab = ref<'photo' | 'note' | 'journal' | null>(null)
const refreshTick = ref<number>(0)
const journalType = ref<JournalType>('diary')
const journalContent = ref<string>('')
const savedHint = ref<boolean>(false)

// 每日写作提示：开关默认关 ⇒ 不渲染、零行为变化（T5-3）
const { enabled: dailyPromptEnabled } = useRoomDiaryDailyPrompt()
const dailyPrompt = computed(() => dailyPromptFor(getLocalDateKey()))

/** 套用当日脚手架到正文尾部（与片段插入同语义，零破坏原输入） */
function applyDailyPrompt(): void {
  const scaffold = dailyPrompt.value.scaffold
  if (!scaffold) return
  journalContent.value += (journalContent.value && !journalContent.value.endsWith('\n') ? '\n' : '') + scaffold
}

const JOURNAL_TYPE_OPTIONS: { value: JournalType; label: string }[] =
  (Object.keys(JOURNAL_TYPE_LABELS) as JournalType[]).map(key => ({
    value: key,
    label: JOURNAL_TYPE_LABELS[key],
  }))

/**
 * 今日此房间已记条数 = 今日笔记（roomNotesToday）+ 今日房间手札。
 * MVP 不含照片：PhotoEntry 无 roomId，无法按房归属。
 * refreshTick 使读取非响应式 storage 的 roomNotesToday 在 @created / 保存后重算。
 */
const todayCount = computed<number>(() => {
  void refreshTick.value
  const notes = roomNotesToday(props.roomId)
  const today = getLocalDateKey()
  const roomJournals = journalStore
    .getByRoom(props.roomId)
    .filter(j => getLocalDateKey(new Date(j.createdAt)) === today).length
  return notes + roomJournals
})

const canSaveJournal = computed<boolean>(() => journalContent.value.trim().length > 0)

function toggle(): void {
  expanded.value = !expanded.value
}

function selectTab(tab: 'photo' | 'note' | 'journal'): void {
  activeTab.value = activeTab.value === tab ? null : tab
}

/** 照片：发本地留影 intent + 跳 /anchor 由相册面板消费（设计 §1.2 R2） */
function onPhoto(): void {
  requestPhotoCapture()
  void router.push({ name: 'anchor' })
}

/** 笔记落库后刷新计数（NaturalLanguageCreate 写 storage，非响应式） */
function refresh(): void {
  refreshTick.value += 1
}

/** 片段插入：追加到手札文本域尾部（T5-2，零破坏原输入） */
function onSnippetInsert(content: string): void {
  journalContent.value += content
}

/** 手札：房间手札不强绑锚点（anchorId=''），title 取首行或兜底 */
function onSaveJournal(): void {
  if (!canSaveJournal.value) return
  const content = journalContent.value.trim()
  const firstLine = content.split('\n')[0]?.trim() || '房间手札'
  journalStore.create({
    anchorId: '',
    roomId: props.roomId,
    title: firstLine,
    content,
    type: journalType.value,
  })
  journalContent.value = ''
  savedHint.value = true
  refresh()
}
</script>

<style scoped>
.room-diary {
  border-radius: var(--hf-r-lg);
  border: 1px solid var(--hf-border);
  background: rgba(255, 252, 245, 0.5);
  backdrop-filter: blur(var(--hf-s-sm));
  -webkit-backdrop-filter: blur(var(--hf-s-sm));
  overflow: hidden;
}

.room-diary-toggle {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  width: 100%;
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border: 0;
  background: transparent;
  color: var(--hf-text, #6b5d49);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  text-align: left;
}

.rd-emoji {
  font-size: var(--hf-icon-sm);
}

.rd-title {
  font-weight: var(--hf-fw-semibold);
  color: var(--w2-rd-fg, rgb(16, 14, 12));
}

.rd-count {
  font-size: var(--hf-f-xs);
  opacity: 1;
  color: var(--w2-rd-fg, rgb(16, 14, 12));
}
[data-bg="light"] .rd-title,
[data-bg="light"] .rd-count { --w2-rd-fg: rgb(31, 27, 22); }

.rd-caret {
  margin-left: auto;
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}

.room-diary-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-md) var(--hf-s-lg) var(--hf-s-lg);
  border-top: 1px solid var(--hf-border);
}

.rd-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.rd-tab {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-pill);
  border: 1px solid transparent;
  background: var(--hf-overlay-white-2);
  color: var(--hf-text-muted, #6b5d49);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: border-color var(--hf-motion-md) var(--hf-ease-base),
              color var(--hf-motion-md) var(--hf-ease-base);
}

.rd-tab:hover {
  color: var(--hf-text, #5a4a36);
}

.rd-tab.active {
  border-color: var(--hf-c-gold, var(--hf-border));
  color: var(--hf-text, #5a4a36);
}

.rd-panel {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.rd-hint {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted, #6b5d49);
  opacity: 0.8;
}

.rd-daily-prompt {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--hf-overlay-white-2);
}

.rd-prompt-hint {
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted, #6b5d49);
}

.rd-prompt-apply {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--hf-c-gold, var(--hf-border));
  background: transparent;
  color: var(--hf-text, #5a4a36);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}

.rd-field {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.rd-label {
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted, #6b5d49);
}

.rd-select,
.rd-textarea {
  width: 100%;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--hf-border);
  background: rgba(255, 252, 245, 0.7);
  color: var(--hf-text, #5a4a36);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  box-sizing: border-box;
}

.rd-textarea {
  resize: vertical;
}

.rd-actions {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
}

.rd-primary {
  align-self: flex-start;
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-pill);
  border: 1px solid var(--hf-c-gold, var(--hf-border));
  background: rgba(196, 154, 106, 0.12);
  color: var(--hf-text, #6b5d49);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: background var(--hf-motion-md) var(--hf-ease-base);
}

.rd-primary:hover:not(:disabled) {
  background: rgba(196, 154, 106, 0.22);
}

.rd-primary:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.rd-saved {
  font-size: var(--hf-f-xs);
  color: var(--hf-text-muted, #6b5d49);
  opacity: 0.75;
}
</style>
