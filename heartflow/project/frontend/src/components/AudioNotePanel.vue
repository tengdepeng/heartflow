<script setup lang="ts">
// ============================================================
// 录音笔记面板 · 本地录音 / 打点 / 回放
//
// 宪法第 1 条（本地私有）：MediaRecorder 只在本机采集，Blob 只进 IndexedDB，
// 零网络端点。与 modules/mirror/voice-input 的云端识别是两条互斥路径——
// 后者必须经出口闸同意才可用。
// 显式门控（L3）：经 modules/constitution/panel-gate 登记，录音/保存前
// 校验 panelGate.blocked(1)，不再只是注释声明。
//
// 复用：录音器抽自 PhotoDiaryPanel.vue 的内联实现（原先绑定「按日」条目、
// 无法复用、无打点），此处上盘为独立可管理的录音笔记。
// ============================================================
import { ref, computed, onBeforeUnmount } from 'vue'
import {
  useLocalRecorder,
  listNotes,
  saveNote,
  deleteNote,
  renameNote,
  removeMark,
  getNoteUrl,
  formatDuration,
  formatBytes,
  activeMarkIndex,
  markDisplayText,
  buildDraftFromMarks,
  type AudioNoteMeta,
} from '../modules/audio-note'
import { getNoteStore } from '../modules/note'
import { useNoteEditor } from '../modules/note/useNoteEditor'
import { usePanelGate } from '../modules/constitution/panel-gate'

const rec = useLocalRecorder()
const { openEdit } = useNoteEditor()
// 宪法面板门控（第 1 条 本地私有）：显式登记 + 关键动作前校验
const panelGate = usePanelGate('components/AudioNotePanel.vue')
const notes = ref<AudioNoteMeta[]>(listNotes())
const titleInput = ref('')
const notice = ref<{ kind: 'ok' | 'err'; text: string } | null>(null)
const playingId = ref<string | null>(null)
const playUrl = ref<string | null>(null)
const audioEl = ref<HTMLAudioElement | null>(null)
const editingId = ref<string | null>(null)
const editingTitle = ref('')
const markText = ref('')
const activeMarkIdx = ref(-1)
const playingNote = computed(() => notes.value.find((n) => n.id === playingId.value) ?? null)

const isBusy = computed(() => rec.status.value !== 'idle')
const elapsed = computed(() => formatDuration(rec.elapsedMs.value))
const totalSize = computed(() => formatBytes(notes.value.reduce((s, n) => s + n.sizeBytes, 0)))

let noticeTimer: ReturnType<typeof setTimeout> | undefined
function flash(kind: 'ok' | 'err', text: string): void {
  notice.value = { kind, text }
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => (notice.value = null), 3600)
}

function reload(): void {
  notes.value = listNotes()
}

async function onStart(): Promise<void> {
  if (panelGate.blocked(1)) {
    flash('err', '宪法第 1 条（本地私有）门控未放行，已取消录音')
    return
  }
  const ok = await rec.start()
  if (!ok) flash('err', rec.error.value || '无法开始录音')
}

async function onStop(): Promise<void> {
  const out = await rec.stop()
  if (!out) {
    flash('err', '录音为空或未开始')
    return
  }
  if (panelGate.blocked(1)) {
    flash('err', '宪法第 1 条（本地私有）门控已拦截本次保存')
    return
  }
  const saved = await saveNote(out, titleInput.value)
  if (!saved) {
    flash('err', '保存失败：本地音频存储不可用')
    return
  }
  titleInput.value = ''
  reload()
  flash('ok', `已保存「${saved.title}」`)
}

function onCancel(): void {
  rec.cancel()
  flash('ok', '已放弃本次录音')
}

function releaseUrl(): void {
  if (playUrl.value) {
    try {
      URL.revokeObjectURL(playUrl.value)
    } catch {
      /* 忽略 */
    }
  }
  playUrl.value = null
  playingId.value = null
  activeMarkIdx.value = -1
}

/** 录制中打点，可附一句文字（复用 AudioMark.label，零 schema 变更） */
function onMark(): void {
  rec.mark(markText.value)
  markText.value = ''
}

function onTimeUpdate(e: Event): void {
  const el = e.target as HTMLAudioElement | null
  if (!el || !playingNote.value) return
  activeMarkIdx.value = activeMarkIndex(playingNote.value.marks, el.currentTime * 1000)
}

async function play(n: AudioNoteMeta): Promise<void> {
  if (playingId.value === n.id) {
    releaseUrl()
    return
  }
  releaseUrl()
  const url = await getNoteUrl(n.id)
  if (!url) {
    flash('err', '音频已丢失，可能已被清理')
    return
  }
  playUrl.value = url
  playingId.value = n.id
}

function seek(tMs: number, idx?: number): void {
  if (audioEl.value) audioEl.value.currentTime = tMs / 1000
  if (idx !== undefined) activeMarkIdx.value = idx
}

async function del(n: AudioNoteMeta): Promise<void> {
  await deleteNote(n.id)
  if (playingId.value === n.id) releaseUrl()
  reload()
  flash('ok', `已删除「${n.title}」`)
}

function startEdit(n: AudioNoteMeta): void {
  editingId.value = n.id
  editingTitle.value = n.title
}

function commitEdit(n: AudioNoteMeta): void {
  if (editingId.value !== n.id) return
  renameNote(n.id, editingTitle.value)
  editingId.value = null
  reload()
}

function dropMark(n: AudioNoteMeta, index: number): void {
  removeMark(n.id, index)
  reload()
}

/** 把该录音的手写文字打点搬运为可编辑笔记草稿；不改原录音与打点（第三轮 K28） */
function marksToDraft(n: AudioNoteMeta): void {
  if (panelGate.blocked(1)) {
    flash('err', '宪法第 1 条（本地私有）门控未放行，已取消沉淀')
    return
  }
  const draft = buildDraftFromMarks(n.marks, { title: `录音打点草稿 · ${n.title || '未命名录音'}` })
  if (!draft) {
    flash('err', '这条录音还没有文字打点，未生成空草稿')
    return
  }
  const note = getNoteStore().create(draft.title, draft.content, draft.tags)
  openEdit(note)
  flash('ok', `已沉淀 ${draft.markCount} 条文字打点到思绪书房`)
}

function fmtTime(ts: number): string {
  if (!ts) return '—'
  const d = new Date(ts)
  const p = (x: number) => String(x).padStart(2, '0')
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

onBeforeUnmount(() => {
  releaseUrl()
  rec.cancel()
})
</script>

<template>
  <div class="anp" data-hf-clause="1">
    <div class="hf-panel-head anp-head">
      <span class="hf-panel-title anp-title">录音笔记</span>
      <span class="anp-privacy" :title="panelGate.guaranteeOf(1)">本地采集 · 仅存本机 · 零出网</span>
    </div>

    <p v-if="!rec.supported.value" class="anp-hint anp-hint--warn">
      当前环境不支持录音（需要麦克风权限与 MediaRecorder）。
    </p>

    <!-- 录制中 -->
    <div v-if="isBusy" class="anp-live">
      <div class="anp-live-row">
        <span class="anp-dot" :class="{ 'is-paused': rec.status.value === 'paused' }"></span>
        <span class="anp-timer">{{ elapsed }}</span>
        <span class="anp-state">{{ rec.status.value === 'paused' ? '已暂停' : '录制中' }}</span>
      </div>
      <input v-model="titleInput" class="anp-input" placeholder="给这段录音起个名（可选）" />
      <input
        v-model="markText"
        class="anp-input anp-mark-input"
        data-test="anp-mark-text"
        placeholder="打点文字（可选，如：此处记一下灵感）"
      />
      <div class="anp-actions">
        <button v-if="rec.status.value === 'recording'" class="hf-btn" @click="rec.pause()">暂停</button>
        <button v-else class="hf-btn" @click="rec.resume()">继续</button>
        <button class="hf-btn" data-test="anp-add-mark" :disabled="rec.status.value === 'paused'" @click="onMark">打点</button>
        <button class="hf-btn hf-btn--primary" @click="onStop">停止并保存</button>
        <button class="hf-btn hf-btn--ghost" @click="onCancel">放弃</button>
      </div>
      <div v-if="rec.marks.value.length" class="anp-marks">
        <span v-for="(m, i) in rec.marks.value" :key="i" class="anp-mark">
          {{ markDisplayText(m) }}
        </span>
      </div>
    </div>

    <!-- 空闲 -->
    <div v-else class="anp-actions">
      <button class="hf-btn hf-btn--primary" :disabled="!rec.supported.value" @click="onStart">
        开始录音
      </button>
      <span class="anp-hint">
        录音中可随时「打点」并附文字；回放时当前打点自动高亮，点击可跳到那一刻。
      </span>
    </div>

    <!-- 列表 -->
    <div v-if="notes.length" class="anp-list">
      <div
        v-for="n in notes"
        :key="n.id"
        class="anp-card"
        :class="{ 'is-playing': playingId === n.id }"
      >
        <div class="anp-card-head">
          <input
            v-if="editingId === n.id"
            v-model="editingTitle"
            class="anp-input anp-input--title"
            @blur="commitEdit(n)"
            @keyup.enter="commitEdit(n)"
          />
          <span v-else class="anp-name" @dblclick="startEdit(n)">{{ n.title }}</span>
          <span class="anp-meta">
            {{ formatDuration(n.durationMs) }} · {{ formatBytes(n.sizeBytes) }} · {{ fmtTime(n.createdAt) }}
          </span>
        </div>

        <div v-if="n.marks.length" class="anp-marks">
          <button
            v-for="(m, i) in n.marks"
            :key="i"
            class="anp-mark anp-mark--btn"
            :class="{ 'is-active': playingId === n.id && activeMarkIdx === i }"
            :data-test="`anp-mark-${n.id}-${i}`"
            :title="m.label || '跳转到该打点'"
            @click="seek(m.tMs, i)"
            @contextmenu.prevent="dropMark(n, i)"
          >
            {{ markDisplayText(m) }}
          </button>
        </div>

        <div class="anp-card-actions">
          <button class="hf-btn hf-btn--sm" @click="play(n)">
            {{ playingId === n.id ? '收起' : '播放' }}
          </button>
          <button
            v-if="n.marks.some(m => (m.label || '').trim())"
            class="hf-btn hf-btn--sm"
            :data-test="`anp-marks-to-draft-${n.id}`"
            @click="marksToDraft(n)"
          >打点转草稿</button>
          <button class="hf-btn hf-btn--ghost" @click="startEdit(n)">重命名</button>
          <button class="hf-btn hf-btn--danger" @click="del(n)">删除</button>
        </div>
      </div>
      <div class="anp-foot">共 {{ notes.length }} 条 · 合计 {{ totalSize }}</div>
    </div>

    <!-- 单一播放器：不放进 v-for，避免模板 ref 被收集成数组导致 seek 失效 -->
    <div v-if="playUrl" class="anp-player">
      <audio ref="audioEl" controls :src="playUrl" class="anp-audio" @timeupdate="onTimeUpdate" />
      <span class="anp-hint">回放时当前文字打点自动高亮；点标记可跳转，右键可删除该打点。</span>
    </div>
    <p v-else class="anp-hint">还没有录音。点「开始录音」，声音只留在这台设备上。</p>

    <Transition name="anp-fade">
      <span v-if="notice" class="anp-notice" :class="`anp-notice--${notice.kind}`">{{ notice.text }}</span>
    </Transition>
  </div>
</template>

<style scoped>
.anp {
  display: flex;
  flex-direction: column;
  gap: 14px;
  color: var(--text-primary, #e8e0d4);
}
.anp-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}
.anp-title {
  font-size: 13px;
  letter-spacing: 1px;
  opacity: 0.75;
}
.anp-privacy {
  font-size: 11px;
  opacity: 0.85;
}

.anp-hint {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  opacity: 0.5;
}
[data-bg="light"] .anp-privacy { opacity: 0.8; } /* 0.45 稀释 2.8→8.43 */
[data-bg="light"] .anp-hint { opacity: 0.8; } /* 0.5 稀释 3.23→8.43 */
.anp-hint--warn {
  color: #e0a06a;
  opacity: 0.85;
}

.anp-live {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 12px;
  background: rgba(var(--hf-accent-rgb, 212,165,116), 0.06);
  border: 1px solid rgba(var(--hf-accent-rgb, 212,165,116), 0.22);
}
.anp-live-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.anp-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #e08a7a;
  flex: none;
}
.anp-dot.is-paused {
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.35);
}
.anp-timer {
  font-size: 20px;
  font-variant-numeric: tabular-nums;
}
.anp-state {
  font-size: 11px;
  opacity: 0.5;
}

.anp-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.anp-btn {
  padding: 7px 15px;
  border-radius: 9px;
  font-size: 13px;
  cursor: pointer;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05);
  color: var(--text-primary, #e8e0d4);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1);
  transition: border-color 0.2s var(--hf-ease-base), background 0.2s var(--hf-ease-base);
}
.anp-btn:hover:not(:disabled) {
  border-color: rgba(var(--hf-accent-rgb, 212,165,116), 0.35);
}
.anp-btn:disabled {
  opacity: 0.45;
  cursor: default;
}
.anp-btn--primary {
  background: rgba(var(--hf-accent-rgb, 212,165,116), 0.18);
  color: var(--accent-text, var(--accent)); /* W2: accent 3.71 on deep -> accent-text; light unchanged */
  border-color: rgba(var(--hf-accent-rgb, 212,165,116), 0.35);
}
.anp-btn--ghost {
  background: transparent;
}
.anp-btn--danger {
  color: var(--danger);
}
.anp-btn--sm {
  padding: 5px 12px;
  font-size: 12px;
}

.anp-input {
  flex: 1 1 200px;
  min-width: 0;
  padding: 8px 11px;
  border-radius: 9px;
  font-size: 13px;
  font-family: inherit;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1);
  color: var(--text-primary, #e8e0d4);
}
.anp-input::placeholder {
  opacity: 0.4;
}
.anp-input--title {
  flex: 1 1 auto;
  font-size: 13px;
  padding: 4px 8px;
}

.anp-marks {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.anp-mark {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.07);
  font-variant-numeric: tabular-nums;
}
.anp-mark--btn {
  cursor: pointer;
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1);
  color: var(--text-primary, #e8e0d4);
}
.anp-mark--btn:hover {
  border-color: rgba(var(--hf-accent-rgb, 212,165,116), 0.4);
}
.anp-mark--btn.is-active {
  border-color: rgba(var(--hf-accent-rgb, 212,165,116), 0.75);
  background: rgba(var(--hf-accent-rgb, 212,165,116), 0.18);
  color: rgb(var(--hf-accent-rgb, 212,165,116));
  font-weight: 600;
}
.anp-mark-input {
  font-size: 0.85em;
}

.anp-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.anp-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.035);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.07);
  transition: border-color 0.2s var(--hf-ease-base);
}
.anp-card:hover {
  border-color: rgba(var(--hf-accent-rgb, 212,165,116), 0.28);
}
.anp-card.is-playing {
  border-color: rgba(var(--hf-accent-rgb, 212,165,116), 0.5);
  background: rgba(var(--hf-accent-rgb, 212,165,116), 0.06);
}
.anp-card-head {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.anp-name {
  font-size: 14px;
  cursor: text;
}
.anp-meta {
  font-size: 11px;
  opacity: 0.45;
}
.anp-audio {
  width: 100%;
  height: 34px;
}
.anp-player {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(var(--hf-accent-rgb, 212,165,116), 0.06);
  border: 1px solid rgba(var(--hf-accent-rgb, 212,165,116), 0.22);
}
.anp-card-actions {
  display: flex;
  gap: 8px;
}
.anp-foot {
  font-size: 11px;
  opacity: 0.45;
}

.anp-notice {
  position: fixed;
  left: 50%;
  bottom: 64px;
  transform: translateX(-50%);
  padding: 9px 18px;
  border-radius: 999px;
  font-size: 13px;
  z-index: 210;
  background: #1f1b16;
  border: 1px solid rgba(var(--hf-accent-rgb, 212,165,116), 0.35);
}
.anp-notice--ok {
  color: #7fd0bb;
}
.anp-notice--err {
  color: #e08a7a;
}

.anp-fade-enter-active,
.anp-fade-leave-active {
  transition: opacity 0.2s var(--hf-ease-base);
}
.anp-fade-enter-from,
.anp-fade-leave-to {
  opacity: 0;
}
</style>
