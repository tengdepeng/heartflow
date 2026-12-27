<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance archive">
    <!-- 统一房间壳层：RoomLayout 提供标准化头部（装饰菱形 / 标题 / 副标题 / 眉标 / 概述） -->
    <!-- I 批：数据资产并入数据档案馆，顶部 hub-nav 切内嵌视图 -->
    <div class="ar-hub-nav" data-enter>
      <button v-for="v in embeddedViews" :key="v.id" type="button" class="ar-hub-btn" :class="{'is-on':activeEmbedded===v.id}" @click="setEmbedded(v.id)">
        <span class="ar-hub-icon">{{v.icon}}</span><span>{{v.label}}</span>
      </button>
    </div>

    <div v-if="activeEmbedded" class="ar-embedded-panel" data-test="embedded-panel">
      <div class="ar-embedded-bar">
        <button type="button" class="ar-embedded-back" data-test="embedded-back" @click="setEmbedded('')">← 返回数据档案馆</button>
        <span class="ar-embedded-title">{{ currentEmbedded?.label }}</span>
      </div>
      <component :is="currentEmbedded?.comp" :key="activeEmbedded" :embedded="true" />
    </div>

    <RoomLayout v-else
      title="数据档案馆"
      kicker="ARCHIVE"
      subtitle="这里存放着你在这个世界留下的所有痕迹"
      size="hero"
      data-enter
    >
      <template #actions>
        <button type="button" data-test="link-data-asset" @click="setEmbedded('data-asset')">→ 数据资产</button>
      </template>
      <template #meta>
        <p class="archive-positioning" data-test="positioning">数据档案馆 = 导入导出 / 备份恢复；数据资产 = 资产视图与导出协议。</p>
        <div class="header-overview">
          <div v-for="card in overviewCards" :key="card.label" class="overview-card">
            <span class="overview-count">{{ card.count }}</span>
            <span class="overview-label">{{ card.label }}</span>
          </div>
        </div>
      </template>

    <!-- 导出区 -->
    <section data-enter class="archive-section">
      <h2>📤 导出数据</h2>
      <p class="section-desc">将全部数据导出为 PDF 报告、JSON、Markdown 或 CSV 格式，方便备份或迁移。PDF 为本地生成的中文报告。</p>
      <div class="export-row">
        <select v-model="exportFormat" class="ar-select" aria-label="导出格式">
          <option value="pdf">PDF 报告</option>
          <option value="json">JSON</option>
          <option value="md">Markdown</option>
          <option value="csv">CSV</option>
          <option value="html">HTML 报告</option>
          <option value="txt">纯文本</option>
        </select>
        <button class="hf-btn export-btn" @click="handleExport">
          <span class="btn-icon">↓</span>
          导出数据
        </button>
      </div>
    </section>

    <!-- 导入区 -->
    <section data-enter class="archive-section">
      <h2>📥 导入数据</h2>
      <p class="section-desc">从之前导出的文件恢复数据，新记录会自动合并，不会覆盖已有内容。</p>
      <div class="import-row">
        <button class="hf-btn import-btn" @click="openImportFilePicker">
          <span class="btn-icon">↑</span>
          选择文件并导入
        </button>
        <span v-if="selectedFileName" class="file-name">{{ selectedFileName }}</span>
      </div>
      <input ref="importFileInput" class="ar-file-input" type="file" accept=".json,.md,.csv,.txt,.html" aria-label="选择要导入的归档文件" @change="handleImportFileChange">
      <p class="import-hint">支持 JSON、Markdown、CSV、TXT 格式导入。</p>
      <div v-if="importFeedback" class="import-feedback" :class="`is-${importFeedback.kind}`">
        <template v-if="importFeedback.kind === 'success'">
          <span>已导入新增数据：</span>
          <span v-for="entry in importEntries" :key="entry.key" class="import-count-item">{{ entry.label }} +{{ entry.count }}</span>
        </template>
        <span v-else>{{ importFeedback.message }}</span>
      </div>
    </section>

    <!-- 数据概览区 -->
    <section data-enter class="archive-section">
      <h2>📊 数据概览</h2>
      <p class="section-desc">当前存储中各数据域的数量统计。</p>
      <div class="stats-grid">
        <div v-for="card in dataCards" :key="card.key" class="stat-card">
          <span class="stat-count">{{ card.count }}</span>
          <span class="stat-label">{{ card.label }}</span>
        </div>
      </div>
    </section>

    <!-- 归档管理（统一入口） -->
    <section data-enter class="archive-section">
      <h2>🗄️ 归档管理</h2>
      <p class="section-desc">集中管理可归档的内容：留光阁的冥想与释怀记录、镜我对白会话。也可在各自房间内直接归档，这里作为统一入口。</p>
      <LightRecordsPanel />
      <DialogueSessionList />

      <!-- 自动归档台 · 阈值触发/还原（archive/auto-archive + useAutoArchive 引擎，INCR-275 补挂载孤儿组件） -->
      <AutoArchivePanel />
    </section>

    <!-- 笔记健康档案 · 健康度/写作/标签/生命周期/质量（note/note-analytics + study 引擎，INCR-303 补挂载孤儿组件 NoteHealthArchivePanel：零 props 自持读桥，宿主内 useNoteAnalytics/useStudy 无第二消费方） -->
    <section data-enter class="archive-section">
      <h2>📖 笔记健康档案</h2>
      <p class="section-desc">为每篇思绪把脉：健康度、写作、标签、生命周期与内容质量，逐一显影。</p>
      <NoteHealthArchivePanel />
    </section>
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, defineAsyncComponent } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getKV, setKV } from '../engine/storage/kv'
import { useDataPort } from '../composables/useDataPort'
import { useDataBackup } from '../composables/useDataBackup'
import { getImportCountEntries } from '../engine/data-port'
import { renderReportPdf } from '../engine/pdf-export'
import { getLocalDateKey } from '../utils/time'
import type { ImportCounts } from '../engine/data-port'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useStatsStore } from '../stores'
import LightRecordsPanel from '../components/LightRecordsPanel.vue'
import DialogueSessionList from '../components/DialogueSessionList.vue'
import AutoArchivePanel from '../components/AutoArchivePanel.vue'
import NoteHealthArchivePanel from '../components/NoteHealthArchivePanel.vue'
import RoomLayout from '../components/RoomLayout.vue'

const { entranceRef, entranceClass } = useViewEntrance()

// I 批：原 /data-asset 并入本房间为内嵌视图
const route = useRoute()
const router = useRouter()
const EMBEDDED_KEY = 'hf:archive:active-view'
const embeddedViews = [
  { id: 'data-asset', label: '数据资产', icon: '📦', comp: defineAsyncComponent(() => import('./DataAsset.vue')) },
] as const
const isValidEmbedded = (v: unknown): v is string => typeof v === 'string' && embeddedViews.some((x) => x.id === v)
const initEmbedded = (route.query?.view ?? getKV<string>(EMBEDDED_KEY, ''))
const activeEmbedded = ref<string>(isValidEmbedded(initEmbedded) ? initEmbedded : '')
const currentEmbedded = computed(() => embeddedViews.find((x) => x.id === activeEmbedded.value))
function setEmbedded(id: string) {
  activeEmbedded.value = id
  setKV(EMBEDDED_KEY, id)
  const query = { ...(route.query ?? {}) }
  if (id) query.view = id; else delete query.view
  void router.replace({ path: route.path, query })
}
watch(() => route.query?.view, (v) => {
  const next = isValidEmbedded(v) ? v : ''
  if (next !== activeEmbedded.value) activeEmbedded.value = next
})
const dataPort = useDataPort()
const { backupFormat, backupPdf, restoreFromBackup } = useDataBackup()
const statsStore = useStatsStore()

// 导出格式选择
const exportFormat = ref('json')

/** H10: 第09类时光序全量数据导出 — 桌面端弹系统保存对话框让用户选路径，web 回落 Blob.download */
async function handleExport() {
  // PDF：二进制路径，桌面端 dialog.save + writeFile，web 回落 Blob 下载
  if (exportFormat.value === 'pdf') {
    const payload = JSON.parse(dataPort.exportAllJSON())
    const render = () => renderReportPdf(payload)
    const saved = await backupPdf(render)
    if (saved) return
    dataPort.downloadBytes(render(), `heartflow-report-${getLocalDateKey()}.pdf`)
    return
  }
  // 桌面端：走 dialog.save + fs.writeTextFile，用户自选保存路径
  const saved = await backupFormat(exportFormat.value)
  if (saved) {
    // 成功落盘，守护室日志已由 data-port.ts 内部 useDataOutflow 记录
    return
  }
  // 回落（web 或用户取消）：用 Blob.download 下载到浏览器默认目录
  switch (exportFormat.value) {
    case 'json': dataPort.downloadJSON(); break
    case 'md':   dataPort.downloadData('md'); break
    case 'csv':  dataPort.downloadData('csv'); break
    case 'html': dataPort.downloadData('html'); break
    case 'txt':  dataPort.downloadData('txt'); break
    default:     dataPort.downloadJSON()
  }
}

// 数据概览 - 使用 stats store
const dataCards = statsStore.dataCards

// 头部概览卡片 - 使用 stats store
const overviewCards = statsStore.overviewCards

// 导入
const importFileInput = ref<HTMLInputElement | null>(null)
const selectedFileName = ref('')
const importFeedback = ref<{ kind: 'success'; counts: ImportCounts } | { kind: 'error'; message: string } | null>(null)

const importEntries = computed(() =>
  importFeedback.value?.kind === 'success' ? getImportCountEntries(importFeedback.value.counts) : []
)

/** H11: 桌面端 dialog.open() + fs.readTextFile() 选文件恢复；web 回落 <input type=file> */
async function openImportFilePicker() {
  // 桌面端：走系统文件选择对话框
  try {
    const result = await restoreFromBackup()
    if (result) {
      selectedFileName.value = result.fileName
      importFeedback.value = { kind: 'success', counts: result.counts }
      return
    }
  } catch (e: unknown) {
    importFeedback.value = { kind: 'error', message: e instanceof Error ? e.message : '导入失败，请确认文件格式正确。' }
    return
  }
  // 回落（web 或用户取消 dialog）：浏览器 file input
  importFileInput.value?.click()
}

async function handleImportFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  selectedFileName.value = file.name

  // 根据文件扩展名确定格式
  const ext = file.name.split('.').pop()?.toLowerCase() || 'json'
  const formatMap: Record<string, string> = {
    json: 'json', md: 'md', markdown: 'md', csv: 'csv', txt: 'txt', html: 'html',
  }
  const format = formatMap[ext] || 'json'

  let content: string
  try {
    content = await file.text()
  } catch {
    importFeedback.value = { kind: 'error', message: '无法读取此本地文件。请确认文件可访问后重试。' }
    return
  }

  try {
    importFeedback.value = { kind: 'success', counts: dataPort.importData(content, format) }
  } catch (error) {
    importFeedback.value = {
      kind: 'error',
      message: error instanceof Error
        ? error.message
        : '此文件暂时无法导入，原有数据未被更改。',
    }
  }
}
</script>

<style scoped>
.archive {
  max-width: var(--hf-content-width, 600px);
  margin: 0 auto;
  min-height: 100%;
  position: relative;
  background: transparent;
  color: var(--text-high);
}

/* Desktop content width customization: narrow screens keep original 600px, wide screens follow user setting */
@media (min-width: 1024px) {
  .archive { max-width: var(--hf-content-width-wide, 860px); }
}

/* 环境光晕 */
.archive::before {
  content: '';
  position: fixed;
  top: 0;
  left: var(--sidebar-w, 220px);
  width: 30vw;
  height: 100dvh;
  background: radial-gradient(ellipse at left center, rgba(var(--accent-rgb), 0.04) 0%, transparent 70%);
  pointer-events: none;
  z-index: var(--hf-z-base);
}

.archive::after {
  content: '';
  position: fixed;
  top: 0;
  right: 0;
  width: 30vw;
  height: 100dvh;
  background: radial-gradient(ellipse at right center, rgba(var(--accent-rgb), 0.04) 0%, transparent 70%);
  pointer-events: none;
  z-index: var(--hf-z-base);
}

/* 头部概述卡片（通过 RoomLayout #meta 插槽注入统一头部） */

.header-overview {
  display: flex;
  justify-content: center;
  gap: var(--hf-s-2xl);
}

.overview-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
}

.overview-count {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text);
  font-variant-numeric: tabular-nums;
}

.overview-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  letter-spacing: 0.5px;
}

/* 存档区段落 */
.archive-section {
  position: relative;
  z-index: var(--hf-z-raised);
  margin-bottom: var(--hf-s-2xl);
  padding: var(--hf-s-xl);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.archive-section h2 {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-medium);
  margin-bottom: var(--hf-s-xs);
  color: var(--text-high);
}

.section-desc {
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: var(--text-secondary);
  margin-bottom: var(--hf-s-md);
}

/* 按钮 */
.ar-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--hf-s-sm);
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-md);
  border: 1px solid var(--hf-overlay-white-7);
  background: var(--hf-overlay-white-2);
  color: var(--text-high);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.ar-btn:hover {
  background: var(--hf-overlay-white-6);
  border-color: rgba(var(--hf-white-rgb), 0.2);
}

.export-btn {
  border-color: rgba(var(--success-rgb), .25);
  color: var(--accent-cyan);
}

.export-btn:hover {
  background: rgba(var(--success-rgb), .08);
  border-color: rgba(var(--success-rgb), .4);
}

.import-btn {
  border-color: rgba(var(--accent-rgb), 0.25);
  color: var(--accent-text);
}

.import-btn:hover {
  background: rgba(var(--accent-rgb), 0.08);
  border-color: rgba(var(--accent-rgb), 0.85);
}

.btn-icon {
  font-size: var(--hf-icon-sm);
  font-weight: var(--hf-fw-semibold);
}

/* 导出格式选择行 */
.export-row {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
}

.ar-select {
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: var(--card-bg);
  color: var(--text-high);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  outline: none;
  transition: all var(--hf-motion-md);
  appearance: none;
  -webkit-appearance: none;
  -moz-appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%23d4a574' opacity='0.5' d='M6 8L1 3h10z'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 10px center;
  padding-right: var(--hf-s-3xl);
  min-width: 130px;
}

.ar-select:hover {
  border-color: rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--bg-card-rgb), 0.5);
}

.ar-select:focus {
  border-color: rgba(var(--accent-rgb), 0.25);
}

.ar-select option {
  background: var(--bg-panel);
  color: var(--text-high);
}

.ar-file-input {
  display: none;
}

.import-hint {
  font-size: var(--hf-f-xs);
  color: var(--w2-import-hint-fg, rgba(var(--hf-ink-warm-232-224-216-rgb), 0.9));
  margin-top: var(--hf-s-sm);
  opacity: 1;
}
[data-bg="light"] .import-hint { --w2-import-hint-fg: rgba(31, 27, 22, 0.85); }

.file-name {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  margin-left: var(--hf-s-sm);
}

.import-feedback {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
  padding: var(--hf-s-sm) var(--hf-s-md);
  margin-top: var(--hf-s-md);
  border-radius: var(--hf-r-sm);
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  background: var(--bg-surface);
  border: 1px solid var(--hf-overlay-white-6);
}

.import-feedback.is-success {
  border-color: rgba(90, 184, 160, 0.2);
  background: rgba(90, 184, 160, 0.06);
}

.import-feedback.is-error {
  color: var(--text-secondary);
  border-color: rgba(var(--hf-ink-warm-240-192-64-rgb), 0.2);
}

.import-count-item {
  display: inline-block;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-xs);
  background: rgba(90, 184, 160, 0.1);
  color: var(--accent-cyan);
  font-size: var(--hf-f-xs);
}

/* 统计卡片 */
.stats-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-sm);
}

.stat-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xs);
  padding: var(--hf-s-lg) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  transition: all var(--hf-motion-md);
}

.stat-card:hover {
  background: var(--bg-card-hover);
  border-color: rgba(var(--accent-rgb), 0.2);
}

.stat-count {
  font-size: var(--hf-f-xl);
  font-weight: var(--hf-fw-semibold);
  color: var(--accent-text);
  font-variant-numeric: tabular-nums;
}

.stat-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary);
  text-align: center;
}

/* === Entrance Animation === */
@keyframes fade-slide-up {
  from { opacity: 0; transform: translateY(24px); }
  to   { opacity: 1; transform: translateY(0); }
}

/* === Responsive === */
@media (max-width: 860px) {
  .archive { padding: var(--hf-s-3xl) var(--hf-s-xl) var(--hf-s-6xl); }
  .header-overview { gap: var(--hf-s-sm); }
  .overview-card { padding: var(--hf-s-md) var(--hf-s-sm); }
  .stats-grid { grid-template-columns: 1fr; }
}

@media (max-width: 639px) {
  .archive { padding: var(--hf-s-2xl) var(--hf-s-md) var(--hf-s-5xl); }
  .header-overview { flex-direction: column; }
  .archive-section h2 { font-size: var(--hf-f-xs); }
}

@media (max-width: 480px) {
  .stats-grid { grid-template-columns: repeat(2, 1fr); gap: var(--hf-s-xs); }
  .stat-card { padding: var(--hf-s-sm); }
  .stat-count { font-size: var(--hf-f-md); }
  .stat-label { font-size: var(--hf-f-xs); }
}


/* I 批：内嵌视图 hub-nav + embedded-panel */
.ar-hub-nav { display: flex; justify-content: center; gap: var(--hf-s-sm); margin-top: var(--hf-s-md); flex-wrap: wrap; }
.ar-hub-btn { display: flex; align-items: center; gap: var(--hf-s-xs); padding: var(--hf-s-xs) var(--hf-s-lg); border-radius: var(--hf-r-sm); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); border: 1px solid rgba(var(--accent-rgb), 0.1); color: rgba(var(--accent-text-rgb), 0.85); font-size: var(--hf-f-xs); font-family: inherit; cursor: pointer; transition: all var(--hf-motion-md); }
.ar-hub-btn:hover { border-color: rgba(var(--accent-rgb), 0.25); color: var(--accent-text); }
.ar-hub-btn.is-on { color: var(--accent-text); border-color: rgba(var(--accent-rgb), 0.5); background: rgba(var(--accent-rgb), 0.12); }
.ar-hub-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.ar-hub-icon { font-size: var(--hf-icon-sm); }
.ar-embedded-panel { padding: var(--hf-s-lg) var(--hf-s-xl); margin: var(--hf-s-md) 0; border-radius: var(--hf-r-md); border: 1px solid rgba(var(--accent-rgb), 0.12); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); min-height: 320px; }
.ar-embedded-bar { display: flex; align-items: center; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.ar-embedded-back { padding: var(--hf-s-xxs) var(--hf-s-md); border: 1px solid rgba(var(--accent-rgb), 0.16); border-radius: var(--hf-r-sm); background: var(--bg-card, rgba(var(--bg-card-rgb), 0.6)); color: var(--accent-text); font: inherit; font-size: var(--hf-f-xs); cursor: pointer; }
.ar-embedded-back:hover { border-color: rgba(var(--accent-rgb), 0.4); }
.ar-embedded-back:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>