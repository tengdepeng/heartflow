<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance dn">
    <RoomLayout title="梦乡小筑" kicker="记录、整理、回看你的梦境" size="hero" content-first data-enter>

    <transition name="dn-flash">
      <div v-if="flash" class="dn-flash">{{ flash }}</div>
    </transition>

    <!-- 梦境统计 -->
    <section data-enter class="stats-row" :class="{ 'stats-row--empty': !hasAnyStats }">
      <div class="stat-item"><span class="stat-num">{{ store.dreams.length }}</span><span class="stat-label">总梦境</span></div>
      <div class="stat-item"><span class="stat-num">{{ thisMonth }}</span><span class="stat-label">本月</span></div>
      <div class="stat-item">
        <span class="stat-num">{{ tagRank[0]?.[1] || 0 }}</span>
        <span class="stat-label">最多 · {{ tagRank[0]?.[0] || '—' }}</span>
      </div>
      <span v-if="!hasAnyStats" class="overview-empty">尚无梦境 · 从下方记一笔开始</span>
    </section>

    <!-- 梦境档案（INCR-11：概览/情绪分布/高频主题/温和洞察） -->
    <section data-enter>
      <DreamArchivePanel :dreams="store.dreams" />
    </section>

    <!-- 意象之镜（INCR-169 接线：高频意象/意象回响/温和观照） -->
    <section data-enter class="dmo-section">
      <DreamOmenPanel />
    </section>

    <!-- 标签云 -->
    <section data-enter v-if="allTags.length" class="tag-cloud-section">
      <h3>🏷️ 标签云</h3>
      <div class="tag-cloud">
        <span
          v-for="t in allTags"
          :key="t"
          class="tag-cloud-item"
          :style="{ fontSize: tagCloudSize(tagCount(t)) + 'px', opacity: tagCloudOpacity(tagCount(t)) }"
          role="button"
          tabindex="0"
          :aria-pressed="tagFilter === t"
          :aria-label="'切换标签筛选 ' + t"
          @click="tagFilter = tagFilter === t ? '' : t"
          @keydown.enter.prevent="tagFilter = tagFilter === t ? '' : t"
          @keydown.space.prevent="tagFilter = tagFilter === t ? '' : t"
          :class="{ active: tagFilter === t }"
        >{{ t }}</span>
      </div>
    </section>

    <!-- 导出/导入 -->
    <div data-enter class="dn-io-row">
      <button class="dn-btn dn-ghost-btn" @click="exportDreams">导出</button>
      <button class="dn-btn dn-ghost-btn" @click="triggerImport">导入</button>
      <input ref="importInput" type="file" accept=".json" style="display:none" aria-label="导入梦角文件" @change="importDreams" />
      <button
        class="dn-btn dn-ghost-btn"
        @click="showArchived = !showArchived"
        v-if="store.archivedDreams.length"
      >{{ showArchived ? '活跃' : '归档' }} ({{ store.archivedDreams.length }})</button>
    </div>

    <!-- 记录梦境 -->
    <section data-enter><h3>✏️ 记录梦境</h3>
      <div class="dream-form">
        <input v-model="form.title" placeholder="梦境标题（可选）" aria-label="梦境标题（可选）" class="dn-input" />
        <textarea v-model="form.content" placeholder="描述你的梦境…" aria-label="梦境内容" class="dn-input dn-textarea" rows="3" />
        <div class="form-row">
          <select v-model="form.mood" aria-label="梦境情绪" class="dn-select">
            <option value="neutral">☁️ 平常</option>
            <option value="happy">😊 愉快</option>
            <option value="fear">😨 恐惧</option>
            <option value="sad">😢 悲伤</option>
            <option value="curious">🤔 好奇</option>
            <option value="confused">🌀 困惑</option>
          </select>
          <input v-model="form.dreamDate" type="date" class="dn-input" style="width:140px;flex:none" title="梦境发生日期（可选）" aria-label="梦境发生日期（可选）" />
        </div>
        <div class="form-row">
          <input v-model="form.tagInput" placeholder="添加标签" aria-label="添加梦境标签" class="dn-input" style="flex:1" @keydown.enter.prevent="addTag" />
          <button @click="addTag" class="tag-btn" aria-label="添加标签"><UiIcon name="plus" /></button>
        </div>
        <div class="tag-list">
          <span v-for="(t, i) in form.tags" :key="i" class="tag-pill">{{ t }} <button @click="form.tags.splice(i,1)" class="tag-remove" aria-label="删除这个标签"><UiIcon name="close" /></button></span>
        </div>
        <button @click="saveDream" class="dn-btn" :disabled="!form.content.trim()" style="margin-top:var(--hf-s-sm)">💾 保存梦境</button>
      </div>
    </section>

    <!-- 搜索与过滤 -->
    <section data-enter><h3>🔍 搜索梦境</h3>
      <div class="filter-row">
        <input v-model="searchQuery" placeholder="搜索标题或内容…" aria-label="搜索梦境标题或内容" class="dn-input" style="flex:1" />
        <select v-model="moodFilter" aria-label="按梦境情绪筛选" class="dn-select">
          <option value="">全部情绪</option>
          <option value="happy">😊 愉快</option>
          <option value="fear">😨 恐惧</option>
          <option value="sad">😢 悲伤</option>
          <option value="curious">🤔 好奇</option>
          <option value="confused">🌀 困惑</option>
          <option value="neutral">☁️ 平常</option>
        </select>
        <select v-model="tagFilter" aria-label="按梦境标签筛选" class="dn-select">
          <option value="">全部标签</option>
          <option v-for="t in allTags" :key="t" :value="t">{{ t }} ({{ tagCount(t) }})</option>
        </select>
      </div>
    </section>

    <!-- 梦境列表 -->
    <section data-enter><h3>{{ showArchived ? '📦 归档梦境' : '📜 梦境记录' }}</h3>
      <div v-if="displayDreams.length" class="dream-list">
        <div v-for="d in displayDreams" :key="d.id" class="dream-card" role="button" tabindex="0" :aria-expanded="expandedId === d.id" :aria-label="'展开或收起梦境 ' + (d.title || '无标题梦境')" @click="toggleExpand(d.id)" @keydown.enter.prevent="toggleExpand(d.id)" @keydown.space.prevent="toggleExpand(d.id)">
          <div class="dream-header">
            <strong>{{ d.title || '无标题梦境' }}</strong>
            <span class="dream-mood">{{ moodLabel(d.mood) }}</span>
          </div>
          <p class="dream-preview" v-if="d.id !== expandedId">{{ d.content.slice(0, 60) }}{{ d.content.length > 60 ? '…' : '' }}</p>
          <div v-else class="dream-expanded">
            <p class="dream-full">{{ d.content }}</p>
            <div class="dream-tags">
              <span v-for="t in d.tags" :key="t" class="tag-pill">{{ t }}</span>
            </div>
            <div class="dream-actions">
              <span class="dream-date">{{ fmt(d.at) }}</span>
              <button v-if="!d.archived" @click.stop="archiveDream(d.id)" class="tiny-btn archive-btn">归档</button>
              <button v-else @click.stop="unarchiveDream(d.id)" class="tiny-btn restore-btn">恢复</button>
              <button v-if="!d.archived" @click.stop="toggleDreamRealm(d)" class="tiny-btn send-btn" :class="{ linked: isDreamLinked(d) }">{{ isDreamLinked(d) ? '✓ 已映照' : '→ 梦境区' }}</button>
              <button @click.stop="deleteDream(d.id)" class="tiny-btn">删除</button>
            </div>
          </div>
        </div>
      </div>
      <EmptyState v-else :title="showArchived ? '没有归档的梦境' : '还没有梦境记录'" :glow="false" cta-label="" />
    </section>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '../components/ui/UiIcon.vue'
import { ref, computed, reactive } from 'vue'
import { showToast } from '../modules/toast'
import { getLocalDateKey } from '../utils/time'
import { useDreamNookStore, DREAM_REALM_ID } from '../stores/dreamNook'
import { useViewEntrance } from '../composables/useViewEntrance'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import DreamArchivePanel from '../components/DreamArchivePanel.vue'
import DreamOmenPanel from '../components/DreamOmenPanel.vue'

const { entranceRef, entranceClass } = useViewEntrance()
const store = useDreamNookStore()
// 手机端零值统计降为一行引导；桌面仍显示原始统计，数据口径不变
const hasAnyStats = computed(() => store.dreams.length > 0)

const searchQuery = ref('')
const moodFilter = ref('')
const tagFilter = ref('')
const expandedId = ref('')
const showArchived = ref(false)
const importInput = ref<HTMLInputElement>()

const form = reactive({ title: '', content: '', mood: 'neutral' as const, dreamDate: '', tags: [] as string[], tagInput: '' })

const thisMonth = computed(() => store.thisMonthCount)

const allTags = computed(() => store.allTags)

function tagCount(tag: string) { return store.tagCount(tag) }

const tagRank = computed(() => store.tagRank)

const filteredDreams = computed(() => {
  return store.filterDreams(searchQuery.value || undefined, moodFilter.value || undefined, tagFilter.value || undefined)
})

// 标签云大小映射：最小12px，最大22px
function tagCloudSize(count: number): number {
  const max = Math.max(1, ...allTags.value.map(t => tagCount(t)))
  return 12 + (count / max) * 10
}
function tagCloudOpacity(count: number): number {
  const max = Math.max(1, ...allTags.value.map(t => tagCount(t)))
  return 0.4 + (count / max) * 0.6
}

// 当前显示的梦境列表（活跃/归档）
const displayDreams = computed(() => {
  if (showArchived.value) {
    return store.archivedDreams
  }
  return filteredDreams.value
})

function addTag() {
  const t = form.tagInput.trim()
  if (t && !form.tags.includes(t)) { form.tags.push(t) }
  form.tagInput = ''
}

function saveDream() {
  if (!form.content.trim()) return
  store.recordDream(form.content, form.title, form.mood, form.tags, form.dreamDate || undefined)
  form.title = ''; form.content = ''; form.mood = 'neutral'; form.dreamDate = ''; form.tags = []; form.tagInput = ''
}

function deleteDream(id: string) { store.deleteDream(id) }

function archiveDream(id: string) { store.archiveDream(id) }
function unarchiveDream(id: string) { store.unarchiveDream(id) }

function toggleExpand(id: string) {
  expandedId.value = expandedId.value === id ? '' : id
}

function moodLabel(mood: string): string {
  return store.moodLabel(mood)
}

// ---- 梦境 ↔ 平行世界·梦境区 联动（#87，本地、无网络） ----
const flash = ref('')
let flashTimer: ReturnType<typeof setTimeout> | null = null
function showFlash(msg: string) {
  flash.value = msg
  if (flashTimer) clearTimeout(flashTimer)
  flashTimer = setTimeout(() => { flash.value = '' }, 2200)
}

/** 该梦境是否已映照到平行世界·梦境区 */
function isDreamLinked(d: { relatedParallelWorldId?: string | null }): boolean {
  return d.relatedParallelWorldId === DREAM_REALM_ID
}

/** 切换映照 / 取消映照（双向联动的本地来源侧） */
function toggleDreamRealm(d: { id: string; relatedParallelWorldId?: string | null }) {
  if (isDreamLinked(d)) {
    store.linkParallelWorld(d.id, null)
    showFlash('已取消映照到平行世界·梦境区')
  } else {
    store.linkParallelWorld(d.id, DREAM_REALM_ID)
    showFlash('已映照到平行世界·梦境区，去平行世界看看吧')
  }
}

function fmt(iso: string) {
  const d = new Date(iso); const now = new Date();
  const diff = now.getTime() - d.getTime()
  if (diff < 60000) return '刚刚'
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function exportDreams() {
  const data = store.exportDreams()
  const blob = new Blob([data], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = `heartflow-dreams-${getLocalDateKey()}.json`
  a.click(); URL.revokeObjectURL(url)
}
function triggerImport() { importInput.value?.click() }
function importDreams(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]; if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    try {
      const result = store.importDreams(reader.result as string)
      showToast(`导入完成，新增 ${result.added} 条梦境`)
    } catch { showToast('导入失败：文件格式不正确', 'error') }
  }
  reader.readAsText(file)
  input.value = ''
}
</script>

<style scoped>
.dn {
  position: relative;
  max-width: 520px;
  margin: 0 auto;
  overflow-y: auto;
  background: transparent;
  color: var(--text-high);
}

/* 桌面宽屏试点：窄屏保持 520px 原值，仅宽屏放宽 */
@media (min-width: 1024px) {
  .dn { max-width: var(--hf-content-width-wide, 860px); }
}

/* 环境光晕 */
.dn::before,
.dn::after {
  content: '';
  position: fixed;
  top: 0;
  bottom: 0;
  width: 240px;
  pointer-events: none;
  z-index: var(--hf-z-base);
}
.dn::before {
  left: 0;
  background: radial-gradient(ellipse at left center, rgba(var(--accent-rgb), 0.06) 0%, transparent 70%);
}
.dn::after {
  right: 0;
  background: radial-gradient(ellipse at right center, rgba(var(--accent-rgb), 0.06) 0%, transparent 70%);
}

section {
  margin-bottom: var(--hf-s-2xl);
  position: relative;
  z-index: var(--hf-z-raised);
}
section h3 {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-secondary);
  margin-bottom: var(--hf-s-sm);
}

/* 统计卡片 */
.stats-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-2xl);
}
.stat-item {
  text-align: center;
  padding: var(--hf-s-md) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  transition: background var(--hf-motion-md);
}
.stat-item:hover {
  background: var(--bg-card-hover);
}
.stat-num {
  display: block;
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text);
}
.stat-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  margin-top: var(--hf-s-xs);
  display: block;
}

/* 输入框 */
.dn-input {
  width: 100%;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  color: var(--text-high);
  font-family: inherit;
  font-size: var(--hf-f-base);
  outline: none;
  box-sizing: border-box;
  transition: border-color var(--hf-motion-md);
}
.dn-input:focus {
  border-color: rgba(var(--accent-rgb), 0.25);
}
.dn-input::placeholder {
  color: var(--text-secondary);
}
.dn-textarea {
  resize: vertical;
  line-height: 1.6;
  margin-top: var(--hf-s-xs);
}

.dn-select {
  padding: var(--hf-s-sm) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--bg-card);
  color: var(--text-high);
  font-family: inherit;
  font-size: var(--hf-f-sm);
  outline: none;
  transition: border-color var(--hf-motion-md);
}
.dn-select:focus {
  border-color: rgba(var(--accent-rgb), 0.25);
}

.form-row {
  display: flex;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
  align-items: stretch;
}
.form-row input {
  flex: 1;
}

.tag-btn {
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: transparent;
  color: var(--accent-text);
  cursor: pointer;
  font-size: var(--hf-f-base);
  transition: background var(--hf-motion-md);
}
.tag-btn:hover {
  background: rgba(var(--accent-rgb), 0.08);
}

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-sm);
}
.tag-pill {
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
  font-size: var(--hf-f-xs);
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-xs);
}
.tag-remove {
  width: 14px;
  height: 14px;
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: var(--hf-f-xs);
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0.5;
  transition: opacity var(--hf-motion-sm);
}
.tag-remove:hover {
  opacity: 1;
}

.dn-btn {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: background var(--hf-motion-md);
}
.dn-btn:hover {
  background: rgba(var(--accent-rgb), 0.18);
}
.dn-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.dn-ghost-btn {
  background: transparent;
  border-color: var(--card-border, rgba(var(--accent-rgb), 0.2));
  color: var(--text-secondary);
}
.dn-ghost-btn:hover {
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--text-primary);
}

.filter-row {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

/* 梦境列表 */
.dream-list {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.dream-card {
  padding: var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}
.dream-card:hover {
  background: var(--bg-card-hover);
}
.dream-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--hf-s-xs);
}
.dream-header strong {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  color: var(--text-high);
}
.dream-mood {
  font-size: var(--hf-f-md);
}
.dream-preview {
  font-size: var(--hf-f-sm);
  color: var(--text-secondary);
  margin: 0;
  line-height: 1.5;
}
.dream-expanded {
  margin-top: var(--hf-s-xs);
}
.dream-full {
  font-size: var(--hf-f-sm);
  line-height: 1.7;
  color: var(--text-secondary);
  margin: 0 0 var(--hf-s-sm);
  white-space: pre-line;
}
.dream-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-sm);
}
.dream-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.dream-date {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
}
.tiny-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  border: 1px solid rgba(var(--error-rgb), 0.2);
  background: transparent;
  color: var(--danger);
  font-size: var(--hf-f-xs);
  cursor: pointer;
  transition: background var(--hf-motion-sm);

  min-height: var(--hf-ctrl-mini);
}
.tiny-btn:hover {
  background: rgba(var(--error-rgb), 0.1);
}
.tiny-btn.archive-btn {
  border-color: rgba(var(--accent-rgb), 0.15);
  color: var(--text-secondary);
}
.tiny-btn.archive-btn:hover {
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
}
.tiny-btn.restore-btn {
  border-color: rgba(var(--success-rgb), 0.15);
  color: var(--success);
}
.tiny-btn.restore-btn:hover {
  background: rgba(var(--success-rgb), 0.08);
}
.tiny-btn.send-btn {
  border-color: rgba(var(--accent-rgb), .2);
  color: var(--accent-text);
}
.tiny-btn.send-btn:hover {
  background: rgba(var(--accent-rgb), .1);
}
.tiny-btn.send-btn.linked {
  border-color: rgba(var(--accent-rgb), .55);
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), .18);
}

/* 映照反馈 toast（#87，非阻塞替代 alert） */
.dn-flash {
  position: fixed;
  left: 50%;
  bottom: 36px;
  transform: translateX(-50%);
  z-index: calc(var(--hf-z-panel) + 20);
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-pill);
  font-size: var(--hf-f-sm);
  color: #ede9fe;
  background: rgba(76, 29, 149, 0.92);
  border: 1px solid rgba(167, 139, 250, 0.5);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
}
.dn-flash-enter-active, .dn-flash-leave-active { transition: opacity var(--hf-motion-xl) var(--hf-ease-base), transform var(--hf-motion-xl) var(--hf-ease-base); }
.dn-flash-enter-from, .dn-flash-leave-to { opacity: 0; transform: translateX(-50%) translateY(8px); }

/* === Entrance Animation === */
@keyframes fade-slide-up {
  from { opacity: 0; transform: translateY(24px); }
  to   { opacity: 1; transform: translateY(0); }
}

/* === Responsive === */
@media (max-width: 860px) {
  .stats-row { gap: var(--hf-s-sm); }
  .stats-row { grid-template-columns: 1fr; }
}

@media (max-width: 639px) {
  .stats-row { flex-direction: column; }
}

@media (max-width: 480px) {
  .stats-row { grid-template-columns: repeat(2, 1fr); gap: var(--hf-s-xs); }
  .stat-item { padding: var(--hf-s-sm); }
  .dream-card { padding: var(--hf-s-sm); }
}
:deep(.room-layout){position:relative;z-index: var(--hf-z-raised)}

/* 手机首屏 IA：零值统计降为一行引导（桌面零变化） */
.overview-empty { display: none; }
@media (max-width: 639px) {
  .overview-cards--empty .overview-card,
  .stats-row--empty .stat-card,
  .stats-row--empty .stat-item { display: none; }
  .overview-empty {
    display: block;
    width: 100%;
    text-align: center;
    font-size: var(--hf-f-xs);
    color: var(--accent-text);
  }
}
</style>