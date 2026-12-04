// ============================================================
// 匠庐 · 灵感整理剧本引擎
// 灵感速记 → 节拍卡 → 分场剧本，本地闭环
// 市面借鉴：flomo 卡片速记 / 幕布大纲分层 / 剧云节拍卡+分场
// ============================================================

import { ref, computed } from 'vue'
import { storage } from '../../engine/storage'
import { getLocalDateKey } from '../../utils/time'

// ============================================================
// 类型定义
// ============================================================

/** 节拍卡：从灵感提炼出的故事节点 */
export interface ScriptBeat {
  id: string
  /** 节拍标题 */
  label: string
  /** 节拍内容 */
  note: string
  /** 来源灵感 id（若由灵感转化） */
  sourceInspirationId?: string
  /** 来源灵感标题快照（灵感删除后仍可追溯） */
  sourceTitle?: string
}

/** 分场：剧本的一场戏 */
export interface ScriptScene {
  id: string
  /** 场次标题 */
  title: string
  /** 时间（如 黄昏 / 次日清晨） */
  time: string
  /** 地点 */
  location: string
  /** 出场人物 */
  characters: string
  /** 梗概 */
  synopsis: string
  /** 对白/关键动作 */
  dialogue: string
  /** 关联的节拍卡 id */
  beatIds: string[]
}

/** 剧本项目 */
export interface ScriptProject {
  id: string
  title: string
  /** 一句话梗概 */
  logline: string
  beats: ScriptBeat[]
  scenes: ScriptScene[]
  createdAt: string
  updatedAt: string
}

/** 导出结果 */
export interface ScriptExportResult {
  content: string
  filename: string
  charCount: number
}

// ============================================================
// 存储键
// ============================================================

const PROJECTS_KEY = 'hf:craft:script-projects'
const ENABLED_KEY = 'hf:craft:script-on'

// ============================================================
// 引擎
// ============================================================

export function useInspirationScript() {
  const enabled = ref<boolean>(loadEnabled())
  const projects = ref<ScriptProject[]>(loadProjects())

  // ---- 持久化（fail-soft） ----

  function loadEnabled(): boolean {
    try {
      const raw = storage.getKV<string>(ENABLED_KEY, '')
      if (raw === '') return true // 默认开
      return raw === 'true'
    } catch { return true }
  }

  function saveEnabled() {
    storage.setKV(ENABLED_KEY, String(enabled.value))
  }

  function loadProjects(): ScriptProject[] {
    try {
      const raw = storage.getKV<string>(PROJECTS_KEY, '[]')
      const parsed = JSON.parse(raw)
      return normalizeProjects(parsed)
    } catch { return [] }
  }

  function saveProjects() {
    storage.setKV(PROJECTS_KEY, JSON.stringify(projects.value))
  }

  /** 容错规整：老数据缺字段补默认值，防渲染崩溃 */
  function normalizeProjects(parsed: unknown): ScriptProject[] {
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object')
      .map(p => ({
        id: String(p.id ?? genId('proj')),
        title: String(p.title ?? '未命名剧本'),
        logline: String(p.logline ?? ''),
        beats: Array.isArray(p.beats)
          ? p.beats.filter((b): b is Record<string, unknown> => !!b && typeof b === 'object').map(b => ({
              id: String(b.id ?? genId('beat')),
              label: String(b.label ?? ''),
              note: String(b.note ?? ''),
              sourceInspirationId: b.sourceInspirationId ? String(b.sourceInspirationId) : undefined,
              sourceTitle: b.sourceTitle ? String(b.sourceTitle) : undefined,
            }))
          : [],
        scenes: Array.isArray(p.scenes)
          ? p.scenes.filter((s): s is Record<string, unknown> => !!s && typeof s === 'object').map(s => ({
              id: String(s.id ?? genId('scene')),
              title: String(s.title ?? ''),
              time: String(s.time ?? ''),
              location: String(s.location ?? ''),
              characters: String(s.characters ?? ''),
              synopsis: String(s.synopsis ?? ''),
              dialogue: String(s.dialogue ?? ''),
              beatIds: Array.isArray(s.beatIds) ? s.beatIds.map(String) : [],
            }))
          : [],
        createdAt: String(p.createdAt ?? new Date().toISOString()),
        updatedAt: String(p.updatedAt ?? new Date().toISOString()),
      }))
  }

  // ---- 开关 ----

  function setEnabled(value: boolean) {
    enabled.value = value
    saveEnabled()
  }

  function toggleEnabled() {
    setEnabled(!enabled.value)
  }

  // ---- 项目 CRUD ----

  function createProject(title: string, logline = ''): ScriptProject {
    const now = new Date().toISOString()
    const project: ScriptProject = {
      id: genId('proj'),
      title: title.trim() || '未命名剧本',
      logline: logline.trim(),
      beats: [],
      scenes: [],
      createdAt: now,
      updatedAt: now,
    }
    projects.value.unshift(project)
    saveProjects()
    return project
  }

  function updateProjectMeta(id: string, patch: { title?: string; logline?: string }): boolean {
    const project = projects.value.find(p => p.id === id)
    if (!project) return false
    if (patch.title !== undefined) project.title = patch.title.trim() || '未命名剧本'
    if (patch.logline !== undefined) project.logline = patch.logline.trim()
    project.updatedAt = new Date().toISOString()
    saveProjects()
    return true
  }

  function deleteProject(id: string): boolean {
    const idx = projects.value.findIndex(p => p.id === id)
    if (idx < 0) return false
    projects.value.splice(idx, 1)
    saveProjects()
    return true
  }

  function getProject(id: string): ScriptProject | undefined {
    return projects.value.find(p => p.id === id)
  }

  // ---- 节拍卡 ----

  /** 新增节拍卡，可从灵感转化 */
  function addBeat(
    projectId: string,
    input: { label: string; note?: string; sourceInspirationId?: string; sourceTitle?: string },
  ): boolean {
    const project = getProject(projectId)
    if (!project || !input.label.trim()) return false
    project.beats.push({
      id: genId('beat'),
      label: input.label.trim().slice(0, 60),
      note: (input.note ?? '').trim(),
      sourceInspirationId: input.sourceInspirationId,
      sourceTitle: input.sourceTitle,
    })
    project.updatedAt = new Date().toISOString()
    saveProjects()
    return true
  }

  function updateBeat(projectId: string, beatId: string, patch: { label?: string; note?: string }): boolean {
    const project = getProject(projectId)
    const beat = project?.beats.find(b => b.id === beatId)
    if (!beat) return false
    if (patch.label !== undefined) beat.label = patch.label.trim().slice(0, 60)
    if (patch.note !== undefined) beat.note = patch.note.trim()
    project!.updatedAt = new Date().toISOString()
    saveProjects()
    return true
  }

  function removeBeat(projectId: string, beatId: string): boolean {
    const project = getProject(projectId)
    if (!project) return false
    const idx = project.beats.findIndex(b => b.id === beatId)
    if (idx < 0) return false
    project.beats.splice(idx, 1)
    // 同步清理分场里对该节拍的引用
    for (const scene of project.scenes) {
      scene.beatIds = scene.beatIds.filter(id => id !== beatId)
    }
    project.updatedAt = new Date().toISOString()
    saveProjects()
    return true
  }

  /** 节拍卡上下移动：direction = -1 上移 / +1 下移 */
  function moveBeat(projectId: string, beatId: string, direction: -1 | 1): boolean {
    const project = getProject(projectId)
    if (!project) return false
    const idx = project.beats.findIndex(b => b.id === beatId)
    const target = idx + direction
    if (idx < 0 || target < 0 || target >= project.beats.length) return false
    const [item] = project.beats.splice(idx, 1)
    project.beats.splice(target, 0, item)
    project.updatedAt = new Date().toISOString()
    saveProjects()
    return true
  }

  // ---- 分场 ----

  /** 由节拍卡生成一场戏的草稿（携带节拍引用） */
  function addSceneFromBeat(projectId: string, beatId: string): boolean {
    const project = getProject(projectId)
    const beat = project?.beats.find(b => b.id === beatId)
    if (!project || !beat) return false
    project.scenes.push({
      id: genId('scene'),
      title: beat.label,
      time: '',
      location: '',
      characters: '',
      synopsis: beat.note,
      dialogue: '',
      beatIds: [beat.id],
    })
    project.updatedAt = new Date().toISOString()
    saveProjects()
    return true
  }

  function addScene(projectId: string): boolean {
    const project = getProject(projectId)
    if (!project) return false
    project.scenes.push({
      id: genId('scene'),
      title: `第 ${project.scenes.length + 1} 场`,
      time: '',
      location: '',
      characters: '',
      synopsis: '',
      dialogue: '',
      beatIds: [],
    })
    project.updatedAt = new Date().toISOString()
    saveProjects()
    return true
  }

  function updateScene(
    projectId: string,
    sceneId: string,
    patch: Partial<Omit<ScriptScene, 'id' | 'beatIds'>>,
  ): boolean {
    const project = getProject(projectId)
    const scene = project?.scenes.find(s => s.id === sceneId)
    if (!scene || !project) return false
    for (const key of ['title', 'time', 'location', 'characters', 'synopsis', 'dialogue'] as const) {
      if (patch[key] !== undefined) scene[key] = patch[key]!.trim()
    }
    project.updatedAt = new Date().toISOString()
    saveProjects()
    return true
  }

  function removeScene(projectId: string, sceneId: string): boolean {
    const project = getProject(projectId)
    if (!project) return false
    const idx = project.scenes.findIndex(s => s.id === sceneId)
    if (idx < 0) return false
    project.scenes.splice(idx, 1)
    project.updatedAt = new Date().toISOString()
    saveProjects()
    return true
  }

  function moveScene(projectId: string, sceneId: string, direction: -1 | 1): boolean {
    const project = getProject(projectId)
    if (!project) return false
    const idx = project.scenes.findIndex(s => s.id === sceneId)
    const target = idx + direction
    if (idx < 0 || target < 0 || target >= project.scenes.length) return false
    const [item] = project.scenes.splice(idx, 1)
    project.scenes.splice(target, 0, item)
    project.updatedAt = new Date().toISOString()
    saveProjects()
    return true
  }

  /** 关联/取消关联节拍卡到分场 */
  function toggleSceneBeat(projectId: string, sceneId: string, beatId: string): boolean {
    const project = getProject(projectId)
    const scene = project?.scenes.find(s => s.id === sceneId)
    if (!scene || !project) return false
    const idx = scene.beatIds.indexOf(beatId)
    if (idx >= 0) scene.beatIds.splice(idx, 1)
    else scene.beatIds.push(beatId)
    project.updatedAt = new Date().toISOString()
    saveProjects()
    return true
  }

  // ---- 导出 ----

  /** 导出剧本项目为 Markdown 文本 */
  function exportMarkdown(projectId: string): ScriptExportResult | null {
    const project = getProject(projectId)
    if (!project) return null

    const lines: string[] = []
    lines.push(`# ${project.title}`)
    lines.push('')
    if (project.logline.trim()) {
      lines.push(`> ${project.logline.trim()}`)
      lines.push('')
    }
    lines.push(`> 节拍 ${project.beats.length} · 分场 ${project.scenes.length} · 导出于 ${getLocalDateKey()}`)
    lines.push('')

    if (project.beats.length > 0) {
      lines.push('## 节拍卡')
      lines.push('')
      project.beats.forEach((beat, idx) => {
        lines.push(`${idx + 1}. **${beat.label}**${beat.note ? ` — ${beat.note}` : ''}`)
      })
      lines.push('')
    }

    if (project.scenes.length > 0) {
      lines.push('## 分场剧本')
      lines.push('')
      project.scenes.forEach((scene, idx) => {
        lines.push(`### 第 ${idx + 1} 场 · ${scene.title || '无题'}`)
        const meta: string[] = []
        if (scene.time.trim()) meta.push(`时间：${scene.time.trim()}`)
        if (scene.location.trim()) meta.push(`地点：${scene.location.trim()}`)
        if (scene.characters.trim()) meta.push(`人物：${scene.characters.trim()}`)
        if (meta.length > 0) {
          lines.push('')
          lines.push(meta.join(' · '))
        }
        if (scene.synopsis.trim()) {
          lines.push('')
          lines.push(scene.synopsis.trim())
        }
        if (scene.dialogue.trim()) {
          lines.push('')
          lines.push(scene.dialogue.trim())
        }
        lines.push('')
      })
    }

    const content = lines.join('\n').trimEnd() + '\n'
    const safe = project.title.replace(/[<>:"/\\|?*]/g, '').replace(/\s+/g, '-').slice(0, 40) || '剧本'
    return {
      content,
      filename: `${safe}-${getLocalDateKey()}.md`,
      charCount: content.length,
    }
  }

  // ---- 统计 ----

  const projectCount = computed(() => projects.value.length)
  const totalBeats = computed(() => projects.value.reduce((sum, p) => sum + p.beats.length, 0))
  const totalScenes = computed(() => projects.value.reduce((sum, p) => sum + p.scenes.length, 0))

  return {
    enabled,
    projects,
    projectCount,
    totalBeats,
    totalScenes,
    setEnabled,
    toggleEnabled,
    createProject,
    updateProjectMeta,
    deleteProject,
    getProject,
    addBeat,
    updateBeat,
    removeBeat,
    moveBeat,
    addScene,
    addSceneFromBeat,
    updateScene,
    removeScene,
    moveScene,
    toggleSceneBeat,
    exportMarkdown,
  }
}

// ============================================================
// 内部工具
// ============================================================

function genId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}
