<script setup lang="ts">
import UiIcon from '../ui/UiIcon.vue'
// ============================================================
// 外链房 · 写作提示词（用户模板）面板
// 内置模板只读；用户模板可增改删；编辑时自动解析 {{变量}} 并实时预览。
// 复用 engine/ai/prompt 的 renderTemplate，不另造渲染逻辑。
// ============================================================
import { ref, computed, reactive, onUnmounted } from 'vue'
import {
  getUserTemplates,
  getBuiltinTemplates,
  addUserTemplate,
  updateUserTemplate,
  removeUserTemplate,
  duplicateBuiltin,
  extractVariables,
  previewTemplate,
  type UserPromptTemplate,
} from '../../modules/external-room/prompts'
import type { AIPromptTemplate } from '../../engine/ai/types'
import { useEscapeDismiss } from '../../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../../composables/useBodyScrollLock'

const templates = ref<UserPromptTemplate[]>(getUserTemplates())
const builtins = getBuiltinTemplates()

const showForm = ref(false)
// Esc 关闭 + 背景滚动锁：全站浮层统一契约
useEscapeDismiss(() => showForm.value, () => { showForm.value = false })
useBodyScrollLock(() => showForm.value)
const editingId = ref<string | null>(null)
const form = reactive({ name: '', systemTemplate: '' })
const varInputs = ref<Record<string, string>>({})
const notice = ref<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null)

const variables = computed(() => extractVariables(form.systemTemplate))
const preview = computed(() => {
  const vars: Record<string, string> = {}
  for (const v of variables.value) vars[v] = varInputs.value[v] ?? ''
  return previewTemplate(form.systemTemplate, vars)
})

let noticeTimer: ReturnType<typeof setTimeout> | undefined
function flash(kind: 'ok' | 'warn' | 'err', text: string): void {
  notice.value = { kind, text }
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => (notice.value = null), 3600)
}
onUnmounted(() => {
  if (noticeTimer) clearTimeout(noticeTimer)
})

function reload(): void {
  templates.value = getUserTemplates()
}

function openAdd(): void {
  editingId.value = null
  form.name = ''
  form.systemTemplate = ''
  varInputs.value = {}
  showForm.value = true
}

function openEdit(t: UserPromptTemplate): void {
  editingId.value = t.id
  form.name = t.name
  form.systemTemplate = t.systemTemplate
  varInputs.value = { ...t.defaultVariables }
  showForm.value = true
}

function setVar(v: string, val: string): void {
  varInputs.value = { ...varInputs.value, [v]: val }
}

function save(): void {
  if (!form.name.trim()) {
    flash('warn', '请填写模板名称')
    return
  }
  if (!form.systemTemplate.trim()) {
    flash('warn', '请填写系统提示词内容')
    return
  }
  const vars: Record<string, string> = {}
  for (const v of variables.value) vars[v] = varInputs.value[v]?.trim() ?? ''
  if (editingId.value) {
    updateUserTemplate(editingId.value, {
      name: form.name,
      systemTemplate: form.systemTemplate,
      defaultVariables: vars,
    })
    flash('ok', `已更新「${form.name.trim()}」`)
  } else {
    addUserTemplate({ name: form.name, systemTemplate: form.systemTemplate, defaultVariables: vars })
    flash('ok', `已保存「${form.name.trim()}」`)
  }
  reload()
  showForm.value = false
  editingId.value = null
}

function del(t: UserPromptTemplate): void {
  removeUserTemplate(t.id)
  reload()
  flash('ok', `已删除「${t.name}」`)
}

function duplicate(b: AIPromptTemplate): void {
  const t = duplicateBuiltin(b.id)
  if (!t) {
    flash('err', '复制失败：未找到内置模板')
    return
  }
  reload()
  flash('ok', `已复制「${b.name}」为你的起点，去「我的模板」编辑`)
}
</script>

<template>
  <div class="pt">
    <!-- 内置模板（只读） -->
    <div class="pt-block">
      <span class="hf-panel-title pt-title">内置模板（只读）</span>
      <div class="pt-list">
        <div v-for="b in builtins" :key="b.id" class="pt-card">
          <div class="pt-card-head">
            <span class="pt-name">{{ b.name }}</span>
            <span class="pt-tag">内置</span>
          </div>
          <p class="pt-card-meta">{{ b.systemTemplate.replace(/\{\{.*?\}\}/g, '…').slice(0, 48) }}…</p>
          <button class="hf-btn hf-btn--ghost pt-clone" @click="duplicate(b)">复制为起点</button>
        </div>
      </div>
    </div>

    <!-- 我的模板 -->
    <div class="pt-block">
      <div class="pt-block-head">
        <span class="hf-panel-title pt-title">我的模板</span>
        <button class="hf-btn hf-btn--primary" @click="openAdd">+ 新增</button>
      </div>

      <div v-if="templates.length === 0" class="pt-empty">
        还没有私有模板。从上方「复制为起点」，或点「新增」从零写。
      </div>

      <div class="pt-list">
        <div v-for="t in templates" :key="t.id" class="pt-card pt-card--mine">
          <div class="pt-card-head">
            <span class="pt-name">{{ t.name }}</span>
            <span class="pt-tag pt-tag--cnt">{{ Object.keys(t.defaultVariables).length }} 变量</span>
          </div>
          <p class="pt-card-meta">{{ t.systemTemplate.replace(/\{\{.*?\}\}/g, '…').slice(0, 48) }}…</p>
          <div class="pt-card-actions">
            <button class="hf-btn hf-btn--ghost" @click="openEdit(t)">编辑</button>
            <button class="hf-btn hf-btn--ghost pt-danger" @click="del(t)">删除</button>
          </div>
        </div>
      </div>
    </div>

    <!-- 编辑 / 新增表单 -->
    <div v-if="showForm" class="pt-modal-mask" @click.self="showForm = false">
      <div class="pt-modal" role="dialog" aria-modal="true" :aria-label="editingId ? '编辑模板' : '新增模板'">
        <div class="pt-modal-head">
          <span>{{ editingId ? '编辑模板' : '新增模板' }}</span>
          <button class="pt-x" aria-label="关闭" @click="showForm = false"><UiIcon name="close" /></button>
        </div>

        <div class="pt-form">
          <label class="pt-row">
            <span class="pt-label">名称 *</span>
            <input v-model="form.name" class="pt-input" placeholder="如 小说开篇、周报助手" />
          </label>

          <label class="pt-row">
            <span class="pt-label">系统提示词 *</span>
            <textarea
              v-model="form.systemTemplate"
              class="pt-input pt-area"
              rows="5"
              placeholder="用 {{变量名}} 占位，如：你是{{role}}，为{{theme}}写开篇。"
            ></textarea>
          </label>

          <div v-if="variables.length" class="pt-vars">
            <span class="pt-label">变量默认值（实时预览用）</span>
            <div v-for="v in variables" :key="v" class="pt-var">
              <span class="pt-var-name">{{ v }}</span>
              <input
                class="pt-input"
                :value="varInputs[v] ?? ''"
                :placeholder="`${v} 的默认值`"
                @input="setVar(v, ($event.target as HTMLInputElement).value)"
              />
            </div>
          </div>
        </div>

        <div class="pt-preview">
          <span class="pt-label">实时预览</span>
          <p class="pt-preview-text">{{ preview || '（模板为空）' }}</p>
          <span class="pt-preview-hint">未填变量自动留空 · 复用引擎 renderTemplate</span>
        </div>

        <div class="pt-modal-foot">
          <button class="hf-btn hf-btn--ghost" @click="showForm = false">取消</button>
          <button class="hf-btn hf-btn--primary" @click="save">保存</button>
        </div>
      </div>
    </div>

    <Transition name="pt-fade">
      <span v-if="notice" class="pt-notice" :class="`pt-notice--${notice.kind}`">{{ notice.text }}</span>
    </Transition>
  </div>
</template>

<style scoped>
.pt {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xl);
  color: var(--text-primary);
}
.pt-block { display: flex; flex-direction: column; gap: var(--hf-s-sm); }
.pt-block-head { display: flex; align-items: center; justify-content: space-between; }
.pt-title { font-size: var(--hf-f-xs); letter-spacing: 1px; opacity: 0.5; }

.pt-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: var(--hf-s-sm); }
.pt-card {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-surface);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.08);
}
.pt-card--mine { background: rgba(var(--hf-accent-rgb, 212,165,116), 0.06); border-color: rgba(var(--hf-accent-rgb, 212,165,116), 0.28); }
.pt-card-head { display: flex; align-items: center; justify-content: space-between; gap: var(--hf-s-sm); }
.pt-name { font-size: var(--hf-f-base); font-weight: var(--hf-fw-medium); }
.pt-tag {
  font-size: var(--hf-f-micro); padding: var(--hf-s-xxs) var(--hf-s-sm); border-radius: var(--hf-r-pill);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.07); opacity: 0.6;
}
.pt-tag--cnt { background: rgba(var(--hf-accent-rgb, 212,165,116), 0.16); color: var(--accent); opacity: 1; }
.pt-card-meta { margin: 0; font-size: var(--hf-f-xs); opacity: 0.45; line-height: 1.5; word-break: break-all; }
.pt-card-actions { display: flex; gap: var(--hf-s-sm); }
.pt-empty { font-size: var(--hf-f-sm); opacity: 0.55; line-height: 1.7; padding: var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); }

.pt-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-sm); font-size: var(--hf-f-sm); cursor: pointer;
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); color: var(--text-primary);
  border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1); transition: border-color var(--hf-motion-md) var(--hf-ease-base), background var(--hf-motion-md) var(--hf-ease-base);
}
.pt-btn:hover { border-color: rgba(var(--hf-accent-rgb, 212,165,116), 0.35); }
.pt-btn--primary { background: rgba(var(--hf-accent-rgb, 212,165,116), 0.18); color: var(--accent); border-color: rgba(var(--hf-accent-rgb, 212,165,116), 0.35); }
.pt-btn--ghost { background: transparent; }
.pt-btn--danger { color: var(--danger); }
.pt-clone { align-self: flex-start; padding: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-xs); }

.pt-modal-mask {
  position: fixed; inset: 0; z-index: calc(var(--hf-z-panel) + 100); display: grid; place-items: center;
  background: rgba(8, 6, 5, 0.6);
}
.pt-modal {
  width: min(560px, 94vw); max-height: 88vh; overflow-y: auto;
  border-radius: var(--hf-r-lg); padding: var(--hf-s-lg) var(--hf-s-xl) var(--hf-s-xl);
  background: #1e1913; border: 1px solid rgba(var(--hf-accent-rgb, 212,165,116), 0.25);
}
.pt-modal-head { display: flex; align-items: center; justify-content: space-between; font-size: var(--hf-f-md); font-weight: var(--hf-fw-medium); margin-bottom: var(--hf-s-md); }
.pt-x { background: none; border: none; color: var(--text-primary); opacity: 0.5; cursor: pointer; font-size: var(--hf-f-md); }
.pt-form { display: flex; flex-direction: column; gap: var(--hf-s-md); }
.pt-row { display: flex; flex-direction: column; gap: var(--hf-s-xs); }
.pt-label { font-size: var(--hf-f-xs); opacity: 0.6; }
.pt-input {
  padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-sm); font-size: var(--hf-f-sm);
  background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.05); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.1);
  color: var(--text-primary); font-family: inherit;
}
.pt-area { resize: vertical; line-height: 1.6; }
.pt-vars { display: flex; flex-direction: column; gap: var(--hf-s-sm); padding: var(--hf-s-sm) var(--hf-s-md); border-radius: var(--hf-r-md); background: var(--bg-surface); border: 1px solid rgba(var(--hf-ink-gray-255-255-255-rgb), 0.06); }
.pt-var { display: flex; align-items: center; gap: var(--hf-s-sm); }
.pt-var-name { font-size: var(--hf-f-xs); opacity: 0.7; min-width: 72px; font-family: var(--font-mono, ui-monospace, monospace); }

.pt-preview { padding: var(--hf-s-md) var(--hf-s-md); border-radius: var(--hf-r-md); background: rgba(var(--hf-accent-rgb, 212,165,116), 0.05); border: 1px solid rgba(var(--hf-accent-rgb, 212,165,116), 0.25); }
.pt-preview-text { margin: var(--hf-s-xs) 0 var(--hf-s-xs); font-size: var(--hf-f-sm); line-height: 1.7; color: rgba(233, 224, 208, 0.92); white-space: pre-wrap; }
.pt-preview-hint { font-size: var(--hf-f-xs); opacity: 0.45; }

.pt-modal-foot { display: flex; justify-content: flex-end; gap: var(--hf-s-sm); margin-top: var(--hf-s-lg); }

.pt-notice {
  position: fixed; left: 50%; bottom: 64px; transform: translateX(-50%);
  padding: var(--hf-s-sm) var(--hf-s-lg); border-radius: var(--hf-r-pill); font-size: var(--hf-f-sm); z-index: calc(var(--hf-z-panel) + 110);
  background: #1f1b16; border: 1px solid rgba(var(--hf-accent-rgb, 212,165,116), 0.35);
}
.pt-notice--ok { color: #7fd0bb; }
.pt-notice--warn { color: #e0a06a; }
.pt-notice--err { color: #e08a7a; }

.pt-fade-enter-active, .pt-fade-leave-active { transition: opacity var(--hf-motion-md) var(--hf-ease-base); }
.pt-fade-enter-from, .pt-fade-leave-to { opacity: 0; }

/* 删除按钮危险语义 */
.hf-btn.pt-danger {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.3);
}
.hf-btn.pt-danger:hover:not(:disabled) {
  color: rgb(var(--hf-ink-warm-196-106-90-rgb));
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.5);
  background: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.12);
}
</style>
