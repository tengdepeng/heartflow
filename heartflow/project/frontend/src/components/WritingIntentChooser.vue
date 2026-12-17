<!--
  想写点什么 · 四路自选分流器
  ------------------------------------------------------------
  四条路同权呈现：记录 / 被接住 / 弄清来源 / 写完放下。
  没有默认选中、没有推荐排序、没有诊断或情绪评分；点开说明不跳转，
  只有用户明确点自己的那条路才发生动作。被接住一路留在当前页，
  写完后是否保存也由用户自己点，绝不自作主张落库。
-->
<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, nextTick, ref, watch } from 'vue'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'
import { getNoteStore } from '../modules/note'
import { useSanctuary } from '../modules/sanctuary'
import { WRITING_INTENTS, type WritingIntent, type WritingIntentId } from '../modules/writing-intent'

const props = defineProps<{ open: boolean }>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'choose', id: WritingIntentId): void
}>()

const intents = WRITING_INTENTS
const stage = ref<'cards' | 'receive'>('cards')
const expanded = ref<WritingIntentId | null>(null)
const draft = ref('')
const readBack = ref(false)
const saved = ref(false)
const savedHint = ref('')
// 视图切换的无障碍播报：补齐终稿 aria-live 通道，明确「没有默认也没有推荐」。
const liveMsg = ref('')

const hasDraft = computed(() => draft.value.trim().length > 0)
const canSave = computed(() => hasDraft.value && !saved.value)

// 焦点管理：切视图后焦点必须落在新视图的可聚焦元素上，不能退回 body（键盘用户在对话框内不应从头 Tab）。
const dialogEl = ref<HTMLElement | null>(null)
function focusIn(selector: string) {
  nextTick(() => {
    const el = dialogEl.value?.querySelector<HTMLElement>(selector)
    el?.focus?.()
  })
}

watch(() => props.open, (open) => {
  if (!open) return
  stage.value = 'cards'
  expanded.value = null
  draft.value = ''
  readBack.value = false
  saved.value = false
  savedHint.value = ''
  liveMsg.value = '四路分流已打开。四条路同权，没有默认，也没有推荐。'
  focusIn('.wi-close')
})

function close() {
  emit('close')
}

useEscapeDismiss(() => props.open, close)
useBodyScrollLock(() => props.open)

function toggleDetail(id: WritingIntentId) {
  expanded.value = expanded.value === id ? null : id
}

function choose(intent: WritingIntent) {
  if (intent.id === 'receive') {
    stage.value = 'receive'
    liveMsg.value = '写给自己：留在这里，不自动保存。'
    focusIn('.wi-textarea')
    return
  }
  emit('choose', intent.id)
}

function backToCards() {
  stage.value = 'cards'
  liveMsg.value = '已回到四条路。仍然没有默认，也没有推荐。'
  focusIn('.wi-card .wi-choose')
}

function saveAsNote() {
  if (!canSave.value) return
  getNoteStore().create('写给自己', draft.value.trim(), [])
  markSaved('已存成语丝，原文留在本地。')
}

function keepInSanctuary() {
  if (!canSave.value) return
  const sanctuary = useSanctuary()
  // 必须先加载再追加：否则会把安全岛里已有的便签覆盖掉。
  sanctuary.loadNotes()
  sanctuary.addNote(draft.value.trim())
  markSaved('已留在这里；安全岛里仍可一键清空。')
}

function markSaved(message: string) {
  saved.value = true
  savedHint.value = message
}

function finish() {
  emit('close')
}
</script>

<template>
  <Teleport to="body">
    <Transition name="wi-fade">
      <div v-if="open" class="wi-mask" @click.self="close">
        <section ref="dialogEl" class="wi-dialog" role="dialog" aria-modal="true" aria-label="想写点什么">
          <!-- 视图切换播报：对齐终稿 aria-live 通道，陈述「没有默认也没有推荐」。 -->
          <p class="wi-sr-only" role="status" aria-live="polite" data-test="chooser-live">{{ liveMsg }}</p>
          <header class="wi-head">
            <div>
              <p class="wi-kicker-top">写点什么 · 四条路都在</p>
              <h2 class="wi-title">想写点什么？选哪条由你</h2>
            </div>
            <button class="wi-close" type="button" aria-label="先不写" data-test="chooser-close" @click="close"><UiIcon name="close" /></button>
          </header>

          <template v-if="stage === 'cards'">
            <p class="wi-lead">没有默认选项。点开只是看说明，不会跳转；只有你点自己的那条路，才会走过去。</p>

            <div class="wi-grid" data-test="intent-grid">
              <article
                v-for="intent in intents"
                :key="intent.id"
                class="wi-card"
                :aria-label="`${intent.kicker}：${intent.title}`"
              >
                <span class="wi-kicker">{{ intent.kicker }}</span>
                <h3 class="wi-card-title">{{ intent.title }}</h3>
                <p class="wi-intention">{{ intent.intention }}</p>

                <dl class="wi-facts">
                  <div class="wi-fact">
                    <dt>会得到</dt>
                    <dd>{{ intent.gains }}</dd>
                  </div>
                  <div class="wi-fact">
                    <dt>不会得到</dt>
                    <dd>{{ intent.doesNot }}</dd>
                  </div>
                  <div class="wi-fact">
                    <dt>去哪</dt>
                    <dd>{{ intent.landing }}</dd>
                  </div>
                </dl>

                <button
                  class="wi-more"
                  type="button"
                  :aria-expanded="expanded === intent.id"
                  :aria-controls="`exp-${intent.id}`"
                  :data-test="`detail-${intent.id}`"
                  @click="toggleDetail(intent.id)"
                >
                  {{ expanded === intent.id ? '收起说明' : '展开说明' }}
                </button>
                <p v-if="expanded === intent.id" :id="`exp-${intent.id}`" class="wi-detail">{{ intent.detail }}</p>

                <button
                  class="wi-choose"
                  type="button"
                  :data-test="`choose-${intent.id}`"
                  @click="choose(intent)"
                >
                  {{ intent.cta }}
                </button>
              </article>
            </div>

            <p class="wi-foot">四路同权 · 不替你选 · 不自动保存</p>
          </template>

          <template v-else>
            <button class="wi-back" type="button" data-test="receive-back" @click="backToCards">← 回到四条路</button>

            <div class="wi-receive" data-test="receive-stage">
              <h3 class="wi-card-title">写给自己</h3>
              <p class="wi-lead">没有回应者，也没有 AI 回应。这里不会自动保存；写完由你决定留或不留。</p>

              <textarea
                v-if="!readBack"
                v-model="draft"
                class="wi-textarea"
                rows="7"
                placeholder="把想说的话完整写下来…"
                data-test="receive-draft"
              />
              <div v-else class="wi-readback" data-test="receive-readback">{{ draft }}</div>

              <div class="wi-receive-row">
                <button
                  class="wi-soft"
                  type="button"
                  :disabled="!hasDraft"
                  data-test="receive-readback-toggle"
                  @click="readBack = !readBack"
                >
                  {{ readBack ? '继续写' : '再读一遍' }}
                </button>
                <span class="wi-count">{{ draft.trim().length }} 字 · 仅在本页</span>
              </div>

              <div class="wi-receive-actions">
                <button class="wi-soft" type="button" :disabled="!canSave" data-test="save-note" @click="saveAsNote">存成语丝</button>
                <button class="wi-soft" type="button" :disabled="!canSave" data-test="save-sanctuary" @click="keepInSanctuary">留到安全岛</button>
                <button class="wi-choose wi-choose--end" type="button" data-test="receive-finish" @click="finish">
                  {{ saved ? '结束' : '不保存，结束' }}
                </button>
              </div>
              <p v-if="savedHint" class="wi-saved" role="status" data-test="receive-saved">{{ savedHint }}</p>
            </div>
          </template>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.wi-mask {
  position: fixed;
  inset: 0;
  z-index: var(--hf-z-dialog);
  display: grid;
  place-items: center;
  padding: var(--hf-s-lg);
  background: rgba(var(--bg-primary-rgb), 0.62);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.wi-dialog {
  width: min(1040px, 96vw);
  max-height: 88vh;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: var(--hf-s-xl);
  border: 1px solid var(--border-color);
  border-radius: var(--hf-r-lg);
  background: var(--bg-elevated);
  box-shadow: var(--hf-shadow-xl);
}

.wi-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hf-s-md);
}

.wi-kicker-top,
.wi-kicker {
  margin: 0;
  font-size: var(--hf-f-micro);
  letter-spacing: 0.08em;
  color: var(--text-medium);
}

.wi-title {
  margin: var(--hf-s-xxs) 0 0;
  font-family: var(--font-heading-zh);
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}

.wi-close {
  flex: 0 0 auto;
  min-width: 32px;
  min-height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border-color);
  border-radius: var(--hf-r-md);
  background: transparent;
  color: var(--text-medium);
  font-size: var(--hf-f-lg);
  line-height: 1;
  cursor: pointer;
}

.wi-close:hover,
.wi-soft:hover:not(:disabled),
.wi-back:hover {
  background: var(--bg-surface);
  color: var(--text-primary);
}

.wi-lead {
  margin: var(--hf-s-md) 0 0;
  font-size: var(--hf-f-sm);
  line-height: 1.7;
  color: var(--text-secondary);
}

.wi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--hf-s-lg);
  margin-top: var(--hf-s-lg);
}

.wi-card {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  min-width: 0;
  padding: var(--hf-s-lg);
  border: 1px solid var(--border-color);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
}

.wi-card-title {
  margin: 0;
  font-family: var(--font-heading-zh);
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-primary);
}

.wi-intention {
  margin: 0;
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  color: var(--text-primary);
}

.wi-facts {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin: var(--hf-s-xs) 0 0;
}

.wi-fact {
  padding-top: var(--hf-s-sm);
  border-top: 1px solid var(--border-color);
}

.wi-fact dt {
  font-size: var(--hf-f-micro);
  letter-spacing: 0.06em;
  color: var(--text-medium);
}

.wi-fact dd {
  margin: var(--hf-s-xxs) 0 0;
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-secondary);
}

.wi-more {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  padding: 0 0 2px;
  border: 0;
  border-bottom: 1px solid transparent;
  background: transparent;
  color: var(--accent-text);
  font-family: inherit;
  font-size: var(--hf-f-xs);
  cursor: pointer;
}

.wi-more:hover {
  border-bottom-color: var(--accent);
}

.wi-detail {
  margin: 0;
  padding: var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: var(--bg-elevated);
  font-size: var(--hf-f-xs);
  line-height: 1.7;
  color: var(--text-secondary);
}

.wi-choose {
  margin-top: auto;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid var(--accent);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
  font-family: inherit;
  font-size: var(--hf-f-sm);
  cursor: pointer;
}

.wi-choose:hover {
  background: rgba(var(--accent-rgb), 0.2);
}

.wi-choose:focus-visible,
.wi-soft:focus-visible,
.wi-more:focus-visible,
.wi-close:focus-visible,
.wi-back:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  /* 柔光晕：对齐终稿 focus 附加层，仅附加不替代主指示。 */
  box-shadow: 0 0 0 6px rgba(var(--accent-rgb), 0.35);
}

.wi-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.wi-foot {
  position: sticky;
  bottom: 0;
  margin: var(--hf-s-lg) 0 0;
  padding: var(--hf-s-sm) 0;
  background: var(--bg-elevated);
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
  text-align: center;
}

.wi-back {
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-xs) 0;
  border: 0;
  background: transparent;
  color: var(--accent-text);
  font-family: inherit;
  font-size: var(--hf-f-sm);
  cursor: pointer;
}

.wi-receive {
  margin-top: var(--hf-s-sm);
}

.wi-textarea,
.wi-readback {
  width: 100%;
  box-sizing: border-box;
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-md);
  border: 1px solid var(--border-color);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-family: inherit;
  font-size: var(--hf-f-base);
  line-height: 1.8;
  resize: vertical;
}

.wi-readback {
  min-height: 180px;
  white-space: pre-wrap;
  word-break: break-word;
}

.wi-receive-row,
.wi-receive-actions {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  margin-top: var(--hf-s-md);
}

.wi-receive-actions {
  justify-content: flex-end;
  padding-top: var(--hf-s-md);
  border-top: 1px solid var(--border-color);
}

.wi-soft {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid var(--border-color);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: var(--text-primary);
  font-family: inherit;
  font-size: var(--hf-f-sm);
  cursor: pointer;
}

.wi-soft:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.wi-count {
  font-size: var(--hf-f-xs);
  color: var(--text-medium);
}

.wi-saved {
  margin: var(--hf-s-sm) 0 0;
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
  text-align: right;
}

.wi-fade-enter-active,
.wi-fade-leave-active {
  transition: opacity var(--hf-motion-base) var(--hf-ease-base);
}

.wi-fade-enter-from,
.wi-fade-leave-to {
  opacity: 0;
}

@media (max-width: 1000px) {
  .wi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-width: 560px) {
  .wi-grid { grid-template-columns: 1fr; }
  .wi-dialog { padding: var(--hf-s-md); }
}

/* 粗指针 / 窄屏：所有交互控件触摸目标 ≥44px（含展开说明钮，设计稿 P1-1 落地）。 */
@media (pointer: coarse), (max-width: 639px) {
  .wi-close,
  .wi-more,
  .wi-back,
  .wi-soft,
  .wi-choose {
    min-height: 44px;
  }
  .wi-close { min-width: 44px; }
  .wi-more { align-items: center; }
}

/* 尊重减少动效：对话框淡入淡出即时完成（设计稿 reduced-motion 落地）。 */
@media (prefers-reduced-motion: reduce) {
  .wi-fade-enter-active,
  .wi-fade-leave-active { transition: none; }
}
</style>
