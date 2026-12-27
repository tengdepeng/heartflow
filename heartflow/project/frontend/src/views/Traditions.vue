<template>
  <div class="traditions-view">
    <RoomLayout title="文明根系" subtitle="把技艺、仪式与民俗沉淀成本地记忆，随实践而生长" size="hero">
    <!-- 文明根系 -->
    <section class="trad-block">

      <div class="trad-stats">
        <span class="trad-stat"><b>{{ summary.totalEntries }}</b> 条记录</span>
        <span class="trad-stat trad-stat--warn"><b>{{ summary.endangeredCount }}</b> 项濒危</span>
        <span class="trad-stat"><b>{{ summary.totalPracticeCount }}</b> 次实践</span>
      </div>

      <div class="trad-toolbar">
        <input
          v-model="query"
          class="trad-input trad-search"
          type="text"
          placeholder="搜索名称、描述、标签或地区"
          @input="onSearch"
        aria-label="搜索名称、描述、标签或地区" />
        <button class="hf-btn hf-btn--primary" @click="toggleForm">
          {{ showForm ? '收起' : '新增根系' }}
        </button>
      </div>

      <!-- 新增 / 编辑 表单 -->
      <div v-if="showForm" class="trad-form">
        <div class="trad-form-grid">
          <label class="trad-field">
            <span>名称</span>
            <input v-model="form.name" class="trad-input" type="text" placeholder="如：端午龙舟" />
          </label>
          <label class="trad-field">
            <span>类别</span>
            <select v-model="form.category" class="trad-input">
              <option v-for="(label, key) in categoryOptions" :key="key" :value="key">{{ label }}</option>
            </select>
          </label>
          <label class="trad-field">
            <span>地区</span>
            <input v-model="form.region" class="trad-input" type="text" placeholder="如：江南" />
          </label>
          <label class="trad-field">
            <span>来源</span>
            <select v-model="form.source" class="trad-input">
              <option value="personal">个人</option>
              <option value="family">家族</option>
            </select>
          </label>
        </div>
        <label class="trad-field">
          <span>描述</span>
          <textarea v-model="form.description" class="trad-input trad-textarea" placeholder="它的由来、讲究与意义" />
        </label>
        <div class="trad-form-grid">
          <label class="trad-field">
            <span>步骤 / 流程（每行一条）</span>
            <textarea v-model="form.stepsText" class="trad-input trad-textarea" placeholder="备料&#10;起手&#10;收尾" />
          </label>
          <label class="trad-field">
            <span>材料 / 器具（每行一条）</span>
            <textarea v-model="form.materialsText" class="trad-input trad-textarea" placeholder="竹篾&#10;彩漆" />
          </label>
        </div>
        <label class="trad-field">
          <span>寓意 / 象征（每行一条）</span>
          <textarea v-model="form.meaningsText" class="trad-input trad-textarea" placeholder="祈福&#10;团圆" />
        </label>
        <label class="trad-field">
          <span>标签（逗号或换行分隔）</span>
          <input v-model="form.tagsText" class="trad-input" type="text" placeholder="民俗, 节令" />
        </label>
        <label class="trad-field trad-field--inline">
          <input v-model="form.endangered" type="checkbox" />
          <span>标记为濒危</span>
        </label>
        <div class="trad-form-actions">
          <button class="hf-btn hf-btn--primary" @click="submitEntry">
            {{ editingId ? '保存修改' : '创建记录' }}
          </button>
          <button class="hf-btn" @click="cancelEdit">取消</button>
        </div>
      </div>

      <!-- 列表 -->
      <ul v-if="displayedEntries.length" class="trad-list">
        <li v-for="entry in displayedEntries" :key="entry.id" class="trad-card trad-entry">
          <div class="trad-card-head">
            <h3 class="trad-card-title">{{ entry.name }}</h3>
            <span class="hf-panel-status trad-badge">{{ catLabel(entry.category) }}</span>
            <span v-if="entry.endangered" class="hf-panel-status trad-badge trad-badge--warn">濒危</span>
          </div>
          <p class="trad-card-meta">
            {{ entry.region || '未知地区' }} · 来源 {{ sourceLabel(entry.source) }} ·
            实践 {{ entry.practiceCount }} 次
          </p>
          <p v-if="entry.description" class="trad-card-desc">{{ entry.description }}</p>
          <div v-if="entry.tags.length" class="trad-tags">
            <span v-for="t in entry.tags" :key="t" class="trad-tag">#{{ t }}</span>
          </div>
          <div class="trad-card-actions">
            <button class="hf-btn hf-btn--sm" @click="practiceAction(entry.id)">实践 +1</button>
            <button class="hf-btn hf-btn--sm" @click="toggleEndangeredAction(entry)">
              {{ entry.endangered ? '取消濒危' : '标记濒危' }}
            </button>
            <button class="hf-btn hf-btn--sm" @click="editEntry(entry)">编辑</button>
            <button class="hf-btn hf-btn--sm" data-test="toggle-lineage" @click="toggleLineage(entry.id)">
              {{ lineageEntryId === entry.id ? '收起师承' : '师承' }}
            </button>
            <button class="hf-btn hf-btn--sm" @click="toggleLinkEntry(entry.id)">
              {{ linkingEntryId === entry.id ? '收起' : '收入收藏' }}
            </button>
            <button class="hf-btn hf-btn--danger" @click="removeEntryAction(entry.id)">删除</button>
          </div>
          <!-- 师徒传承录入：师傅→徒弟，仅本地，removeEntry 级联清理 -->
          <div v-if="lineageEntryId === entry.id" class="trad-lineage-picker" data-test="lineage-picker">
            <div v-if="entryLineage(entry).length" class="trad-lineage-list">
              <span v-for="link in entryLineage(entry)" :key="link.id" class="trad-lineage-item">
                {{ link.fromName }} → {{ link.toName }}
                <button type="button" class="trad-lineage-del" :aria-label="`删除师承 ${link.fromName} 到 ${link.toName}`" @click="removeLineageAction(entry.id, link.id)"><UiIcon name="close" /></button>
              </span>
            </div>
            <div class="trad-lineage-form">
              <input v-model="lineageForm.fromName" class="trad-input" type="text" placeholder="师傅" data-test="lineage-from" aria-label="师傅" />
              <span class="trad-lineage-arrow">→</span>
              <input v-model="lineageForm.toName" class="trad-input" type="text" placeholder="徒弟" data-test="lineage-to" aria-label="徒弟" />
              <button type="button" class="hf-btn hf-btn--primary" data-test="lineage-add" @click="addLineageAction(entry.id)">记下师承</button>
            </div>
          </div>
          <!-- 收录目标选择：仅本地收藏，公开标记不可改、零上传 -->
          <div v-if="linkingEntryId === entry.id" class="trad-link-picker">
            <span v-if="mirrors.length === 0" class="trad-link-empty">先在下方「个人文明收藏」建一个收藏</span>
            <button
              v-for="m in mirrors"
              :key="m.id"
              type="button"
              class="trad-link-option"
              :class="{ active: mirrorHasEntry(m, entry.id) }"
              @click="linkEntryTo(entry.id, m.id)"
            >
              {{ mirrorHasEntry(m, entry.id) ? '✓ ' : '＋ ' }}{{ m.name }}
            </button>
            <button
              v-for="m in mirrors.filter(mm => mirrorHasEntry(mm, entry.id))"
              :key="'unlink-' + m.id"
              type="button"
              class="trad-link-unlink"
              @click="unlinkEntryFrom(entry.id, m.id)"
            >移出 {{ m.name }}</button>
          </div>
        </li>
      </ul>
      <EmptyState v-else icon="🌱" title="文明根系还是空的。把家中代代相传的技艺、节令仪式或民俗记下来，它们会在这里生根。" :glow="false" cta-label="" />

      <!-- 师徒光丝：从条目 lineage 派生，纯装饰、可关闭、零强制 -->
      <LineageThreads :entries="entries" />
    </section>

    <!-- 文明档案（INCR-16）档案概览/技艺/仪式/来源/地域/实践/文明健康/标签/洞察 -->
    <TraditionsArchivePanel :entries="entries" />

    <!-- ============================================================ -->
    <!-- 根系生命力（INCR-377 补挂载孤儿引擎 traditions/root-vitality：培育总览/枝繁/凋零/此刻浇灌/岁时关联，纯函数薄委托） -->
    <!-- ============================================================ -->
    <RootVitalityPanel :entries="entries" />

    <!-- 个人文明收藏 -->
    <section class="trad-block">
      <header class="hf-panel-head trad-head">
        <h2 class="hf-panel-title trad-title trad-title--sm">个人文明收藏</h2>
        <p class="hf-panel-sub trad-sub">把零散的根系收拢成一段文明的切片，仅存于本设备，是你私人的收藏</p>
      </header>

      <button class="hf-btn hf-btn--primary trad-mirror-add" @click="toggleMirrorForm">
        {{ showMirrorForm ? '收起' : '新建收藏' }}
      </button>

      <div v-if="showMirrorForm" class="trad-form">
        <div class="trad-form-grid">
          <label class="trad-field">
            <span>名称</span>
            <input v-model="mirrorForm.name" class="trad-input" type="text" placeholder="如：江南水乡岁时记" />
          </label>
          <label class="trad-field">
            <span>覆盖地区</span>
            <input v-model="mirrorForm.region" class="trad-input" type="text" placeholder="如：江南" />
          </label>
          <label class="trad-field">
            <span>覆盖时期</span>
            <input v-model="mirrorForm.period" class="trad-input" type="text" placeholder="如：清末至今" />
          </label>
        </div>
        <label class="trad-field">
          <span>描述</span>
          <textarea v-model="mirrorForm.description" class="trad-input trad-textarea" placeholder="这段收藏想留住什么" />
        </label>
        <label class="trad-field">
          <span>标签（逗号或换行分隔）</span>
          <input v-model="mirrorForm.tagsText" class="trad-input" type="text" placeholder="岁时, 宗族" />
        </label>
        <div class="trad-form-actions">
          <button class="hf-btn hf-btn--primary" @click="submitMirror">创建收藏</button>
          <button class="hf-btn" @click="toggleMirrorForm">取消</button>
        </div>
      </div>

      <ul v-if="mirrors.length" class="trad-list">
        <li v-for="m in mirrors" :key="m.id" class="trad-card trad-mirror">
          <div class="trad-card-head">
            <h3 class="trad-card-title">{{ m.name }}</h3>
            <span class="hf-panel-status trad-badge">{{ m.entryCount }} 条根系</span>
          </div>
          <p class="trad-card-meta">{{ m.region || '未知地区' }} · {{ m.period || '不限时期' }}</p>
          <p v-if="m.description" class="trad-card-desc">{{ m.description }}</p>
          <div v-if="m.entryIds?.length" class="trad-mirror-roots">
            <span v-for="rid in m.entryIds" :key="rid" class="trad-mirror-root">
              {{ entries.find(e => e.id === rid)?.name ?? '（已删除的根系）' }}
            </span>
          </div>
          <div v-if="m.tags.length" class="trad-tags">
            <span v-for="t in m.tags" :key="t" class="trad-tag">#{{ t }}</span>
          </div>
          <div class="trad-card-actions">
            <button class="hf-btn hf-btn--danger" @click="removeMirrorAction(m.id)">删除</button>
          </div>
        </li>
      </ul>
      <EmptyState v-else icon="📦" title="还没有个人文明收藏。把相关的根系收拢成一片切片，留作你自己的文明记忆。" :glow="false" cta-label="" />
    </section>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
import { ref, reactive, computed, onMounted } from 'vue'
import { useTraditionsBridge } from '../modules/traditions/traditions-bridge'
import { CRAFT_CATEGORY_LABELS, RITUAL_TYPE_LABELS } from '../modules/traditions'
import type { CraftCategory, RitualType, FolkloreEntry } from '../modules/traditions'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import TraditionsArchivePanel from '../components/TraditionsArchivePanel.vue'
import RootVitalityPanel from '../components/RootVitalityPanel.vue'
import LineageThreads from '../components/LineageThreads.vue'
import type { LineageLink } from '../modules/traditions'

const {
  entries,
  mirrors,
  summary,
  searchResults,
  createEntry,
  updateEntry,
  removeEntry,
  practiceEntry,
  toggleEndangered,
  search,
  createMirror,
  removeMirror,
  linkEntryToMirror,
  unlinkEntryFromMirror,
  addLineage,
  removeLineage,
  initialize,
} = useTraditionsBridge()

const categoryOptions = { ...CRAFT_CATEGORY_LABELS, ...RITUAL_TYPE_LABELS } as Record<CraftCategory | RitualType, string>

function catLabel(cat: string): string {
  return CRAFT_CATEGORY_LABELS[cat as CraftCategory] || RITUAL_TYPE_LABELS[cat as RitualType] || cat
}

function sourceLabel(source: FolkloreEntry['source']): string {
  return source === 'family' ? '家族' : '个人'
}

function toLines(text: string): string[] {
  return text
    .split(/[\n,，]/)
    .map((s) => s.trim())
    .filter(Boolean)
}

// ---- 检索 ----
const query = ref('')
const displayedEntries = computed<FolkloreEntry[]>(() =>
  query.value.trim() ? searchResults.value : entries.value,
)

function onSearch(): void {
  search(query.value)
}

// ---- 根系 表单 ----
const showForm = ref(false)
const editingId = ref<string | null>(null)
const form = reactive({
  name: '',
  category: 'handicraft' as CraftCategory | RitualType,
  region: '',
  description: '',
  stepsText: '',
  materialsText: '',
  meaningsText: '',
  tagsText: '',
  source: 'personal' as 'personal' | 'family',
  endangered: false,
})

function resetForm(): void {
  form.name = ''
  form.category = 'handicraft'
  form.region = ''
  form.description = ''
  form.stepsText = ''
  form.materialsText = ''
  form.meaningsText = ''
  form.tagsText = ''
  form.source = 'personal'
  form.endangered = false
  editingId.value = null
}

function toggleForm(): void {
  if (showForm.value && editingId.value) resetForm()
  showForm.value = !showForm.value
}

function submitEntry(): void {
  if (!form.name.trim()) return
  const payload = {
    name: form.name.trim(),
    category: form.category,
    region: form.region.trim(),
    description: form.description.trim(),
    steps: toLines(form.stepsText),
    materials: toLines(form.materialsText),
    meanings: toLines(form.meaningsText),
    tags: toLines(form.tagsText),
    endangered: form.endangered,
    source: form.source,
    mediaUrls: [] as string[],
  }
  if (editingId.value) {
    updateEntry(editingId.value, {
      name: payload.name,
      category: payload.category,
      region: payload.region,
      description: payload.description,
      steps: payload.steps,
      materials: payload.materials,
      meanings: payload.meanings,
      tags: payload.tags,
      endangered: payload.endangered,
      source: payload.source,
    })
  } else {
    createEntry(payload)
  }
  resetForm()
  showForm.value = false
  query.value = ''
  search('')
}

function editEntry(entry: FolkloreEntry): void {
  editingId.value = entry.id
  form.name = entry.name
  form.category = entry.category
  form.region = entry.region
  form.description = entry.description
  form.stepsText = entry.steps.join('\n')
  form.materialsText = entry.materials.join('\n')
  form.meaningsText = entry.meanings.join('\n')
  form.tagsText = entry.tags.join(', ')
  form.source = entry.source === 'family' ? 'family' : 'personal'
  form.endangered = entry.endangered
  showForm.value = true
}

function cancelEdit(): void {
  resetForm()
  showForm.value = false
}

function removeEntryAction(id: string): void {
  removeEntry(id)
  query.value = ''
  search('')
}

function practiceAction(id: string): void {
  practiceEntry(id)
}

function toggleEndangeredAction(entry: FolkloreEntry): void {
  toggleEndangered(entry.id, !entry.endangered)
}

// ---- 师徒传承录入（师傅→徒弟，仅本地；删除条目时级联清理）----
const lineageEntryId = ref<string | null>(null)
const lineageForm = reactive({ fromName: '', toName: '' })

function toggleLineage(id: string): void {
  lineageEntryId.value = lineageEntryId.value === id ? null : id
  lineageForm.fromName = ''
  lineageForm.toName = ''
}

function entryLineage(entry: FolkloreEntry): LineageLink[] {
  return Array.isArray(entry.lineage) ? entry.lineage : []
}

function addLineageAction(entryId: string): void {
  if (!lineageForm.fromName.trim() || !lineageForm.toName.trim()) return
  addLineage(entryId, lineageForm.fromName, lineageForm.toName)
  lineageForm.fromName = ''
  lineageForm.toName = ''
}

function removeLineageAction(entryId: string, linkId: string): void {
  removeLineage(entryId, linkId)
}

// ---- 收藏 表单 ----
const showMirrorForm = ref(false)
const mirrorForm = reactive({
  name: '',
  region: '',
  period: '',
  description: '',
  tagsText: '',
})

function toggleMirrorForm(): void {
  showMirrorForm.value = !showMirrorForm.value
}

function submitMirror(): void {
  if (!mirrorForm.name.trim()) return
  // 宪法安全：收藏为本地私有，绝不对外公开（isPublic=false）
  createMirror(
    mirrorForm.name.trim(),
    mirrorForm.region.trim(),
    mirrorForm.period.trim(),
    mirrorForm.description.trim(),
    toLines(mirrorForm.tagsText),
    false,
  )
  mirrorForm.name = ''
  mirrorForm.region = ''
  mirrorForm.period = ''
  mirrorForm.description = ''
  mirrorForm.tagsText = ''
  showMirrorForm.value = false
}

function removeMirrorAction(id: string): void {
  removeMirror(id)
}

// ---- 根系收录进本地收藏：内联选择目标收藏，幂等；不触碰 public 标记、零上传 ----
const linkingEntryId = ref<string | null>(null)

function toggleLinkEntry(entryId: string): void {
  linkingEntryId.value = linkingEntryId.value === entryId ? null : entryId
}

function linkEntryTo(entryId: string, mirrorId: string): void {
  linkEntryToMirror(mirrorId, entryId)
  linkingEntryId.value = null
}

function unlinkEntryFrom(entryId: string, mirrorId: string): void {
  unlinkEntryFromMirror(mirrorId, entryId)
}

/** 某收藏是否已收录该根系 */
function mirrorHasEntry(mirror: { entryIds?: string[] }, entryId: string): boolean {
  return mirror.entryIds?.includes(entryId) ?? false
}

onMounted(async () => {
  // 必须兜底：initialize() 内 try/finally 不吞异常，reload() 抛错会在此变成
  // unhandled rejection（全仓无 unhandledrejection 兜底）⇒ 页面静默显示空数据、零提示
  try {
    await initialize()
  } catch (e) {
    console.error('[Traditions] 初始化失败：', e)
  }
})
</script>

<style scoped>
.traditions-view {
  min-height: 100%;
  color: var(--text-primary);
  background: transparent;
  position: relative;
}

.traditions-view::before {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(120% 80% at 15% 0%, rgba(196, 160, 96, 0.10), transparent 60%);
  z-index: calc(var(--hf-z-base) - 1);
}

.trad-block {
  max-width: 880px;
  margin: 0 auto var(--hf-s-3xl);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-lg);
}

.trad-head {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.trad-title {
  margin: 0;
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.04em;
}

.trad-title--sm {
  font-size: var(--hf-f-lg);
}

.trad-sub {
  margin: 0;
  font-size: var(--hf-f-sm);
  opacity: 0.62;
}

.trad-stats {
  display: flex;
  gap: var(--hf-s-lg);
  flex-wrap: wrap;
}

.trad-stat {
  font-size: var(--hf-f-sm);
  opacity: 0.78;
}

.trad-stat b {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  opacity: 1;
}

.trad-stat--warn b {
  color: #d6a96a;
}

.trad-toolbar {
  display: flex;
  gap: var(--hf-s-sm);
  align-items: center;
}

.trad-search {
  flex: 1 1 auto;
}

.trad-input {
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-7);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  outline: none;
  width: 100%;
  box-sizing: border-box;
}

.trad-input:focus {
  border-color: rgba(196, 160, 96, 0.55);
}

.trad-textarea {
  min-height: 64px;
  resize: vertical;
  line-height: 1.6;
}

.trad-btn {
  background: var(--hf-overlay-white-4);
  border: 1px solid var(--hf-overlay-white-8);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-sm) var(--hf-s-md);
  color: var(--text-primary);
  font-size: var(--hf-f-sm);
  cursor: pointer;
  transition: background var(--hf-motion-sm) var(--hf-ease-base), border-color var(--hf-motion-sm) var(--hf-ease-base);
  white-space: nowrap;
}

.trad-btn:hover {
  background: var(--hf-overlay-white-7);
}

.trad-btn--primary {
  background: rgba(var(--accent-rgb), .18);
  border-color: rgba(var(--accent-rgb), .5);
  color: var(--accent-text);
}

.trad-btn--primary:hover {
  background: rgba(var(--accent-rgb), .28);
}

.trad-btn--sm {
  padding: var(--hf-s-xs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
}

.trad-btn--danger {
  border-color: rgba(var(--danger-rgb), .45);
  color: var(--danger);
}

.trad-btn--danger:hover {
  background: rgba(var(--danger-rgb), .18);
}

.trad-form {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
  padding: var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-6);
}

.trad-form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: var(--hf-s-md);
}

.trad-field {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  opacity: 0.82;
}

.trad-field--inline {
  flex-direction: row;
  align-items: center;
  gap: var(--hf-s-sm);
}

.trad-form-actions {
  display: flex;
  gap: var(--hf-s-sm);
}

.trad-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-md);
}

.trad-card {
  padding: var(--hf-s-lg) var(--hf-s-lg);
  border-radius: var(--hf-r-lg);
  background: var(--hf-overlay-white-2);
  border: 1px solid var(--hf-overlay-white-6);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}

.trad-card-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.trad-card-title {
  margin: 0;
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
}

.trad-badge {
  font-size: var(--hf-f-xs);
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(196, 160, 96, 0.16);
  border: 1px solid rgba(196, 160, 96, 0.4);
  color: #ecd6b5;
}

.trad-badge--warn {
  background: rgba(214, 120, 96, 0.16);
  border-color: rgba(214, 120, 96, 0.45);
  color: #e0a890;
}

.trad-card-meta {
  margin: 0;
  font-size: var(--hf-f-xs);
  opacity: 0.6;
}

.trad-card-desc {
  margin: 0;
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  opacity: 0.85;
}

.trad-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}

.trad-tag {
  font-size: var(--hf-f-xs);
  opacity: 0.7;
}

.trad-card-actions {
  display: flex;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  margin-top: var(--hf-s-xxs);
}

.trad-mirror-add {
  align-self: flex-start;
}

/* 师徒传承录入：师傅→徒弟，纯本地 */
.trad-lineage-picker {
  margin-top: var(--hf-s-sm);
  padding: var(--hf-s-sm);
  border: 1px dashed rgba(var(--accent-rgb), 0.28);
  border-radius: var(--radius-md, 10px);
}
.trad-lineage-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}
.trad-lineage-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px var(--hf-s-sm);
  border-radius: var(--radius-sm, 6px);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text, var(--accent));
  font-size: var(--hf-f-xs);
}
.trad-lineage-del {
  background: transparent;
  border: none;
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  font-size: var(--hf-f-sm);
  line-height: 1;
  cursor: pointer;
  padding: 0 2px;
}
.trad-lineage-del:hover { color: #e08a7a; }
.trad-lineage-form {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}
.trad-lineage-form .trad-input { flex: 1 1 110px; min-width: 0; }
.trad-lineage-arrow { color: var(--accent-text, var(--accent)); font-size: var(--hf-f-sm); }

/* 根系收录进本地收藏：内联目标选择 */
.trad-link-picker {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  align-items: center;
  margin-top: var(--hf-s-sm);
  padding: var(--hf-s-sm);
  border: 1px dashed var(--border-color, rgba(var(--accent-rgb), 0.18));
  border-radius: var(--radius-md, 10px);
}
.trad-link-empty {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
}
.trad-link-option {
  background: rgba(var(--accent-rgb), 0.08);
  border: 1px solid rgba(var(--accent-rgb), 0.22);
  border-radius: var(--radius-sm, 6px);
  color: var(--accent-text, var(--accent));
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.trad-link-option.active {
  border-color: rgba(var(--accent-rgb), 0.6);
  background: rgba(var(--accent-rgb), 0.16);
}
.trad-link-unlink {
  background: transparent;
  border: 1px solid var(--border-color, rgba(var(--accent-rgb), 0.12));
  border-radius: var(--radius-sm, 6px);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.55));
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
}
.trad-mirror-roots {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xxs);
  margin: var(--hf-s-xs) 0;
}
.trad-mirror-root {
  font-size: var(--hf-f-micro);
  padding: 0 var(--hf-s-sm);
  border-radius: var(--hf-r-pill);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--text-secondary, rgba(var(--text-primary-rgb), 0.7));
}

</style>
