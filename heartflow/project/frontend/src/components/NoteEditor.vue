<template>
  <Teleport to="body">
    <Transition name="modal">
      <div v-if="visible" class="modal-overlay" :class="{ 'focus-mode': focus }" @click.self="onOverlaySelfClick">
        <div class="editor-card" :class="{ 'focus-mode': focus }" role="dialog" aria-modal="true" aria-label="笔记编辑">
          <div class="editor-header">
            <input
              ref="titleRef"
              v-model="form.title"
              class="title-input"
              placeholder="笔记标题…"
              autofocus
            />
            <button class="close-btn" @click="cancel" aria-label="关闭笔记编辑器"><UiIcon name="close" /></button>
          </div>

          <!-- 标签 -->
          <div class="tag-section">
            <div class="tag-list">
              <span
                v-for="t in form.tags"
                :key="t"
                class="tag-chip"
                :style="chipStyle(t)"
              >
                {{ t }}
                <button class="tag-remove" :aria-label="'移除标签 ' + t" @click="removeTag(t)"><UiIcon name="close" /></button>
              </span>
            </div>
            <input
              v-model="tagInput"
              class="tag-input"
              placeholder="添加标签…"
              @keyup.enter.prevent="addTag"
              @keydown.backspace="handleBackspace"
            />
            <!-- K31 标签组合模板（默认收起，套用仅合并去重） -->
            <div class="tag-template-bar">
              <button
                :class="['tool-btn', { active: tagTplOpen }]"
                @click="tagTplOpen = !tagTplOpen"
                title="标签组合：一键套用预设标签集合，或把当前标签存为组合"
                data-test="tag-tpl-toggle"
              >🏷 组合</button>
              <div v-if="tagTplOpen" class="tag-tpl-pop" data-test="tag-tpl-pop">
                <button
                  v-for="t in tagTemplates"
                  :key="t.id"
                  class="tag-tpl-item"
                  :data-test="'tag-tpl-' + t.id"
                  @click="applyTagTemplateToForm(t)"
                >
                  <span class="tag-tpl-name">{{ t.name }}</span>
                  <span class="tag-tpl-tags">{{ t.tags.join(' / ') }}</span>
                </button>
                <div v-if="form.tags.length" class="tag-tpl-save">
                  <button class="tool-btn" data-test="tag-tpl-save" @click="saveCurrentAsTagTemplate">存为组合</button>
                </div>
              </div>
            </div>
          </div>

          <!-- 原子笔记 + 块锚点工具 -->
          <div class="editor-tools">
            <button
              :class="['tool-btn', { active: form.isAtomic }]"
              @click="form.isAtomic = !form.isAtomic"
              :title="form.isAtomic ? '已是原子笔记：每篇只装一个想法，便于整体复用' : '标记为原子笔记'"
            >⚛ 原子笔记</button>
            <button
              class="tool-btn"
              @click="insertBlockAnchor"
              title="在光标所在行尾插入块锚点，便于被 [[笔记#锚点]] 引用"
            >🔗 插入块锚点</button>
            <button
              class="tool-btn"
              @click="openLinkPicker"
              title="插入 [[笔记]] 双链：选择目标笔记后于光标处插入引用"
            >📎 插入双链</button>
            <!-- G1 打字机滚动开关（默认关） -->
            <button
              :class="['tool-btn', { active: typewriter }]"
              @click="typewriter = !typewriter"
              :title="typewriter ? '打字机滚动：光标行恒居视口上 1/3（已开启）' : '开启打字机滚动：光标行恒居视口上 1/3'"
            >⌨ 打字机滚动</button>
            <!-- G3 大纲导航开关（默认关） -->
            <button
              :class="['tool-btn', { active: outlineOn }]"
              @click="outlineOn = !outlineOn"
              :title="outlineOn ? '大纲导航：侧栏大纲树（已开启）' : '开启大纲导航：侧栏大纲树'"
            >🗂 大纲</button>
            <!-- G4 专注/沉浸全屏开关（默认关） -->
            <button
              :class="['tool-btn', { active: focus }]"
              @click="focus = !focus"
              :title="focus ? '专注模式：全屏沉浸写作，Esc 退出（已开启）' : '开启专注模式：全屏沉浸写作，Esc 退出'"
            >🔍 专注</button>
            <!-- G5 待办交互勾选开关（默认关） -->
            <button
              :class="['tool-btn', { active: taskCheck }]"
              @click="taskCheck = !taskCheck"
              :title="taskCheck ? '待办勾选：预览区任务清单可点击写回正文（已开启）' : '开启待办勾选：预览区任务清单可点击写回正文'"
            >☑ 待办</button>
            <!-- G7 块引用内联嵌入开关（默认关） -->
            <button
              :class="['tool-btn', { active: blockEmbed }]"
              @click="blockEmbed = !blockEmbed"
              :title="blockEmbed ? '块嵌入：预览区 ![[笔记#锚点]] 内联显示块内容（已开启）' : '开启块嵌入：预览区 ![[笔记#锚点]] 内联显示块内容'"
            >🧩 嵌入</button>
            <!-- G8 写作目标开关（默认关） -->
            <button
              :class="['tool-btn', { active: writeGoal }]"
              @click="writeGoal = !writeGoal"
              :title="writeGoal ? '写作目标：字数 / 分钟目标与进度环（已开启）' : '开启写作目标：字数 / 分钟目标与进度环'"
            >🎯 目标</button>
            <!-- G10 角色/场景卡开关（默认关） -->
            <button
              :class="['tool-btn', { active: characterCardsOn }]"
              @click="characterCardsOn = !characterCardsOn"
              :title="characterCardsOn ? '角色/场景卡：人物与场景索引（已开启）' : '开启角色/场景卡：人物与场景索引'"
            >🎭 角色卡</button>
            <!-- G2 所见即所得（默认关） -->
            <button
              :class="['tool-btn', { active: wysiwygEnabled }]"
              @click="toggleWysiwyg"
              :title="wysiwygEnabled ? '所见即所得：已开启（点此回到源码编辑）' : '开启所见即所得：块级就地渲染'"
              data-test="wysiwyg-toggle"
            >👁 所见即所得</button>
            <!-- K30 纸张模板（默认空白，纯追加） -->
            <select
              v-model="paperTemplate"
              class="tool-select"
              aria-label="纸张模板"
              title="纸张模板：仅改变正文编辑区底纹，不改保存内容"
              data-test="paper-template-select"
            >
              <option v-for="p in PAPER_TEMPLATES" :key="p.id" :value="p.id" :title="p.description">{{ p.label }}</option>
            </select>
          </div>

          <!-- 正文区：编辑/预览 + 可选大纲侧栏（G3） -->
          <div class="editor-body">
            <div class="editor-main">
              <!-- 编辑/预览模式切换 -->
              <div class="editor-tabs">
                <button
                  :class="['tab-btn', { active: editMode === 'edit' }]"
                  @click="switchMode('edit')"
                >编辑</button>
                <button
                  :class="['tab-btn', { active: editMode === 'preview' }]"
                  @click="switchMode('preview')"
                >预览</button>
                <button
                  v-if="wysiwygEnabled"
                  :class="['tab-btn', { active: editMode === 'wysiwyg' }]"
                  @click="switchMode('wysiwyg')"
                  data-test="wysiwyg-tab"
                >所见即所得</button>
              </div>

              <!-- 正文编辑区 -->
              <textarea
                v-if="editMode === 'edit'"
                ref="contentRef"
                v-model="form.content"
                :class="['content-area', 'paper-' + paperTemplate, { 'typewriter-on': typewriter }]"
                :style="paperStyle"
                placeholder="支持 Markdown 语法：**加粗** *斜体* `代码` [链接](url)"
                @keydown="handleKeydown"
                @input="updateTypewriterScroll"
                @keyup="updateTypewriterScroll"
                @click="updateTypewriterScroll"
                @select="updateTypewriterScroll"
              />
              <!-- 预览区 -->
              <div
                v-else-if="editMode === 'preview'"
                class="preview-area"
                v-html="previewHtml"
                @click="onPreviewClick"
              />
              <!-- G2 所见即所得：块级就地渲染，失焦/切模式回写 Markdown 原文 -->
              <div
                v-else
                ref="wysiwygRef"
                class="preview-area wysiwyg-area"
                data-test="wysiwyg-area"
                @click="onWysiwygClick"
                @blur.capture="commitWysiwyg"
              >
                <div
                  v-for="(b, i) in wysiwygBlocks"
                  :key="i"
                  class="wysi-block"
                  :data-block-index="i"
                  :data-source="b.source"
                  :data-rendered="b.html"
                  contenteditable="true"
                  v-html="b.html"
                ></div>
              </div>
            </div>

            <!-- G3 文档大纲侧栏（可收起） -->
            <Transition name="outline">
              <aside v-if="outlineOn" class="outline-sidebar" aria-label="文档大纲">
                <div class="outline-head">
                  <span class="outline-title">大纲</span>
                  <button class="outline-close" @click="outlineOn = false" aria-label="关闭大纲"><UiIcon name="close" /></button>
                </div>
                <div class="outline-list" v-if="visibleOutline.length">
                  <div
                    v-for="item in visibleOutline"
                    :key="outlineNodeKey(item.node)"
                    class="outline-item"
                    :class="'lv-' + item.node.level"
                    :style="{ paddingLeft: (item.depth * 14 + 8) + 'px' }"
                    @click="jumpToHeading(item.node)"
                   role="button" tabindex="0" @keydown.enter.self.prevent="jumpToHeading(item.node)" @keydown.space.self.prevent="jumpToHeading(item.node)">
                    <button
                      v-if="item.node.children.length"
                      class="outline-caret"
                      :class="{ collapsed: isOutlineCollapsed(item.node) }"
                      @click.stop="toggleOutlineCollapse(item.node)"
                      :aria-label="isOutlineCollapsed(item.node) ? '展开' : '折叠'"
                    >▸</button>
                    <span v-else class="outline-caret-placeholder" />
                    <span class="outline-text">{{ item.node.text }}</span>
                  </div>
                </div>
                <p v-else class="outline-empty">还没有标题，用 # 写个标题试试</p>
              </aside>
            </Transition>

            <!-- G10 角色/场景卡侧栏（可收起） -->
            <Transition name="outline">
              <aside v-if="characterCardsOn" class="outline-sidebar character-cards-sidebar" aria-label="角色/场景卡">
                <div class="outline-head">
                  <span class="outline-title">角色/场景卡</span>
                  <button class="outline-close" @click="characterCardsOn = false" aria-label="关闭角色卡"><UiIcon name="close" /></button>
                </div>
                <div class="cc-body">
                  <button class="cc-add" @click="addCharacterCard">+ 新增卡片</button>
                  <div v-if="characterCards.length === 0" class="cc-empty">还没有卡片，点上方新增</div>
                  <div v-for="card in characterCards" :key="card.id" class="cc-card">
                    <div class="cc-card-head">
                      <input v-model="card.name" class="cc-name" placeholder="名称" aria-label="卡片名称" />
                      <select v-model="card.kind" class="cc-kind" aria-label="卡片类型">
                        <option value="character">角色</option>
                        <option value="scene">场景</option>
                        <option value="other">其他</option>
                      </select>
                      <button class="cc-del" @click="deleteCharacterCard(card.id)" aria-label="删除卡片"><UiIcon name="trash" /></button>
                    </div>
                    <input v-model="card.role" class="cc-field" placeholder="身份/角色（可选）" aria-label="身份" />
                    <textarea v-model="card.desc" class="cc-field cc-desc" placeholder="描述（可选）" aria-label="描述"></textarea>
                    <div class="cc-related">
                      <button class="cc-link" @click="linkCurrentNote(card)">关联当前笔记</button>
                      <div v-if="card.relatedNoteIds.length" class="cc-links">
                        <span v-for="rid in card.relatedNoteIds" :key="rid" class="cc-link-chip">
                          {{ noteTitleById(rid) }}
                          <button class="cc-link-x" @click="unlinkNote(card, rid)" :aria-label="'取消关联 ' + rid"><UiIcon name="close" /></button>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </aside>
            </Transition>
          </div>

          <!-- 双向链接面板 -->
          <BacklinksPanel
            v-if="props.note"
            :note-id="props.note.id"
            :notes="study.notes.value"
            :outgoing="editorOutgoing"
            :backlinks="editorBacklinks"
            @open="emit('open', $event)"
          />

          <!-- 插入双链 · 笔记选择浮层 -->
          <Transition name="modal">
            <div v-if="showLinkPicker" class="link-picker-overlay" @click.self="closeLinkPicker">
              <div class="link-picker" role="dialog" aria-modal="true" aria-label="插入双链 · 选择目标笔记">
                <div class="lp-head">
                  <span>插入双链 · 选择目标笔记</span>
                  <button class="lp-close" @click="closeLinkPicker" aria-label="关闭"><UiIcon name="close" /></button>
                </div>
                <input
                  v-model="linkQuery"
                  class="lp-search"
                  placeholder="搜索笔记标题…"
                  autofocus
                  @keyup.enter.prevent="linkCandidates[0] && insertLink(linkCandidates[0].id)"
                />
                <ul class="lp-list">
                  <li
                    v-for="n in linkCandidates"
                    :key="n.id"
                    class="lp-item"
                    @click="insertLink(n.id)"
                   role="button" tabindex="0" @keydown.enter.self.prevent="insertLink(n.id)" @keydown.space.self.prevent="insertLink(n.id)">
                    <span class="lp-title">{{ n.title || '未命名笔记' }}</span>
                    <span class="lp-id">{{ n.id }}</span>
                  </li>
                  <li v-if="!linkCandidates.length" class="lp-empty">没有匹配的笔记</li>
                </ul>
              </div>
            </div>
          </Transition>

          <!-- 底部信息栏 -->
          <div class="editor-footer">
            <span class="word-count">
              {{ wordCount }} 字 · {{ charCount }} 字符
            </span>
            <span v-if="writeGoal" class="goal-wrap">
              <span class="goal-ring" v-html="goalRingSvg" />
              <input
                class="goal-input"
                type="number"
                min="1"
                v-model.number="targetWords"
                placeholder="字数目标"
                aria-label="写作字数目标"
              />
              <input
                class="goal-input"
                type="number"
                min="1"
                v-model.number="targetMins"
                placeholder="分钟目标"
                aria-label="写作分钟目标"
              />
              <span class="goal-stat">{{ wordCount }}/{{ targetWords || 0 }} 字 · {{ elapsedMin }}/{{ targetMins || 0 }} 分</span>
              <span v-if="goalMet" class="goal-done">🎉 目标达成</span>
            </span>
            <div class="editor-actions">
              <button class="btn-cancel" @click="cancel">取消</button>
              <button
                class="btn-save"
                :disabled="!form.title.trim()"
                @click="save"
              >
                {{ editing ? '保存' : '创建' }}
                <span class="shortcut-hint">Ctrl+S</span>
              </button>
            </div>
          </div>
        </div>
        <button v-if="focus" class="focus-exit" @click="exitFocus" aria-label="退出专注模式">退出专注 · Esc</button>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { ref, reactive, watch, computed, nextTick } from 'vue'
import type { Note } from '../types'
import { SPINE_COLORS } from '../modules/study/types'
import { countWords, countChars } from '../utils/markdown'
import { useStudy } from '../modules/study'
import { useNoteLinks } from '../modules/study/note-links'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'
import BacklinksPanel from './BacklinksPanel.vue'
import { storage } from '../engine/storage'
import { useNoteTypewriter, getLineHeightPx } from '../modules/note/use-note-typewriter'
import { useNoteOutline } from '../modules/note/use-note-outline'
import { useNotePreview } from '../modules/note/use-note-preview'
import { useNoteGoal } from '../modules/note/use-note-goal'
import { useNoteCharacterCards } from '../modules/note/use-note-character-cards'
import { useNoteLinkInsert } from '../modules/note/use-note-link-insert'
import {
  PAPER_TEMPLATES,
  PAPER_TEMPLATE_KEY,
  normalizePaperTemplate,
  paperBackgroundImage,
  paperBackgroundSize,
} from '../modules/note/paper-template'
import type { PaperTemplate } from '../modules/note/paper-template'
import {
  TAG_TEMPLATES_KEY,
  normalizeTagTemplates,
  applyTagTemplate,
  upsertTagTemplate,
  allTagTemplates,
} from '../modules/note/tag-templates'
import type { TagTemplate } from '../modules/note/tag-templates'
import {
  commitWysiwygBlocks,
  isWysiwygEnabled,
  renderWysiwygBlocks,
  setWysiwygEnabled,
} from '../modules/note/wysiwyg'

const props = defineProps<{
  visible: boolean
  editing: boolean
  note?: Note | null
  /** 从块级引用跳转而来：打开后定位到该块锚点 */
  blockId?: string | null
}>()

const emit = defineEmits<{
  save: [data: { title: string; content: string; tags: string[]; isAtomic: boolean }]
  close: []
  open: [noteId: string]
  openBlock: [noteId: string, blockId: string]
}>()

const titleRef = ref<HTMLInputElement | null>(null)
const contentRef = ref<HTMLTextAreaElement | null>(null)

const form = reactive({
  title: '',
  content: '',
  tags: [] as string[],
  isAtomic: false,
})

const tagInput = ref('')
const editMode = ref<'edit' | 'preview' | 'wysiwyg'>('edit')
const wysiwygEnabled = ref<boolean>(isWysiwygEnabled())
const wysiwygRef = ref<HTMLDivElement | null>(null)
const wysiwygBlocks = computed(() => renderWysiwygBlocks(form.content))

/** 把当前所见即所得 DOM 状态回写 form.content；非 wysiwyg 模式零操作 */
function commitWysiwyg(): void {
  if (editMode.value !== 'wysiwyg' || !wysiwygRef.value) return
  const blocks = [...wysiwygRef.value.querySelectorAll<HTMLElement>('.wysi-block')].map(el => ({
    source: el.dataset.source ?? '',
    html: el.dataset.rendered ?? '',
    currentHtml: el.innerHTML,
  }))
  const next = commitWysiwygBlocks(blocks)
  if (next !== form.content) form.content = next
}

function switchMode(mode: 'edit' | 'preview' | 'wysiwyg'): void {
  if (mode === editMode.value) return
  commitWysiwyg()
  editMode.value = mode
}

function toggleWysiwyg(): void {
  const next = !wysiwygEnabled.value
  wysiwygEnabled.value = setWysiwygEnabled(next)
  switchMode(next ? 'wysiwyg' : 'edit')
}

function onWysiwygClick(e: MouseEvent): void {
  const target = e.target as HTMLElement | null
  if (!target) return
  if (target.closest('.task-cb') || target.closest('.wikilink') || target.closest('a')) {
    commitWysiwyg()
    onPreviewClick(e)
  }
}

const study = useStudy()

// 双向链接（INCR-229 薄委托化）：宿主计算后注入 BacklinksPanel
const { getBacklinks, getOutgoingLinks } = useNoteLinks()
const editorBacklinks = computed(() => props.note ? getBacklinks(props.note.id) : [])
const editorOutgoing = computed(() => props.note ? getOutgoingLinks(props.note.id) : [])

const wordCount = computed(() => countWords(form.content))
const charCount = computed(() => countChars(form.content))

// ============================================================
// G1 打字机滚动（默认关，本地持久化 hf:note:typewriter）
// 注入 contentRef / 正文 getter，零隐式耦合。
// ============================================================
const { typewriter, updateTypewriterScroll } = useNoteTypewriter({
  contentRef,
  getContent: () => form.content,
})

// ============================================================
// G3 文档大纲导航（默认关，本地持久化 hf:note:outline）
// 从 Markdown 标题解析树；折叠态仅会话内记忆。
// ============================================================
const {
  outlineOn, visibleOutline, outlineNodeKey, isOutlineCollapsed,
  toggleOutlineCollapse, jumpToHeading,
} = useNoteOutline({
  getContent: () => form.content,
  editMode,
  contentRef,
  getLineHeightPx,
  typewriter,
})

// K30 纸张模板（默认 blank，纯追加，不改保存内容）
const paperTemplate = ref<PaperTemplate>(normalizePaperTemplate(storage.getKV(PAPER_TEMPLATE_KEY, 'blank')))
watch(paperTemplate, (v) => storage.setKV(PAPER_TEMPLATE_KEY, v))
const paperStyle = computed(() => ({
  backgroundImage: paperBackgroundImage(paperTemplate.value),
  backgroundSize: paperBackgroundSize(paperTemplate.value),
}))

// K31 标签组合模板（默认收起，不自动改动已有标签）
const tagTplOpen = ref(false)
const customTagTemplates = ref<TagTemplate[]>(normalizeTagTemplates(storage.getKV(TAG_TEMPLATES_KEY, [])))
watch(customTagTemplates, v => storage.setKV(TAG_TEMPLATES_KEY, v))
const tagTemplates = computed(() => allTagTemplates(customTagTemplates.value))
function applyTagTemplateToForm(t: TagTemplate) {
  form.tags = applyTagTemplate(form.tags, t)
  tagTplOpen.value = false
}
function saveCurrentAsTagTemplate() {
  const name = form.tags.slice(0, 2).join(' · ')
  if (!name) return
  customTagTemplates.value = upsertTagTemplate(customTagTemplates.value, name, form.tags)
}

// ============================================================
// G4 专注/沉浸全屏（默认关，本地持久化 hf:note:focus）
// 编辑器进入全屏沉浸态；Esc / 点击背景 / 浮动按钮共用退出。
// ============================================================
const FOCUS_KEY = 'hf:note:focus'
const focus = ref<boolean>(storage.getKV(FOCUS_KEY, false))
watch(focus, (v) => {
  storage.setKV(FOCUS_KEY, v)
  if (v && editMode.value === 'edit') {
    void nextTick(() => contentRef.value?.focus())
  }
})

/** 退出专注态（Esc / 点击背景 / 浮动按钮共用） */
function exitFocus(): void {
  focus.value = false
}

/** 专注态下点击背景：退出专注而非关闭编辑器 */
function onOverlaySelfClick(): void {
  if (focus.value) {
    focus.value = false
    return
  }
  cancel()
}

// ============================================================
// G5 待办交互勾选 + G7 块引用内联嵌入（默认关，本地持久化）
// 预览 HTML 在 composable 内统一产出，点击写回正文走现有保存流程。
// ============================================================
const { taskCheck, blockEmbed, previewHtml, onPreviewClick } = useNotePreview({
  getContent: () => form.content,
  setContent: (v) => { form.content = v },
  notes: study.notes,
  emit: emit as unknown as (event: 'open' | 'openBlock', ...args: unknown[]) => void,
})

// ============================================================
// G8 写作目标（默认关，本地持久化 hf:note:write-goal）
// 字数 / 分钟目标 + 进度环；计时器由 composable 自管并在卸载时清理。
// ============================================================
const {
  writeGoal, targetWords, targetMins, elapsedMin, goalMet, goalRingSvg,
  stopGoalTimer, resetElapsed,
} = useNoteGoal({
  getWordCount: () => wordCount.value,
  isVisible: () => props.visible,
})

// ============================================================
// G10 角色/场景卡（默认关，本地持久化 hf:note:character-cards:on）
// 卡片数组单独存 hf:note:character-cards，不共用开关键。
// ============================================================
const {
  characterCardsOn, characterCards, addCharacterCard, deleteCharacterCard,
  linkCurrentNote, unlinkNote, noteTitleById,
} = useNoteCharacterCards({
  notes: study.notes,
  getNoteId: () => props.note?.id,
})

// ============================================================
// 块锚点插入 + [[双链]] 选择浮层
// ============================================================
const {
  insertBlockAnchor, showLinkPicker, linkQuery, linkCandidates,
  openLinkPicker, closeLinkPicker, insertLink, focusBlockAnchor,
} = useNoteLinkInsert({
  getContent: () => form.content,
  setContent: (v) => { form.content = v },
  notes: study.notes,
  getNoteId: () => props.note?.id,
  contentRef,
})

// 打开时载入正文；块引用跳转定位到锚点；关闭时停计时器
watch(() => props.visible, async (v) => {
  if (v) {
    editMode.value = wysiwygEnabled.value ? 'wysiwyg' : 'edit'
    resetElapsed()
    if (props.note) {
      form.title = props.note.title
      form.content = props.note.content
      form.tags = [...props.note.tags]
      form.isAtomic = !!props.note.isAtomic
    } else {
      form.title = ''
      form.content = ''
      form.tags = []
      form.isAtomic = false
    }
    tagInput.value = ''
    await nextTick()
    titleRef.value?.focus()
    if (typewriter.value) updateTypewriterScroll()
    if (props.blockId) {
      editMode.value = 'edit'
      await nextTick()
      focusBlockAnchor(props.blockId)
    }
  } else {
    stopGoalTimer()
  }
})

function handleKeydown(e: KeyboardEvent) {
  // Ctrl+S or Cmd+S → 保存
  if ((e.ctrlKey || e.metaKey) && e.key === 's') {
    e.preventDefault()
    save()
  }
  // Escape → 专注态优先退出；否则取消
  if (e.key === 'Escape') {
    if (focus.value) {
      e.preventDefault()
      focus.value = false
      return
    }
    cancel()
  }
}

function addTag() {
  const t = tagInput.value.trim()
  if (t && !form.tags.includes(t)) {
    form.tags.push(t)
  }
  tagInput.value = ''
}

function removeTag(tag: string) {
  form.tags = form.tags.filter(t => t !== tag)
}

function handleBackspace() {
  if (!tagInput.value && form.tags.length > 0) {
    form.tags.pop()
  }
}

function save() {
  if (!form.title.trim()) return
  emit('save', {
    title: form.title.trim(),
    content: form.content.trim(),
    tags: [...form.tags],
    isAtomic: form.isAtomic,
  })
}

function cancel() {
  emit('close')
}

// Esc 关闭契约：编辑器先入栈，双链浮层后入栈 ⇒ 一次 Esc 只关最上层（浮层优先）。
useEscapeDismiss(() => props.visible, cancel)
useBodyScrollLock(() => props.visible)
useEscapeDismiss(() => showLinkPicker.value, closeLinkPicker)
useBodyScrollLock(() => showLinkPicker.value)
useEscapeDismiss(() => focus.value, exitFocus)
useBodyScrollLock(() => focus.value)

function chipStyle(tag: string) {
  const hash = tag.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0)
  const color = SPINE_COLORS[hash % SPINE_COLORS.length]
  return {
    background: color + '22',
    borderColor: color + '44',
    color,
  }
}
</script>

<style scoped>
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(var(--hf-black-rgb), 0.7);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: var(--hf-z-dialog);
}

.editor-card {
  width: 560px;
  max-width: 90vw;
  max-height: 85vh;
  background: #18181f;
  border: 1px solid var(--glass-border-faint);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-2xl);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  overflow-y: auto;
}

.editor-header {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
}

.title-input {
  flex: 1;
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-semibold);
  padding: var(--hf-s-sm) 0;
  border: none;
  border-bottom: 1px solid var(--glass-border-faint);
  background: transparent;
  color: var(--text-disabled);
  font-family: inherit;
  outline: none;
}

.title-input::placeholder {
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
}

.close-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: none;
  background: var(--hf-overlay-white-4);
  color: var(--hf-ink-strong-1);
  cursor: pointer;
  font-size: var(--hf-f-base);
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--hf-motion-md);
}

.close-btn:hover {
  background: var(--hf-overlay-white-8);
  color: var(--text-disabled);
}

/* 标签 */
.tag-section {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  align-items: center;
}

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

/* K31 标签组合模板浮层 */
.tag-template-bar {
  position: relative;
  margin-left: auto;
}
.tag-tpl-pop {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  z-index: 30;
  min-width: 210px;
  max-height: 260px;
  overflow-y: auto;
  padding: var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--glass-border);
  background: var(--bg-card, #1c1c24);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.tag-tpl-item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 6px 8px;
  border: none;
  border-radius: var(--hf-r-hair);
  background: transparent;
  color: var(--hf-ink-strong-2);
  text-align: left;
  cursor: pointer;
}
.tag-tpl-item:hover {
  background: var(--hf-overlay-white-4);
}
.tag-tpl-name {
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
}
.tag-tpl-tags {
  font-size: var(--hf-f-xs);
  opacity: 0.65;
}
.tag-tpl-save {
  border-top: 1px solid var(--glass-border-faint);
  padding-top: 4px;
  margin-top: 4px;
}

.tag-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-xs);
  border: 1px solid;
}

.tag-remove {
  font-size: var(--hf-f-base);
  color: inherit;
  opacity: 0.5;
  border: none;
  background: none;
  cursor: pointer;
  padding: 0;
  line-height: 1;
}

.tag-remove:hover { opacity: 1; }
.tag-remove:focus-visible { opacity: 1; outline: 2px solid var(--accent, #d4a574); border-radius: var(--hf-r-hair); }

.tag-input {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border: 1px dashed var(--glass-border-faint);
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: rgba(var(--hf-ink-white-rgb), 0.6);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
  min-width: 100px;
}

.tag-input:focus {
  border-color: var(--glass-border);
}

.tag-input::placeholder {
  color: rgba(var(--hf-ink-white-rgb), 0.2);
}

/* 原子笔记 + 块锚点工具 */
.editor-tools {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.tool-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--glass-border-faint);
  background: transparent;
  color: var(--hf-ink-strong-2);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-sm);
}

.tool-btn:hover {
  background: var(--hf-overlay-white-4);
  color: rgba(var(--hf-ink-white-rgb), 0.8);
}

.tool-select {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--glass-border-faint);
  background: transparent;
  color: var(--hf-ink-strong-2);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}

.tool-btn.active {
  background: rgba(var(--accent-rgb), 0.16);
  border-color: rgba(var(--accent-rgb), 0.85);
  color: var(--accent);
}

/* 插入双链 · 笔记选择浮层 */
.link-picker-overlay {
  position: fixed;
  inset: 0;
  background: rgba(var(--hf-black-rgb), 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: calc(var(--hf-z-dialog) + 100);
}

.link-picker {
  width: 420px;
  max-width: 88vw;
  max-height: 70vh;
  background: #1e1e26;
  border: 1px solid var(--glass-border);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  overflow: hidden;
}

.lp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--hf-f-base);
  color: rgba(var(--hf-ink-white-rgb), 0.85);
}

.lp-close {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: none;
  background: var(--hf-overlay-white-4);
  color: rgba(var(--hf-ink-white-rgb), 0.5);
  cursor: pointer;
  font-size: var(--hf-f-sm);
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--hf-motion-sm);
}

.lp-close:hover {
  background: var(--hf-overlay-white-8);
  color: var(--hf-white);
}

.lp-search {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border: 1px solid var(--glass-border);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: rgba(var(--hf-ink-white-rgb), 0.8);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  outline: none;
  box-sizing: border-box;
}

.lp-search:focus {
  border-color: var(--glass-border);
}

.lp-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  overflow-y: auto;
}

.lp-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  cursor: pointer;
  transition: background var(--hf-motion-sm);
}

.lp-item:hover {
  background: rgba(124, 92, 252, 0.12);
}

.lp-title {
  font-size: var(--hf-f-sm);
  color: rgba(var(--hf-ink-white-rgb), 0.8);
}

.lp-id {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-white-rgb), 0.3);
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
}

.lp-empty {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-white-rgb), 0.35);
  padding: var(--hf-s-sm);
  text-align: center;
}

/* 模式切换标签 */
.editor-tabs {
  display: flex;
  gap: 0;
  border: 1px solid var(--glass-border-faint);
  border-radius: var(--hf-r-sm);
  overflow: hidden;
  width: fit-content;
}

.tab-btn {
  padding: var(--hf-s-xs) var(--hf-s-lg);
  border: none;
  background: transparent;
  color: var(--hf-ink-strong-1);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-sm);
}

.tab-btn:first-child {
  border-right: 1px solid var(--glass-border-faint);
}

.tab-btn:hover {
  color: rgba(var(--hf-ink-white-rgb), 0.6);
}

.tab-btn.active {
  background: var(--hf-overlay-white-6);
  color: var(--text-disabled);
}

/* 正文编辑区 */
.content-area {
  width: 100%;
  min-height: 180px;
  padding: var(--hf-s-md);
  border: 1px solid var(--glass-border-faint);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  color: rgba(var(--hf-ink-white-rgb), 0.75);
  font-size: var(--hf-f-base);
  font-family: inherit;
  line-height: 1.7;
  resize: vertical;
  outline: none;
  box-sizing: border-box;
}

.content-area:focus {
  border-color: var(--glass-border);
}
/* K30 纸张底纹随正文滚动；横线纸行距与 28px 纸线对齐 */
.content-area.paper-lined,
.content-area.paper-grid,
.content-area.paper-dotted {
  background-attachment: local;
}
.content-area.paper-lined {
  line-height: 28px;
}

.content-area::placeholder {
  color: rgba(var(--hf-ink-white-rgb), 0.2);
}

/* 预览区 */
.preview-area {
  width: 100%;
  min-height: 180px;
  padding: var(--hf-s-md);
  border: 1px solid var(--glass-border-faint);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  color: rgba(var(--hf-ink-white-rgb), 0.75);
  font-size: var(--hf-f-base);
  line-height: 1.7;
  overflow-y: auto;
  box-sizing: border-box;
}

.preview-area :deep(h1),
.preview-area :deep(h2),
.preview-area :deep(h3),
.preview-area :deep(h4),
.preview-area :deep(h5),
.preview-area :deep(h6) {
  margin: 0.5em 0 0.25em;
  color: var(--text-disabled);
  font-weight: var(--hf-fw-semibold);
}

.preview-area :deep(h1) { font-size: 1.4em; }
.preview-area :deep(h2) { font-size: 1.2em; }
.preview-area :deep(h3) { font-size: 1.1em; }

.preview-area :deep(p) {
  margin: 0.4em 0;
}

.preview-area :deep(strong) {
  color: var(--text-disabled);
  font-weight: var(--hf-fw-semibold);
}

.preview-area :deep(code) {
  background: var(--hf-overlay-white-6);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  font-size: 0.9em;
  font-family: 'JetBrains Mono', 'Fira Code', monospace;
  color: #f0c674;
}

.preview-area :deep(pre) {
  background: var(--hf-overlay-black-9);
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  overflow-x: auto;
}

.preview-area :deep(pre code) {
  background: none;
  padding: 0;
  font-size: var(--hf-f-sm);
  line-height: 1.5;
}

.preview-area :deep(a) {
  color: var(--accent);
  text-decoration: none;
}

.preview-area :deep(a:hover) {
  text-decoration: underline;
}

.preview-area :deep(.wikilink) {
  color: var(--accent);
  cursor: pointer;
  border-bottom: 1px dashed rgba(var(--accent-rgb), 0.5);
  text-decoration: none;
  transition: background var(--hf-motion-sm), border-color var(--hf-motion-sm);
}

.preview-area :deep(.wikilink:hover) {
  background: rgba(var(--accent-rgb), 0.12);
  border-bottom-color: var(--accent);
}

.preview-area :deep(blockquote) {
  border-left: 3px solid var(--accent, #d4a574);
  margin: 0.5em 0;
  padding: var(--hf-s-xs) var(--hf-s-md);
  color: rgba(var(--hf-ink-white-rgb), 0.5);
  background: rgba(var(--accent-rgb), 0.05);
  border-radius: 0 var(--hf-r-xs) var(--hf-r-xs) 0;
}

.preview-area :deep(ul),
.preview-area :deep(ol) {
  padding-left: var(--hf-s-xl);
  margin: 0.3em 0;
}

.preview-area :deep(li) {
  margin: 0.2em 0;
}

.preview-area :deep(hr) {
  border: none;
  border-top: 1px solid var(--glass-border-faint);
  margin: 1em 0;
}

/* 底部信息栏 */
.editor-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: var(--hf-s-xs);
}

.word-count {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
}

.editor-actions {
  display: flex;
  gap: var(--hf-s-sm);
}

.btn-cancel {
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-sm);
  border: 1px solid var(--glass-border-faint);
  background: transparent;
  color: rgba(var(--hf-ink-white-rgb), 0.5);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.btn-cancel:hover {
  background: var(--hf-overlay-white-3);
  color: var(--hf-ink-strong-3);
}

.btn-save {
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-sm);
  border: none;
  background: var(--accent, #d4a574);
  color: var(--hf-white);
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-medium);
  font-family: inherit;
  cursor: pointer;
  transition: opacity var(--hf-motion-md);
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
}

.btn-save:hover { opacity: 0.85; }
.btn-save:disabled { opacity: 0.35; cursor: default; }

.shortcut-hint {
  font-size: var(--hf-f-micro);
  opacity: 0.6;
  font-weight: var(--hf-fw-regular);
}

/* 动画 */
.modal-enter-active { transition: all var(--hf-motion-lg) var(--hf-ease-out); }
.modal-leave-active { transition: all var(--hf-motion-md) var(--hf-ease-in); }
.modal-enter-from { opacity: 0; }
.modal-enter-from .editor-card { transform: scale(0.95) translateY(16px); }
.modal-leave-to { opacity: 0; }
.modal-leave-to .editor-card { transform: scale(0.95); }

@media (max-width: 600px) {
  .editor-footer { flex-direction: column; align-items: stretch; gap: var(--hf-s-sm); }
  .word-count { text-align: left; }
}

/* ---- G1 打字机滚动：开启态约束正文框为固定高度、内部滚动 ---- */
.content-area.typewriter-on {
  max-height: 45vh;
  overflow-y: auto;
  resize: none;
}

/* ---- G3 文档大纲侧栏 ---- */
.editor-body {
  display: flex;
  align-items: stretch;
  gap: var(--hf-s-md);
  min-height: 0;
}

.editor-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}

.outline-sidebar {
  flex: 0 0 200px;
  max-width: 40vw;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--glass-border-faint);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  overflow: hidden;
}

.outline-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-bottom: 1px solid var(--glass-border-faint);
}

.outline-title {
  font-size: var(--hf-f-xs);
  letter-spacing: 2px;
  color: rgba(var(--hf-ink-white-rgb), 0.5);
}

.outline-close {
  width: 22px;
  height: 22px;
  border: none;
  background: transparent;
  color: rgba(var(--hf-ink-white-rgb), 0.4);
  cursor: pointer;
  border-radius: 50%;
  font-size: var(--hf-f-base);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--hf-motion-sm);
}
.outline-close:hover { background: var(--hf-overlay-white-6); color: rgba(var(--hf-ink-white-rgb), 0.8); }

.outline-list {
  flex: 1;
  overflow-y: auto;
  padding: var(--hf-s-xs) 0;
}

.outline-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  cursor: pointer;
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-white-rgb), 0.7);
  transition: background var(--hf-motion-sm), color var(--hf-motion-sm);
}
.outline-item:hover { background: var(--hf-overlay-white-4); color: rgba(var(--hf-ink-white-rgb), 0.95); }
.outline-item.lv-1 { font-weight: var(--hf-fw-semibold); color: rgba(var(--hf-ink-white-rgb), 0.85); }
.outline-item.lv-2 { font-size: 11px; }
.outline-item.lv-3,
.outline-item.lv-4,
.outline-item.lv-5,
.outline-item.lv-6 { font-size: 11px; opacity: 0.85; }

.outline-caret {
  flex: 0 0 auto;
  width: 14px;
  height: 14px;
  border: none;
  background: transparent;
  color: rgba(var(--hf-ink-white-rgb), 0.5);
  cursor: pointer;
  font-size: var(--hf-f-micro);
  line-height: 1;
  padding: 0;
  transition: transform var(--hf-motion-sm);
}
.outline-caret.collapsed { transform: rotate(0deg); }
.outline-caret:not(.collapsed) { transform: rotate(90deg); }
.outline-caret-placeholder { flex: 0 0 auto; width: 14px; }

.outline-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.outline-empty {
  padding: var(--hf-s-md);
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-white-rgb), 0.3);
  margin: 0;
}

/* ---- G10 角色/场景卡侧栏 ---- */
.cc-body {
  flex: 1;
  overflow-y: auto;
  padding: var(--hf-s-sm);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.cc-add {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px dashed var(--glass-border-faint);
  background: transparent;
  color: rgba(var(--hf-ink-white-rgb), 0.7);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-sm);
}
.cc-add:hover { background: var(--hf-overlay-white-4); color: rgba(var(--hf-ink-white-rgb), 0.95); }

.cc-empty {
  font-size: var(--hf-f-xs);
  color: rgba(var(--hf-ink-white-rgb), 0.3);
  padding: var(--hf-s-sm);
  margin: 0;
}

.cc-card {
  border: 1px solid var(--glass-border-faint);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-sm);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  background: rgba(var(--accent-rgb), 0.03);
}

.cc-card-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
}

.cc-name {
  flex: 1;
  min-width: 0;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: 1px solid var(--glass-border-faint);
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: rgba(var(--hf-ink-white-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
  box-sizing: border-box;
}
.cc-name:focus { border-color: var(--glass-border); }

.cc-kind {
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border: 1px solid var(--glass-border-faint);
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: rgba(var(--hf-ink-white-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
  cursor: pointer;
}
.cc-kind:focus { border-color: var(--glass-border); }

.cc-del {
  width: 22px;
  height: 22px;
  flex: 0 0 auto;
  border: none;
  background: transparent;
  color: rgba(var(--hf-ink-white-rgb), 0.4);
  cursor: pointer;
  border-radius: 50%;
  font-size: var(--hf-f-sm);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--hf-motion-sm);
}
.cc-del:hover { background: var(--hf-overlay-white-6); color: rgba(var(--hf-ink-white-rgb), 0.8); }

.cc-field {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: 1px solid var(--glass-border-faint);
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: rgba(var(--hf-ink-white-rgb), 0.75);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
  box-sizing: border-box;
  resize: vertical;
}
.cc-field:focus { border-color: var(--glass-border); }
.cc-desc { min-height: 48px; }

.cc-related {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.cc-link {
  align-self: flex-start;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-sm);
}
.cc-link:hover { background: rgba(var(--accent-rgb), 0.16); }

.cc-links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xxs);
}

.cc-link-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.06);
  color: rgba(var(--hf-ink-white-rgb), 0.7);
  font-size: var(--hf-f-micro);
}

.cc-link-x {
  border: none;
  background: transparent;
  color: inherit;
  opacity: 0.5;
  cursor: pointer;
  font-size: var(--hf-f-base);
  line-height: 1;
  padding: 0;
}
.cc-link-x:hover { opacity: 1; }

/* 窄屏：角色卡侧栏同大纲改为底部横排 */
@media (max-width: 600px) {
  .character-cards-sidebar { flex-basis: auto; max-width: none; max-height: 30vh; }
}

/* 窄屏：大纲侧栏改为底部横排，避免挤压正文 */
@media (max-width: 600px) {
  .editor-body { flex-direction: column; }
  .outline-sidebar { flex-basis: auto; max-width: none; max-height: 30vh; }
}

/* ---- G4 专注/沉浸全屏 ---- */
.modal-overlay.focus-mode {
  background: rgba(0, 0, 0, 0.96);
}
.editor-card.focus-mode {
  width: 100vw;
  max-width: 100vw;
  max-height: 100vh;
  height: 100vh;
  border: none;
  border-radius: 0;
  padding: 0;
  background: #0d0d12;
  overflow: hidden;
}
.editor-card.focus-mode .editor-header,
.editor-card.focus-mode .tag-section,
.editor-card.focus-mode .editor-tools,
.editor-card.focus-mode .editor-tabs,
.editor-card.focus-mode .editor-footer,
.editor-card.focus-mode .outline-sidebar {
  display: none;
}
.editor-card.focus-mode :deep(.backlinks-panel) {
  display: none;
}
.editor-card.focus-mode .editor-body {
  flex: 1;
  min-height: 0;
  padding: 8vh 0;
}
.editor-card.focus-mode .editor-main {
  max-width: 760px;
  margin: 0 auto;
  width: 100%;
  height: 100%;
}
.editor-card.focus-mode .content-area,
.editor-card.focus-mode .preview-area {
  height: 100%;
  min-height: 60vh;
  max-height: none;
  border: none;
  background: transparent;
  color: rgba(var(--hf-ink-white-rgb), 0.82);
  font-size: 1.05em;
  line-height: 1.9;
  resize: none;
}
.focus-exit {
  position: fixed;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 10;
  padding: var(--hf-s-xs) var(--hf-s-lg);
  border-radius: var(--hf-r-pill, 999px);
  border: 1px solid var(--glass-border);
  background: var(--hf-overlay-white-6);
  color: rgba(var(--hf-ink-white-rgb), 0.85);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: background var(--hf-motion-sm), color var(--hf-motion-sm);
}
.focus-exit:hover {
  background: var(--hf-overlay-white-12);
  color: var(--hf-white);
}

/* ---- G5 待办交互勾选（预览区可点击 checkbox） ---- */
.preview-area :deep(.task-item) {
  cursor: pointer;
  list-style: none;
}
.preview-area :deep(.task-item.done) {
  opacity: 0.65;
  text-decoration: line-through;
  text-decoration-color: rgba(var(--hf-ink-white-rgb), 0.4);
}
.preview-area :deep(.task-cb) {
  margin-right: 6px;
  vertical-align: middle;
  cursor: pointer;
  accent-color: var(--accent);
}

/* ---- G7 块引用内联嵌入 ---- */
.preview-area :deep(.hf-block-embed) {
  margin: 0.6em 0;
  border-left: 3px solid var(--accent, #d4a574);
  border-radius: 0 var(--hf-r-sm) var(--hf-r-sm) 0;
  background: rgba(var(--accent-rgb), 0.06);
  overflow: hidden;
}
.preview-area :deep(.hf-block-embed__head) {
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
  letter-spacing: 1px;
  color: rgba(var(--hf-ink-white-rgb), 0.45);
  border-bottom: 1px solid var(--glass-border-faint);
}
.preview-area :deep(.hf-block-embed__body) {
  padding: var(--hf-s-sm) var(--hf-s-md);
  color: rgba(var(--hf-ink-white-rgb), 0.78);
}
.preview-area :deep(.hf-block-embed--missing) {
  margin: 0.6em 0;
  padding: var(--hf-s-xs) var(--hf-s-md);
  font-size: var(--hf-f-xs);
  font-style: italic;
  color: rgba(var(--hf-ink-white-rgb), 0.4);
  border-left: 3px solid rgba(var(--hf-ink-white-rgb), 0.2);
  border-radius: 0 var(--hf-r-sm) var(--hf-r-sm) 0;
  background: rgba(var(--hf-ink-white-rgb), 0.04);
}

/* ---- G8 写作目标 ---- */
.goal-wrap {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}
.goal-ring {
  display: inline-flex;
  width: 22px;
  height: 22px;
  line-height: 0;
}
.goal-ring-svg {
  display: block;
}
.goal-input {
  width: 84px;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border: 1px solid var(--glass-border-faint);
  border-radius: var(--hf-r-sm);
  background: transparent;
  color: rgba(var(--hf-ink-white-rgb), 0.75);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  outline: none;
  box-sizing: border-box;
}
.goal-input:focus {
  border-color: var(--glass-border);
}
.goal-stat {
  font-size: var(--hf-f-xs);
  color: var(--text-muted, rgba(var(--text-primary-rgb), 0.44));
}
.goal-done {
  font-size: var(--hf-f-xs);
  color: var(--accent);
  font-weight: var(--hf-fw-medium);
}

@media (max-width: 600px) {
  .goal-wrap { justify-content: flex-start; }
}

/* G2 所见即所得：块级就地编辑，沿用预览排版 */
.wysiwyg-area { display: flex; flex-direction: column; gap: 6px; }
.wysi-block {
  border-radius: var(--hf-r-sm);
  padding: 2px 6px;
  outline: none;
  transition: background var(--hf-motion-sm) var(--hf-ease-base);
}
.wysi-block:hover { background: var(--hf-overlay-black-6); }
.wysi-block:focus { background: var(--hf-overlay-black-9); box-shadow: inset 0 0 0 1px var(--glass-border); }
</style>