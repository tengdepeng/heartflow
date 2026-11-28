<template>
  <div :class="entranceClass" ref="entranceRef" class="view-entrance study-room">
    <RoomLayout title="思绪书房" kicker="把思绪写成书，排在书架上" data-enter>
      <template #meta>
        <div class="overview-cards">
          <div class="overview-card">
            <span class="overview-num">{{ totalNotes }}</span>
            <span class="overview-label">总笔记</span>
          </div>
          <div class="overview-card">
            <span class="overview-num">{{ totalTags }}</span>
            <span class="overview-label">标签数</span>
          </div>
          <div class="overview-card">
            <span class="overview-num">{{ latestNoteTitle }}</span>
            <span class="overview-label">最新笔记</span>
          </div>
        </div>
      </template>

    <!-- 顶栏 -->
    <header class="study-header">
      <div class="header-actions">
        <!-- 标签筛选 -->
        <div class="tag-filter" v-if="(nestedTags ? tagTree.length : study.allTags.value.length) > 0">
          <button
            :class="['filter-chip', 'hf-press', { active: activeTag === '' }]"
            @click="activeTag = ''"
          >全部</button>
          <!-- 扁平（默认）：直接列全部标签 -->
          <template v-if="!nestedTags">
            <button
              v-for="t in study.allTags.value"
              :key="t"
              :class="['filter-chip', 'hf-press', { active: activeTag === t }]"
              @click="activeTag = t"
            >{{ t }}</button>
          </template>
          <!-- 嵌套：层级树，点击展开 + 子树聚合筛选 -->
          <template v-else>
            <button
              v-for="item in visibleTagNodes"
              :key="item.node.path"
              :class="['filter-chip', 'hf-press', { active: activeTag === item.node.path }]"
              :style="{ paddingLeft: (item.depth * 12 + 10) + 'px' }"
              :title="item.hasChildren ? '展开/折叠 · 子树聚合筛选' : '子树聚合筛选'"
              @click="selectTagNode(item.node)"
            >{{ item.hasChildren ? (isTagExpanded(item.node.path) ? '▾ ' : '▸ ') : '' }}{{ item.node.name }}</button>
          </template>
        </div>
        <button class="st-btn-new" @click="openCreate">+ 新笔记</button>
        <button class="st-btn-random" @click="randomRecall">🎲 随机回顾</button>
        <button
          :class="['filter-chip', 'archive-toggle', { active: showArchived }]"
          @click="showArchived = !showArchived"
        >📦 已归档 {{ archivedCount }}</button>
        <!-- G9 文稿库状态机筛选（仅状态机开启时显示；'' = 全部） -->
        <div class="status-filter" v-if="statusMachine">
          <button
            :class="['filter-chip', 'hf-press', { active: activeStatus === '' }]"
            @click="activeStatus = ''"
          >全部</button>
          <button
            v-for="s in STATUS_ORDER"
            :key="s"
            :class="['filter-chip', 'hf-press', { active: activeStatus === s }]"
            @click="activeStatus = s"
          >{{ STATUS_LABELS[s] }}</button>
        </div>
      </div>
    </header>

    <!-- 全库检索（INCR-02：找东西） -->
    <NoteSearchPanel :notes="study.notes.value" @open="openNoteById" />

    <!-- 笔记分析仪表盘（INCR-172：补挂载孤儿面板，引擎 note-analytics.ts 完备） -->
    <NoteAnalyticsPanel v-if="study.notes.value.length" :notes="study.notes.value" />

    <!-- 知识图谱（note/knowledge-bridge 引擎：标签星座/枢纽/知识发现，INCR-230 薄委托化） -->
    <KnowledgeGraphPanel v-if="study.notes.value.length" :notes="study.notes.value" />

    <!-- 版本历史（note/version-history 引擎：自动保存/对比/恢复/清理，INCR-263 补挂载孤儿组件，薄委托化：宿主注入笔记、restore 回写） -->
    <VersionHistoryPanel :notes="study.notes.value" @restore="onRestoreVersion" />

    <!-- 笔记导出（note/markdown-export 引擎：单篇/批量 Markdown/HTML/PDF/复制/预览/下载，INCR-268 补挂载孤儿组件，薄委托化：宿主注入笔记） -->
    <MarkdownExportPanel :notes="study.notes.value" />

    <!-- H18: 域选择批量导入 — 从备份文件导入指定数据域（借鉴 H11 restoreFromBackup + data-port domains 参数） -->
    <section class="panel h18-import-panel">
      <header class="panel-head">
        <span class="panel-title">📥 从备份导入</span>
        <button class="btn-ghost" @click="importOpen = !importOpen">{{ importOpen ? '收起' : '展开' }}</button>
      </header>
      <div v-if="importOpen" class="panel-body">
        <p class="hint">选择要导入的数据域（默认全选，取消勾选跳过该域）：</p>
        <div class="domain-toggles">
          <button class="btn-mini hf-touch-target" @click="toggleAllDomains(true)">全选</button>
          <button class="btn-mini hf-touch-target" @click="toggleAllDomains(false)">全不选</button>
        </div>
        <div class="domain-checkbox-grid">
          <label v-for="(_v, k) in importDomains" :key="k" class="domain-item">
            <input type="checkbox" v-model="importDomains[k]" />
            <span>{{ k }}</span>
          </label>
        </div>
        <button class="btn-primary" @click="runImport">选择备份文件导入</button>
        <p v-if="importResult" class="import-result">{{ importResult }}</p>
      </div>
    </section>

    <!-- 笔记模板（note/note-templates 引擎：模板库/从模板创建/自定义模板，INCR-274 补挂载孤儿组件，薄委托化：宿主注入笔记、create-note 回写作废） -->
    <NoteTemplatePanel :notes="study.notes.value" @create-note="handleCreateNoteFromTemplate" />

    <!-- 书房气象档案（study/study-analytics 引擎：藏书概览/落字节奏/温故建议/书房健康/洞察，INCR-198） -->
    <StudyWeatherPanel />

    <!-- 就地写作助手（study/ai-assist 引擎：本地续写/扩写/总结/改语气，INCR-366 补挂载孤儿引擎） -->
    <StudyAiAssistPanel />

    <!-- 录音笔记（audio-note：本地 MediaRecorder → IndexedDB，打点 + 回放；宪法第1条零出网。
         录音器抽自 PhotoDiaryPanel 内联实现，使其可复用并支持打点） -->
    <AudioNotePanel />

    <!-- PDF 批注（pdf-annotate：本地 pdfjs-dist 渲染页面 + 矩形高亮/便签，字节→IndexedDB、批注→KV，零出网） -->
    <PdfAnnotatePanel />

    <!-- 学科中枢（study/subjects 引擎：OCTA 对标候选 A+B——本地资料导入 + 学科文件夹分组，纯本地不联网） -->
    <StudySubjectsPanel />

    <!-- 学习材料流水线闭环（study/material-pipeline 引擎：理解抽取 + 生成练习，写进 SM-2 牌组；OCTA 真缺口主干） -->
    <MaterialPipelinePanel />

    <!-- 费曼技巧（study/feynman 引擎：讲一遍 → 卡点即盲区 → 回补后再讲简单；不评判对错） -->
    <FeynmanPanel />

    <!-- 标签云（可隐藏） -->
    <section class="tag-cloud-section" v-if="tagCloudVisible">
      <div class="tag-cloud-head">
        <span class="tag-cloud-title">标签云</span>
        <button class="tag-cloud-hide hf-touch-target" @click="tagCloudVisible = false">隐藏</button>
      </div>
      <div class="tag-cloud" v-if="(nestedTags ? cloudNestedItems.length : cloudItems.length) > 0">
        <!-- 扁平（默认） -->
        <template v-if="!nestedTags">
          <button
            v-for="item in cloudItems"
            :key="item.tag"
            :class="['cloud-tag', { active: activeTag === item.tag }]"
            :style="{ fontSize: item.size + 'px' }"
            :title="`${item.tag} · ${item.count}`"
            @click="toggleCloudTag(item.tag)"
          >{{ item.tag }}</button>
        </template>
        <!-- 嵌套：层级云，点击展开 + 子树聚合筛选 -->
        <template v-else>
          <button
            v-for="item in cloudNestedItems"
            :key="item.path"
            :class="['cloud-tag', { active: activeTag === item.path }]"
            :style="{ fontSize: item.size + 'px', paddingLeft: (item.depth * 10 + 4) + 'px' }"
            :title="`${item.path} · ${item.count}`"
            @click="selectCloudNode(item)"
          >{{ tagHasChildren(item.path) ? (isTagExpanded(item.path) ? '▾ ' : '▸ ') : '' }}{{ item.name }}</button>
        </template>
      </div>
      <p v-else class="tag-cloud-empty">还没有标签，写笔记时加 #标签 试试</p>
    </section>
    <button v-else class="tag-cloud-show" @click="tagCloudVisible = true">显示标签云</button>

    <!-- 快速记录（flomo 式无压力速记：无标题 / 输入即存 / #标签 涌现） -->
    <QuickCapture v-if="fragmentGate.active.value" @capture="onQuickCapture" />

    <!-- 每日随机回顾：flomo 式 3 条历史笔记偶遇 -->
    <section v-if="dailySerendipity.length > 0" class="serendipity-section">
      <div class="serendipity-head">
        <span class="serendipity-title">今日偶遇</span>
        <span class="serendipity-hint">每天随机遇到 3 条过去的思绪</span>
        <button class="serendipity-refresh hf-touch-target" @click="refreshSerendipity" title="换一批">↻</button>
      </div>
      <div class="serendipity-cards">
        <article
          v-for="note in dailySerendipity"
          :key="note.id"
          class="serendipity-card hf-press"
          :style="{ '--spine-color': getSpineColor(note.tags) }"
          @click="openEdit(note)"
        >
          <div class="serendipity-spine" />
          <div class="serendipity-body">
            <h4 class="serendipity-note-title">{{ note.title || '未命名' }}</h4>
            <p class="serendipity-note-excerpt" v-if="note.content">
              {{ note.content.slice(0, 100) }}{{ note.content.length > 100 ? '…' : '' }}
            </p>
            <div class="serendipity-meta">
              <span class="serendipity-date">{{ formatNoteDate(note.updatedAt) }}</span>
              <span v-if="note.tags.length > 0" class="serendipity-tags">
                <span v-for="t in note.tags.slice(0, 3)" :key="t" class="serendipity-tag">{{ t }}</span>
              </span>
            </div>
          </div>
        </article>
      </div>
    </section>

    <!-- 书架 -->
    <div class="bookshelf">
      <EmptyState
        v-if="filteredNotes.length === 0 && study.notes.value.length === 0"
        icon="📚"
        title="将你的思绪安放在这里"
        hint="书架还空着，写下第一篇笔记吧"
        :glow="false"
        cta-label=""
      />
      <EmptyState
        v-else-if="filteredNotes.length === 0"
        title="没有匹配「{{ activeTag }}」的笔记"
        :glow="false"
        cta-label=""
      />

      <!-- 书本网格 -->
      <div v-else class="book-grid">
        <div
          v-for="note in filteredNotes"
          :key="note.id"
          class="book-card hf-press hf-lift"
          role="button"
          tabindex="0"
          :aria-label="'编辑笔记 ' + note.title"
          :style="{ '--spine-color': getSpineColor(note.tags) }"
          @click="openEdit(note)"
          @keydown.enter="openEdit(note)"
        >
          <!-- 书脊 -->
          <div class="book-spine" />
          <!-- 封面信息 -->
          <div class="book-cover">
            <h3 class="book-title">
              {{ note.title || '未命名' }}
              <span v-if="note.isAtomic" class="book-atomic" title="原子笔记：每篇只装一个想法">⚛</span>
            </h3>
            <p class="book-excerpt" v-if="note.content">
              {{ note.content.slice(0, 80) }}{{ note.content.length > 80 ? '…' : '' }}
            </p>
            <div class="book-meta">
              <span class="book-date">{{ formatNoteDate(note.updatedAt) }}</span>
              <span v-if="note.tags.length > 0" class="book-tags">
                <span
                  v-for="t in note.tags.slice(0, 2)"
                  :key="t"
                  class="book-tag"
                >{{ t }}</span>
              </span>
            </div>
            <!-- G9 状态徽标 + 切换（仅状态机开启时显示） -->
            <div v-if="statusMachine" class="book-status">
              <span class="status-badge">{{ STATUS_LABELS[statusMap[note.id] ?? 'draft'] }}</span>
              <select
                class="status-select"
                :value="statusMap[note.id] ?? 'draft'"
                @change="onStatusChange($event, note)"
                title="设置写作状态"
              >
                <option v-for="s in STATUS_ORDER" :key="s" :value="s">{{ STATUS_LABELS[s] }}</option>
              </select>
            </div>
          </div>
          <!-- 删除 -->
          <button class="book-delete" @click.stop="confirmDelete(note)" title="删除">×</button>
          <!-- 归档 -->
          <button
            class="book-archive"
            @click.stop="toggleArchive(note)"
            :title="note.archived ? '取消归档' : '归档'"
          >{{ note.archived ? '📤' : '📥' }}</button>
        </div>
      </div>
    </div>

    <!-- 笔记编辑器 -->
    <NoteEditor
      :visible="editorVisible"
      :editing="isEditing"
      :note="editingNote"
      :block-id="pendingBlockId"
      @save="handleSave"
      @close="onEditorClose"
      @open="openNoteById"
      @open-block="openBlock"
    />

    <!-- 删除确认 -->
    <Teleport to="body">
      <Transition name="modal">
        <div v-if="deleteTarget" class="confirm-overlay" @click.self="deleteTarget = null">
          <div class="confirm-card" role="dialog" aria-modal="true" aria-label="删除确认">
            <p>删除「{{ deleteTarget.title }}」？</p>
            <div class="confirm-actions">
              <button class="st-btn-cancel" @click="deleteTarget = null">取消</button>
              <button class="st-btn-danger" @click="doDelete">删除</button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- 随机回顾面板 -->
    <Teleport to="body">
      <Transition name="modal">
        <div v-if="recallNote" class="recall-overlay" @click.self="recallNote = null">
          <div class="recall-card" role="dialog" aria-modal="true" aria-label="随机回顾">
            <button class="recall-close" @click="recallNote = null" aria-label="关闭">×</button>
            <div class="recall-spine" :style="{ '--spine-color': getSpineColor(recallNote.tags) }" />
            <h3 class="recall-title">{{ recallNote.title || '未命名' }}</h3>
            <p class="recall-content" v-if="recallNote.content">{{ recallNote.content }}</p>
            <p v-else class="recall-content recall-content--empty">（这条没有正文）</p>
            <div class="recall-meta">
              <span class="recall-date">{{ formatNoteDate(recallNote.updatedAt) }}</span>
              <span v-if="recallNote.tags.length > 0" class="recall-tags">
                <span v-for="t in recallNote.tags" :key="t" class="recall-tag">{{ t }}</span>
              </span>
            </div>
            <!-- 双向链接（study/note-links 引擎·宿主薄委托数据，INCR-229） -->
            <div class="recall-links">
              <h4 class="recall-links-title">双向链接</h4>
              <BacklinksPanel
                v-if="recallNote"
                :note-id="recallNote.id"
                :notes="study.notes.value"
                :outgoing="recallOutgoing"
                :backlinks="recallBacklinks"
                @open="openNoteById"
              />
              <p v-if="recallBacklinks.length === 0 && recallOutgoing.length === 0" class="recall-links-empty">这篇笔记还没有双向链接。</p>
            </div>
            <div class="recall-actions">
              <button class="recall-btn" @click="randomRecall">🎲 再抽一条</button>
              <button class="recall-btn recall-btn--open" @click="openRecallTarget">打开编辑</button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- 跨房间共鸣态势（仅其他房间，过滤本房回声） -->
    <section data-enter class="cross-room-climate">
      <h2 class="climate-title">跨房间共鸣态势</h2>
      <p v-if="externalFeed.length === 0" class="climate-empty">各房间尚在静默，去其他房间留一道光痕吧。</p>
      <ul v-else class="climate-list">
        <li v-for="s in externalFeed" :key="s.room" class="climate-item">
          <span class="climate-room">{{ roomLabel(s.room) }}</span>
          <span class="climate-signal">{{ s.label }}</span>
        </li>
      </ul>
    </section>

    <!-- 思维导图（note mind-map 模块） -->
    <div class="mindmap-mount">
      <MindMapPanel />
    </div>

    <!-- 信笺（study letters 模块） -->
    <LettersPanel />

    <!-- 通话磁带（study tapes 模块） -->
    <TapesPanel />
    </RoomLayout>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, nextTick, watch } from 'vue'
import { useStudy, tagFrequencies, pickRandom, computeStudyStreak } from '../modules/study'
// 文件拖入自动导入：hf://files-dropped → create() 入库（借鉴 OneNote SharingActivity）
import { useDropImport } from '../modules/study/useDropImport'
// R2: 桌面角标连续学习天数（对标多邻国 READ_APP_BADGE）
import { refreshStreakBadge } from '../composables/useTrayBadge'
import { getLocalDateKey } from '../utils/time'
import { useNoteLinks } from '../modules/study/note-links'
import { getSpineColor, formatNoteDate } from '../modules/study/types'
import { storage } from '../engine/storage'
import { restoreFromBackup } from '../composables/useDataBackup'
import type { ImportDomains } from '../engine/data-port'
import NoteEditor from '../components/NoteEditor.vue'
import QuickCapture from '../components/QuickCapture.vue'
import MindMapPanel from '../components/MindMapPanel.vue'
import NoteSearchPanel from '../components/NoteSearchPanel.vue'
import NoteAnalyticsPanel from '../components/NoteAnalyticsPanel.vue'
import StudyWeatherPanel from '../components/StudyWeatherPanel.vue'
import KnowledgeGraphPanel from '../components/KnowledgeGraphPanel.vue'
import LettersPanel from '../components/LettersPanel.vue'
import TapesPanel from '../components/TapesPanel.vue'
import BacklinksPanel from '../components/BacklinksPanel.vue'
import VersionHistoryPanel from '../components/VersionHistoryPanel.vue'
import MarkdownExportPanel from '../components/MarkdownExportPanel.vue'
import NoteTemplatePanel from '../components/NoteTemplatePanel.vue'
import StudyAiAssistPanel from '../components/StudyAiAssistPanel.vue'
import AudioNotePanel from '../components/AudioNotePanel.vue'
import PdfAnnotatePanel from '../components/PdfAnnotatePanel.vue'
import StudySubjectsPanel from '../components/StudySubjectsPanel.vue'
import MaterialPipelinePanel from '../components/MaterialPipelinePanel.vue'
import FeynmanPanel from '../components/FeynmanPanel.vue'
import type { Note } from '../types'
import { useViewEntrance } from '../composables/useViewEntrance'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import RoomLayout from '../components/RoomLayout.vue'
import EmptyState from '../components/EmptyState.vue'
import { useRoomResonance, ROOM_LABELS } from '../modules/room-resonance'
import { useEffect } from '../modules/constitution/use-effect'

// 宪法 note:fragment：片段速记入口受门控，默认 enabled ⇒ 零行为变化；关闭后隐藏入口，API 直调不变。
const fragmentGate = useEffect('note:fragment')

const { entranceRef, entranceClass } = useViewEntrance()
const study = useStudy()
// 全局文件拖入自动导入监听：进入思绪书房时激活，离开时自动解绑
useDropImport()

// ---- 跨房间共鸣联动：思绪书房发射「笔记」信号，并呈现其他房间的回声 ----
const { crossRoomFeed, emitRoomSignal } = useRoomResonance()
const externalFeed = computed(() => crossRoomFeed.value.filter(s => s.room !== 'study'))

function roomLabel(r: keyof typeof ROOM_LABELS): string {
  return ROOM_LABELS[r]
}

function studySignalLabel(): string {
  const n = study.notes.value.length
  if (n === 0) return '书架还空着'
  const latest = [...study.notes.value].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  )[0]
  return `${n} 篇思绪在架上 · 最近《${latest.title || '未命名'}》`
}

function emitStudySignal() {
  emitRoomSignal({
    room: 'study',
    kind: 'note',
    label: studySignalLabel(),
    detail: '本地书房·思绪沉淀',
    ts: Date.now(),
  })
}

onMounted(() => {
  study.load()
  emitStudySignal()
  // R2: 进入思绪书房时刷新桌面角标（连续学习天数）
  void refreshStreakBadge(computeStudyStreak(study.notes.value))
})
// 笔记增减时刷新书房信号，让其他房间实时感知（守本地私有·不外发）
watch(() => study.notes.value.length, emitStudySignal)
// R2: 笔记增删改 → 实时刷新托盘角标
watch(
  () => study.notes.value,
  (notes) => { void refreshStreakBadge(computeStudyStreak(notes)) },
  { deep: true },
)

// 筛选
const activeTag = ref('')
const showArchived = ref(false)
// G9 状态机筛选：当前选中的状态（'' = 全部）
const activeStatus = ref<string>('')

// G6 嵌套标签（默认关，本地持久化 hf:tag:nested）：
// 标签支持 a/b/c 层级写法，存储保持字符串兼容（旧扁平标签 a 仍可用）。
// 默认扁平兼容（不强制层级）；开关开启后标签筛选与标签云按层级展开/聚合。
const NESTED_TAGS_KEY = 'hf:tag:nested'
const nestedTags = ref<boolean>(storage.getKV(NESTED_TAGS_KEY, false))
watch(nestedTags, v => storage.setKV(NESTED_TAGS_KEY, v))

// G9 文稿库状态机（默认关，本地持久化 hf:note:status-machine）：
// 给笔记一个独立的写作状态（草稿/写作中/修订/定稿），与归档概念解耦；
// 状态存于单独的 KV 映射，不改动 Note 模型与 useNote().update() 签名。
const STATUS_MACHINE_KEY = 'hf:note:status-machine'
const STATUS_MAP_KEY = 'hf:note:status-map'
type NoteStatus = 'draft' | 'writing' | 'review' | 'final'
const STATUS_ORDER: NoteStatus[] = ['draft', 'writing', 'review', 'final']
const STATUS_LABELS: Record<NoteStatus, string> = {
  draft: '草稿',
  writing: '写作中',
  review: '修订',
  final: '定稿',
}
const statusMachine = ref<boolean>(storage.getKV(STATUS_MACHINE_KEY, false))
watch(statusMachine, v => storage.setKV(STATUS_MACHINE_KEY, v))
const statusMap = ref<Record<string, NoteStatus>>(storage.getKV(STATUS_MAP_KEY, {}))
watch(statusMap, v => storage.setKV(STATUS_MAP_KEY, v), { deep: true })

/** 设置某笔记的写作状态（写回 statusMap，deep watch 自动持久化） */
function onStatusChange(e: Event, note: Note): void {
  const val = (e.target as HTMLSelectElement).value as NoteStatus
  statusMap.value = { ...statusMap.value, [note.id]: val }
}

/** 标签树节点（就地结构） */
interface TagNode {
  /** 完整路径，如 'a/b/c' */
  path: string
  /** 末级名，如 'c' */
  name: string
  /** 子树覆盖的去重笔记数 */
  count: number
  children: TagNode[]
}

/** 由一组笔记构建标签层级树（/ 分隔层级）。
 *  每个前缀路径都成为节点；count = 子树下覆盖的去重笔记数。 */
function buildTagTree(notes: Note[]): TagNode[] {
  const idSets = new Map<string, Set<string>>()
  for (const n of notes) {
    for (const tag of n.tags) {
      if (!tag) continue
      const parts = tag.split('/')
      let acc = ''
      for (let i = 0; i < parts.length; i++) {
        acc = i === 0 ? parts[0] : acc + '/' + parts[i]
        if (!idSets.has(acc)) idSets.set(acc, new Set())
        idSets.get(acc)!.add(n.id)
      }
    }
  }
  const nodes = new Map<string, TagNode>()
  const get = (path: string): TagNode => {
    let node = nodes.get(path)
    if (!node) {
      const idx = path.lastIndexOf('/')
      node = {
        path,
        name: idx === -1 ? path : path.slice(idx + 1),
        count: idSets.get(path)?.size ?? 0,
        children: [],
      }
      nodes.set(path, node)
    }
    return node
  }
  const roots: TagNode[] = []
  for (const path of idSets.keys()) {
    const node = get(path)
    const idx = path.lastIndexOf('/')
    if (idx === -1) roots.push(node)
    else get(path.slice(0, idx)).children.push(node)
  }
  const sortRec = (arr: TagNode[]) => {
    arr.sort((a, b) => (b.count - a.count) || a.path.localeCompare(b.path))
    arr.forEach(c => sortRec(c.children))
  }
  sortRec(roots)
  return roots
}

/** 扁平化标签树 */
function flattenTagTree(nodes: TagNode[]): TagNode[] {
  return nodes.flatMap(n => [n, ...flattenTagTree(n.children)])
}

/** 判断某路径是否存在子级（用于展开指示） */
function tagHasChildren(path: string): boolean {
  return flattenTagTree(tagTree.value).some(n => n.path.startsWith(path + '/'))
}

/** 笔记是否命中某标签子树（点 a 聚合命中 a、a/b、a/c） */
function tagInSubtree(note: Note, path: string): boolean {
  return note.tags.some(t => t === path || t.startsWith(path + '/'))
}

// 标签树的数据源（受"已归档"开关影响，但不按标签过滤）
const tagScopeNotes = computed(() =>
  study.notes.value.filter(n => !!n.archived === showArchived.value),
)
const tagTree = computed(() => buildTagTree(tagScopeNotes.value))

// 折叠态仅会话内记忆（不持久化）；键为路径
const tagExpanded = ref<Record<string, boolean>>({})
function isTagExpanded(path: string): boolean { return !!tagExpanded.value[path] }

/** 扁平化可见标签节点（遵循折叠态） */
function visibleTagNodesOf(roots: TagNode[]): Array<{ node: TagNode; depth: number; hasChildren: boolean }> {
  const out: Array<{ node: TagNode; depth: number; hasChildren: boolean }> = []
  const walk = (nodes: TagNode[], depth: number) => {
    for (const n of nodes) {
      const hasChildren = n.children.length > 0
      out.push({ node: n, depth, hasChildren })
      if (isTagExpanded(n.path) && hasChildren) walk(n.children, depth + 1)
    }
  }
  walk(roots, 0)
  return out
}

const visibleTagNodes = computed(() => visibleTagNodesOf(tagTree.value))

/** 点 a 展开 a/b、a/c，同时按子树聚合筛选 */
function selectTagNode(node: TagNode): void {
  if (node.children.length) {
    tagExpanded.value = { ...tagExpanded.value, [node.path]: !isTagExpanded(node.path) }
  }
  activeTag.value = activeTag.value === node.path ? '' : node.path
}

const filteredNotes = computed(() => {
  let base = study.notes.value.filter(n => !!n.archived === showArchived.value)
  // G9 状态机筛选（仅开启且选中具体状态时生效；'' = 全部）
  if (statusMachine.value && activeStatus.value) {
    base = base.filter(n => (statusMap.value[n.id] ?? 'draft') === activeStatus.value)
  }
  if (!activeTag.value) return base
  if (nestedTags.value) return base.filter(n => tagInSubtree(n, activeTag.value))
  return base.filter(n => n.tags.includes(activeTag.value))
})
const archivedCount = computed(() => study.notes.value.filter(n => n.archived && !n.deletedAt).length)

// H18: 域选择批量导入 — 从备份文件导入指定数据域（默认全选）
const importDomains = ref<Record<string, boolean>>({
  sessions: true, crystals: true, notes: true, emotions: true,
  anchors: true, goals: true, relations: true, ledger: true,
  carriers: true, constitution: true,
})
const importOpen = ref(false)
const importResult = ref<string>('')
const toggleAllDomains = (v: boolean) => { Object.keys(importDomains.value).forEach(k => importDomains.value[k] = v) }
const runImport = async () => {
  const domains: ImportDomains = {}
  for (const [k, v] of Object.entries(importDomains.value)) {
    if (!v) domains[k as keyof ImportDomains] = false
  }
  try {
    const result = await restoreFromBackup(Object.keys(domains).length > 0 ? domains : undefined)
    if (result) {
      const e = result.counts
      const parts = Object.entries(e).filter(([, v]) => v > 0).map(([k, v]) => `${k}=${v}`)
      importResult.value = `✅ 导入成功：${result.fileName} (${parts.join(', ') || '0条'})`
    } else {
      importResult.value = '用户取消'
    }
  } catch (err: any) {
    importResult.value = `❌ 导入失败：${err.message || err}`
  }
  importOpen.value = false
}

// ---- 标签云数据源：当前书架可见笔记（受"已归档"开关影响，但不按标签过滤） ----
const cloudNotes = computed(() =>
  study.notes.value.filter(n => !!n.archived === showArchived.value)
)

// ---- 标签云：词频 → 字号（min/max 钳制），按频率降序 ----
const CLOUD_MIN_PX = 13
const CLOUD_MAX_PX = 30
const cloudItems = computed(() => {
  const freq = tagFrequencies(cloudNotes.value)
  const entries = Object.entries(freq)
  if (entries.length === 0) return []
  const counts = entries.map(e => e[1])
  const min = Math.min(...counts)
  const max = Math.max(...counts)
  return entries
    .map(([tag, count]) => {
      const ratio = max === min ? 0.6 : (count - min) / (max - min)
      const size = Math.round(CLOUD_MIN_PX + ratio * (CLOUD_MAX_PX - CLOUD_MIN_PX))
      return { tag, count, size }
    })
    .sort((a, b) => b.count - a.count)
})

// G6 嵌套标签云：复用 tagTree + 可见扁平化，按子树聚合计数 + 缩进
const cloudNestedItems = computed(() => {
  const items = visibleTagNodes.value
  if (items.length === 0) return []
  const counts = items.map(i => i.node.count)
  const min = Math.min(...counts)
  const max = Math.max(...counts)
  return items
    .map(({ node, depth }) => {
      const ratio = max === min ? 0.6 : (node.count - min) / (max - min)
      const size = Math.round(CLOUD_MIN_PX + ratio * (CLOUD_MAX_PX - CLOUD_MIN_PX))
      return { path: node.path, name: node.name, count: node.count, size, depth }
    })
    .sort((a, b) => b.count - a.count)
})

/** 标签云（嵌套态）点击：展开 + 子树聚合筛选 */
function selectCloudNode(item: { path: string; name: string; count: number; depth: number }): void {
  if (tagHasChildren(item.path)) {
    tagExpanded.value = { ...tagExpanded.value, [item.path]: !isTagExpanded(item.path) }
  }
  activeTag.value = activeTag.value === item.path ? '' : item.path
}

// ---- 标签云可见性（storage key: hf:tagcloud_visible，默认 true） ----
const TAG_CLOUD_KEY = 'hf:tagcloud_visible'
const tagCloudVisible = ref<boolean>(storage.getKV(TAG_CLOUD_KEY, true))
watch(tagCloudVisible, v => storage.setKV(TAG_CLOUD_KEY, v))

function toggleCloudTag(tag: string) {
  activeTag.value = activeTag.value === tag ? '' : tag
}

// ---- 随机回顾（纯用户触发，绝不发推送） ----
const recallNote = ref<Note | null>(null)

function randomRecall() {
  recallNote.value = pickRandom(cloudNotes.value)
}

// Esc 关闭契约：随机回顾浮层（删除确认更晚渲染 ⇒ 处于栈顶，先关它）
useEscapeDismiss(() => !!recallNote.value, () => { recallNote.value = null })

// ---- 双向链接（INCR-229 薄委托化）：宿主从 note-links 引擎取数据，面板纯展示） ----
const { getBacklinks, getOutgoingLinks } = useNoteLinks()
const recallBacklinks = computed(() => recallNote.value ? getBacklinks(recallNote.value.id) : [])
const recallOutgoing = computed(() => recallNote.value ? getOutgoingLinks(recallNote.value.id) : [])

// ---- 每日随机回顾：flomo 式 3 条历史笔记偶遇（日期种子，每天同一组） ----
function dailySeed(dateStr: string): number {
  let hash = 0
  for (let i = 0; i < dateStr.length; i++) {
    hash = ((hash << 5) - hash + dateStr.charCodeAt(i)) | 0
  }
  return Math.abs(hash)
}

function seededRandom(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff
    return s / 0x7fffffff
  }
}

function pickDailySerendipity(notes: Note[], count: number = 3): Note[] {
  if (notes.length === 0) return []
  // ⚠️ 「今天」按本地日历日：createdAt 是 UTC ISO 串，两侧都不可切前 10 位取 UTC 日。
  const today = getLocalDateKey()
  const seed = dailySeed(today)
  const rng = seededRandom(seed)
  const pool = [...notes].filter(n => {
    const d = getLocalDateKey(new Date(n.createdAt))
    return d !== today // 排除今天的笔记
  })
  if (pool.length === 0) return []
  // Fisher-Yates shuffle with seeded RNG
  const result = [...pool]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result.slice(0, Math.min(count, result.length))
}

// 手动刷新：使用随机种子（非日期种子），让用户可换一批
const serendipityRefreshCounter = ref(0)
function refreshSerendipity() {
  serendipityRefreshCounter.value++
}

const dailySerendipity = computed(() => {
  if (serendipityRefreshCounter.value > 0) {
    const seed = dailySeed(`refresh-${serendipityRefreshCounter.value}`)
    const today = getLocalDateKey()
    const pool = [...study.notes.value].filter(n => {
      const d = getLocalDateKey(new Date(n.createdAt))
      return d !== today
    })
    if (pool.length === 0) return []
    const rng = seededRandom(seed)
    const result = [...pool]
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      ;[result[i], result[j]] = [result[j], result[i]]
    }
    return result.slice(0, Math.min(3, result.length))
  }
  return pickDailySerendipity(study.notes.value)
})

function openRecallTarget() {
  if (recallNote.value) openEdit(recallNote.value)
}

// 概览
const totalNotes = computed(() => study.notes.value.length)
const totalTags = computed(() => study.allTags.value.length)
const latestNoteTitle = computed(() => {
  if (study.notes.value.length === 0) return '--'
  const sorted = [...study.notes.value].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
  return sorted[0].title.slice(0, 8) || '未命名'
})

// 编辑器
const editorVisible = ref(false)
const isEditing = ref(false)
const editingNote = ref<Note | null>(null)
const pendingBlockId = ref<string | null>(null)

function openCreate() {
  editingNote.value = null
  isEditing.value = false
  pendingBlockId.value = null
  editorVisible.value = true
}

function openEdit(note: Note) {
  editingNote.value = note
  isEditing.value = true
  pendingBlockId.value = null
  editorVisible.value = true
}

function handleSave(data: { title: string; content: string; tags: string[]; isAtomic: boolean }) {
  if (isEditing.value && editingNote.value) {
    study.update(editingNote.value.id, data)
  } else {
    study.create(data.title, data.content, data.tags, data.isAtomic)
  }
  onEditorClose()
}

// 版本历史恢复回写：将快照写入目标笔记（保留原子笔记标记，INCR-263）
function onRestoreVersion(payload: { noteId: string; snapshot: { title: string; content: string; tags: string[] } }) {
  const target = study.notes.value.find(n => n.id === payload.noteId)
  if (!target) return
  study.update(payload.noteId, { ...payload.snapshot, isAtomic: target.isAtomic })
}

function onEditorClose() {
  editorVisible.value = false
  pendingBlockId.value = null
}

// 从反向链接/预览的块级引用跳转到目标笔记并定位块锚点
function openBlock(noteId: string, blockId: string) {
  const target = study.notes.value.find(n => n.id === noteId)
  if (!target) return
  editorVisible.value = false
  nextTick(() => {
    editingNote.value = target
    isEditing.value = true
    pendingBlockId.value = blockId
    editorVisible.value = true
  })
}

// 快速记录：原子卡片落库（无标题 / 自动标签）
function onQuickCapture(raw: string) {
  study.quickCapture(raw)
}

// 笔记模板创建落库：薄委托化，把面板生成的笔记写入书房（INCR-274）
function handleCreateNoteFromTemplate(payload: { title: string; content: string; tags: string[] }) {
  study.create(payload.title, payload.content, payload.tags, false)
}

// 删除
const deleteTarget = ref<Note | null>(null)

// Esc 关闭契约：删除确认（Esc = 取消删除，绝不触发破坏性操作）
useEscapeDismiss(() => !!deleteTarget.value, () => { deleteTarget.value = null })

function confirmDelete(note: Note) {
  deleteTarget.value = note
}

function doDelete() {
  if (deleteTarget.value) {
    study.remove(deleteTarget.value.id)
    deleteTarget.value = null
  }
}

// 双向链接：从反向链接面板跳转到目标笔记
function openNoteById(id: string) {
  const target = study.notes.value.find(n => n.id === id)
  if (!target) return
  editorVisible.value = false
  nextTick(() => {
    editingNote.value = target
    isEditing.value = true
    pendingBlockId.value = null
    editorVisible.value = true
  })
}

// 归档 / 取消归档
function toggleArchive(note: Note) {
  if (note.archived) study.unarchive(note.id)
  else study.archive(note.id)
}
</script>

<style scoped>
/* =============================================
   深夜食堂 · 暖琥珀
   把思绪写成书，排在书架上
   ============================================= */

/* ---- 环境光晕 ---- */
.study-room {
  position: relative;
  min-height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: transparent;
}

.study-room::before,
.study-room::after {
  content: '';
  position: absolute;
  top: 0;
  width: 40%;
  height: 100%;
  pointer-events: none;
  z-index: var(--hf-z-base);
}

.study-room::before {
  left: 0;
  background: radial-gradient(ellipse 600px 80% at 0% 50%, rgba(var(--accent-rgb), 0.06) 0%, transparent 70%);
}

.study-room::after {
  right: 0;
  background: radial-gradient(ellipse 600px 80% at 100% 50%, rgba(var(--accent-rgb), 0.06) 0%, transparent 70%);
}

/* ---- 概览卡片 ---- */
.overview-cards {
  position: relative;
  z-index: var(--hf-z-raised);
  display: flex;
  justify-content: center;
  gap: var(--hf-s-lg);
  padding: var(--hf-s-xl) var(--hf-s-3xl) 0;
}

.overview-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hf-s-xxs);
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-sm);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
  min-width: 80px;
}

.overview-num {
  font-size: var(--hf-f-lg);
  font-weight: var(--hf-fw-medium);
  color: var(--accent-text);
  line-height: 1.2;
}

.overview-label {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  letter-spacing: 1px;
}

/* ---- 顶栏 ---- */
.study-header {
  position: relative;
  z-index: var(--hf-z-raised);
  padding: var(--hf-s-lg) var(--hf-s-3xl);
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: var(--hf-s-md);
}

.header-actions {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  flex-wrap: wrap;
}

.tag-filter {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

/* ---- G9 状态机筛选 ---- */
.status-filter {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

.filter-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.35);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}

.filter-chip:hover {
  color: rgba(var(--accent-text-rgb), 0.85);
  border-color: rgba(var(--accent-rgb), 0.15);
}

.filter-chip.active {
  background: rgba(var(--accent-rgb), 0.1);
  border-color: rgba(var(--accent-rgb), 0.2);
  color: var(--accent-text);
}

.st-btn-new {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.st-btn-new:hover {
  background: rgba(var(--accent-rgb), 0.15);
}

/* ---- 书架 ---- */
.bookshelf {
  position: relative;
  z-index: var(--hf-z-raised);
  flex: 1;
  overflow-y: auto;
  padding: var(--hf-s-sm) var(--hf-s-3xl) var(--hf-s-4xl);
}

.book-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: var(--hf-s-lg);
}

/* ---- 书本卡片 ---- */
.book-card {
  position: relative;
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
  border-radius: var(--hf-r-sm);
  border-left: 4px solid var(--spine-color, #8b7355);
  padding: var(--hf-s-lg);
  cursor: pointer;
  transition: all var(--hf-motion-lg);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
  min-height: 140px;
}

.book-card:hover {
  transform: translateY(-2px);
  border-color: rgba(var(--accent-rgb), 0.12);
  box-shadow: 0 4px 16px rgba(0,0,0,0.4);
}
.book-card:focus-visible {
  outline: 2px solid rgba(var(--accent-rgb), 0.5);
  outline-offset: 2px;
}

.book-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-high);
  line-height: 1.3;
}

.book-atomic {
  font-size: var(--hf-f-xs);
  color: var(--accent-text, #d4a574);
  border: 1px solid rgba(var(--accent-rgb), 0.5);
  border-radius: var(--hf-r-xs);
  padding: 0 var(--hf-s-xs);
  margin-left: var(--hf-s-xs);
  vertical-align: middle;
}

.book-excerpt {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
  line-height: 1.5;
  flex: 1;
}

.book-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.book-tags {
  display: flex;
  gap: var(--hf-s-xxs);
}

/* ---- G9 笔记卡片状态徽标 + 切换 ---- */
.book-status {
  display: flex;
  align-items: center;
  gap: var(--hf-s-xs);
  margin-top: var(--hf-s-xs);
}

.status-badge {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-hair);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  color: var(--accent-text, #d4a574);
  white-space: nowrap;
}

.status-select {
  font-size: var(--hf-f-micro);
  padding: var(--hf-s-xxs);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  border-radius: var(--hf-r-xs);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.7);
  font-family: inherit;
  cursor: pointer;
  max-width: 84px;
}

.book-tag {
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.08);
}

.book-delete {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.2);
  font-size: var(--hf-f-base);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: all var(--hf-motion-md);
}

.book-card:hover .book-delete,
.book-card:focus-within .book-delete {
  opacity: 1;
}
.book-delete:focus-visible,
.book-archive:focus-visible {
  opacity: 1;
}

.book-delete:hover {
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
}

.book-archive {
  position: absolute;
  top: 6px;
  right: var(--hf-s-3xl);
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.2);
  font-size: var(--hf-f-sm);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: all var(--hf-motion-md);
}

.book-card:hover .book-archive,
.book-card:focus-within .book-archive {
  opacity: 1;
}

.book-archive:hover {
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
}

.archive-toggle.active {
  background: rgba(var(--accent-rgb), 0.18);
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.85);
}


/* ---- 删除确认弹窗 ---- */
.confirm-overlay {
  position: fixed;
  inset: 0;
  background: rgba(var(--hf-black-rgb), 0.7);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: var(--hf-z-dialog);
}

.confirm-card {
  background: rgba(var(--bg-panel-rgb), 0.95);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-2xl);
  max-height: 86vh;
  overflow-y: auto;
  width: 300px;
  text-align: center;
}

.confirm-card p {
  font-size: var(--hf-f-base);
  color: rgba(var(--accent-text-rgb), 0.85);
  margin-bottom: var(--hf-s-lg);
}

.confirm-actions {
  display: flex;
  gap: var(--hf-s-sm);
  justify-content: center;
}

.st-btn-cancel, .st-btn-danger {
  padding: var(--hf-s-sm) var(--hf-s-xl);
  border-radius: var(--hf-r-sm);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.st-btn-cancel {
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
}
.st-btn-cancel:hover { background: rgba(var(--accent-rgb), 0.06); }

.st-btn-danger {
  border: none;
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
}
.st-btn-danger:hover { background: rgba(var(--accent-rgb), 0.2); }

/* ---- 标签云 ---- */
.tag-cloud-section {
  position: relative;
  z-index: var(--hf-z-raised);
  margin: var(--hf-s-xs) var(--hf-s-3xl) 0;
  padding: var(--hf-s-md) var(--hf-s-lg);
  border-radius: var(--hf-r-md);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.tag-cloud-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-sm);
}

.tag-cloud-title {
  font-size: var(--hf-f-xs);
  letter-spacing: 2px;
  color: var(--w2-tag-cloud-title-fg, rgba(var(--accent-text-rgb), 0.85));
}

.tag-cloud-hide {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: transparent;
  color: var(--w2-tag-cloud-hide-fg, rgba(var(--accent-text-rgb), 0.85)); /* W2: deep fallback 0.35 1.9 -> 0.85; light var override unchanged */
  font-size: var(--hf-f-xs);
  font-family: inherit;
  padding: var(--hf-s-xxs) var(--hf-s-sm);
  border-radius: var(--hf-r-md);
  cursor: pointer;
  transition: all var(--hf-motion-md);

  min-height: var(--hf-ctrl-mini);
}

.tag-cloud-hide:hover {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.2);
}

.tag-cloud {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hf-s-xs) var(--hf-s-md);
  line-height: 1.4;
}

.cloud-tag {
  border: none;
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
  font-family: inherit;
  cursor: pointer;
  padding: 0;
  transition: color var(--hf-motion-md), transform var(--hf-motion-md);
}

.cloud-tag:hover {
  color: var(--accent-text);
  transform: scale(1.08);
}

.cloud-tag.active {
  color: var(--accent-text);
  text-shadow: 0 0 12px rgba(var(--accent-rgb), 0.4);
}

.tag-cloud-empty {
  font-size: var(--hf-f-xs);
  color: var(--w2-tag-cloud-empty-fg, rgba(var(--accent-text-rgb), 0.85)); /* W2: deep fallback 0.3 1.71 -> 0.85; light var override unchanged */
  margin: 0;
}

.tag-cloud-show {
  position: relative;
  z-index: var(--hf-z-raised);
  margin: var(--hf-s-xs) var(--hf-s-3xl) 0;
  align-self: flex-start;
  border: 1px dashed rgba(var(--accent-rgb), 0.15);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.35);
  font-size: var(--hf-f-xs);
  font-family: inherit;
  padding: var(--hf-s-xs) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.tag-cloud-show:hover {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.3);
}

/* ---- 随机回顾按钮 ---- */
.st-btn-random {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border: 1px solid rgba(var(--accent-rgb), 0.2);
  border-radius: var(--hf-r-sm);
  background: rgba(var(--accent-rgb), 0.08);
  color: var(--accent-text);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
}

.st-btn-random:hover {
  background: rgba(var(--accent-rgb), 0.15);
}

/* ---- 随机回顾面板 ---- */
.recall-overlay {
  position: fixed;
  inset: 0;
  background: var(--hf-overlay-black-13);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: var(--hf-z-dialog);
}

.recall-card {
  position: relative;
  width: 360px;
  max-width: calc(100vw - 32px);
  background: var(--bg-card);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  border-radius: var(--hf-r-md);
  padding: var(--hf-s-2xl);
  padding-left: var(--hf-s-2xl);
  max-height: 86vh;
  overflow-y: auto;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
}

.recall-spine {
  position: absolute;
  left: 0;
  top: var(--hf-s-lg);
  bottom: var(--hf-s-lg);
  width: 4px;
  border-radius: var(--hf-r-xs);
  background: var(--spine-color, #8b7355);
}

.recall-close {
  position: absolute;
  top: 10px;
  right: var(--hf-s-md);
  width: 24px;
  height: 24px;
  border: none;
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.3);
  font-size: var(--hf-f-md);
  cursor: pointer;
  border-radius: 50%;
  transition: all var(--hf-motion-md);
}

.recall-close:hover {
  color: var(--accent-text);
  background: rgba(var(--accent-rgb), 0.08);
}

.recall-title {
  font-size: var(--hf-f-md);
  font-weight: var(--hf-fw-semibold);
  color: var(--text-high);
  margin: 0 0 var(--hf-s-sm);
  padding-right: var(--hf-s-xl);
}

.recall-content {
  font-size: var(--hf-f-sm);
  line-height: 1.6;
  color: rgba(var(--accent-text-rgb), 0.85);
  white-space: pre-wrap;
  word-break: break-word;
  margin: 0 0 var(--hf-s-md);
}

.recall-content--empty {
  font-style: italic;
  opacity: 0.5;
}

.recall-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-sm);
  align-items: center;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.3);
  margin-bottom: var(--hf-s-lg);
}

.recall-tags {
  display: flex;
  gap: var(--hf-s-xs);
  flex-wrap: wrap;
}

.recall-tag {
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-xs);
  background: rgba(var(--accent-rgb), 0.08);
  color: rgba(var(--accent-text-rgb), 0.85);
}

.recall-actions {
  display: flex;
  gap: var(--hf-s-sm);
  justify-content: flex-end;
}

.recall-links {
  margin: var(--hf-s-md) 0;
  padding: var(--hf-s-sm) var(--hf-s-md);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.04);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}
.recall-links-title {
  margin: 0 0 var(--hf-s-xs);
  font-size: var(--hf-f-xs);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 0.5px;
  color: rgba(var(--accent-text-rgb), 0.85);
}
.recall-links-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.35);
}

.recall-btn {
  padding: var(--hf-s-sm) var(--hf-s-lg);
  border-radius: var(--hf-r-sm);
  font-size: var(--hf-f-sm);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--hf-motion-md);
  border: 1px solid rgba(var(--accent-rgb), 0.1);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
}

.recall-btn:hover {
  background: rgba(var(--accent-rgb), 0.06);
  color: var(--accent-text);
}

.recall-btn--open {
  border-color: rgba(var(--accent-rgb), 0.2);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
}

.recall-btn--open:hover {
  background: rgba(var(--accent-rgb), 0.18);
}

.modal-enter-active { transition: all var(--hf-motion-md) var(--hf-ease-out); }
.modal-leave-active { transition: all var(--hf-motion-sm) var(--hf-ease-in); }
.modal-enter-from, .modal-leave-to { opacity: 0; }

/* ---- 每日随机回顾（flomo 式偶遇） ---- */
.serendipity-section {
  position: relative;
  z-index: var(--hf-z-raised);
  margin: var(--hf-s-xl) var(--hf-s-3xl) 0;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.08);
}

.serendipity-head {
  display: flex;
  align-items: center;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-md);
}

.serendipity-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  letter-spacing: 2px;
  color: rgba(var(--accent-text-rgb), 0.85);
}

.serendipity-hint {
  font-size: var(--hf-f-xs);
  color: rgba(var(--accent-text-rgb), 0.3);
  flex: 1;
}

.serendipity-refresh {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 1px solid rgba(var(--accent-rgb), 0.12);
  background: transparent;
  color: rgba(var(--accent-text-rgb), 0.85);
  font-size: var(--hf-f-md);
  font-family: inherit;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--hf-motion-lg);
}

.serendipity-refresh:hover {
  background: rgba(var(--accent-rgb), 0.08);
  border-color: rgba(var(--accent-rgb), 0.25);
  color: var(--accent-text);
  transform: rotate(90deg);
}

.serendipity-cards {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--hf-s-md);
}

.serendipity-card {
  position: relative;
  padding: var(--hf-s-md) var(--hf-s-md) var(--hf-s-md) var(--hf-s-xl);
  border-radius: var(--hf-r-md);
  background: rgba(var(--accent-rgb), 0.03);
  border: 1px solid rgba(var(--accent-rgb), 0.06);
  cursor: pointer;
  transition: all var(--hf-motion-lg);
  overflow: hidden;
}

.serendipity-card:hover {
  background: rgba(var(--accent-rgb), 0.06);
  border-color: rgba(var(--accent-rgb), 0.14);
  transform: translateY(-2px);
  box-shadow: var(--hf-shadow-sm);
}

.serendipity-spine {
  position: absolute;
  left: 0;
  top: var(--hf-s-sm);
  bottom: var(--hf-s-sm);
  width: 3px;
  border-radius: var(--hf-r-hair);
  background: var(--spine-color, #8b7355);
  opacity: 0.6;
}

.serendipity-body {
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}

.serendipity-note-title {
  margin: 0;
  font-size: var(--hf-f-sm);
  font-weight: var(--hf-fw-semibold);
  color: rgba(var(--accent-text-rgb), 0.85);
  line-height: 1.3;
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.serendipity-note-excerpt {
  margin: 0;
  font-size: var(--hf-f-xs);
  line-height: 1.5;
  color: rgba(var(--accent-text-rgb), 0.35);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.serendipity-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hf-s-xs);
  font-size: var(--hf-f-micro);
  color: rgba(var(--accent-text-rgb), 0.25);
}

.serendipity-tags {
  display: flex;
  gap: var(--hf-s-xxs);
}

.serendipity-tag {
  padding: var(--hf-s-xxs) var(--hf-s-xs);
  border-radius: var(--hf-r-hair);
  background: rgba(var(--accent-rgb), 0.06);
  font-size: var(--hf-f-micro);
}

/* ---- 跨房间共鸣态势 ---- */
.cross-room-climate {
  position: relative;
  z-index: var(--hf-z-raised);
  margin: var(--hf-s-2xl) var(--hf-s-3xl) 0;
  padding: var(--hf-s-lg) var(--hf-s-xl);
  border-radius: var(--hf-r-lg);
  background: var(--card-bg);
  border: 1px solid rgba(var(--accent-rgb), 0.12);
}

/* ---- 思维导图挂载 ---- */
.mindmap-mount {
  position: relative;
  z-index: var(--hf-z-raised);
  margin: var(--hf-s-2xl) var(--hf-s-3xl) 0;
}
.climate-title {
  margin: 0 0 var(--hf-s-md);
  font-size: var(--hf-f-base);
  letter-spacing: 2px;
  color: rgba(var(--accent-text-rgb), 0.85);
}
.climate-empty {
  margin: 0;
  font-size: var(--hf-f-xs);
  color: var(--w2-climate-empty-fg, rgba(var(--accent-text-rgb), 0.85));
}
.climate-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-sm);
}
.climate-item {
  display: flex;
  align-items: center;
  gap: var(--hf-s-md);
  font-size: var(--hf-f-sm);
}
.climate-room {
  flex: 0 0 72px;
  color: rgba(var(--accent-text-rgb), 0.85);
}
.climate-signal {
  color: rgba(var(--accent-text-rgb), 0.9);
}

/* ---- 响应式 ---- */
@media (max-width: 639px) {
  .study-room {
    height: 100dvh;
  }

  .overview-cards {
    gap: var(--hf-s-sm);
    padding: var(--hf-s-md) var(--hf-s-lg) 0;
    flex-wrap: wrap;
  }

  .overview-card {
    padding: var(--hf-s-sm) var(--hf-s-md);
    min-width: 60px;
    flex: 1;
  }

  .overview-num {
    font-size: var(--hf-f-md);
  }

  .overview-label {
    font-size: var(--hf-f-micro);
  }

  .study-header {
    padding: var(--hf-s-sm) var(--hf-s-lg);
    gap: var(--hf-s-sm);
  }

  .header-actions {
    gap: var(--hf-s-xs);
  }

  .filter-chip {
    padding: var(--hf-s-xxs) var(--hf-s-sm);
    font-size: var(--hf-f-micro);
  }

  .st-btn-new {
    padding: var(--hf-s-xs) var(--hf-s-md);
    font-size: var(--hf-f-xs);
  }

  .bookshelf {
    padding: var(--hf-s-sm) var(--hf-s-lg) var(--hf-s-4xl);
  }

  .book-grid {
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
    gap: var(--hf-s-sm);
  }

  .serendipity-cards {
    grid-template-columns: 1fr;
  }

  .book-card {
    padding: var(--hf-s-md);
    min-height: 120px;
}

  .book-title {
    font-size: var(--hf-f-base);
  }

  .book-excerpt {
    font-size: var(--hf-f-xs);
  }

  .book-meta {
    font-size: var(--hf-f-micro);
  }

  .book-tag {
    font-size: var(--hf-f-micro);
  }

  .confirm-card {
    width: calc(100vw - 32px);
    max-width: 300px;
    padding: var(--hf-s-xl);
  }

  .confirm-card p {
    font-size: var(--hf-f-sm);
  }

  .st-btn-cancel, .st-btn-danger {
    padding: var(--hf-s-sm) var(--hf-s-lg);
    font-size: var(--hf-f-xs);
  }


  .tag-cloud-section, .tag-cloud-show {
    margin-left: var(--hf-s-lg);
    margin-right: var(--hf-s-lg);
  }

  .st-btn-random {
    padding: var(--hf-s-xs) var(--hf-s-md);
    font-size: var(--hf-f-xs);
  }
}

@media (max-width: 480px) {
  .overview-cards {
    gap: var(--hf-s-xs);
    padding: var(--hf-s-sm) var(--hf-s-md) 0;
  }

  .overview-card {
    padding: var(--hf-s-xs) var(--hf-s-sm);
    min-width: 48px;
}

  .overview-num {
    font-size: var(--hf-f-base);
  }

  .overview-label {
    font-size: var(--hf-f-micro);
  }

  .study-header {
    padding: var(--hf-s-sm) var(--hf-s-md);
    gap: var(--hf-s-xs);
  }

  .filter-chip {
    padding: var(--hf-s-xxs) var(--hf-s-xs);
    font-size: var(--hf-f-micro);
  }

  .st-btn-new {
    padding: var(--hf-s-xs) var(--hf-s-sm);
    font-size: var(--hf-f-xs);
  }

  .bookshelf {
    padding: var(--hf-s-xs) var(--hf-s-md) var(--hf-s-4xl);
  }

  .book-grid {
    grid-template-columns: 1fr;
    gap: var(--hf-s-sm);
  }

  .book-card {
    padding: var(--hf-s-sm);
    min-height: 100px;
}
}

/* 375px: 小微屏收紧内距 + 触控靶 ≥40px + 防横向滚动（任务④ ≤375px 打磨） */
@media (max-width: 375px) {
  .study-room {
    height: 100dvh;
  }

  .overview-cards {
    gap: var(--hf-s-xs);
    padding: var(--hf-s-sm) var(--hf-s-sm) 0;
  }

  .overview-card {
    padding: var(--hf-s-xs) var(--hf-s-sm);
    min-width: 0;
    min-height: 44px;
}

  .overview-num {
    font-size: var(--hf-f-sm);
  }

  .overview-label {
    font-size: var(--hf-f-micro);
  }

  .study-header {
    padding: var(--hf-s-sm) var(--hf-s-sm);
    gap: var(--hf-s-xs);
  }

  .header-actions {
    flex-wrap: wrap;
  }

  .filter-chip {
    padding: var(--hf-s-sm) var(--hf-s-sm);
    font-size: var(--hf-f-xs);
    min-height: 32px;
}

  .st-btn-new {
    padding: var(--hf-s-sm) var(--hf-s-md);
    font-size: var(--hf-f-xs);
    min-height: 40px;
}

  .bookshelf {
    padding: var(--hf-s-xs) var(--hf-s-sm) var(--hf-s-4xl);
  }

  .book-card {
    padding: var(--hf-s-sm);
    min-height: 92px;
}

  .book-title {
    font-size: var(--hf-f-sm);
  }

  .book-excerpt {
    font-size: var(--hf-f-micro);
  }

  .confirm-card {
    width: calc(100vw - 20px);
    max-width: none;
    padding: var(--hf-s-lg);
  }

  .confirm-card p {
    font-size: var(--hf-f-xs);
  }

  .tag-cloud-section,
  .tag-cloud-show {
    margin-left: var(--hf-s-sm);
    margin-right: var(--hf-s-sm);
  }

  .st-btn-random {
    padding: var(--hf-s-sm) var(--hf-s-md);
    font-size: var(--hf-f-xs);
    min-height: 40px;
}
}
:deep(.room-layout){position:relative;z-index: var(--hf-z-raised)}


/* W2 第十批-C：浅底对比度收编（深底逐字节不变）。
   失败类经真机探针实测浅底 ratio<4.5，改用组件级令牌 + 浅底后代选择器翻深；
   fallback 取原值 ⇒ 深底渲染不变；覆写用 [data-bg="light"] 后代选择器（data-bg 挂 documentElement）。 */
[data-bg="light"] .tag-cloud-title { --w2-tag-cloud-title-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .tag-cloud-hide { --w2-tag-cloud-hide-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .tag-cloud-empty { --w2-tag-cloud-empty-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .climate-empty { --w2-climate-empty-fg: rgba(32, 20, 123, 0.9); }
[data-bg="light"] .overview-label { color: rgba(62, 52, 40, 0.9); } /* accent α0.35 浅底 2.14→8.66 */
</style>