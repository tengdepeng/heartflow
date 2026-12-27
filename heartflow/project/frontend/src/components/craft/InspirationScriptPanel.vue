<template>
  <section class="craft-section isp-section">
    <h2 class="section-label">
      <span class="section-label-icon">🎬</span>
      灵感整理剧本
      <button
        class="isp-switch"
        type="button"
        :aria-pressed="script.enabled.value ? 'true' : 'false'"
        :title="script.enabled.value ? '点击关闭本面板数据' : '点击开启本面板数据'"
        @click="script.toggleEnabled()"
      >{{ script.enabled.value ? '已开启' : '已关闭' }}</button>
    </h2>
    <p class="section-desc">把散落的灵感收拢成节拍，再把节拍铺陈成分场。全部留在本地，不上传。</p>

    <div v-if="!script.enabled.value" class="craft-empty isp-off">
      <span class="craft-empty-icon">🔒</span>
      <span class="craft-empty-text">本面板已关闭，点右上角「已关闭」可重新开启</span>
    </div>

    <template v-else>
      <!-- 概览 -->
      <div class="stats-overview mat-stats isp-stats">
        <div class="stat-card">
          <span class="stat-value">{{ script.projectCount.value }}</span>
          <span class="stat-label">剧本</span>
        </div>
        <div class="stat-card">
          <span class="stat-value">{{ script.totalBeats.value }}</span>
          <span class="stat-label">节拍卡</span>
        </div>
        <div class="stat-card">
          <span class="stat-value">{{ script.totalScenes.value }}</span>
          <span class="stat-label">分场</span>
        </div>
        <div class="stat-card">
          <span class="stat-value">{{ pendingInspirations.length }}</span>
          <span class="stat-label">待用灵感</span>
        </div>
      </div>

      <!-- 新建剧本 -->
      <div class="isp-create">
        <input v-model="newTitle" class="form-input" type="text" placeholder="剧本标题，如：雨夜来信" maxlength="40" />
        <input v-model="newLogline" class="form-input isp-logline" type="text" placeholder="一句话梗概（可选）" maxlength="80" />
        <button class="craft-btn craft-btn--primary" type="button" :disabled="!newTitle.trim()" @click="handleCreate">新建剧本</button>
      </div>

      <!-- 剧本列表 -->
      <div v-if="script.projects.value.length === 0" class="craft-empty">
        <span class="craft-empty-icon">🎞</span>
        <span class="craft-empty-text">还没有剧本，先在上方建一个吧</span>
      </div>

      <div v-else class="isp-project-list">
        <article v-for="project in script.projects.value" :key="project.id" class="isp-project">
          <header class="isp-project-head">
            <div class="isp-project-title-wrap">
              <span class="isp-project-title">{{ project.title }}</span>
              <span class="isp-project-meta">{{ project.beats.length }} 节拍 · {{ project.scenes.length }} 分场 · {{ formatDate(project.updatedAt) }}</span>
            </div>
            <div class="isp-project-actions">
              <button class="hf-btn hf-btn--sm craft-btn" type="button" :disabled="project.beats.length === 0 && project.scenes.length === 0" @click="handleExport(project.id)">导出 MD</button>
              <button class="hf-btn hf-btn--danger craft-btn" type="button" @click="handleDeleteProject(project.id)">删除</button>
            </div>
          </header>
          <p v-if="project.logline" class="isp-logline-view">{{ project.logline }}</p>

          <!-- 三层标签：节拍卡 / 分场 / 灵感素材 -->
          <div class="isp-tabs" role="tablist">
            <button
              v-for="tab in TABS"
              :key="tab.key"
              class="isp-tab"
              :class="{ 'isp-tab--active': activeTab[project.id] === tab.key }"
              type="button"
              role="tab"
              :aria-selected="activeTab[project.id] === tab.key ? 'true' : 'false'"
              @click="activeTab[project.id] = tab.key"
            >{{ tab.label }}</button>
          </div>

          <!-- 节拍卡 -->
          <div v-if="activeTab[project.id] === 'beats'" class="isp-beats">
            <div class="isp-inline-form">
              <input v-model="beatInput[project.id]" class="form-input" type="text" placeholder="新节拍标题" maxlength="60"
                @keyup.enter="handleAddBeat(project.id)" />
              <button class="hf-btn hf-btn--sm craft-btn" type="button" :disabled="!beatInput[project.id]?.trim()" @click="handleAddBeat(project.id)">加节拍</button>
            </div>
            <div v-if="project.beats.length === 0" class="isp-hint">还没有节拍。可从「灵感素材」把灵感转成节拍。</div>
            <div v-else class="isp-beat-list">
              <div v-for="(beat, idx) in project.beats" :key="beat.id" class="isp-beat">
                <span class="isp-beat-no">{{ idx + 1 }}</span>
                <div class="isp-beat-body">
                  <input class="isp-beat-title" :value="beat.label" type="text" maxlength="60"
                    :aria-label="`节拍 ${idx + 1} 标题`"
                    @change="script.updateBeat(project.id, beat.id, { label: ($event.target as HTMLInputElement).value })" />
                  <input class="isp-beat-note" :value="beat.note" type="text" placeholder="补充这一拍发生了什么"
                    @change="script.updateBeat(project.id, beat.id, { note: ($event.target as HTMLInputElement).value })" />
                  <span v-if="beat.sourceTitle" class="isp-beat-source">源自灵感：{{ beat.sourceTitle }}</span>
                </div>
                <div class="isp-row-actions">
                  <button class="craft-btn isp-icon-btn" type="button" title="上移" :disabled="idx === 0" @click="script.moveBeat(project.id, beat.id, -1)"><UiIcon name="up" /></button>
                  <button class="craft-btn isp-icon-btn" type="button" title="下移" :disabled="idx === project.beats.length - 1" @click="script.moveBeat(project.id, beat.id, 1)"><UiIcon name="down" /></button>
                  <button class="craft-btn isp-icon-btn isp-icon-btn--to-scene" type="button" title="转成一场戏" @click="script.addSceneFromBeat(project.id, beat.id)">场</button>
                  <button class="craft-btn isp-icon-btn" type="button" title="删除节拍" @click="script.removeBeat(project.id, beat.id)"><UiIcon name="close" /></button>
                </div>
              </div>
            </div>
          </div>

          <!-- 分场 -->
          <div v-else-if="activeTab[project.id] === 'scenes'" class="isp-scenes">
            <div class="isp-inline-form">
              <button class="hf-btn hf-btn--sm craft-btn" type="button" @click="script.addScene(project.id)">+ 新增一场</button>
              <span class="isp-hint">在节拍卡点「场」可由节拍直接生成场次草稿</span>
            </div>
            <div v-if="project.scenes.length === 0" class="isp-hint">还没有分场。</div>
            <div v-else class="isp-scene-list">
              <article v-for="(scene, idx) in project.scenes" :key="scene.id" class="isp-scene">
                <header class="isp-scene-head">
                  <span class="isp-scene-no">第 {{ idx + 1 }} 场</span>
                  <input class="isp-scene-title" :value="scene.title" type="text" maxlength="60" aria-label="场次标题"
                    @change="script.updateScene(project.id, scene.id, { title: ($event.target as HTMLInputElement).value })" />
                  <div class="isp-row-actions">
                    <button class="craft-btn isp-icon-btn" type="button" title="上移" :disabled="idx === 0" @click="script.moveScene(project.id, scene.id, -1)"><UiIcon name="up" /></button>
                    <button class="craft-btn isp-icon-btn" type="button" title="下移" :disabled="idx === project.scenes.length - 1" @click="script.moveScene(project.id, scene.id, 1)"><UiIcon name="down" /></button>
                    <button class="craft-btn isp-icon-btn" type="button" title="删除场次" @click="script.removeScene(project.id, scene.id)"><UiIcon name="close" /></button>
                  </div>
                </header>
                <div class="isp-scene-grid">
                  <label class="isp-field"><span>时间</span><input :value="scene.time" type="text" placeholder="黄昏 / 次日清晨" @change="script.updateScene(project.id, scene.id, { time: ($event.target as HTMLInputElement).value })" /></label>
                  <label class="isp-field"><span>地点</span><input :value="scene.location" type="text" placeholder="老屋门口" @change="script.updateScene(project.id, scene.id, { location: ($event.target as HTMLInputElement).value })" /></label>
                  <label class="isp-field isp-field--full"><span>人物</span><input :value="scene.characters" type="text" placeholder="阿远、母亲" @change="script.updateScene(project.id, scene.id, { characters: ($event.target as HTMLInputElement).value })" /></label>
                  <label class="isp-field isp-field--full"><span>梗概</span><textarea :value="scene.synopsis" rows="2" placeholder="这一场发生了什么" @change="script.updateScene(project.id, scene.id, { synopsis: ($event.target as HTMLTextAreaElement).value })" /></label>
                  <label class="isp-field isp-field--full"><span>对白 / 关键动作</span><textarea :value="scene.dialogue" rows="3" placeholder="写下关键对白或动作" @change="script.updateScene(project.id, scene.id, { dialogue: ($event.target as HTMLTextAreaElement).value })" /></label>
                </div>
                <div v-if="project.beats.length > 0" class="isp-beat-links">
                  <span class="isp-beat-links-label">关联节拍：</span>
                  <button
                    v-for="beat in project.beats" :key="beat.id"
                    class="isp-beat-chip"
                    :class="{ 'isp-beat-chip--on': scene.beatIds.includes(beat.id) }"
                    type="button"
                    @click="script.toggleSceneBeat(project.id, scene.id, beat.id)"
                  >{{ beat.label }}</button>
                </div>
              </article>
            </div>
          </div>

          <!-- 灵感素材 -->
          <div v-else class="isp-inspirations">
            <div class="isp-inline-form">
              <input v-model="inspTitle[project.id]" class="form-input" type="text" placeholder="速记一条新灵感标题" maxlength="30" />
              <input v-model="inspContent[project.id]" class="form-input isp-logline" type="text" placeholder="内容（可选）" />
              <button class="hf-btn hf-btn--sm craft-btn" type="button" :disabled="!inspTitle[project.id]?.trim()" @click="handleAddInspiration(project.id)">记灵感</button>
            </div>
            <div v-if="pendingInspirations.length === 0" class="isp-hint">还没有待用灵感。记一条，或在「高级工坊」里也能看到它们。</div>
            <div v-else class="isp-insp-list">
              <div v-for="insp in pendingInspirations" :key="insp.id" class="isp-insp">
                <div class="isp-insp-body">
                  <span class="isp-insp-title">{{ insp.title }}</span>
                  <span v-if="insp.content" class="isp-insp-content">{{ insp.content }}</span>
                  <span class="isp-insp-source">{{ insp.source || '未标来源' }} · {{ formatDate(insp.createdAt) }}</span>
                </div>
                <button class="hf-btn hf-btn--sm craft-btn" type="button" title="转成节拍卡" @click="handleInspToBeat(project.id, insp)">转节拍</button>
              </div>
            </div>
          </div>
        </article>
      </div>

      <div v-if="toast" class="isp-toast" role="status">{{ toast }}</div>
    </template>
  </section>
</template>

<script setup lang="ts">
import UiIcon from '../ui/UiIcon.vue'
import { reactive, ref, computed } from 'vue'
import { getLocalDateKey } from '../../utils/time'
import { askConfirm } from '../../composables/useConfirm'
import { useInspirationScript } from '../../modules/craft/inspiration-script'
import { useCraftAdvanced, type InspirationEntry } from '../../modules/craft/craft-advanced'

const script = useInspirationScript()
const advanced = useCraftAdvanced()

const TABS = [
  { key: 'beats', label: '节拍卡' },
  { key: 'scenes', label: '分场' },
  { key: 'inspirations', label: '灵感素材' },
] as const
type TabKey = typeof TABS[number]['key']

const activeTab = reactive<Record<string, TabKey>>({})
const newTitle = ref('')
const newLogline = ref('')
const beatInput = reactive<Record<string, string>>({})
const inspTitle = reactive<Record<string, string>>({})
const inspContent = reactive<Record<string, string>>({})
const toast = ref('')
let toastTimer: ReturnType<typeof setTimeout> | null = null

const pendingInspirations = computed(() => [...advanced.pendingInspirations.value]
  .sort((a, b) => b.createdAt.localeCompare(a.createdAt)))

function showToast(msg: string) {
  toast.value = msg
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.value = '' }, 2200)
}

function handleCreate() {
  const title = newTitle.value.trim()
  if (!title) return
  const project = script.createProject(title, newLogline.value)
  activeTab[project.id] = 'beats'
  newTitle.value = ''
  newLogline.value = ''
  showToast('剧本已创建')
}

function handleAddBeat(projectId: string) {
  const label = (beatInput[projectId] || '').trim()
  if (!label) return
  if (script.addBeat(projectId, { label })) {
    beatInput[projectId] = ''
    showToast('节拍已添加')
  }
}

function handleAddInspiration(projectId: string) {
  const title = (inspTitle[projectId] || '').trim()
  if (!title) return
  advanced.addInspiration(title, (inspContent[projectId] || '').trim(), '灵感整理剧本')
  inspTitle[projectId] = ''
  inspContent[projectId] = ''
  showToast('灵感已记录')
}

function handleInspToBeat(projectId: string, insp: InspirationEntry) {
  if (script.addBeat(projectId, {
    label: insp.title,
    note: insp.content,
    sourceInspirationId: insp.id,
    sourceTitle: insp.title,
  })) {
    activeTab[projectId] = 'beats'
    advanced.updateInspirationStatus(insp.id, 'applied')
    showToast('灵感已转为节拍')
  }
}

function handleExport(projectId: string) {
  const result = script.exportMarkdown(projectId)
  if (!result) return
  const blob = new Blob([result.content], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = result.filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
  showToast(`已导出 ${result.charCount} 字`)
}

async function handleDeleteProject(projectId: string) {
  if (!(await askConfirm('确定删除这个剧本及其全部节拍与分场吗？'))) return
  script.deleteProject(projectId)
  showToast('剧本已删除')
}

function formatDate(iso: string): string {
  return getLocalDateKey(new Date(iso))
}

defineExpose({ script })
</script>

<style scoped>
.isp-switch {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 26px;
  font: inherit;
  font-size: var(--hf-f-xs, 12px);
  padding: 2px 10px;
  border-radius: 999px;
  border: 1px solid rgba(var(--accent-rgb), 0.26);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text, var(--accent));
  cursor: pointer;
  transition: background-color var(--hf-motion-md), border-color var(--hf-motion-md), color var(--hf-motion-md);
}
.isp-switch:hover { background: rgba(var(--accent-rgb), 0.18); border-color: rgba(var(--accent-rgb), 0.4); }
.isp-switch[aria-pressed="true"] { border-color: rgba(var(--accent-rgb), 0.4); background: rgba(var(--accent-rgb), 0.16); color: var(--text-primary); }
.isp-off { padding: 24px 0; }
.isp-stats { margin-bottom: 14px; }
.isp-create { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; }
.isp-create .form-input { flex: 1 1 180px; }
.isp-logline { flex: 1 1 240px; }
.isp-project-list { display: flex; flex-direction: column; gap: 16px; }
.isp-project {
  border: 1px solid var(--hf-border, rgba(232, 192, 96, 0.18));
  border-radius: 10px;
  padding: 14px;
  background: var(--hf-surface-soft, rgba(255, 255, 255, 0.03));
}
.isp-project-head { display: flex; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
.isp-project-title-wrap { display: flex; flex-direction: column; gap: 3px; flex: 1 1 auto; }
.isp-project-title { font-size: 15px; font-weight: 600; color: var(--accent-text, #e8c060); }
.isp-project-meta { font-size: 12px; opacity: 0.7; }
.isp-project-actions { display: flex; gap: 6px; }
.isp-btn-sm { font-size: 12px; padding: 4px 10px; }
.isp-btn-danger { color: var(--danger); }
.isp-logline-view { font-size: 13px; opacity: 0.8; margin: 8px 0 0; font-style: italic; }
.isp-tabs { display: flex; gap: 4px; margin: 12px 0; border-bottom: 1px solid var(--hf-border, rgba(232, 192, 96, 0.18)); }
.isp-tab {
  font-size: 13px; padding: 6px 14px; cursor: pointer;
  background: transparent; border: none; border-bottom: 2px solid transparent; opacity: 0.65;
}
.isp-tab--active { opacity: 1; border-bottom-color: var(--accent, #e8c060); color: var(--accent-text, #e8c060); }
.isp-inline-form { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-bottom: 10px; }
.isp-hint { font-size: 12px; opacity: 0.6; padding: 6px 0; }
.isp-beat-list, .isp-scene-list, .isp-insp-list { display: flex; flex-direction: column; gap: 8px; }
.isp-beat { display: flex; align-items: flex-start; gap: 10px; padding: 8px; border-radius: 8px; background: var(--hf-surface-soft, rgba(255, 255, 255, 0.03)); }
.isp-beat-no {
  flex: 0 0 24px; height: 24px; line-height: 24px; text-align: center;
  border-radius: 50%; font-size: 12px; background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.15); color: var(--accent-text, #e8c060);
}
.isp-beat-body { flex: 1 1 auto; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.isp-beat-title, .isp-beat-note {
  width: 100%; background: transparent; border: none; border-bottom: 1px solid transparent;
  color: inherit; font-size: 13px; padding: 2px 0;
}
.isp-beat-title { font-weight: 500; }
.isp-beat-note { font-size: 12px; opacity: 0.75; }
.isp-beat-title:focus, .isp-beat-note:focus { outline: none; border-bottom-color: var(--accent, #e8c060); }
.isp-beat-source { font-size: 11px; opacity: 0.55; }
.isp-row-actions { display: flex; gap: 2px; flex: 0 0 auto; }
.isp-icon-btn { font-size: 12px; padding: 2px 7px; min-width: 26px; }
.isp-icon-btn--to-scene { color: var(--accent-text, #e8c060); }
.isp-scene { padding: 10px; border-radius: 8px; border: 1px solid var(--hf-border, rgba(232, 192, 96, 0.14)); }
.isp-scene-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 8px; }
.isp-scene-no { font-size: 12px; opacity: 0.7; white-space: nowrap; }
.isp-scene-title { flex: 1 1 140px; min-width: 0; font-size: 14px; font-weight: 500; background: transparent; border: none; border-bottom: 1px solid transparent; color: inherit; }
.isp-scene-title:focus { outline: none; border-bottom-color: var(--accent, #e8c060); }
.isp-scene-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.isp-field { display: flex; flex-direction: column; gap: 3px; font-size: 12px; }
.isp-field--full { grid-column: 1 / -1; }
.isp-field > span { opacity: 0.7; }
.isp-field input, .isp-field textarea {
  width: 100%; box-sizing: border-box; background: rgba(var(--hf-ink-gray-255-255-255-rgb), 0.04);
  border: 1px solid var(--hf-border, rgba(232, 192, 96, 0.14)); border-radius: 6px;
  color: inherit; font-size: 13px; padding: 5px 8px; font-family: inherit; resize: vertical;
}
.isp-field input:focus, .isp-field textarea:focus { outline: none; border-color: var(--accent, #e8c060); }
.isp-beat-links { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 10px; }
.isp-beat-links-label { font-size: 12px; opacity: 0.7; }
.isp-beat-chip { font-size: 11px; padding: 2px 8px; border-radius: 10px; cursor: pointer; opacity: 0.5; border: 1px solid var(--hf-border, rgba(232, 192, 96, 0.18)); background: transparent; color: inherit; }
.isp-beat-chip--on { opacity: 1; color: var(--accent-text, #e8c060); border-color: var(--accent, #e8c060); }
.isp-insp { display: flex; align-items: center; gap: 10px; padding: 8px; border-radius: 8px; background: var(--hf-surface-soft, rgba(255, 255, 255, 0.03)); }
.isp-insp-body { flex: 1 1 auto; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.isp-insp-title { font-size: 13px; font-weight: 500; }
.isp-insp-content { font-size: 12px; opacity: 0.75; }
.isp-insp-source { font-size: 11px; opacity: 0.55; }
.isp-toast {
  position: sticky; bottom: 12px; margin-top: 12px; padding: 8px 14px;
  border-radius: 8px; text-align: center; font-size: 13px;
  background: rgba(var(--hf-ink-warm-232-192-96-rgb), 0.16); color: var(--accent-text, #e8c060);
}

@media (max-width: 640px) {
  .isp-scene-grid { grid-template-columns: 1fr; }
  .isp-field--full { grid-column: auto; }
  .isp-create .form-input { flex: 1 1 100%; }
}
</style>
