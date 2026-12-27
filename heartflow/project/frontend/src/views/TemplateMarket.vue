<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance tm">
    <!-- 统一房间壳层 -->
    <RoomLayout
      :headless="shellProps.embedded"
      title="本地模板目录"
      kicker="本地模板 · 导入与复用"
      data-enter
    >
      <template #meta>
        <!-- 概览卡片 -->
        <div data-enter class="tm-overview">
      <div class="tm-overview-card">
        <div class="tm-template-icon">&#127968;</div>
        <div class="tm-template-info">
          <span class="tm-overview-number">{{ roomTemplates.length }}</span>
          <span class="tm-overview-label">房间模板</span>
        </div>
      </div>
      <div class="tm-overview-card">
        <div class="tm-template-icon">&#129489;</div>
        <div class="tm-template-info">
          <span class="tm-overview-number">{{ advisorTemplates.length }}</span>
          <span class="tm-overview-label">幕僚性格模板</span>
        </div>
      </div>
      <div class="tm-overview-card">
        <div class="tm-template-icon">&#128230;</div>
        <div class="tm-template-info">
          <span class="tm-overview-number">{{ roomTemplates.length + advisorTemplates.length }}</span>
          <span class="tm-overview-label">模板总数</span>
        </div>
      </div>
    </div>
      </template>

    <!-- 模板搜索与新建（本地目录真源） -->
    <section data-enter class="tm-manage-section">
      <div class="tm-manage-row">
        <input
          v-model="searchQuery"
          class="tm-search-input"
          type="search"
          placeholder="搜索模板名称 / 标签 / 作者…"
          aria-label="搜索模板"
        />
        <button class="tm-import-btn" @click="showCreate = !showCreate">
          {{ showCreate ? '收起' : '+ 新建模板' }}
        </button>
      </div>
      <!-- 弹性条款：编辑内置模板开关（默认关，关闭时内置模板只读） -->
      <label class="tm-edit-toggle">
        <input
          type="checkbox"
          :checked="tplStore.isBuiltinEditEnabled()"
          @change="tplStore.setBuiltinEditEnabled(($event.target as HTMLInputElement).checked)"
        />
        <span>允许编辑内置模板</span>
        <span class="tm-edit-toggle-hint">开启后可修改内置模板并可一键恢复出厂默认</span>
      </label>
      <div v-if="showCreate" class="tm-create-form">
        <label class="tm-create-field">
          <span>类型</span>
          <select v-model="createType" class="tm-create-select">
            <option value="room">房间</option>
            <option value="advisor">幕僚</option>
          </select>
        </label>
        <label class="tm-create-field">
          <span>名称</span>
          <input v-model="createName" class="tm-create-input" type="text" placeholder="我的模板" />
        </label>
        <label class="tm-create-field">
          <span>描述</span>
          <input v-model="createDesc" class="tm-create-input" type="text" placeholder="这个模板的用途" />
        </label>
        <label class="tm-create-field">
          <span>标签</span>
          <input v-model="createTags" class="tm-create-input" type="text" placeholder="专注、阅读（逗号分隔）" />
        </label>
        <button class="tm-import-btn" @click="handleCreateTemplate">保存到本地目录</button>
        <p v-if="createError" class="tm-import-error">{{ createError }}</p>
      </div>
    </section>

    <!-- 房间模板 -->
    <section data-enter class="tm-room-section">
      <h2 class="tm-section-title">房间模板</h2>
      <EmptyState v-if="roomTemplates.length === 0" icon="🏠" :title="searchQuery.trim() ? '没有匹配的房间模板' : '暂无房间模板'" :hint="searchQuery.trim() ? '试试更换关键词' : ''" :glow="false" cta-label="" />
      <div v-else class="tm-template-grid">
        <article
          v-for="tmpl in roomTemplates"
          :key="tmpl.id"
          class="tm-template-card"
        >
          <div class="tm-card-top">
            <span class="tm-type-badge tm-type-badge--room">房间</span>
            <span class="tm-version">v{{ tmpl.version }}</span>
          </div>
          <h3 class="tm-template-name">{{ tmpl.name }}</h3>
          <p class="tm-template-desc">{{ tmpl.description }}</p>
          <div class="tm-template-tags">
            <span
              v-for="tag in tmpl.tags"
              :key="tag"
              class="tm-template-tag"
            >{{ tag }}</span>
          </div>
          <div class="tm-template-actions">
            <button class="tm-template-btn" @click.stop="applyTemplate(tmpl)">应用</button>
            <button class="tm-template-btn" @click.stop="handleExport(tmpl)">导出</button>
            <button
              v-if="!tplStore.isBuiltin(tmpl.id)"
              class="tm-template-btn tm-template-btn--danger"
              :aria-label="`删除模板 ${tmpl.name}`"
              @click.stop="handleRemoveTemplate(tmpl)"
            >删除</button>
            <!-- 弹性条款：仅开关开启时，内置模板显示编辑/恢复入口 -->
            <template v-if="tplStore.isBuiltinEditEnabled() && tplStore.isBuiltin(tmpl.id)">
              <button
                class="tm-template-btn"
                :aria-label="`编辑内置模板 ${tmpl.name}`"
                @click.stop="openEdit(tmpl)"
              >编辑</button>
              <button
                v-if="tplStore.hasOverride(tmpl.id)"
                class="tm-template-btn"
                :aria-label="`恢复默认 ${tmpl.name}`"
                @click.stop="tplStore.resetBuiltinTemplate(tmpl.id)"
              >恢复默认</button>
            </template>
          </div>
        </article>
      </div>
    </section>

    <!-- 幕僚性格模板 -->
    <section data-enter class="tm-personality-section">
      <h2 class="tm-section-title">幕僚性格模板</h2>
      <EmptyState v-if="advisorTemplates.length === 0" icon="🎭" :title="searchQuery.trim() ? '没有匹配的幕僚性格模板' : '暂无幕僚性格模板'" :hint="searchQuery.trim() ? '试试更换关键词' : ''" :glow="false" cta-label="" />
      <div v-else class="tm-template-grid">
        <article
          v-for="tmpl in advisorTemplates"
          :key="tmpl.id"
          class="tm-template-card"
        >
          <div class="tm-card-top">
            <span class="tm-type-badge tm-type-badge--advisor">幕僚</span>
            <span class="tm-version">v{{ tmpl.version }}</span>
          </div>
          <h3 class="tm-template-name">{{ tmpl.name }}</h3>
          <p class="tm-template-desc">{{ tmpl.description }}</p>
          <div class="tm-template-tags">
            <span
              v-for="tag in tmpl.tags"
              :key="tag"
              class="tm-template-tag"
            >{{ tag }}</span>
          </div>
          <div class="tm-template-actions">
            <button class="tm-template-btn" @click.stop="applyTemplate(tmpl)">应用</button>
            <button class="tm-template-btn" @click.stop="handleExport(tmpl)">导出</button>
            <button
              v-if="!tplStore.isBuiltin(tmpl.id)"
              class="tm-template-btn tm-template-btn--danger"
              :aria-label="`删除模板 ${tmpl.name}`"
              @click.stop="handleRemoveTemplate(tmpl)"
            >删除</button>
            <!-- 弹性条款：仅开关开启时，内置模板显示编辑/恢复入口 -->
            <template v-if="tplStore.isBuiltinEditEnabled() && tplStore.isBuiltin(tmpl.id)">
              <button
                class="tm-template-btn"
                :aria-label="`编辑内置模板 ${tmpl.name}`"
                @click.stop="openEdit(tmpl)"
              >编辑</button>
              <button
                v-if="tplStore.hasOverride(tmpl.id)"
                class="tm-template-btn"
                :aria-label="`恢复默认 ${tmpl.name}`"
                @click.stop="tplStore.resetBuiltinTemplate(tmpl.id)"
              >恢复默认</button>
            </template>
          </div>
        </article>
      </div>
    </section>

    <!-- 导入模板 -->
    <section data-enter class="tm-import-section">
      <h2 class="tm-section-title">导入模板</h2>
      <p class="tm-import-hint">选择从心流工坊导出的 .hf-template.json 文件</p>
      <p v-if="shareLocalOnly" class="tm-local-notice">
        宪法第43条「分享的本地边界」已生效：模板分享仅限本地 .hf-template 文件或 P2P，不经任何官方服务器、不强制云端账号。
      </p>
      <div class="tm-import-area">
        <input
          ref="fileInputRef"
          class="tm-sr-only"
          type="file"
          accept=".hf-template.json,.json"
          @change="handleImport"
        aria-label="导入模板文件" />
        <button class="tm-import-btn" @click="fileInputRef?.click()">
          选择文件并导入
        </button>
        <p v-if="importError" class="tm-import-error">{{ importError }}</p>
        <p v-if="importSuccess" class="tm-import-success">{{ importSuccess }}</p>
      </div>
    </section>
    </RoomLayout>

    <!-- 编辑内置模板模态框（弹性条款：仅开关开启后可达） -->
    <div v-if="editingTmpl" class="tm-mask" @click.self="editingTmpl = null">
      <div class="tm-modal" role="dialog" aria-modal="true" aria-label="编辑内置模板">
        <div class="tm-modal-head">
          <span>编辑内置模板</span>
          <button class="tm-modal-x" aria-label="关闭" @click="editingTmpl = null"><UiIcon name="close" /></button>
        </div>
        <div class="tm-modal-body">
          <label class="tm-create-field">
            <span>名称</span>
            <input v-model="editName" class="tm-create-input" type="text" />
          </label>
          <label class="tm-create-field">
            <span>描述</span>
            <input v-model="editDesc" class="tm-create-input" type="text" />
          </label>
          <label class="tm-create-field">
            <span>标签（逗号分隔）</span>
            <input v-model="editTags" class="tm-create-input" type="text" />
          </label>

          <!-- 房间模板：结构化编辑关键 data 字段（白名单，杜绝结构漂移） -->
          <template v-if="editingTmpl.type === 'room'">
            <label class="tm-create-field">
              <span>布局（layout）</span>
              <select v-model="editLayout" class="tm-create-select">
                <option value="single-center">单列居中</option>
                <option value="grid">网格</option>
                <option value="free">自由</option>
              </select>
            </label>
            <label class="tm-create-field">
              <span>背景（background）</span>
              <input v-model="editBackground" class="tm-create-input" type="text" placeholder="warm-wood" />
            </label>
            <label class="tm-create-field">
              <span>预设场景（presetScene）</span>
              <select v-model="editPresetScene" class="tm-create-select">
                <option value="">（保持出厂）</option>
                <option value="mountain-cloud">山云</option>
                <option value="forest-dawn">晨林</option>
                <option value="zen-garden">禅庭</option>
                <option value="starry-night">星夜</option>
                <option value="ocean-dawn">海曦</option>
                <option value="mist-lake">雾湖</option>
              </select>
            </label>
            <label class="tm-create-field">
              <span>组件（widgets，逗号分隔）</span>
              <input v-model="editWidgets" class="tm-create-input" type="text" placeholder="timer,notes,goals" />
            </label>
          </template>

          <!-- 幕僚模板：结构化编辑性格字段 -->
          <template v-else>
            <label class="tm-create-field">
              <span>人设（persona）</span>
              <input v-model="editPersona" class="tm-create-input" type="text" />
            </label>
            <label class="tm-create-field">
              <span>语气（tone）</span>
              <select v-model="editTone" class="tm-create-select">
                <option value="calm">平静</option>
                <option value="warm">温暖</option>
                <option value="strict">严厉</option>
                <option value="humorous">幽默</option>
              </select>
            </label>
            <label class="tm-create-field">
              <span>问候语（greeting）</span>
              <input v-model="editGreeting" class="tm-create-input" type="text" />
            </label>
          </template>
          <p v-if="editError" class="tm-import-error">{{ editError }}</p>
        </div>
        <div class="tm-modal-foot">
          <button class="tm-import-btn" @click="editingTmpl = null">取消</button>
          <button class="tm-import-btn tm-import-btn--primary" @click="handleSaveEdit">保存修改</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
// B 批造物工坊内嵌：true 时隐藏原房间头，由父房间提供统一头部
const shellProps = defineProps<{ embedded?: boolean }>()
import { ref, onMounted } from 'vue'
import { showToast } from '../modules/toast'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'
import { askConfirm } from '../composables/useConfirm'
import { storeToRefs } from 'pinia'
import { storage } from '../engine/storage'
import { exportTemplate as exportTemplateToFile, downloadTemplate, importTemplate } from '../modules/template/types'
import type { RoomTemplate } from '../modules/template/types'
import { useTemplateMarket, useTemplateStore } from '../modules/template'
import { useViewEntrance } from '../composables/useViewEntrance'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import { useStyle } from '../resonance/bridges/style'
import { isShareLocalOnly } from '../modules/share/share-local'

const { entranceRef, entranceClass } = useViewEntrance()

// 第43条 分享的本地边界（默认启用，UI 据以提示用户）
const shareLocalOnly = isShareLocalOnly()
const fileInputRef = ref<HTMLInputElement | null>(null)
const importError = ref('')
const importSuccess = ref('')

// ---- 顾问人设 / 语气（下沉到 useTemplateMarket 数据层） ----
const advisorMarket = useTemplateMarket()
onMounted(advisorMarket.load)

// ---- 模板目录真源：useTemplateStore（内置 + 用户自定义，CRUD/导入导出均持久化） ----
const tplStore = useTemplateStore()
const { roomTemplates, advisorTemplates, searchQuery } = storeToRefs(tplStore)

// 新建模板表单（用户主动填写，落库后即时出现在列表）
const showCreate = ref(false)
const createType = ref<'room' | 'advisor'>('room')
const createName = ref('')
const createDesc = ref('')
const createTags = ref('')
const createError = ref('')

function handleCreateTemplate() {
  const name = createName.value.trim()
  if (!name) { createError.value = '请填写模板名称'; return }
  const tags = createTags.value.split(/[、,，]/).map(t => t.trim()).filter(Boolean)
  const data = createType.value === 'room'
    ? { layout: 'single-center', background: 'default' }
    : { persona: 'custom', tone: 'calm', traits: [], greeting: '此刻，你感受到什么？' }
  tplStore.createTemplate({ name, description: createDesc.value.trim(), type: createType.value, tags, data })
  createName.value = ''
  createDesc.value = ''
  createTags.value = ''
  createError.value = ''
  showCreate.value = false
}

function handleRemoveTemplate(tmpl: RoomTemplate) {
  if (tplStore.isBuiltin(tmpl.id)) return
  tplStore.removeTemplate(tmpl.id)
}

// ---- 弹性条款：编辑内置模板（结构化表单，白名单字段） ----
const editingTmpl = ref<RoomTemplate | null>(null)
// 编辑内置模板浮层：Esc 关闭 + 背景滚动锁
useEscapeDismiss(() => !!editingTmpl.value, () => { editingTmpl.value = null })
useBodyScrollLock(() => !!editingTmpl.value)
const editName = ref('')
const editDesc = ref('')
const editTags = ref('')
const editError = ref('')
// 房间模板字段
const editLayout = ref('single-center')
const editBackground = ref('')
const editPresetScene = ref('')
const editWidgets = ref('')
// 幕僚模板字段
const editPersona = ref('')
const editTone = ref('calm')
const editGreeting = ref('')

function openEdit(tmpl: RoomTemplate) {
  if (!tplStore.isBuiltinEditEnabled() || !tplStore.isBuiltin(tmpl.id)) return
  editingTmpl.value = tmpl
  editName.value = tmpl.name
  editDesc.value = tmpl.description
  editTags.value = tmpl.tags.join('、')
  editError.value = ''
  if (tmpl.type === 'room') {
    const d = tmpl.data as any
    editLayout.value = d.layout ?? 'single-center'
    editBackground.value = d.background ?? ''
    editPresetScene.value = d.presetScene ?? ''
    editWidgets.value = Array.isArray(d.widgets) ? d.widgets.join(',') : ''
  } else {
    const d = tmpl.data as any
    editPersona.value = d.persona ?? ''
    editTone.value = d.tone ?? 'calm'
    editGreeting.value = d.greeting ?? ''
  }
}

function handleSaveEdit() {
  const tmpl = editingTmpl.value
  if (!tmpl) return
  if (!editName.value.trim()) { editError.value = '请填写模板名称'; return }
  const tags = editTags.value.split(/[、,，]/).map(t => t.trim()).filter(Boolean)
  let data: Record<string, any>
  if (tmpl.type === 'room') {
    data = {
      layout: editLayout.value,
      ...(editBackground.value.trim() ? { background: editBackground.value.trim() } : {}),
      widgets: editWidgets.value.split(/[、,，]/).map(t => t.trim()).filter(Boolean),
    }
    if (editPresetScene.value) data.presetScene = editPresetScene.value
  } else {
    data = {
      persona: editPersona.value.trim(),
      tone: editTone.value,
      greeting: editGreeting.value.trim(),
    }
  }
  const ok = tplStore.updateBuiltinTemplate(tmpl.id, {
    name: editName.value.trim(),
    description: editDesc.value.trim(),
    tags,
    data,
  })
  if (!ok) { editError.value = '保存失败：编辑内置模板开关未开启'; return }
  editingTmpl.value = null
}

// ---- 风格包桥接（与材料工坊同源：applyTemplate 时应用真实风格包到全局 :root） ----
const style = useStyle()

function handleExport(tmpl: RoomTemplate) {
  const share = exportTemplateToFile(tmpl)
  downloadTemplate(share)
}

async function applyTemplate(tmpl: RoomTemplate) {
  const confirmMsg = tmpl.type === 'room'
    ? `应用房间模板「${tmpl.name}」？当前全局主题与背景将被覆盖。`
    : `应用幕僚性格模板「${tmpl.name}」？当前幕僚设置将被覆盖。`
  if (!(await askConfirm(confirmMsg, { danger: true }))) return

  try {
    if (tmpl.type === 'room') {
      const data = tmpl.data as any
      // 1) 应用真实风格包到全局：与材料工坊同源，importPack 写入 :root CSS 变量，所有房间共享生效
      if (data.style) {
        style.importPack({
          formatVersion: 1,
          id: `tmpl-${tmpl.id}`,
          name: tmpl.name,
          version: tmpl.version,
          author: tmpl.author,
          description: tmpl.description,
          createdAt: tmpl.createdAt,
          theme: {
            mode: data.style.mode ?? 'dark',
            colors: data.style.colors,
          },
          fonts: data.style.fonts ?? {
            display: "'Inter','Noto Sans SC',system-ui",
            body: "'Inter','Noto Sans SC',system-ui",
            mono: "'JetBrains Mono',monospace",
          },
          animations: data.style.animations ?? { breathingSpeed: 1.0, particleDensity: 1.0 },
        })
      }
      // 2) 应用有效预设场景背景（presetScene 必须是 6 个有效枚举之一，否则 HomeBackgroundMedia 不渲染）
      if (data.presetScene) {
        const config = storage.getConfig()
        config.background = {
          ...config.background,
          type: 'preset',
          presetScene: data.presetScene,
        }
        storage.setConfig(config)
      }
    } else if (tmpl.type === 'advisor') {
      const advisorData = tmpl.data as any
      advisorMarket.applyAdvisor(advisorData)
    }
    tplStore.applyTemplate(tmpl.id)
    showToast(`模板「${tmpl.name}」已应用`)
  } catch {
    showToast('应用模板失败，请稍后重试', 'error')
  }
}

function handleImport(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  importError.value = ''
  importSuccess.value = ''

  const reader = new FileReader()
  reader.onload = () => {
    const json = reader.result as string
    const share = importTemplate(json)
    if (!share) {
      importError.value = '文件格式不正确，请检查是否为有效的模板文件。'
      return
    }
    const saved = tplStore.importShareFormat(share)
    if (!saved) {
      importError.value = `模板「${share.name}」已存在，未重复导入。`
      return
    }
    importSuccess.value = `成功导入并保存模板「${saved.name}」（${saved.type === 'room' ? '房间' : '幕僚'}）`
  }
  reader.onerror = () => {
    importError.value = '文件读取失败，请重试。'
  }
  reader.readAsText(file)
  input.value = ''
}
</script>

<style scoped>
/* =============================================
   Warm Amber Theme — TemplateMarket
   Background:  var(--bg-primary) → var(--bg-deep) → var(--bg-surface-alt) → var(--bg-deepest)
   Accent:      var(--accent)
   Max-width:   600px
   ============================================= */

/* ---- Root Container ---- */

.tm {
  position: relative;
  max-width: var(--hf-content-width, 600px);
  margin: 0 auto;
  color: var(--text-primary);
  background: transparent;
  isolation: isolate;
  min-height: 100%;
}

/* Desktop content width customization: narrow screens keep original 600px, wide screens follow user setting */
@media (min-width: 1024px) {
  .tm { max-width: var(--hf-content-width-wide, 860px); }
}

.tm :deep(.room-layout) {
  position: relative;
  z-index: var(--hf-z-raised);
}

/* Ambient glow — top-center */
.tm::before {
  content: '';
  position: fixed;
  top: -25%;
  left: 50%;
  transform: translateX(-50%);
  width: 700px;
  height: 500px;
  background: radial-gradient(ellipse, rgba(var(--accent-rgb), 0.07) 0%, transparent 70%);
  pointer-events: none;
  z-index: var(--hf-z-base);
}

/* Ambient glow — bottom-right */
.tm::after {
  content: '';
  position: fixed;
  bottom: -15%;
  right: -10%;
  width: 500px;
  height: 500px;
  background: radial-gradient(circle, rgba(var(--accent-rgb), 0.05) 0%, transparent 70%);
  pointer-events: none;
  z-index: var(--hf-z-base);
}


/* ---- Overview Cards ---- */

.tm-overview {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-md);
  margin-bottom: var(--hf-s-4xl);
  position: relative;
  z-index: var(--hf-z-raised);
}

.tm-overview-card {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.06);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  transition: background var(--hf-motion-lg) var(--hf-ease-base), border-color var(--hf-motion-lg) var(--hf-ease-base);
}

.tm-overview-card:hover {
  background: rgba(var(--accent-rgb), 0.10);
  border-color: rgba(var(--accent-rgb), 0.22);
}

.tm-template-icon {
  font-size: var(--hf-icon-md);
  line-height: 1;
  flex-shrink: 0;
}

.tm-template-info {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
}

.tm-overview-number {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text);
  line-height: 1.2;
}

.tm-overview-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  line-height: 1.2;
}

/* ---- Section ---- */

.tm-room-section,
.tm-personality-section,
.tm-import-section {
  margin-bottom: var(--hf-s-3xl);
  position: relative;
  z-index: var(--hf-z-raised);
}

.tm-section-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-medium);
  color: var(--text-primary);
  margin: 0 0 var(--hf-s-lg);
  padding-bottom: var(--hf-s-sm);
  border-bottom: 1px solid rgba(var(--accent-rgb), 0.15);
}

/* ---- Template Grid ---- */

.tm-template-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: var(--hf-s-md);
}

.tm-template-card {
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.10);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  transition: border-color var(--hf-motion-lg) var(--hf-ease-base), background var(--hf-motion-lg) var(--hf-ease-base);
}

.tm-template-card:hover {
  background: rgba(var(--accent-rgb), 0.07);
  border-color: rgba(var(--accent-rgb), 0.20);
}

.tm-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.tm-type-badge {
  display: inline-flex;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-medium);
}

.tm-type-badge--room {
  background: rgba(var(--accent-rgb), 0.15);
  color: var(--accent-text);
}

.tm-type-badge--advisor {
  background: rgba(var(--accent-rgb), 0.12);
  color: #c8956a;
}

.tm-version {
  font-size: var(--hf-f-xs);
  color: var(--text-low);
}

.tm-template-name {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: #f0e8de;
  margin: 0;
}

.tm-template-desc {
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-secondary);
  margin: 0;
  flex: 1;
}

.tm-template-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.tm-template-tag {
  display: inline-flex;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  font-size: var(--hf-f-micro);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--text-secondary);
}

.tm-template-actions {
  display: flex;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-xs);
}

.tm-template-btn {
  flex: 1;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.15);
  background: rgba(var(--accent-rgb), 0.06);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.tm-template-btn:hover {
  background: rgba(var(--accent-rgb), 0.14);
  border-color: rgba(var(--accent-rgb), 0.30);
}

/* ---- Import Section ---- */

.tm-import-hint {
  font-size: var(--hf-f-sm);
  color: rgba(var(--text-primary-rgb), 0.6);
  margin: 0 0 var(--hf-s-md);
}

.tm-local-notice {
  font-size: var(--hf-f-xs);
  line-height: 1.6;
  color: var(--text-secondary);
  background: rgba(var(--accent-rgb), 0.08);
  border: 1px dashed rgba(var(--accent-rgb), 0.2);
  border-radius: var(--hf-r-sm);
  padding: var(--hf-s-sm) var(--hf-s-sm);
  margin: 0 0 var(--hf-s-md);
}

.tm-import-area {
  padding: var(--hf-s-2xl) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px dashed rgba(var(--accent-rgb), 0.20);
  text-align: center;
}

.tm-import-btn {
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-lg) var(--hf-ease-base);
}

.tm-import-btn:hover {
  background: rgba(var(--accent-rgb), 0.16);
  border-color: rgba(var(--accent-rgb), 0.32);
}

.tm-import-error {
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: #e07060;
}

.tm-import-success {
  margin-top: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: #7ab87a;
}

/* ---- 本地目录管理：搜索 / 新建（沿用令牌，零新设计语言） ---- */
.tm-manage-section {
  margin: 0 0 var(--hf-s-xl);
}

.tm-manage-row {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: stretch;
}

.tm-search-input {
  flex: 1;
  min-width: 0;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  background: rgba(var(--accent-rgb), 0.05);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
}

.tm-search-input::placeholder { color: var(--text-secondary); }

.tm-create-form {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px dashed rgba(var(--accent-rgb), 0.2);
}

.tm-create-field {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xxs);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}

.tm-create-input,
.tm-create-select {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  background: rgba(var(--accent-rgb), 0.05);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  font-family: inherit;
}

.tm-template-btn--danger {
  color: var(--danger);
  border-color: rgba(var(--danger-rgb), .28);
}

.tm-template-btn--danger:hover {
  background: rgba(var(--danger-rgb), .14);
  border-color: rgba(var(--danger-rgb), .5);
}

[data-bg="light"] .tm-search-input::placeholder { color: rgba(var(--text-primary-rgb), 0.7); }

/* ---- Empty Hint ---- */


/* ---- Screen Reader Only ---- */

.tm-sr-only {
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

/* === Entrance Animation === */
@keyframes fade-slide-up {
  from { opacity: 0; transform: translateY(24px); }
  to   { opacity: 1; transform: translateY(0); }
}

/* === Responsive === */
@media (max-width: 860px) {
  .tm { padding: var(--hf-s-3xl) var(--hf-s-xl) var(--hf-s-6xl); }
  .tm-overview { gap: var(--hf-s-sm); }
  .tm-overview-card { padding: var(--hf-s-md) var(--hf-s-sm); }
  .tm-template-grid { grid-template-columns: 1fr; }
}

@media (max-width: 639px) {
  .tm { padding: var(--hf-s-2xl) var(--hf-s-md) var(--hf-s-5xl); }
  .tm-overview { flex-direction: column; }
  .tm-section-title { font-size: var(--hf-f-xs); }
}

@media (max-width: 480px) {
  .tm-overview { grid-template-columns: repeat(2, 1fr); }
  .tm-template-grid { grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: var(--hf-s-sm); }
  .tm-template-card { padding: var(--hf-s-md); }
}
[data-bg="light"] .tm-import-hint { color: rgba(var(--text-primary-rgb), 0.7); }

/* === 弹性条款：编辑内置模板开关 + 模态框 === */
.tm-edit-toggle {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-top: var(--hf-s-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid var(--border);
  border-radius: var(--hf-r-md);
  font-size: var(--hf-f-xs);
  color: var(--text-primary);
  cursor: pointer;
}
.tm-edit-toggle input { accent-color: var(--accent); cursor: pointer; }
.tm-edit-toggle-hint { opacity: 0.65; font-size: var(--hf-f-xxs); }

.tm-mask {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.55);
  padding: var(--hf-s-lg);
}
.tm-modal {
  width: min(520px, 100%);
  max-height: 85vh;
  overflow-y: auto;
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: var(--hf-r-lg);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.45);
}
.tm-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-bottom: 1px solid var(--border);
  font-weight: 600;
  color: var(--text-bright);
}
.tm-modal-x {
  background: none;
  border: 0;
  color: var(--text-secondary);
  cursor: pointer;
  font-size: var(--hf-f-md);
}
.tm-modal-body { display: flex; flex-direction: column; gap: var(--hf-s-md); padding: var(--hf-s-lg); }
.tm-modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-top: 1px solid var(--border);
}
.tm-import-btn--primary { background: var(--accent); color: var(--bg-deepest); border-color: var(--accent); }
</style>