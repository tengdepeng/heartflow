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
            <button class="close-btn" @click="cancel" aria-label="关闭笔记编辑器">✕</button>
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
                <button class="tag-remove" :aria-label="'移除标签 ' + t" @click="removeTag(t)">×</button>
              </span>
            </div>
            <input
              v-model="tagInput"
              class="tag-input"
              placeholder="添加标签…"
              @keyup.enter.prevent="addTag"
              @keydown.backspace="handleBackspace"
            />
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
          </div>

          <!-- 正文区：编辑/预览 + 可选大纲侧栏（G3） -->
          <div class="editor-body">
            <div class="editor-main">
              <!-- 编辑/预览模式切换 -->
              <div class="editor-tabs">
                <button
                  :class="['tab-btn', { active: editMode === 'edit' }]"
                  @click="editMode = 'edit'"
                >编辑</button>
                <button
                  :class="['tab-btn', { active: editMode === 'preview' }]"
                  @click="editMode = 'preview'"
                >预览</button>
              </div>

              <!-- 正文编辑区 -->
              <textarea
                v-if="editMode === 'edit'"
                ref="contentRef"
                v-model="form.content"
                :class="['content-area', { 'typewriter-on': typewriter }]"
                placeholder="支持 Markdown 语法：**加粗** *斜体* `代码` [链接](url)"
                @keydown="handleKeydown"
                @input="updateTypewriterScroll"
                @keyup="updateTypewriterScroll"
                @click="updateTypewriterScroll"
                @select="updateTypewriterScroll"
              />
              <!-- 预览区 -->
              <div
                v-else
                class="preview-area"
                v-html="previewHtml"
                @click="onPreviewClick"
              />
            </div>

            <!-- G3 文档大纲侧栏（可收起） -->
            <Transition name="outline">
              <aside v-if="outlineOn" class="outline-sidebar" aria-label="文档大纲">
                <div class="outline-head">
                  <span class="outline-title">大纲</span>
                  <button class="outline-close" @click="outlineOn = false" aria-label="关闭大纲">✕</button>
                </div>
                <div class="outline-list" v-if="visibleOutline.length">
                  <div
                    v-for="item in visibleOutline"
                    :key="outlineNodeKey(item.node)"
                    class="outline-item"
                    :class="'lv-' + item.node.level"
                    :style="{ paddingLeft: (item.depth * 14 + 8) + 'px' }"
                    @click="jumpToHeading(item.node)"
                  >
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
                  <button class="outline-close" @click="characterCardsOn = false" aria-label="关闭角色卡">✕</button>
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
                      <button class="cc-del" @click="deleteCharacterCard(card.id)" aria-label="删除卡片">🗑</button>
                    </div>
                    <input v-model="card.role" class="cc-field" placeholder="身份/角色（可选）" aria-label="身份" />
                    <textarea v-model="card.desc" class="cc-field cc-desc" placeholder="描述（可选）" aria-label="描述"></textarea>
                    <div class="cc-related">
                      <button class="cc-link" @click="linkCurrentNote(card)">关联当前笔记</button>
                      <div v-if="card.relatedNoteIds.length" class="cc-links">
                        <span v-for="rid in card.relatedNoteIds" :key="rid" class="cc-link-chip">
                          {{ noteTitleById(rid) }}
                          <button class="cc-link-x" @click="unlinkNote(card, rid)" :aria-label="'取消关联 ' + rid">×</button>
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
                  <button class="lp-close" @click="closeLinkPicker" aria-label="关闭">✕</button>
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
                  >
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
import { ref, reactive, watch, computed, nextTick, onBeforeUnmount } from 'vue'
import type { Note } from '../types'
import { SPINE_COLORS } from '../modules/study/types'
import { renderMarkdown, countWords, countChars } from '../utils/markdown'
import { useStudy } from '../modules/study'
import { resolveTargetId, useNoteLinks, getBlockContent, splitBlockRef } from '../modules/study/note-links'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import BacklinksPanel from './BacklinksPanel.vue'
import { storage } from '../engine/storage'
import { escapeHtml } from '../utils/html'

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
const editMode = ref<'edit' | 'preview'>('edit')

const study = useStudy()

// 双向链接（INCR-229 薄委托化）：宿主计算后注入 BacklinksPanel
const { getBacklinks, getOutgoingLinks } = useNoteLinks()
const editorBacklinks = computed(() => props.note ? getBacklinks(props.note.id) : [])
const editorOutgoing = computed(() => props.note ? getOutgoingLinks(props.note.id) : [])

const wordCount = computed(() => countWords(form.content))
const charCount = computed(() => countChars(form.content))

// ============================================================
// G1 打字机滚动（默认关，本地持久化 hf:note:typewriter）
// 编辑时让当前光标行恒居视口约 1/3 高度（文字上滚、光标固定）。
// 纯原生 scroll + 光标/selection 监听，零联网。
// ============================================================
const TYPEWRITER_KEY = 'hf:note:typewriter'
const typewriter = ref<boolean>(storage.getKV(TYPEWRITER_KEY, false))
watch(typewriter, (v) => {
  storage.setKV(TYPEWRITER_KEY, v)
  // 开启瞬间把当前光标行对齐到 1/3（若编辑器已打开）
  if (v && contentRef.value) {
    nextTick(() => updateTypewriterScroll())
  }
})

/** 读取 textarea 单行像素高度（兼容 line-height 为 normal 的情况） */
function getLineHeightPx(el: HTMLTextAreaElement): number {
  const style = getComputedStyle(el)
  const lh = parseFloat(style.lineHeight)
  if (!Number.isNaN(lh) && lh > 0) return lh
  const fs = parseFloat(style.fontSize) || 16
  return fs * 1.7
}

/** 让当前光标行对齐到视口约 1/3 高度 */
function updateTypewriterScroll(): void {
  const ta = contentRef.value
  if (!ta || !typewriter.value) return
  const caret = ta.selectionStart ?? 0
  const lineIndex = form.content.slice(0, caret).split('\n').length - 1
  const lineHeight = getLineHeightPx(ta)
  const target = lineIndex * lineHeight - ta.clientHeight / 3
  ta.scrollTop = Math.max(0, target)
}

// ============================================================
// G3 文档大纲导航（默认关，本地持久化 hf:note:outline）
// 从正文 Markdown 标题（# … ######）解析生成大纲树，点击跳锚、节点折叠。
// 就地小函数解析标题，不污染 mind-map.ts（其 parseOutline 解析缩进大纲、非 MD 标题）。
// ============================================================
const OUTLINE_KEY = 'hf:note:outline'
const outlineOn = ref<boolean>(storage.getKV(OUTLINE_KEY, false))
watch(outlineOn, (v) => storage.setKV(OUTLINE_KEY, v))

/** 大纲节点（就地结构，不进入全局类型） */
interface OutlineNode {
  level: number
  text: string
  /** 0 起行号（用于跳锚） */
  line: number
  /** 该行在 form.content 中的字符偏移（用于 setSelectionRange） */
  charStart: number
  children: OutlineNode[]
}

/** 从 Markdown 正文提取标题层级树。
 *  忽略围栏代码块（``` / ~~~）内的 #；支持 # ~ ######；要求 # 后至少一个空格。 */
function extractOutline(md: string): OutlineNode[] {
  const lines = md.split('\n')
  const roots: OutlineNode[] = []
  const stack: OutlineNode[] = []
  let inFence = false
  lines.forEach((raw, idx) => {
    const trimmed = raw.trim()
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      inFence = !inFence
      return
    }
    if (inFence) return
    const m = raw.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/)
    if (!m) return
    const level = m[1].length
    const text = m[2].trim()
    const charStart = lines.slice(0, idx).reduce((acc, l) => acc + l.length + 1, 0)
    const node: OutlineNode = { level, text, line: idx, charStart, children: [] }
    while (stack.length > 0 && stack[stack.length - 1].level >= level) stack.pop()
    if (stack.length === 0) roots.push(node)
    else stack[stack.length - 1].children.push(node)
    stack.push(node)
  })
  return roots
}

const outlineTree = computed<OutlineNode[]>(() => extractOutline(form.content))

/** 折叠态仅会话内记忆（不持久化，避免与内容漂移）；键含行号+文本以稳定身份 */
const outlineCollapsed = ref<Record<string, boolean>>({})
function outlineNodeKey(node: OutlineNode): string {
  return `${node.level}:${node.text}:${node.line}`
}
function isOutlineCollapsed(node: OutlineNode): boolean {
  return !!outlineCollapsed.value[outlineNodeKey(node)]
}
function toggleOutlineCollapse(node: OutlineNode): void {
  const k = outlineNodeKey(node)
  outlineCollapsed.value = { ...outlineCollapsed.value, [k]: !outlineCollapsed.value[k] }
}

/** 扁平化可见大纲（遵循折叠态），供模板 v-for 渲染 */
const visibleOutline = computed<Array<{ node: OutlineNode; depth: number }>>(() => {
  const out: Array<{ node: OutlineNode; depth: number }> = []
  const walk = (nodes: OutlineNode[], depth: number) => {
    for (const n of nodes) {
      out.push({ node: n, depth })
      if (!isOutlineCollapsed(n) && n.children.length) walk(n.children, depth + 1)
    }
  }
  walk(outlineTree.value, 0)
  return out
})

/** 点击大纲节点：跳到对应锚点（编辑态定位光标并滚动；预览态切回编辑后定位） */
async function jumpToHeading(node: OutlineNode): Promise<void> {
  if (editMode.value !== 'edit') {
    editMode.value = 'edit'
    await nextTick()
  }
  const ta = contentRef.value
  if (!ta) return
  ta.focus()
  ta.setSelectionRange(node.charStart, node.charStart)
  const lineHeight = getLineHeightPx(ta)
  // 标题行靠近视口顶部；若打字机开启则对齐 1/3（光标高亮更明显）
  const y = node.line * lineHeight - ta.clientHeight * (typewriter.value ? 1 / 3 : 0.12)
  ta.scrollTop = Math.max(0, y)
}

// ============================================================
// G4 专注/沉浸全屏（默认关，本地持久化 hf:note:focus）
// 编辑器进入全屏沉浸态：隐去页面 chrome、放大写作区、背景加深模糊；Esc 退出。
// ============================================================
const FOCUS_KEY = 'hf:note:focus'
const focus = ref<boolean>(storage.getKV(FOCUS_KEY, false))
watch(focus, (v) => {
  storage.setKV(FOCUS_KEY, v)
  if (v && editMode.value === 'edit') {
    nextTick(() => contentRef.value?.focus())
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
// G5 待办交互勾选（默认关，本地持久化 hf:note:task-check）
// 预览区把 - [ ] / - [x] 渲染为可点击 checkbox；点击写回 form.content
// （笔记正文工作副本），经现有保存流程（@save → Study.handleSave）持久化，
// 不另造存储。任务行按「源文顺序、跳过围栏代码块」与渲染顺序对齐。
// ============================================================
const TASK_CHECK_KEY = 'hf:note:task-check'
const taskCheck = ref<boolean>(storage.getKV(TASK_CHECK_KEY, false))
watch(taskCheck, (v) => storage.setKV(TASK_CHECK_KEY, v))

/** 把渲染后的任务清单 checkbox 变为可点击（去掉 disabled，带上源文序号） */
function decorateTaskCheckboxes(html: string): string {
  let idx = 0
  return html.replace(
    /<li class="task-item( done)?">\s*<input type="checkbox" disabled( checked)?>/g,
    (_m: string, doneCls: string, checked: string) => {
      const i = idx++
      const cls = doneCls ? ' done' : ''
      const chk = checked ? ' checked' : ''
      return `<li class="task-item${cls}" data-task-index="${i}"><input type="checkbox" class="task-cb" data-task-index="${i}"${chk}>`
    },
  )
}

/** 按渲染顺序切换第 i 个任务行的勾选状态，写回 form.content */
function toggleTaskByIndex(i: number): void {
  const lines = form.content.split('\n')
  let count = -1
  let inFence = false
  for (let li = 0; li < lines.length; li++) {
    const trimmed = lines[li].trim()
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      inFence = !inFence
      continue
    }
    if (inFence) continue
    const m = lines[li].match(/^[-*+]\s+\[([ xX])\]\s/)
    if (!m) continue
    count++
    if (count === i) {
      const isChecked = m[1].toLowerCase() === 'x'
      const mark = isChecked ? '[ ]' : '[x]'
      lines[li] = lines[li].replace(/^([-*+]\s+)\[[ xX]\](\s)/, `$1${mark}$2`)
      break
    }
  }
  form.content = lines.join('\n')
}

// ============================================================
// G7 块引用内联嵌入（默认关，本地持久化 hf:note:block-embed）
// 解析 ![[noteId#anchor]]，用 note-links 的 getBlockContent 取块内容，
// 以只读镜像内联渲染（源改即变）。对不含 ![[ 的块复用 renderMarkdown 防递归。
// ============================================================
const BLOCK_EMBED_KEY = 'hf:note:block-embed'
const blockEmbed = ref<boolean>(storage.getKV(BLOCK_EMBED_KEY, false))
watch(blockEmbed, (v) => storage.setKV(BLOCK_EMBED_KEY, v))

/** 安全渲染嵌入块正文（剥离内层 ![[ 防递归，复用既有 renderMarkdown） */
function renderEmbedContent(content: string): string {
  const stripped = content.replace(/!\[\[[^\]]+\]\]/g, '⟦嵌入块⟧')
  return renderMarkdown(stripped)
}

/** 将正文中的 ![[token]] 替换为只读内联嵌入块（找不到则降级提示） */
function transformBlockEmbeds(md: string): string {
  return md.replace(/!\[\[([^\]]+)\]\]/g, (_m: string, raw: string) => {
    const token = raw.trim()
    const { ref, blockId } = splitBlockRef(token)
    const id = resolveTargetId(ref, study.notes.value)
    if (!id) {
      return `<div class="hf-block-embed hf-block-embed--missing">⚠ 未找到引用：${escapeHtml(token)}</div>`
    }
    const note = study.notes.value.find((n) => n.id === id)
    if (!note) {
      return `<div class="hf-block-embed hf-block-embed--missing">⚠ 引用已失效：${escapeHtml(token)}</div>`
    }
    const block = blockId ? getBlockContent(note.content, blockId) : note.content
    if (!block) {
      return `<div class="hf-block-embed hf-block-embed--missing">⚠ 块未找到：${escapeHtml(token)}</div>`
    }
    const body = renderEmbedContent(block)
    return (
      `<div class="hf-block-embed" data-embed-note="${escapeHtml(id)}" data-embed-block="${escapeHtml(blockId || '')}">` +
      `<div class="hf-block-embed__head">▸ ${escapeHtml(note.title || '未命名笔记')}</div>` +
      `<div class="hf-block-embed__body">${body}</div></div>`
    )
  })
}

// ============================================================
// 预览 HTML（G5/G7 增强后的最终产物）
// ============================================================
const previewHtml = computed<string>(() => {
  const md = blockEmbed.value ? transformBlockEmbeds(form.content) : form.content
  const html = renderMarkdown(md)
  return taskCheck.value ? decorateTaskCheckboxes(html) : html
})

// ============================================================
// G8 写作目标（默认关，本地持久化 hf:note:write-goal）
// 字数 / 分钟目标 + 进度环，达标提示；纯本地。目标数值另行持久化。
// ============================================================
const WRITE_GOAL_KEY = 'hf:note:write-goal'
const WRITE_GOAL_WORDS_KEY = 'hf:note:write-goal:words'
const WRITE_GOAL_MINS_KEY = 'hf:note:write-goal:mins'
const writeGoal = ref<boolean>(storage.getKV(WRITE_GOAL_KEY, false))
const targetWords = ref<number>(storage.getKV<number>(WRITE_GOAL_WORDS_KEY, 0))
const targetMins = ref<number>(storage.getKV<number>(WRITE_GOAL_MINS_KEY, 0))
watch(writeGoal, (v) => storage.setKV(WRITE_GOAL_KEY, v))
watch(targetWords, (v) => storage.setKV(WRITE_GOAL_WORDS_KEY, Number.isFinite(v) && v >= 0 ? v : 0))
watch(targetMins, (v) => storage.setKV(WRITE_GOAL_MINS_KEY, Number.isFinite(v) && v >= 0 ? v : 0))

const elapsedSec = ref(0)
let goalTimer: ReturnType<typeof setInterval> | null = null
const elapsedMin = computed(() => Math.floor(elapsedSec.value / 60))

function startGoalTimer(): void {
  stopGoalTimer()
  if (writeGoal.value && props.visible) {
    goalTimer = setInterval(() => {
      elapsedSec.value++
    }, 1000)
  }
}
function stopGoalTimer(): void {
  if (goalTimer !== null) {
    clearInterval(goalTimer)
    goalTimer = null
  }
}

const wordsMet = computed(() => targetWords.value > 0 && wordCount.value >= targetWords.value)
const minsMet = computed(() => targetMins.value > 0 && elapsedMin.value >= targetMins.value)
const goalMet = computed(
  () =>
    (targetWords.value > 0 || targetMins.value > 0) &&
    (!targetWords.value || wordsMet.value) &&
    (!targetMins.value || minsMet.value),
)
const goalProgress = computed(() => {
  if (!targetWords.value || targetWords.value <= 0) return 0
  return Math.min(1, wordCount.value / targetWords.value)
})
const goalRingSvg = computed(() => {
  const p = goalProgress.value
  const r = 9
  const circ = 2 * Math.PI * r
  const off = circ * (1 - p)
  return (
    `<svg width="22" height="22" viewBox="0 0 22 22" class="goal-ring-svg" aria-hidden="true">` +
    `<circle cx="11" cy="11" r="${r}" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="3"/>` +
    `<circle cx="11" cy="11" r="${r}" fill="none" stroke-width="3" stroke-linecap="round" ` +
    `stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}" transform="rotate(-90 11 11)" style="stroke: var(--accent, #d4a574)"/>` +
    `</svg>`
  )
})

watch([writeGoal, () => props.visible], () => {
  if (writeGoal.value && props.visible) startGoalTimer()
  else stopGoalTimer()
})
onBeforeUnmount(stopGoalTimer)

// ============================================================
// G10 角色/场景卡（默认关，本地持久化 hf:note:character-cards）
// 在编辑器内维护人物/场景/其他卡片，纯本地 KV 存储，可关联到当前笔记。
// 不改动 Note 模型与 useNote()。form 无 id 字段 ⇒ 关联目标取自 props.note.id。
// 说明：开关布尔态与卡片数组不能共用同一 KV 键，故开关单独存于
//      hf:note:character-cards:on（默认 false，宪法默认关），
//      卡片数据存于 hf:note:character-cards（默认 []，即验收要求的 3 个键之一）。
// ============================================================
const CARDS_ON_KEY = 'hf:note:character-cards:on'
const CARDS_KEY = 'hf:note:character-cards'
interface CharacterCard {
  id: string
  name: string
  kind: 'character' | 'scene' | 'other'
  role?: string
  desc?: string
  relatedNoteIds: string[]
  createdAt: string
}
const characterCardsOn = ref<boolean>(storage.getKV(CARDS_ON_KEY, false))
watch(characterCardsOn, (v) => storage.setKV(CARDS_ON_KEY, v))
const characterCards = ref<CharacterCard[]>(storage.getKV(CARDS_KEY, []))
watch(characterCards, (v) => storage.setKV(CARDS_KEY, v), { deep: true })

/** 新增卡片（名称经 prompt 获取，默认 kind=character） */
function addCharacterCard(): void {
  const raw = window.prompt('卡片名称（角色 / 场景名）', '')
  if (raw === null) return
  const name = raw.trim()
  if (!name) return
  const card: CharacterCard = {
    id: 'cc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name,
    kind: 'character',
    relatedNoteIds: [],
    createdAt: new Date().toISOString(),
  }
  characterCards.value = [...characterCards.value, card]
}

/** 删除卡片 */
function deleteCharacterCard(id: string): void {
  characterCards.value = characterCards.value.filter(c => c.id !== id)
}

/** 关联当前笔记（去重） */
function linkCurrentNote(card: CharacterCard): void {
  const noteId = props.note?.id
  if (!noteId) return
  if (card.relatedNoteIds.includes(noteId)) return
  const updated: CharacterCard = { ...card, relatedNoteIds: [...card.relatedNoteIds, noteId] }
  characterCards.value = characterCards.value.map(c => c.id === card.id ? updated : c)
}

/** 取消关联某笔记 */
function unlinkNote(card: CharacterCard, noteId: string): void {
  const updated: CharacterCard = { ...card, relatedNoteIds: card.relatedNoteIds.filter(id => id !== noteId) }
  characterCards.value = characterCards.value.map(c => c.id === card.id ? updated : c)
}

/** 关联笔记的标题（用于展示；找不到显示已删除） */
function noteTitleById(id: string): string {
  const n = study.notes.value.find(x => x.id === id)
  return n ? (n.title || '未命名笔记') : '（已删除）'
}

/** 预览区点击：G5 待办勾选优先；否则既有内联双链打开 */
function onPreviewClick(e: MouseEvent) {
  if (taskCheck.value) {
    const hit = (e.target as HTMLElement).closest('[data-task-index]')
    if (hit) {
      const raw = hit.getAttribute('data-task-index')
      const i = raw == null ? NaN : Number(raw)
      if (!Number.isNaN(i)) {
        toggleTaskByIndex(i)
        return
      }
    }
  }
  const target = e.target as HTMLElement | null
  const link = target?.closest('.wikilink') as HTMLElement | null
  if (!link) return
  const token = link.getAttribute('data-wikilink')
  if (!token) return
  const id = resolveTargetId(token, study.notes.value)
  if (!id) return
  const blockId = link.getAttribute('data-blockid')
  if (blockId) emit('openBlock', id, blockId)
  else emit('open', id)
}

/** 在光标所在行尾插入块锚点 ^id（Obsidian 风格，便于被 [[笔记#id]] 引用） */
function insertBlockAnchor() {
  const ta = contentRef.value
  const id = 'b' + Math.random().toString(36).slice(2, 8)
  const caret = ta ? (ta.selectionStart ?? form.content.length) : form.content.length
  const nl = form.content.indexOf('\n', caret)
  const end = nl === -1 ? form.content.length : nl
  const anchor = ` ^${id}`
  form.content = form.content.slice(0, end) + anchor + form.content.slice(end)
  nextTick(() => {
    if (!ta) return
    const pos = end + anchor.length
    ta.focus()
    ta.setSelectionRange(pos, pos)
  })
}

/** 插入双链浮层：列出除自身外的笔记，选中后于光标处插入 [[id]] */
const showLinkPicker = ref(false)
const linkQuery = ref('')
const linkCandidates = computed(() => {
  const q = linkQuery.value.trim().toLowerCase()
  const selfId = props.note?.id ?? null
  return study.notes.value
    .filter(n => n.id !== selfId)
    .filter(n => !q || (n.title || '').toLowerCase().includes(q))
    .slice(0, 30)
})
function openLinkPicker() {
  showLinkPicker.value = true
  linkQuery.value = ''
}
function closeLinkPicker() {
  showLinkPicker.value = false
}
function insertLink(noteId: string) {
  const ta = contentRef.value
  const token = `[[${noteId}]]`
  const caret = ta ? (ta.selectionStart ?? form.content.length) : form.content.length
  form.content = form.content.slice(0, caret) + token + form.content.slice(caret)
  closeLinkPicker()
  nextTick(() => {
    if (!ta) return
    const pos = caret + token.length
    ta.focus()
    ta.setSelectionRange(pos, pos)
  })
}

/** 定位到指定块锚点（滚动 textarea 并选中） */
function focusBlockAnchor(blockId: string) {
  const ta = contentRef.value
  if (!ta) return
  const escaped = blockId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const m = form.content.match(new RegExp(`\\^${escaped}`))
  if (!m || m.index === undefined) return
  ta.focus()
  ta.setSelectionRange(m.index, m.index + ('^' + blockId).length)
}

watch(() => props.visible, async (v) => {
  if (v) {
    editMode.value = 'edit'
    elapsedSec.value = 0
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

// Esc 关闭契约（替换原 editor-card 上的 @keydown.escape）：
// 原写法只在焦点落在卡片内时生效，且双链浮层打开时一次 Esc 会「连关两层」。
// 现在：编辑器先入栈，双链浮层后入栈 ⇒ 一次 Esc 只关最上层（浮层优先）。
useEscapeDismiss(() => props.visible, cancel)
useEscapeDismiss(() => showLinkPicker.value, closeLinkPicker)
useEscapeDismiss(() => focus.value, exitFocus)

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

.tool-btn.active {
  background: rgba(var(--accent-rgb), 0.16);
  border-color: rgba(var(--accent-rgb), 0.85);
  color: var(--accent, #d4a574);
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
  color: var(--accent, #d4a574);
  text-decoration: none;
}

.preview-area :deep(a:hover) {
  text-decoration: underline;
}

.preview-area :deep(.wikilink) {
  color: var(--accent, #d4a574);
  cursor: pointer;
  border-bottom: 1px dashed rgba(var(--accent-rgb), 0.5);
  text-decoration: none;
  transition: background var(--hf-motion-sm), border-color var(--hf-motion-sm);
}

.preview-area :deep(.wikilink:hover) {
  background: rgba(var(--accent-rgb), 0.12);
  border-bottom-color: var(--accent, #d4a574);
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
  font-size: 10px;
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
  color: var(--accent, #d4a574);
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
  backdrop-filter: blur(14px);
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
  accent-color: var(--accent, #d4a574);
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
  color: var(--accent, #d4a574);
  font-weight: var(--hf-fw-medium);
}

@media (max-width: 600px) {
  .goal-wrap { justify-content: flex-start; }
}
</style>