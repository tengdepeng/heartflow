<template>
  <section class="rtp" aria-label="房间模板">
    <div class="hf-panel-head rtp-head">
      <span class="hf-panel-title rtp-title">📐 房间模板</span>
      <span class="hf-panel-sub rtp-sub">模板 · 布局 · 场景</span>
    </div>

    <div class="rtp-tabs">
      <button
        v-for="t in tabs"
        :key="t.key"
        class="rtp-tab"
        :class="{ on: tab === t.key }"
        @click="tab = t.key"
      >
        {{ t.label }}
      </button>
    </div>

    <!-- 模板 -->
    <template v-if="tab === 'template'">
      <div class="rtp-stats">
        <div class="rtp-stat">
          <span class="rtp-stat-value">{{ stats.total }}</span>
          <span class="rtp-stat-label">总模板</span>
        </div>
        <div class="rtp-stat">
          <span class="rtp-stat-value">{{ stats.builtIn }}</span>
          <span class="rtp-stat-label">内置</span>
        </div>
        <div class="rtp-stat">
          <span class="rtp-stat-value">{{ stats.custom }}</span>
          <span class="rtp-stat-label">自定义</span>
        </div>
        <div class="rtp-stat">
          <span class="rtp-stat-value">{{ stats.totalUses }}</span>
          <span class="rtp-stat-label">总使用</span>
        </div>
      </div>

      <div class="rtp-actions">
        <input v-model="query" class="rtp-input rtp-input--grow" placeholder="搜索模板…" />
        <button class="hf-btn" @click="openCreate">新建模板</button>
      </div>

      <div v-if="filteredTemplates.length" class="rtp-list">
        <div v-for="t in filteredTemplates" :key="t.id" class="rtp-tpl" :class="{ active: t.id === activeTemplateId }">
          <div class="rtp-tpl-head">
            <span class="rtp-tpl-icon">{{ t.icon }}</span>
            <span class="rtp-tpl-name">{{ t.name }}</span>
            <span v-if="t.builtIn" class="hf-panel-status rtp-badge rtp-badge--builtin">内置</span>
            <span v-if="t.id === activeTemplateId" class="hf-panel-status rtp-badge rtp-badge--active">活跃</span>
          </div>
          <div class="rtp-tpl-meta">
            <span>{{ categoryLabel(t.category) }}</span>
            <span>{{ t.roomIds.length }} 房间</span>
            <span>使用 {{ t.useCount }} 次</span>
          </div>
          <div class="rtp-tpl-actions">
            <button class="hf-btn hf-btn--sm" @click="applyTemplate(t.id)">应用</button>
            <button class="hf-btn hf-btn--sm" @click="cloneTemplate(t)">克隆</button>
            <button class="hf-btn hf-btn--sm" @click="exportOne(t)">导出</button>
            <button class="hf-btn hf-btn--danger" :disabled="t.builtIn" @click="removeTemplate(t.id)">删除</button>
          </div>
        </div>
      </div>
      <p v-else class="rtp-empty">
        <template v-if="query.trim()">没有匹配的模板。<button class="hf-btn hf-btn--sm" @click="query = ''">清除搜索</button></template>
        <template v-else>暂无模板。新建一份试试。</template>
      </p>
    </template>

    <!-- 布局 -->
    <template v-else-if="tab === 'layout'">
      <div class="rtp-actions">
        <button class="hf-btn" @click="openCreateLayout">新建布局</button>
      </div>

      <div v-if="layouts.length" class="rtp-list">
        <div v-for="l in layouts" :key="l.layoutId" class="rtp-layout">
          <div class="rtp-layout-head">
            <span class="rtp-layout-name">{{ l.name }}</span>
            <span class="hf-panel-status rtp-badge">{{ layoutTypeLabel(l.type) }}</span>
          </div>
          <div class="rtp-layout-meta">
            <span>{{ l.columns }} 列</span>
            <span>间距 {{ l.gap }}px</span>
            <span>{{ l.cardSize }}</span>
          </div>
          <div class="rtp-layout-actions">
            <button class="hf-btn hf-btn--danger" @click="removeLayout(l.layoutId)">删除</button>
          </div>
        </div>
      </div>
      <p v-else class="rtp-empty">暂无布局。</p>
    </template>

    <!-- 场景 -->
    <template v-else>
      <div class="rtp-actions">
        <button class="hf-btn" @click="openCreateScene">新建场景</button>
      </div>

      <div v-if="scenes.length" class="rtp-list">
        <div v-for="s in scenes" :key="s.id" class="rtp-scene">
          <div class="rtp-scene-head">
            <span class="rtp-scene-name">{{ s.name }}</span>
            <span v-if="s.templateId" class="hf-panel-status rtp-badge">模板</span>
          </div>
          <p v-if="s.description" class="rtp-scene-desc">{{ s.description }}</p>
          <div class="rtp-scene-actions">
            <button class="hf-btn hf-btn--danger" @click="removeScene(s.id)">删除</button>
          </div>
        </div>
      </div>
      <p v-else class="rtp-empty">暂无场景。</p>
    </template>

    <!-- 新建模板弹窗 -->
    <div v-if="showCreate" class="rtp-mask" @click.self="showCreate = false">
      <div class="rtp-modal" role="dialog" aria-modal="true" aria-label="新建模板">
        <div class="rtp-modal-head">
          <span>新建模板</span>
          <button class="rtp-x" @click="showCreate = false" aria-label="关闭"><UiIcon name="close" /></button>
        </div>
        <div class="rtp-form">
          <label class="rtp-field">
            <span>名称 *</span>
            <input v-model="tplForm.name" class="rtp-input" placeholder="如：晚间专注" />
          </label>
          <label class="rtp-field">
            <span>分类</span>
            <select v-model="tplForm.category" class="rtp-input">
              <option v-for="(label, key) in CATEGORY_LABELS" :key="key" :value="key">{{ label }}</option>
            </select>
          </label>
          <label class="rtp-field">
            <span>图标</span>
            <input v-model="tplForm.icon" class="rtp-input" maxlength="4" placeholder="📦" />
          </label>
        </div>
        <div class="rtp-modal-foot">
          <button class="hf-btn hf-btn--ghost" @click="showCreate = false">取消</button>
          <button class="hf-btn" :disabled="!tplForm.name.trim()" @click="createTemplateNow">保存</button>
        </div>
      </div>
    </div>

    <!-- 新建布局弹窗 -->
    <div v-if="showCreateLayout" class="rtp-mask" @click.self="showCreateLayout = false">
      <div class="rtp-modal" role="dialog" aria-modal="true" aria-label="新建布局">
        <div class="rtp-modal-head">
          <span>新建布局</span>
          <button class="rtp-x" @click="showCreateLayout = false" aria-label="关闭"><UiIcon name="close" /></button>
        </div>
        <div class="rtp-form">
          <label class="rtp-field">
            <span>名称 *</span>
            <input v-model="layoutForm.name" class="rtp-input" placeholder="如：三列网格" />
          </label>
          <label class="rtp-field">
            <span>类型</span>
            <select v-model="layoutForm.type" class="rtp-input">
              <option v-for="t in LAYOUT_TYPES" :key="t" :value="t">{{ layoutTypeLabel(t) }}</option>
            </select>
          </label>
          <label class="rtp-field">
            <span>列数</span>
            <input v-model.number="layoutForm.columns" class="rtp-input" type="number" min="1" max="6" />
          </label>
        </div>
        <div class="rtp-modal-foot">
          <button class="hf-btn hf-btn--ghost" @click="showCreateLayout = false">取消</button>
          <button class="hf-btn" :disabled="!layoutForm.name.trim()" @click="createLayoutNow">保存</button>
        </div>
      </div>
    </div>

    <!-- 新建场景弹窗 -->
    <div v-if="showCreateScene" class="rtp-mask" @click.self="showCreateScene = false">
      <div class="rtp-modal" role="dialog" aria-modal="true" aria-label="新建场景">
        <div class="rtp-modal-head">
          <span>新建场景</span>
          <button class="rtp-x" @click="showCreateScene = false" aria-label="关闭"><UiIcon name="close" /></button>
        </div>
        <div class="rtp-form">
          <label class="rtp-field">
            <span>名称 *</span>
            <input v-model="sceneForm.name" class="rtp-input" placeholder="如：深夜书房" />
          </label>
          <label class="rtp-field">
            <span>描述</span>
            <input v-model="sceneForm.description" class="rtp-input" placeholder="可选" />
          </label>
        </div>
        <div class="rtp-modal-foot">
          <button class="hf-btn hf-btn--ghost" @click="showCreateScene = false">取消</button>
          <button class="hf-btn" :disabled="!sceneForm.name.trim()" @click="createSceneNow">保存</button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { ref, computed } from 'vue'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'
import { useRoomTemplates, CATEGORY_LABELS } from '../modules/space/room-templates'
import type { SpaceTemplate, TemplateCategory } from '../modules/space/room-templates'

const {
  layouts,
  scenes,
  activeTemplateId,
  templateStats,
  searchTemplates,
  createTemplate,
  cloneBuiltInTemplate,
  deleteTemplate,
  applyTemplate,
  createLayout,
  deleteLayout,
  createScene,
  deleteScene,
  exportTemplate,
} = useRoomTemplates()

const tab = ref<'template' | 'layout' | 'scene'>('template')
const tabs = [
  { key: 'template', label: '模板' },
  { key: 'layout', label: '布局' },
  { key: 'scene', label: '场景' },
] as const

const query = ref('')
const LAYOUT_TYPES = ['grid', 'list', 'masonry', 'timeline', 'canvas', 'custom'] as const

const stats = computed(() => templateStats.value)
const filteredTemplates = computed(() => searchTemplates(query.value))

function categoryLabel(cat: TemplateCategory): string {
  return CATEGORY_LABELS[cat] ?? cat
}

function layoutTypeLabel(t: string): string {
  const map: Record<string, string> = {
    grid: '网格', list: '列表', masonry: '瀑布流', timeline: '时间线', canvas: '画布', custom: '自定义',
  }
  return map[t] ?? t
}

// ---- 模板 ----
const showCreate = ref(false)
const tplForm = ref<{ name: string; category: TemplateCategory; icon: string }>({
  name: '', category: 'custom', icon: '📦',
})

function openCreate(): void {
  tplForm.value = { name: '', category: 'custom', icon: '📦' }
  showCreate.value = true
}

function createTemplateNow(): void {
  if (!tplForm.value.name.trim()) return
  createTemplate(tplForm.value.name.trim(), {
    category: tplForm.value.category,
    icon: tplForm.value.icon.trim() || '📦',
  })
  showCreate.value = false
}

function cloneTemplate(t: SpaceTemplate): void {
  cloneBuiltInTemplate(t.id)
}

function removeTemplate(id: string): void {
  deleteTemplate(id)
}

function exportOne(t: SpaceTemplate): void {
  exportTemplate(t.id)
}

// ---- 布局 ----
const showCreateLayout = ref(false)
const layoutForm = ref<{ name: string; type: string; columns: number }>({
  name: '', type: 'grid', columns: 3,
})

function openCreateLayout(): void {
  layoutForm.value = { name: '', type: 'grid', columns: 3 }
  showCreateLayout.value = true
}

function createLayoutNow(): void {
  if (!layoutForm.value.name.trim()) return
  createLayout(layoutForm.value.name.trim(), {
    type: layoutForm.value.type as 'grid' | 'list' | 'masonry' | 'timeline' | 'canvas' | 'custom',
    columns: layoutForm.value.columns,
  })
  showCreateLayout.value = false
}

function removeLayout(id: string): void {
  deleteLayout(id)
}

// ---- 场景 ----
const showCreateScene = ref(false)
const sceneForm = ref<{ name: string; description: string }>({ name: '', description: '' })

function openCreateScene(): void {
  sceneForm.value = { name: '', description: '' }
  showCreateScene.value = true
}

function createSceneNow(): void {
  if (!sceneForm.value.name.trim()) return
  createScene(sceneForm.value.name.trim(), {
    description: sceneForm.value.description.trim(),
  })
  showCreateScene.value = false
}

function removeScene(id: string): void {
  deleteScene(id)
}

// Esc 关闭契约：三个新建弹窗各自独立，同一时刻最多一个打开
// （三者互斥，栈顺序不影响栈顶判定：只有 isOpen() 为真的那个响应）
useEscapeDismiss(() => showCreate.value, () => { showCreate.value = false })
useBodyScrollLock(() => showCreate.value)
useEscapeDismiss(() => showCreateLayout.value, () => { showCreateLayout.value = false })
useBodyScrollLock(() => showCreateLayout.value)
useEscapeDismiss(() => showCreateScene.value, () => { showCreateScene.value = false })
useBodyScrollLock(() => showCreateScene.value)
</script>

<style scoped>
/* =============================================
   房间模板 · 心流工坊（INCR-100）
   ============================================= */

.rtp {
  position: relative;
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.rtp-head {
  display: flex;
  align-items: baseline;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.rtp-title {
  font-size: var(--hf-f-base);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 2px;
}

.rtp-sub {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 1px;
}

.rtp-tabs {
  display: flex;
  gap: var(--hf-s-xs);
  margin: var(--hf-s-md) 0;
}

.rtp-tab {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.rtp-tab:hover {
  color: rgba(var(--accent-text-rgb), 0.85);
  border-color: rgba(var(--accent-rgb), 0.2);
}

.rtp-tab.on {
  background: rgba(var(--accent-rgb), 0.1);
  border-color: rgba(var(--accent-rgb), 0.3);
  color: var(--accent-text);
}

/* ---- 统计 ---- */
.rtp-stats {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  margin-bottom: var(--hf-s-md);
}

.rtp-stat {
  flex: 1;
  min-width: 60px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xs);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.06);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.rtp-stat-value {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  line-height: 1.2;
}

.rtp-stat-label {
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.85);
}

/* ---- 操作区 ---- */
.rtp-actions {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
  flex-wrap: wrap;
}

.rtp-input {
  background: var(--hf-overlay-black-7);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: var(--text, #e8e0d8);
}

.rtp-input--grow {
  flex: 1;
  min-width: 120px;
}

.rtp-btn {
  font-size: var(--hf-f-xs);
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.1);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xs) var(--hf-s-md);
  cursor: pointer;
}

.rtp-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.rtp-btn--ghost {
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
}

.rtp-btn--small {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  background: transparent;
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  border-radius: var(--hf-r-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  cursor: pointer;

  min-height: var(--hf-ctrl-mini);
}

.rtp-btn--small:hover {
  color: rgba(var(--accent-text-rgb), 0.9);
  border-color: rgba(var(--accent-rgb), 0.3);
}

.rtp-btn--small:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.rtp-btn--danger {
  color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.7);
  border-color: rgba(var(--hf-ink-warm-196-106-90-rgb), 0.2);
}

/* ---- 列表 ---- */
.rtp-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.rtp-tpl,
.rtp-layout,
.rtp-scene {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  font-size: var(--hf-f-xs);
}

.rtp-tpl.active {
  border-color: rgba(var(--accent-rgb), 0.35);
}

.rtp-tpl-head,
.rtp-layout-head,
.rtp-scene-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.rtp-tpl-icon {
  font-size: var(--hf-icon-sm);
}

.rtp-tpl-name,
.rtp-layout-name,
.rtp-scene-name {
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.rtp-badge {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.08);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.rtp-badge--builtin {
  background: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.15);
  color: var(--w2-rtp-badge-builtin-fg, rgb(147, 163, 131));
}

.rtp-badge--active {
  background: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.15);
  color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.85);
}

.rtp-tpl-meta,
.rtp-layout-meta {
  display: flex;
  gap: var(--hf-s-sm);
  margin: var(--hf-s-xs) 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.rtp-scene-desc {
  margin: var(--hf-s-xs) 0 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.rtp-tpl-actions,
.rtp-layout-actions,
.rtp-scene-actions {
  display: flex;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-xs);
}

.rtp-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

/* ---- 弹窗 ---- */
.rtp-mask {
  position: fixed;
  inset: 0;
  z-index: calc(var(--hf-z-panel) + 100);
  display: grid;
  place-items: center;
  background: var(--hf-overlay-black-12);
  backdrop-filter: blur(2px);
}

.rtp-modal {
  width: min(380px, 92vw);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-lg) var(--hf-s-lg);
  background: var(--bg-deep, #14100b);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
}

.rtp-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: rgba(var(--accent-text-rgb), 0.85);
  margin-bottom: var(--hf-s-md);
}

.rtp-x {
  background: none;
  border: none;
  color: rgba(var(--accent-text-rgb), 0.85);
  cursor: pointer;
  font-size: var(--hf-f-base);
}

.rtp-form {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.rtp-field {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.rtp-modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
}
/* W2 第45批：.rtp-badge--builtin 深底提亮（同色相 rgb(147,163,131)，实测 4.88）；
   浅底沿用全局 moss 通道浅底值 51,55,47@0.8（实测 5.54，已达标 ⇒ 浅底逐像素不变）。 */
[data-bg="light"] .rtp-badge--builtin {
  --w2-rtp-badge-builtin-fg: rgba(var(--hf-ink-moss-138-154-122-rgb), 0.8);
}
</style>
