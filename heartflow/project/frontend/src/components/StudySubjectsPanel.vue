<script setup lang="ts">
// ============================================================
// 思绪书房 · 学科中枢面板（OCTA 对标候选 A + B）
// 对标 octa: Study Notes 的「Share Sheet 一键导入」+「Subject 文件夹中枢」。
// 宪法红线：纯本地（文件选择器读取，不联网、不上传）；二进制资料只登记元数据。
// ============================================================
import { ref, computed } from 'vue'
import { askConfirm } from '../composables/useConfirm'
import {
  addSubject,
  renameSubject,
  removeSubject,
  addMaterial,
  assignMaterial,
  removeMaterial,
  subjectsRef,
  materialsOf,
  subjectStats,
  type StudyMaterialKind,
} from '../modules/study/subjects'

const subjects = subjectsRef()

/** 当前选中的学科 id（null = 收件箱/未归类视图） */
const activeId = ref<string | null>(null)

const newSubjectName = ref('')
const renamingId = ref<string | null>(null)
const renameText = ref('')

/** 本地统计（笔记数暂不接：本面板只管资料，笔记归属后续切片再接） */
const stats = computed(() => subjectStats(new Map()))

const activeMaterials = computed(() => materialsOf(activeId.value))

/** 格式体积 */
function formatSize(size?: number): string {
  if (size === undefined) return ''
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / 1024 / 1024).toFixed(1)} MB`
}

/** 类型中文名 */
function kindLabel(kind: StudyMaterialKind): string {
  return { text: '文本', markdown: 'Markdown', csv: '表格', image: '图片', pdf: 'PDF', other: '其他' }[
    kind
  ]
}

/** 新建学科 */
function onCreateSubject() {
  const name = newSubjectName.value.trim()
  if (!name) return
  const s = addSubject(name)
  newSubjectName.value = ''
  activeId.value = s.id
}

/** 开始重命名 */
function onStartRename(id: string, current: string) {
  renamingId.value = id
  renameText.value = current
}

/** 提交重命名 */
function onCommitRename() {
  if (!renamingId.value) return
  const name = renameText.value.trim()
  if (name) renameSubject(renamingId.value, name)
  renamingId.value = null
  renameText.value = ''
}

/** 删除学科（资料回到未归类，不连带删除） */
async function onRemoveSubject(id: string, name: string) {
  if (!(await askConfirm(`删除学科「${name}」？其资料会回到未归类，不会被删除。`, { danger: true }))) return
  removeSubject(id)
  if (activeId.value === id) activeId.value = null
}

/**
 * 导入本地文件（OCTA Share Sheet 的本地等价）。
 * - 文本类读入正文（≤2MB 保护），二进制类只登记元数据；
 * - 全部走浏览器本地 File 读取，不发任何网络请求。
 */
const MAX_TEXT_BYTES = 2 * 1024 * 1024

async function onPickFiles(e: Event) {
  const input = e.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  if (files.length === 0) return
  for (const f of files) {
    const isText = /\.(txt|text|md|markdown|csv|json|log)$/i.test(f.name)
    let content: string | undefined
    if (isText && f.size <= MAX_TEXT_BYTES) {
      content = await f.text()
    }
    addMaterial({ name: f.name, size: f.size, content, subjectId: activeId.value })
  }
  input.value = ''
}

/** 把资料移到某学科（下拉） */
function onMove(materialId: string, e: Event) {
  const value = (e.target as HTMLSelectElement).value
  assignMaterial(materialId, value === '' ? null : value)
}

/** 删除资料 */
async function onRemoveMaterial(id: string, name: string) {
  if (!(await askConfirm(`删除资料「${name}」？`, { danger: true }))) return
  removeMaterial(id)
}
</script>

<template>
  <section class="study-subjects panel">
    <header class="hd">
      <h3>学科中枢</h3>
      <p class="sub">资料按学科归拢，纯本地存储，不上传</p>
    </header>

    <!-- 新建学科 -->
    <div class="row new-subject">
      <input
        v-model="newSubjectName"
        type="text"
        placeholder="新建学科，如「古希腊语」"
        @keyup.enter="onCreateSubject"
      />
      <button type="button" class="hf-btn hf-btn--sm" @click="onCreateSubject">新建</button>
    </div>

    <div class="body">
      <!-- 学科侧栏 -->
      <nav class="sidebar">
        <button
          type="button"
          class="subj-item"
          :class="{ active: activeId === null }"
          @click="activeId = null"
        >
          <span class="name">未归类</span>
          <span class="count">{{ materialsOf(null).length }}</span>
        </button>

        <div v-for="s in subjects" :key="s.id" class="subj-item-wrap">
          <button
            type="button"
            class="subj-item"
            :class="{ active: activeId === s.id }"
            @click="activeId = s.id"
          >
            <span class="dot" :data-color="s.color" />
            <span class="name">
              <template v-if="renamingId === s.id">
                <input
                  v-model="renameText"
                  type="text"
                  class="rename-input"
                  @keyup.enter="onCommitRename"
                  @keyup.esc="renamingId = null"
                  @blur="onCommitRename"
                />
              </template>
              <template v-else>{{ s.name }}</template>
            </span>
            <span class="count">{{ stats.get(s.id)?.materials ?? 0 }}</span>
          </button>
          <div v-if="renamingId !== s.id" class="subj-actions">
            <button type="button" title="重命名" @click="onStartRename(s.id, s.name)">改</button>
            <button type="button" title="删除" @click="onRemoveSubject(s.id, s.name)">删</button>
          </div>
        </div>

        <p v-if="subjects.length === 0" class="empty">还没有学科，先建一个</p>
      </nav>

      <!-- 资料区 -->
      <div class="materials">
        <div class="row toolbar">
          <span class="cur">
            {{ activeId === null ? '未归类' : subjects.find((s) => s.id === activeId)?.name }}
            · {{ activeMaterials.length }} 份
          </span>
          <label class="import">
            <input type="file" multiple accept=".txt,.text,.md,.markdown,.csv,.json,.log,.pdf,.png,.jpg,.jpeg,.gif,.webp,.svg" @change="onPickFiles" />
            <span class="btn-like">导入资料</span>
          </label>
        </div>

        <ul v-if="activeMaterials.length > 0" class="mat-list">
          <li v-for="m in activeMaterials" :key="m.id" class="mat">
            <div class="meta">
              <span class="name" :title="m.name">{{ m.name }}</span>
              <span class="kind">{{ kindLabel(m.kind) }}</span>
              <span v-if="m.size !== undefined" class="size">{{ formatSize(m.size) }}</span>
              <span class="date">{{ m.importedOn }}</span>
            </div>
            <div class="ops">
              <select class="move" :value="m.subjectId ?? ''" @change="onMove(m.id, $event)">
                <option value="">未归类</option>
                <option v-for="s in subjects" :key="s.id" :value="s.id">{{ s.name }}</option>
              </select>
              <button type="button" title="删除" @click="onRemoveMaterial(m.id, m.name)">删</button>
            </div>
          </li>
        </ul>
        <p v-else class="empty">这个学科还没有资料，点「导入资料」选本地文件</p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.study-subjects {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0.9rem;
  border-radius: var(--radius-md, 12px);
  background: var(--bg-card, var(--hf-overlay-white-2));
  border: 1px solid var(--border-color, var(--hf-overlay-white-6));
}

.hd h3 {
  margin: 0;
  font-size: 0.95rem;
  color: var(--text-primary);
}

.hd .sub {
  margin: 0.2rem 0 0;
  font-size: 0.75rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.6));
}

.row {
  display: flex;
  gap: 0.4rem;
  align-items: center;
}

.new-subject input {
  flex: 1;
  padding: 0.35rem 0.5rem;
  font-size: 0.8rem;
  color: var(--text-primary);
  background: var(--bg-input, var(--hf-overlay-white-3));
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-xs);
}

.new-subject button,
.renaming {
  cursor: pointer;
}

.body {
  display: grid;
  grid-template-columns: minmax(120px, 180px) 1fr;
  gap: 0.75rem;
}

.sidebar {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.subj-item-wrap {
  position: relative;
}

.subj-item {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  width: 100%;
  padding: 0.3rem 0.4rem;
  font-size: 0.8rem;
  color: var(--text-primary);
  text-align: left;
  cursor: pointer;
  background: transparent;
  border: none;
  border-radius: var(--hf-r-xs);
}

.subj-item:hover {
  background: var(--hover-bg, var(--hf-overlay-white-2));
}

.subj-item.active {
  background: var(--accent-soft, rgba(var(--accent-rgb), 0.14));
}

.subj-item .name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.subj-item .count {
  font-size: 0.7rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

.dot {
  width: 8px;
  height: 8px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--accent, #d4a574);
}

.dot[data-color='jade'] { background: #7fae8e; }
.dot[data-color='slate'] { background: #7c8794; }
.dot[data-color='plum'] { background: #a084a8; }
.dot[data-color='rust'] { background: #b5715a; }
.dot[data-color='teal'] { background: #6ba3a0; }

/* 操作按钮常驻可见：移动端无 hover 态，纯 hover 隐藏会导致触屏无法删除。
   用 opacity 做弱化而非 display:none（保留可访问性与可点击性）。 */
.subj-actions {
  position: absolute;
  top: 50%;
  right: 0.3rem;
  display: flex;
  gap: 0.15rem;
  opacity: 0.35;
  transform: translateY(-50%);
  transition: opacity var(--hf-motion-sm) var(--hf-ease-base);
}

.subj-item-wrap:hover .subj-actions,
.subj-actions:focus-within {
  opacity: 1;
}

.subj-actions button,
.mat .ops button {
  padding: 0.05rem 0.3rem;
  font-size: var(--hf-f-micro);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.7));
  cursor: pointer;
  background: var(--bg-card, var(--hf-overlay-white-3));
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-xs);
}

.subj-actions button:hover,
.mat .ops button:hover {
  color: var(--text-primary);
  border-color: var(--accent);
}

.rename-input {
  width: 100%;
  padding: 0.1rem 0.25rem;
  font-size: 0.8rem;
  color: var(--text-primary);
  background: var(--bg-input, var(--hf-overlay-white-6));
  border: 1px solid var(--accent, #d4a574);
  border-radius: var(--hf-r-xs);
}

.materials {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
}

.toolbar {
  justify-content: space-between;
}

.toolbar .cur {
  font-size: 0.78rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.7));
}

.import input[type='file'] {
  display: none;
}

.btn-like {
  display: inline-block;
  padding: 0.28rem 0.6rem;
  font-size: 0.75rem;
  color: var(--text-primary);
  cursor: pointer;
  border: 1px solid var(--border-color, var(--hf-overlay-white-9));
  border-radius: var(--hf-r-xs);
}

.btn-like:hover {
  border-color: var(--accent);
}

.mat-list {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.mat {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.35rem 0.45rem;
  border-radius: var(--hf-r-xs);
  background: var(--bg-card, var(--bg-surface));
  border: 1px solid var(--border-color, var(--hf-overlay-white-4));
}

.mat .meta {
  display: flex;
  align-items: baseline;
  gap: 0.4rem;
  min-width: 0;
  font-size: 0.75rem;
}

.mat .name {
  overflow: hidden;
  color: var(--text-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mat .kind,
.mat .size,
.mat .date {
  flex-shrink: 0;
  font-size: var(--hf-f-micro);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}

.mat .ops {
  display: flex;
  flex-shrink: 0;
  gap: 0.25rem;
  align-items: center;
}

.move {
  padding: 0.15rem 0.25rem;
  font-size: 0.7rem;
  color: var(--text-primary);
  cursor: pointer;
  background: var(--bg-input, var(--hf-overlay-white-3));
  border: 1px solid var(--border-color, var(--hf-overlay-white-7));
  border-radius: var(--hf-r-xs);
}

.empty {
  margin: 0;
  padding: 0.8rem 0;
  font-size: 0.75rem;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.5));
  text-align: center;
}

@media (max-width: 720px) {
  .body {
    grid-template-columns: 1fr;
  }

  .mat {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>