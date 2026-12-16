<!--
  知识炼金 · 一键把任意内容变成思维导图 / 知识图谱 / 知识卡 / 书架
  - 输入：贴文本/Markdown、贴链接、本地 md/txt 路径、图片 OCR
  - 输出：勾选后显式提交到各真源（默认全关，零行为变化）
  - 全部本地处理；OCR 需用户主动开启，资源在 public/ocr/
-->
<script setup lang="ts">
import { computed, ref } from 'vue'
import EmptyState from '../EmptyState.vue'
import {
  alchemize,
  commitArtifacts,
  ingest,
  ingestFileContent,
  ingestOcrText,
  isOcrEnabled,
  isLocalTextFile,
  recognizeImages,
  setOcrEnabled,
  OCR_LANG_LABELS,
  getOcrLang,
  setOcrLang,
  EMPTY_TARGETS,
} from '../../modules/knowledge/alchemy'
import type { AlchemyArtifacts, ArtifactTargets, OcrInput, OcrLang, SourceDoc } from '../../modules/knowledge/alchemy'

const input = ref('')
const busy = ref(false)
const msg = ref('')
const err = ref('')
const doc = ref<SourceDoc | null>(null)
const artifacts = ref<AlchemyArtifacts | null>(null)
const targets = ref<ArtifactTargets>({ ...EMPTY_TARGETS })
interface CreatedSummary {
  mindMapId?: string
  nodeIds: string[]
  relationIds: string[]
  cardIds: string[]
  articleId?: string
}
const resultCreated = ref<CreatedSummary | null>(null)
const resultErrors = ref<string[]>([])
const committed = ref(false)

/** 当前输入形态（给 UI 提示用） */
const inputKind = computed(() => {
  const s = input.value.trim()
  if (!s) return 'empty'
  if (/^https?:\/\//i.test(s)) return 'url'
  if (isLocalTextFile(s) && !s.includes('\n')) return 'file'
  return 'text'
})

const kindLabel: Record<string, string> = {
  empty: '等待输入',
  url: '公众号 / 网页链接',
  file: '本地 md / txt',
  text: '文本 / Markdown',
}

const ocrOn = ref(isOcrEnabled())
/** 与著书台共用同一份识别类型设置，手写/竖排在这里也要能选 */
const ocrLang = ref<OcrLang>(getOcrLang())
const langItems = (Object.entries(OCR_LANG_LABELS) as Array<[OcrLang, string]>)
  .map(([key, label]) => ({ key, label }))
/** textarea 原文（每行一个路径），解析交给 splitImagePaths */
const imagePathsText = ref('')
const textFileInput = ref<HTMLInputElement | null>(null)
const imageFileInput = ref<HTMLInputElement | null>(null)
const pickedImages = ref<File[]>([])

function splitImagePaths(): string[] {
  return imagePathsText.value.split('\n').map((s) => s.trim()).filter(Boolean)
}

function toggleOcr() {
  ocrOn.value = !ocrOn.value
  setOcrEnabled(ocrOn.value)
  msg.value = ocrOn.value ? '图片文字识别已开启（本地处理）' : '图片文字识别已关闭'
}

/** 第一步：炼化（只提取，不写库） */
async function doRefine() {
  busy.value = true
  msg.value = ''
  err.value = ''
  doc.value = null
  artifacts.value = null
  resultCreated.value = null
  committed.value = false
  try {
    const r = await ingest(input.value)
    if (!r.ok) {
      err.value = r.reason
      return
    }
    doc.value = r.doc
    artifacts.value = alchemize(r.doc)
    msg.value = `已提取：${r.doc.title} · ${artifacts.value.outline.length} 大纲 / ${artifacts.value.entities.length} 实体 / ${artifacts.value.relations.length} 关系 / ${artifacts.value.cards.length} 卡片`
  } catch (e) {
    err.value = e instanceof Error ? e.message : String(e)
  } finally {
    busy.value = false
  }
}

/** 系统文件选择器：md/txt 内容直接在内存，无需再走 Rust 路径读取 */
async function onTextFilePicked(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  if (!file) return
  busy.value = true
  msg.value = ''
  err.value = ''
  try {
    const text = await file.text()
    const r = ingestFileContent(file.name, text)
    if (!r.ok) {
      err.value = r.reason
      return
    }
    input.value = text
    doc.value = r.doc
    artifacts.value = alchemize(r.doc)
    resultCreated.value = null
    resultErrors.value = []
    committed.value = false
    msg.value = `已读入 ${file.name} · ${artifacts.value.entities.length} 实体 / ${artifacts.value.cards.length} 卡片`
  } catch (e) {
    err.value = e instanceof Error ? e.message : String(e)
  } finally {
    target.value = ''
    busy.value = false
  }
}

/** 系统文件选择器：一次可选多张图片 */
function onImagesPicked(event: Event) {
  const target = event.target as HTMLInputElement
  pickedImages.value = Array.from(target.files ?? [])
  msg.value = pickedImages.value.length
    ? `已选 ${pickedImages.value.length} 张图片，点「识别所选图片」开始`
    : ''
  err.value = ''
  target.value = ''
}

/** OCR 公共回路：路径输入与文件选择器共用 */
async function runOcr(inputs: OcrInput[], labels: string[], origin: string) {
  busy.value = true
  msg.value = ''
  err.value = ''
  try {
    const r = await recognizeImages(inputs, ocrLang.value)
    if (!r.ok) {
      err.value = r.error ?? 'OCR 未识别到文字'
      if (r.errors.length) err.value += `（${r.errors.join('；')}）`
      return
    }
    const ingested = ingestOcrText(r.text, labels, origin)
    if (!ingested.ok) {
      err.value = ingested.reason
      return
    }
    doc.value = ingested.doc
    artifacts.value = alchemize(ingested.doc)
    resultCreated.value = null
    resultErrors.value = []
    committed.value = false
    msg.value = `OCR 完成（${r.elapsedMs}ms，置信度 ${r.confidence}%）· ${r.text.length} 字 · ${artifacts.value.entities.length} 实体 / ${artifacts.value.cards.length} 卡片`
  } catch (e) {
    err.value = e instanceof Error ? e.message : String(e)
  } finally {
    busy.value = false
  }
}

/** OCR 分支：把图片路径识别成文字再炼化 */
async function doOcrRefine() {
  const paths = splitImagePaths()
  if (!paths.length) {
    err.value = '请先填入图片路径（每行一个）或选择图片'
    return
  }
  await runOcr(paths, paths, 'ocr')
}

/** OCR 分支：直接识别系统选择器选中的图片文件 */
async function doPickedOcr() {
  if (!pickedImages.value.length) {
    err.value = '请先选择图片'
    return
  }
  await runOcr(pickedImages.value, pickedImages.value.map((f) => f.name), 'picker')
}

/** 第二步：提交勾选产物到真源 */
async function doCommit() {
  if (!doc.value || !artifacts.value) return
  const selected = Object.values(targets.value).some(Boolean)
  if (!selected) {
    err.value = '请至少勾选一种产物'
    return
  }
  busy.value = true
  err.value = ''
  try {
    const r = await commitArtifacts(doc.value, artifacts.value, targets.value)
    resultCreated.value = {
      mindMapId: r.created.mindMapId,
      nodeIds: r.created.nodeIds,
      relationIds: r.created.relationIds,
      cardIds: r.created.cardIds,
      articleId: r.created.articleId,
    }
    resultErrors.value = r.errors
    committed.value = true
    msg.value = `已生成：导图 ${r.created.mindMapId ? 1 : 0} · 图谱节点 ${r.created.nodeIds.length} · 关系 ${r.created.relationIds.length} · 知识卡 ${r.created.cardIds.length} · 书架 ${r.created.articleId ? 1 : 0}`
    if (r.errors.length) err.value = r.errors.join('；')
  } catch (e) {
    err.value = e instanceof Error ? e.message : String(e)
  } finally {
    busy.value = false
  }
}

function reset() {
  input.value = ''
  imagePathsText.value = ''
  pickedImages.value = []
  doc.value = null
  artifacts.value = null
  resultCreated.value = null
  resultErrors.value = []
  committed.value = false
  msg.value = ''
  err.value = ''
  targets.value = { ...EMPTY_TARGETS }
}

const targetItems: Array<{ key: keyof ArtifactTargets; label: string; desc: string }> = [
  { key: 'mindMap', label: '思维导图', desc: '大纲层级 → 可编辑导图' },
  { key: 'knowledgeGraph', label: '知识图谱', desc: '实体 + 关系 → 星图节点' },
  { key: 'cards', label: '知识卡', desc: '段落 → 可复读卡片' },
  { key: 'shelf', label: '书架收录', desc: '原文 → 藏书阁' },
]
</script>

<template>
  <section class="alchemy-panel" aria-label="知识炼金">
    <header class="alchemy-head">
      <div>
        <h2 class="alchemy-title">知识炼金</h2>
        <p class="alchemy-sub">链接 / 文字 / 文件 / 图片 → 思维导图 · 知识图谱 · 知识卡 · 书架</p>
      </div>
      <button type="button" class="alchemy-reset" @click="reset">清空</button>
    </header>

    <div class="alchemy-grid">
      <!-- 输入区 -->
      <div class="alchemy-col">
        <div class="alchemy-block">
          <div class="alchemy-block-head">
            <span class="alchemy-step">1</span>
            <span class="alchemy-block-title">投入内容</span>
            <span class="alchemy-kind">{{ kindLabel[inputKind] }}</span>
          </div>
          <textarea
            v-model="input"
            class="alchemy-input"
            rows="7"
            placeholder="粘贴公众号/网页链接、任意文字或 Markdown，或填本地 md/txt 路径…"
          ></textarea>
          <button type="button" class="alchemy-btn alchemy-btn-ghost" @click="textFileInput && textFileInput.click()">
            选择 md / txt 文件
          </button>
          <input
            ref="textFileInput"
            type="file"
            accept=".md,.markdown,.txt"
            class="alchemy-file-input"
            @change="onTextFilePicked"
          />
          <button type="button" class="alchemy-btn alchemy-btn-primary" :disabled="busy || !input.trim()" @click="doRefine">
            {{ busy ? '炼化中…' : '炼化提取' }}
          </button>
        </div>

        <div class="alchemy-block alchemy-ocr-block">
          <div class="alchemy-block-head">
            <span class="alchemy-step"> alt </span>
            <span class="alchemy-block-title">图片文字识别</span>
            <button type="button" class="alchemy-switch" :class="{ on: ocrOn }" :aria-pressed="ocrOn" @click="toggleOcr">
              {{ ocrOn ? '已开启' : '已关闭' }}
            </button>
          </div>
          <label class="alchemy-ocr-lang">
            <span>识别类型</span>
            <select v-model="ocrLang" class="alchemy-select" data-test="alchemy-ocr-lang" @change="setOcrLang(ocrLang)">
              <option v-for="it in langItems" :key="it.key" :value="it.key">{{ it.label }}</option>
            </select>
          </label>
          <span v-if="ocrLang === 'handwrite' || ocrLang === 'handwrite_vert'" class="alchemy-file-hint" data-test="alchemy-handwrite-note">
            手写增强首次识别需加载约 60MB 本地模型与运行时，仅本机运行
          </span>
          <div class="alchemy-file-row">
            <button type="button" class="alchemy-btn alchemy-btn-ghost" @click="imageFileInput && imageFileInput.click()">
              选择图片（可多选）
            </button>
            <button
              type="button"
              class="alchemy-btn alchemy-btn-ghost"
              :disabled="busy || !ocrOn || !pickedImages.length"
              @click="doPickedOcr"
            >
              识别所选图片
            </button>
          </div>
          <input
            ref="imageFileInput"
            type="file"
            accept="image/*"
            multiple
            class="alchemy-file-input"
            @change="onImagesPicked"
          />
          <span v-if="pickedImages.length" class="alchemy-file-hint">已选 {{ pickedImages.length }} 张</span>
          <textarea
            v-model="imagePathsText"
            class="alchemy-input alchemy-input-sm"
            rows="2"
            placeholder="高级：每行一个图片路径（库内相对路径 / data URL）"
          ></textarea>
          <button
            type="button"
            class="alchemy-btn"
            :disabled="busy || !ocrOn || !imagePathsText.trim()"
            @click="doOcrRefine"
          >
            {{ busy ? '识别中…' : 'OCR 炼化（路径）' }}
          </button>
        </div>
      </div>

      <!-- 产物区 -->
      <div class="alchemy-col">
        <div class="alchemy-block">
          <div class="alchemy-block-head">
            <span class="alchemy-step">2</span>
            <span class="alchemy-block-title">选择产物</span>
          </div>
          <div v-if="!artifacts" class="alchemy-empty">
            <EmptyState title="尚未炼化" hint="左侧投入内容并点「炼化提取」" />
          </div>
          <template v-else>
            <label v-for="item in targetItems" :key="item.key" class="alchemy-target">
              <input v-model="targets[item.key]" type="checkbox" />
              <span class="alchemy-target-text">
                <strong>{{ item.label }}</strong>
                <small>{{ item.desc }}</small>
              </span>
            </label>
            <button type="button" class="alchemy-btn alchemy-btn-primary" :disabled="busy || committed" @click="doCommit">
              {{ committed ? '已生成' : '一键生成' }}
            </button>
          </template>
        </div>

        <div v-if="artifacts" class="alchemy-block alchemy-preview">
          <div class="alchemy-block-head">
            <span class="alchemy-block-title">提取预览</span>
            <span v-if="artifacts.stats.degraded" class="alchemy-degraded">无标题层级，已降级提取</span>
          </div>
          <div class="alchemy-stats">
            <span>{{ artifacts.stats.chars }} 字</span>
            <span>{{ artifacts.outline.length }} 大纲</span>
            <span>{{ artifacts.entities.length }} 实体</span>
            <span>{{ artifacts.relations.length }} 关系</span>
            <span>{{ artifacts.cards.length }} 卡片</span>
          </div>
          <ul class="alchemy-entity-list">
            <li v-for="e in artifacts.entities.slice(0, 12)" :key="e.name">
              {{ e.name }} <small>×{{ e.count }}</small>
            </li>
          </ul>
          <div v-if="resultCreated" class="alchemy-result">
            导图 {{ resultCreated.mindMapId ? '✓' : '—' }}
            · 节点 {{ resultCreated.nodeIds.length }}
            · 卡片 {{ resultCreated.cardIds.length }}
          </div>
        </div>
      </div>
    </div>

    <p v-if="msg" class="alchemy-msg" role="status">{{ msg }}</p>
    <p v-if="err" class="alchemy-err" role="alert">{{ err }}</p>
  </section>
</template>

<style scoped>
.alchemy-panel { padding: var(--hf-s-md) 0; color: var(--text-primary); }
.alchemy-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--hf-s-md); margin-bottom: var(--hf-s-md); }
.alchemy-title { font-size: var(--hf-f-lg); font-weight: 600; margin: 0 0 4px; }
.alchemy-sub { font-size: var(--hf-f-xs); color: var(--text-secondary); margin: 0; }
.alchemy-reset, .alchemy-switch {
  border: 1px solid rgba(var(--accent-rgb), 0.24); background: transparent; color: var(--accent-text);
  border-radius: var(--hf-r-sm); padding: 4px 10px; font-size: var(--hf-f-xs); cursor: pointer;
}
.alchemy-switch.on { background: rgba(var(--accent-rgb), 0.16); }
.alchemy-grid { display: grid; grid-template-columns: 1fr 1fr; gap: var(--hf-s-md); }
.alchemy-col { display: flex; flex-direction: column; gap: var(--hf-s-md); min-width: 0; }
.alchemy-block { background: var(--card-bg); border: 1px solid rgba(var(--accent-rgb), 0.1); border-radius: var(--hf-r-md); padding: var(--hf-s-sm); }
.alchemy-block-head { display: flex; align-items: center; gap: 8px; margin-bottom: var(--hf-s-sm); }
.alchemy-step { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 50%; background: rgba(var(--accent-rgb), 0.16); color: var(--accent-text); font-size: var(--hf-f-xs); flex: none; }
.alchemy-block-title { font-size: var(--hf-f-sm); font-weight: 600; }
.alchemy-kind { margin-left: auto; font-size: var(--hf-f-xs); color: var(--text-secondary); }
.alchemy-input { width: 100%; box-sizing: border-box; resize: vertical; background: var(--bg-surface); color: var(--text-primary); border: 1px solid rgba(var(--accent-rgb), 0.16); border-radius: var(--hf-r-sm); padding: 10px; font-size: var(--hf-f-sm); font-family: inherit; }
.alchemy-input-sm { font-size: var(--hf-f-xs); }
.alchemy-btn { margin-top: var(--hf-s-sm); width: 100%; padding: 8px 12px; border-radius: var(--hf-r-sm); border: 1px solid rgba(var(--accent-rgb), 0.24); background: transparent; color: var(--text-primary); font-size: var(--hf-f-sm); cursor: pointer; }
.alchemy-btn-primary { background: rgba(var(--accent-rgb), 0.16); color: var(--accent-text); border-color: rgba(var(--accent-rgb), 0.32); }
.alchemy-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.alchemy-btn-ghost { color: var(--text-secondary); }
.alchemy-file-input { display: none; }
.alchemy-ocr-lang { display: flex; align-items: center; gap: 8px; margin-top: 8px; font-size: var(--hf-f-sm); color: var(--accent-text); }
.alchemy-select { flex: 1; min-width: 0; max-width: 220px; padding: 5px 8px; border-radius: var(--hf-r-sm); border: 1px solid var(--border-subtle); background: var(--bg-surface); color: var(--text-primary); }
.alchemy-file-row { display: flex; gap: 8px; }
.alchemy-file-row .alchemy-btn { margin-top: 0; }
.alchemy-file-hint { display: block; margin-top: 6px; font-size: var(--hf-f-xs); color: var(--accent-text); }
.alchemy-target { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid rgba(var(--accent-rgb), 0.08); cursor: pointer; }
.alchemy-target-text { display: flex; flex-direction: column; gap: 2px; }
.alchemy-target-text strong { font-size: var(--hf-f-sm); font-weight: 500; }
.alchemy-target-text small { font-size: var(--hf-f-xs); color: var(--text-secondary); }
.alchemy-empty { padding: var(--hf-s-md) 0; }
.alchemy-degraded { margin-left: auto; font-size: var(--hf-f-xs); color: var(--text-secondary); }
.alchemy-stats { display: flex; flex-wrap: wrap; gap: 8px; font-size: var(--hf-f-xs); color: var(--text-secondary); }
.alchemy-entity-list { display: flex; flex-wrap: wrap; gap: 6px; list-style: none; padding: 0; margin: var(--hf-s-sm) 0 0; }
.alchemy-entity-list li { border: 1px solid rgba(var(--accent-rgb), 0.16); border-radius: var(--hf-r-sm); padding: 2px 8px; font-size: var(--hf-f-xs); }
.alchemy-entity-list small { color: var(--text-secondary); }
.alchemy-result { margin-top: var(--hf-s-sm); font-size: var(--hf-f-xs); color: var(--accent-text); }
.alchemy-msg, .alchemy-err { margin: var(--hf-s-sm) 0 0; font-size: var(--hf-f-xs); }
.alchemy-msg { color: var(--accent-text); }
.alchemy-err { color: var(--danger-text, #d98c7a); }
@media (max-width: 767px) { .alchemy-grid { grid-template-columns: 1fr; } }
</style>
