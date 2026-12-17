<template>
  <section class="ccp-panel" aria-label="自定义分类">
    <header class="hf-panel-head ccp-head">
      <span class="hf-panel-title ccp-title">🏷️ 自定义分类</span>
      <span class="hf-panel-sub ccp-sub">增删改分类 · 命名 / 配色 / 图标 · 支持层级与既有键位兼容</span>
    </header>

    <!-- 收支类型切换 -->
    <div class="ccp-tabs">
      <button :class="['ccp-tab', { active: kind === 'income' }]" @click="kind = 'income'">收入</button>
      <button :class="['ccp-tab', { active: kind === 'expense' }]" @click="kind = 'expense'">支出</button>
    </div>

    <!-- 分类列表 -->
    <div class="ccp-list">
      <div v-for="c in visibleCats" :key="c.id" class="ccp-row" :style="{ paddingLeft: 10 + c.depth * 18 + 'px' }">
        <span class="ccp-swatch" :style="{ background: c.color }"></span>
        <span class="ccp-icon">{{ c.icon }}</span>
        <span class="ccp-name">{{ c.label }}</span>
        <span v-if="c.parentLabel" class="ccp-parent">⊂ {{ c.parentLabel }}</span>
        <span v-if="c.builtin" class="hf-panel-status ccp-badge">内置</span>
        <button class="hf-btn hf-btn--ghost" :title="'编辑 ' + c.label" @click="startEdit(c)"><UiIcon name="edit" /></button>
        <button
          class="ccp-del"
          :disabled="c.builtin"
          :title="c.builtin ? '内置分类不可删除' : '删除 ' + c.label"
          @click="emit('remove', c.id)"
        >✕</button>
      </div>
      <p v-if="!visibleCats.length" class="ccp-empty">暂无{{ kind === 'income' ? '收入' : '支出' }}分类，可在下方新建。</p>
    </div>

    <!-- 编辑分类 -->
    <form v-if="editing" class="ccp-edit" @submit.prevent="saveEdit">
      <div class="ccp-edit-h">✏ 编辑「{{ editing.label }}」</div>
      <div class="ccp-form-grid">
        <input v-model="editForm.name" class="ccp-input" placeholder="名称" :maxlength="12" required />
        <input v-model="editForm.icon" class="ccp-input ccp-input-icon" placeholder="图标" :maxlength="2" />
        <select v-model="editForm.parentId" class="ccp-input ccp-select" aria-label="上级分类">
          <option value="">顶级分类</option>
          <option v-for="p in parentOptions" :key="p.value" :value="p.value">{{ p.indent }}{{ p.label }}</option>
        </select>
      </div>
      <div class="ccp-swatches">
        <button
          v-for="c in PALETTE"
          :key="c"
          type="button"
          class="ccp-swatch-btn"
          :class="{ on: editForm.color === c }"
          :style="{ background: c }"
          :aria-label="'选择颜色 ' + c"
          :aria-pressed="editForm.color === c"
          @click="editForm.color = c"
        ></button>
      </div>
      <div class="ccp-edit-actions">
        <button type="button" class="hf-btn hf-btn--ghost" @click="cancelEdit">取消</button>
        <button class="hf-btn hf-btn--primary" :disabled="!editForm.name.trim()">保存</button>
      </div>
    </form>

    <!-- 新增分类 -->
    <form class="ccp-form" @submit.prevent="submit">
      <div class="ccp-form-grid">
        <input v-model="form.name" class="ccp-input" placeholder="新分类名，如：宠物" :maxlength="12" required />
        <input v-model="form.icon" class="ccp-input ccp-input-icon" placeholder="图标(emoji)" :maxlength="2" />
        <select v-model="form.parentId" class="ccp-input ccp-select" aria-label="上级分类">
          <option value="">顶级分类</option>
          <option v-for="p in parentOptions" :key="p.value" :value="p.value">{{ p.indent }}{{ p.label }}</option>
        </select>
      </div>
      <div class="ccp-swatches">
        <button
          v-for="c in PALETTE"
          :key="c"
          type="button"
          class="ccp-swatch-btn"
          :class="{ on: form.color === c }"
          :style="{ background: c }"
          :aria-label="'选择颜色 ' + c"
          :aria-pressed="form.color === c"
          @click="form.color = c"
        ></button>
      </div>
      <button class="hf-btn hf-btn--primary" :disabled="!form.name.trim()">➕ 建分类</button>
    </form>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, reactive, ref } from 'vue'
import { categoryOptions, type CustomCategory } from '../modules/reward/custom-category'

const PALETTE = ['#8a9a7a', '#c46a5a', '#f0c040', '#6b9fc4', '#e0a96d', '#d98c7a', '#94a3b8', '#a0c080']

const props = defineProps<{ categories: CustomCategory[] }>()
const emit = defineEmits<{
  (e: 'create', data: { name: string; kind: CustomCategory['kind']; icon: string; color: string; parentId?: string | null }): void
  (e: 'update', payload: { id: string; patch: Partial<CustomCategory> }): void
  (e: 'remove', id: string): void
}>()

const kind = ref<CustomCategory['kind']>('expense')

const visibleCats = computed(() => {
  const byId = new Map(props.categories.map(c => [c.id, c]))
  return categoryOptions(kind.value, props.categories).map(o => ({
    id: o.value,
    ...o,
    builtin: byId.get(o.value)?.builtin ?? false,
    parentLabel: o.depth > 0 ? byId.get(parentOf(o.value))?.name ?? '' : '',
  }))
})
function parentOf(id: string): string {
  return props.categories.find(c => c.id === id)?.parentId ?? ''
}

/** 同 kind 分类（排除自身与自身后代）作为父级候选，带缩进示意 */
const parentOptions = computed(() => {
  const ex = new Set(editing.value ? descendants(editing.value.value) : [])
  return categoryOptions(kind.value, props.categories)
    .filter(o => !ex.has(o.value))
    .map(o => ({ value: o.value, label: o.label, indent: '　'.repeat(o.depth) }))
})
function descendants(id: string): string[] {
  const out = new Set([id])
  let changed = true
  while (changed) {
    changed = false
    for (const c of props.categories) {
      if (c.parentId && out.has(c.parentId) && !out.has(c.id)) {
        out.add(c.id)
        changed = true
      }
    }
  }
  return [...out]
}

// ---- 新增 ----
const form = reactive({ name: '', icon: '📦', color: PALETTE[0], parentId: '' })
function submit(): void {
  if (!form.name.trim()) return
  emit('create', {
    name: form.name.trim(),
    kind: kind.value,
    icon: form.icon.trim() || '📦',
    color: form.color,
    parentId: form.parentId || null,
  })
  form.name = ''
  form.parentId = ''
}

// ---- 编辑 ----
const editing = ref<{ value: string; label: string } | null>(null)
const editForm = reactive({ name: '', icon: '📦', color: PALETTE[0], parentId: '' })
function startEdit(c: { value: string; label: string; icon: string; color: string }): void {
  editing.value = { value: c.value, label: c.label }
  editForm.name = c.label
  editForm.icon = c.icon
  editForm.color = c.color
  editForm.parentId = parentOf(c.value)
}
function saveEdit(): void {
  if (!editing.value || !editForm.name.trim()) return
  emit('update', {
    id: editing.value.value,
    patch: {
      name: editForm.name.trim(),
      icon: editForm.icon.trim() || '📦',
      color: editForm.color,
      parentId: editForm.parentId || null,
    },
  })
  cancelEdit()
}
function cancelEdit(): void {
  editing.value = null
}
</script>

<style scoped>
.ccp-panel {
  background: rgb(var(--hf-ink-moss-32-36-31-rgb));
  border: 1px solid #333a33;
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-md);
  margin-top: var(--hf-s-md);
  color: rgb(var(--hf-ink-moss-217-222-207-rgb));
}
.ccp-head { display: flex; gap: var(--hf-s-sm); align-items: baseline; margin-bottom: var(--hf-s-sm); flex-wrap: wrap; }
.ccp-title { font-weight: var(--hf-fw-semibold); }
.ccp-sub { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); flex: 1; }

.ccp-tabs { display: flex; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-sm); }
.ccp-tab {
  background: transparent; border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb)); color: rgb(var(--hf-ink-moss-183-192-168-rgb));
  border-radius: var(--hf-r-sm); padding: var(--hf-s-xs) var(--hf-s-md); cursor: pointer; font-size: var(--hf-f-xs);
}
.ccp-tab.active { background: rgb(var(--hf-ink-moss-138-154-122-rgb)); color: rgb(var(--hf-ink-moss-23-26-21-rgb)); border-color: rgb(var(--hf-ink-moss-138-154-122-rgb)); font-weight: var(--hf-fw-semibold); }

.ccp-list { display: flex; flex-direction: column; gap: var(--hf-s-xs); margin-bottom: var(--hf-s-md); }
.ccp-row {
  display: flex; align-items: center; gap: var(--hf-s-sm); font-size: var(--hf-f-xs);
  padding: var(--hf-s-xs) var(--hf-s-xs); border-bottom: 1px dashed #2c312b;
}
.ccp-swatch { width: 10px; height: 10px; border-radius: var(--hf-r-hair); flex-shrink: 0; }
.ccp-icon { flex-shrink: 0; }
.ccp-name { font-weight: var(--hf-fw-semibold); }
.ccp-parent { color: rgb(var(--hf-ink-moss-107-117-99-rgb)); font-size: var(--hf-f-xs); }
.ccp-badge {
  font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb));
  border-radius: var(--hf-r-xs); padding: 0 var(--hf-s-xs);
}
.ccp-empty { font-size: var(--hf-f-xs); color: rgb(var(--hf-ink-moss-138-154-122-rgb)); }

.ccp-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
   background: rgb(var(--hf-ink-moss-138-154-122-rgb)); color: rgb(var(--hf-ink-moss-23-26-21-rgb)); border: none; border-radius: var(--hf-r-sm); padding: var(--hf-s-xs) var(--hf-s-sm); cursor: pointer; font-weight: var(--hf-fw-semibold); font-size: var(--hf-f-xs); 
  min-height: var(--hf-ctrl-mini);
}
.ccp-btn--ghost { background: transparent; border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb)); color: rgb(var(--hf-ink-moss-183-192-168-rgb)); margin-left: auto; }
.ccp-btn--primary { padding: var(--hf-s-xs) var(--hf-s-md); font-size: var(--hf-f-xs); }
.ccp-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.ccp-del { background: none; border: none; color: rgb(var(--hf-ink-moss-107-117-99-rgb)); cursor: pointer; font-size: var(--hf-f-sm); }
.ccp-del:hover:not(:disabled) { color: rgb(var(--hf-ink-warm-196-106-90-rgb)); }
.ccp-del:disabled { opacity: 0.3; cursor: not-allowed; }

.ccp-edit { background: #1a1a1a; border: 1px solid #3a4434; border-radius: var(--hf-r-md); padding: var(--hf-s-sm); margin-bottom: var(--hf-s-md); }
.ccp-edit-h { font-size: var(--hf-f-xs); color: var(--warning); font-weight: var(--hf-fw-semibold); margin-bottom: var(--hf-s-sm); }
.ccp-edit-actions { display: flex; justify-content: flex-end; gap: var(--hf-s-sm); margin-top: var(--hf-s-sm); }

.ccp-form { border-top: 1px solid #2c312b; padding-top: var(--hf-s-sm); }
.ccp-form-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--hf-s-xs); }
@media (max-width: 639px) { .ccp-form-grid { grid-template-columns: 1fr; } }
.ccp-input, .ccp-select {
  background: rgb(var(--hf-ink-moss-22-26-21-rgb)); border: 1px solid rgb(var(--hf-ink-moss-55-65-54-rgb)); border-radius: var(--hf-r-sm); color: rgb(var(--hf-ink-moss-217-222-207-rgb));
  padding: var(--hf-s-xs) var(--hf-s-sm); font-size: var(--hf-f-xs); min-width: 0;
}
.ccp-select { color-scheme: dark; }
.ccp-input-icon { text-align: center; }

.ccp-swatches { display: flex; gap: var(--hf-s-xs); margin: var(--hf-s-sm) 0; flex-wrap: wrap; }
.ccp-swatch-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
   width: 20px; height: 20px; border-radius: var(--hf-r-xs); border: 2px solid transparent; cursor: pointer; 
  min-height: 24px;
  min-width: 24px;
}
.ccp-swatch-btn.on { border-color: var(--warning); box-shadow: 0 0 0 1px var(--warning); }
</style>
