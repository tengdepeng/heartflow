<template>
  <div class="pd-edit-mask" @click.stop.self="$emit('close')">
    <div class="pd-edit-card" role="dialog" aria-modal="true" aria-label="编辑照片">
      <div class="pd-edit-head">
        <span class="pd-edit-title">✎ 编辑照片</span>
        <button class="pd-edit-x" data-test="pd-edit-close" @click="$emit('close')" aria-label="关闭照片编辑"><UiIcon name="close" /></button>
      </div>

      <!-- 实时预览：用 CSS transform / filter 模拟旋转·翻转·滤镜，无需 canvas -->
      <div class="pd-edit-preview">
        <!-- D1：blend<1 时先铺无滤镜原图，再以 opacity=blend 叠滤镜层（与导出叠层等价） -->
        <img
          v-if="blendBelowOne"
          class="pd-edit-img pd-edit-img-orig"
          :src="image"
          alt="原图"
          :style="previewBaseStyle"
        />
        <img
          class="pd-edit-img"
          :src="image"
          alt="编辑预览"
          :style="previewStyle"
          @load="onPreviewLoad"
        />
        <!-- D4：标注覆盖层（viewBox 0~1000，归一化坐标；不随 transform/crop 变换） -->
        <svg
          class="pd-ann-overlay"
          data-test="pd-ann-overlay"
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          @pointerdown="onAnnPointerDown"
          @pointermove="onAnnPointerMove"
          @pointerup="onAnnPointerUp"
          @pointercancel="onAnnPointerCancel"
        >
          <template v-for="(a, i) in local.annotations ?? []" :key="i">
            <polyline v-if="a.kind === 'path'" :points="pathPoints(a)" fill="none"
              :stroke="a.color" :stroke-width="a.width" stroke-linecap="round" stroke-linejoin="round" />
            <text v-else-if="a.kind === 'text'" :x="vb(a.x)" :y="vb(a.y)" :fill="a.color"
              :font-size="a.size">{{ a.text }}</text>
            <template v-else>
              <line :x1="vb(a.x1)" :y1="vb(a.y1)" :x2="vb(a.x2)" :y2="vb(a.y2)"
                :stroke="a.color" :stroke-width="a.width" stroke-linecap="round" />
              <polyline :points="arrowHeadPoints(a)" fill="none" :stroke="a.color"
                :stroke-width="a.width" stroke-linecap="round" />
            </template>
          </template>
          <!-- 正在采集中的草稿（涂鸦/箭头） -->
          <polyline v-if="draft && draft.length >= 2 && annTool === 'path'" :points="draftPoints"
            fill="none" :stroke="annColor" :stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
          <line v-if="draft && draft.length === 2 && annTool === 'arrow'" :x1="vb(draft[0].x)" :y1="vb(draft[0].y)"
            :x2="vb(draft[1].x)" :y2="vb(draft[1].y)" :stroke="annColor" :stroke-width="3" />
        </svg>
        <!-- D6：贴纸/相框覆盖层（pointer-events:none，不干扰 D4 采集；与导出同口径） -->
        <svg class="pd-stk-overlay" data-test="stk-overlay" viewBox="0 0 1000 1000" preserveAspectRatio="none">
          <template v-for="st in local.stickers ?? []" :key="st.id">
            <text v-if="st.kind === 'emoji' && st.symbol" :x="vb(st.x)" :y="vb(st.y)"
              :font-size="stickerFontSize(st)" :transform="stickerTransform(st)"
              text-anchor="middle" dominant-baseline="central">{{ st.symbol }}</text>
            <image v-else-if="st.kind === 'custom' && stickerSrcs[st.ref ?? '']"
              :href="stickerSrcs[st.ref ?? '']" :x="vb(st.x) - stickerHalf(st)" :y="vb(st.y) - stickerHalf(st)"
              :width="stickerSize(st)" :height="stickerSize(st)" :transform="stickerTransform(st)" />
          </template>
          <template v-if="local.frame">
            <rect v-if="local.frame.style !== 'polaroid'" x="4" y="4" width="992" height="992" fill="none"
              :stroke="local.frame.color ?? '#ffffff'" :stroke-width="frameStroke(local.frame.style)" />
            <template v-else>
              <rect x="0" y="0" width="1000" height="50" :fill="local.frame.color ?? '#ffffff'" />
              <rect x="0" y="0" width="50" height="1000" :fill="local.frame.color ?? '#ffffff'" />
              <rect x="950" y="0" width="50" height="1000" :fill="local.frame.color ?? '#ffffff'" />
              <rect x="0" y="850" width="1000" height="150" :fill="local.frame.color ?? '#ffffff'" />
            </template>
          </template>
        </svg>
      </div>

      <p class="pd-ann-hint" data-test="pd-ann-hint">标注画在编辑后的画面上；如需裁剪/旋转，建议先完成编辑再加标注。</p>

      <div class="pd-edit-row">
        <button class="hf-btn" data-test="pd-edit-rotate" @click="rotate">↻ 旋转 90°</button>
        <button class="hf-btn" data-test="pd-edit-flip" @click="flip">↔ 水平翻转</button>
      </div>

      <div class="pd-edit-filters">
        <button
          v-for="(label, id) in filters"
          :key="id"
          class="pd-edit-filter"
          :class="{ active: local.filter === id }"
          :data-test="`pd-edit-filter-${id}`"
          @click="applyFilter(id)"
        >{{ label }}</button>
      </div>

      <!-- D2：比例裁剪预设（只写参数，reset 或「自由」即还原原图） -->
      <div class="pd-edit-row pd-edit-crops">
        <button v-for="p in cropPresets" :key="p.id" class="pd-edit-filter"
          :class="{ active: cropPreset === p.id }" :data-test="`pd-edit-crop-${p.id}`"
          @click="applyCrop(p.id)">{{ p.label }}</button>
      </div>

      <!-- D3：基础调整滑杆 -->
      <div class="pd-edit-adjust">
        <label v-for="a in adjustDefs" :key="a.id" class="pd-edit-adjust-row">
          <span>{{ a.label }}</span>
          <input type="range" :min="a.min" :max="a.max" :step="a.step"
            :data-test="`pd-edit-adjust-${a.id}`"
            :value="local.adjust?.[a.id] ?? DEFAULT_ADJUST[a.id]"
            @change="onAdjust(a.id, ($event.target as HTMLInputElement).value)" />
          <b>{{ (local.adjust?.[a.id] ?? DEFAULT_ADJUST[a.id]).toFixed(2) }}</b>
        </label>
      </div>

      <!-- D1：滤镜强度 / 覆盖度（0~1，step 0.02；默认 1 = 现有行为） -->
      <div class="pd-edit-adjust">
        <label class="pd-edit-adjust-row">
          <span>滤镜强度</span>
          <input type="range" min="0" max="1" step="0.02"
            data-test="pd-edit-intensity"
            :value="local.filterIntensity ?? 1"
            @change="onIntensity(($event.target as HTMLInputElement).value)" />
          <b>{{ (local.filterIntensity ?? 1).toFixed(2) }}</b>
        </label>
        <label class="pd-edit-adjust-row">
          <span>原图混合</span>
          <input type="range" min="0" max="1" step="0.02"
            data-test="pd-edit-blend"
            :value="local.filterBlend ?? 1"
            @change="onBlend(($event.target as HTMLInputElement).value)" />
          <b>{{ (local.filterBlend ?? 1).toFixed(2) }}</b>
        </label>
      </div>

      <!-- D1：自定义滤镜预设（白名单校验，本地 KV） -->
      <div class="pd-edit-presets" data-test="pd-edit-preset-list">
        <div class="pd-edit-preset-add">
          <input type="text" class="pd-edit-preset-input" placeholder="名称"
            data-test="pd-edit-preset-name" :value="presetName" @input="presetName = ($event.target as HTMLInputElement).value" />
          <input type="text" class="pd-edit-preset-input" placeholder="CSS 滤镜，如 sepia(0.4)"
            data-test="pd-edit-preset-css" :value="presetCss" @input="presetCss = ($event.target as HTMLInputElement).value" />
          <button class="hf-btn" data-test="pd-edit-preset-add" @click="onAddPreset">＋预设</button>
        </div>
        <p v-if="presetError" class="pd-edit-preset-error" data-test="pd-edit-preset-error">{{ presetError }}</p>
        <div v-for="p in customPresets" :key="p.id" class="pd-edit-preset-item">
          <span>{{ p.label }}</span>
          <button class="pd-edit-preset-del" :data-test="`pd-edit-preset-del-${p.id}`"
            @click="onDeletePreset(p.id)" aria-label="删除预设">×</button>
        </div>
      </div>

      <!-- D4：标注工具（涂鸦 / 文字 / 箭头） -->
      <div class="pd-ann-tools" data-test="pd-ann-tools">
        <div class="pd-ann-row">
          <button v-for="t in annToolDefs" :key="t.id" class="pd-edit-filter"
            :class="{ active: annTool === t.id }" :data-test="`pd-ann-tool-${t.id}`"
            @click="annTool = t.id">{{ t.label }}</button>
        </div>
        <div class="pd-ann-row pd-ann-colors">
          <button v-for="color in annotationColorPalette" :key="color" class="pd-ann-color"
            :class="{ active: annColor === color }" :style="{ background: color }"
            :data-test="`pd-ann-color-${color}`" :aria-label="`颜色 ${color}`"
            @click="annColor = color"></button>
        </div>
        <div class="pd-ann-row" v-if="annTool === 'text'">
          <input type="text" class="pd-edit-preset-input" placeholder="输入文字后点画面放置"
            data-test="pd-ann-text" :value="annText" @input="annText = ($event.target as HTMLInputElement).value" />
        </div>
        <p class="pd-ann-tip">{{ annTip }}</p>
        <div class="pd-ann-list" data-test="pd-ann-list">
          <div v-if="!local.annotations || !local.annotations.length" class="pd-ann-empty" data-test="pd-ann-empty">暂无标注</div>
          <div v-for="(a, i) in local.annotations ?? []" :key="i" class="pd-ann-item">
            <span>{{ annLabel(a) }}</span>
            <button class="pd-edit-preset-del" :data-test="`pd-ann-del-${i}`"
              @click="onDeleteAnnotation(i)" aria-label="删除标注">×</button>
          </div>
        </div>
        <button class="hf-btn pd-ghost" data-test="pd-ann-clear" :disabled="!local.annotations || !local.annotations.length"
          @click="onClearAnnotations">清空标注</button>
      </div>

      <!-- D6：贴纸 / 相框（内置 emoji + 自定义 idb: 贴纸 + 相框样式） -->
      <div class="pd-stk-tools" data-test="stk-tools">
        <span class="pd-stk-label">内置贴纸</span>
        <div class="pd-stk-emojis">
          <button v-for="(sym, i) in BUILTIN_STICKERS" :key="i" class="pd-stk-emoji"
            :data-test="`stk-builtin-${i}`" @click="onAddBuiltin(sym)">{{ sym }}</button>
        </div>
        <span class="pd-stk-label">相框</span>
        <div class="pd-stk-row">
          <button v-for="f in FRAME_STYLES" :key="f.id" class="pd-edit-filter"
            :class="{ active: local.frame?.style === f.id }" :data-test="`stk-frame-${f.id}`"
            @click="onFrame(f.id)">{{ f.label }}</button>
        </div>
        <span class="pd-stk-label">自定义贴纸（本地图片，本体进本机库）</span>
        <input type="file" accept="image/*" class="pd-stk-upload" data-test="stk-upload" @change="onStickerUpload" />
        <p v-if="stickerError" class="pd-edit-preset-error" data-test="stk-error">{{ stickerError }}</p>
        <div class="pd-ann-list" data-test="stk-list">
          <div v-if="!local.stickers || !local.stickers.length" class="pd-ann-empty" data-test="stk-empty">暂无贴纸</div>
          <div v-for="(st, i) in local.stickers ?? []" :key="st.id" class="pd-ann-item">
            <span>{{ st.kind === 'emoji' ? `贴纸 ${st.symbol}` : '自定义贴纸' }}</span>
            <button class="pd-edit-preset-del" :data-test="`stk-del-${i}`"
              @click="onDeleteSticker(i)" aria-label="删除贴纸">×</button>
          </div>
        </div>
        <button class="hf-btn pd-ghost" data-test="stk-clear"
          :disabled="(!local.stickers || !local.stickers.length) && !local.frame"
          @click="onClearStickers">清空贴纸/相框</button>
      </div>

      <div class="pd-edit-row">
        <button class="hf-btn pd-ghost" data-test="pd-edit-reset" @click="reset">重置</button>
        <button class="hf-btn hf-btn--primary" data-test="pd-edit-done" @click="$emit('close')">完成</button>
      </div>

      <p class="pd-edit-note">🔒 所有处理都在本机完成，照片不离开设备。</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import type { IPhotoImageEdit } from '../modules/anchor/photo-diary'
import {
  normalizeEdit,
  editToCssFilter,
  cropRectForPreset,
  setCrop,
  setAdjust,
  setFilterIntensity,
  setFilterBlend,
  normalizeFilterBlend,
  normalizeAnnotations,
  normalizeStickers,
  normalizeFrame,
  annotationColorPalette,
  ANNOTATION_LIMITS,
  BUILTIN_STICKERS,
  FRAME_STYLES,
  STICKER_LIMITS,
  DEFAULT_ADJUST,
  FILTER_PRESETS,
  FILTER_LABELS,
  type CropPreset,
  type PhotoAnnotation,
  type PhotoPoint,
  type PhotoSticker,
  type FrameStyle,
} from '../modules/anchor/photo-edit'
import { putMediaBlob, IDB_PREFIX } from '../modules/settings/media-blob-store'
import { resolveStickerSources } from '../modules/anchor/photo-sticker-resolve'
import {
  loadPhotoFilterPresets,
  addFilterPreset,
  deleteFilterPreset,
  presetsToCssMap,
  type FilterPreset,
} from '../modules/anchor/photo-filter-presets'
import type { TPhotoEditOp } from '../modules/anchor/photo-diary'
import { useEscapeDismiss } from '../composables/useEscapeDismiss'
import { useBodyScrollLock } from '../composables/useBodyScrollLock'

const props = defineProps<{
  date: string
  index: number
  image: string
  thumb: string
  edit: IPhotoImageEdit
}>()

const emit = defineEmits<{
  (e: 'edit', payload: { date: string; index: number; op: TPhotoEditOp; filter?: string }): void
  (e: 'edit-patch', payload: { date: string; index: number; patch: Partial<IPhotoImageEdit> }): void
  (e: 'close'): void
}>()

// 本组件由父级 v-if 条件渲染 ⇒ 挂载即打开；Esc 关掉工具条（比它更下层的
// 查看器在栈里更靠前，故一次 Esc 只关最上层的工具条）
useEscapeDismiss(() => true, () => emit('close'))
useBodyScrollLock(() => true)

// 本地预览态：面板是持久化唯一真源（点一下 → emit → 面板 store 更新 →  prop 回传）；
// 这里本地乐观更新是为了「连点旋转」时预览不卡帧，watch 负责与 prop 最终对齐。
const local = reactive<IPhotoImageEdit>({ ...normalizeEdit(props.edit) })
watch(
  () => props.edit,
  v => {
    const n = normalizeEdit(v)
    Object.assign(local, n)
    if (!n.crop) delete local.crop
    if (!n.adjust) delete local.adjust
    if (n.filterIntensity === undefined) delete local.filterIntensity
    if (n.filterBlend === undefined) delete local.filterBlend
    if (n.annotations === undefined) delete local.annotations
    // D6：props 回传的编辑态若已不含贴纸/相框，本地乐观态必须同步删除；否则 reset/外部改动会残留。
    if (n.stickers === undefined) delete local.stickers
    if (n.frame === undefined) delete local.frame
    draft.value = []
    // D6：贴纸 idb: 引用解析后缓存 src（异步、不改 edits）
    void refreshStickerSrcs()
  },
  { deep: true },
)

// 内置 5 个 + 用户自定义预设（默认空 ⇒ 候选与旧版完全一致）
const customPresets = ref<FilterPreset[]>(loadPhotoFilterPresets().presets)
const filters = computed<Record<string, string>>(() => {
  const out: Record<string, string> = { ...FILTER_LABELS }
  for (const p of customPresets.value) out[p.id] = p.label
  return out
})
const cssMap = computed(() => presetsToCssMap({ version: 1, presets: customPresets.value }))
const presetName = ref('')
const presetCss = ref('')
const presetError = ref('')

// ---- D4：标注工具状态 ----
type AnnTool = 'path' | 'text' | 'arrow'
const annToolDefs: Array<{ id: AnnTool; label: string }> = [
  { id: 'path', label: '涂鸦' },
  { id: 'text', label: '文字' },
  { id: 'arrow', label: '箭头' },
]
const annTool = ref<AnnTool>('path')
const annColor = ref<string>(annotationColorPalette[0])
const annText = ref('')
const draft = ref<PhotoPoint[]>([])
const annTip = computed(() => {
  if (annTool.value === 'text') return '文字：输入内容后点画面放置标注'
  if (annTool.value === 'arrow') return '箭头：在画面上按下并拖到终点松开'
  return '涂鸦：在画面上按住拖动即可绘制'
})

/** SVG viewBox 是 0~1000，把 0~1 归一化坐标换到 viewBox 单位 */
const vb = (n: number): number => Math.round(n * 1000)
function pathPoints(a: Extract<PhotoAnnotation, { kind: 'path' }>): string {
  return a.points.map(p => `${vb(p.x)},${vb(p.y)}`).join(' ')
}
function arrowHeadPoints(a: Extract<PhotoAnnotation, { kind: 'arrow' }>): string {
  const x1 = vb(a.x1)
  const y1 = vb(a.y1)
  const x2 = vb(a.x2)
  const y2 = vb(a.y2)
  const angle = Math.atan2(y2 - y1, x2 - x1)
  const head = 28
  const p1 = `${Math.round(x2 - head * Math.cos(angle - Math.PI / 6))},${Math.round(y2 - head * Math.sin(angle - Math.PI / 6))}`
  const p2 = `${Math.round(x2 - head * Math.cos(angle + Math.PI / 6))},${Math.round(y2 - head * Math.sin(angle + Math.PI / 6))}`
  return `${x2},${y2} ${p1} ${x2},${y2} ${p2}`
}
const draftPoints = computed(() => draft.value.map(p => `${vb(p.x)},${vb(p.y)}`).join(' '))
function annLabel(a: PhotoAnnotation): string {
  if (a.kind === 'path') return `涂鸦 · ${a.points.length} 点`
  if (a.kind === 'text') return `文字 · ${a.text}`
  return '箭头'
}

/** 从 pointer 事件取画布归一化坐标（相对 overlay 元素矩形，clamp 0~1） */
function pointFromEvent(e: PointerEvent): PhotoPoint | null {
  const el = e.currentTarget as SVGElement | null
  if (!el || typeof el.getBoundingClientRect !== 'function') return null
  const rect = el.getBoundingClientRect()
  if (!rect.width || !rect.height) return null
  const clamp01 = (n: number): number => Math.min(1, Math.max(0, n))
  return {
    x: clamp01(Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 1000),
    y: clamp01(Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 1000),
  }
}

function commitAnnotations(next: PhotoAnnotation[]): void {
  const normalized = normalizeAnnotations(next)
  if (normalized) { local.annotations = normalized }
  else { delete local.annotations }
  emit('edit-patch', { date: props.date, index: props.index, patch: { annotations: normalized } })
}

function onAnnPointerDown(e: PointerEvent): void {
  const p = pointFromEvent(e)
  if (!p) return
  if (annTool.value === 'text') {
    const text = annText.value.trim()
    if (!text) return
    const ann: PhotoAnnotation = {
      kind: 'text', x: p.x, y: p.y, text: text.slice(0, ANNOTATION_LIMITS.maxTextLen),
      color: annColor.value, size: 16,
    }
    commitAnnotations([...(local.annotations ?? []), ann])
    return
  }
  draft.value = annTool.value === 'path' ? [p] : [p, p]
}

function onAnnPointerMove(e: PointerEvent): void {
  if (!draft.value.length) return
  const p = pointFromEvent(e)
  if (!p) return
  if (annTool.value === 'path') {
    const last = draft.value[draft.value.length - 1]
    if (last.x === p.x && last.y === p.y) return
    if (draft.value.length >= ANNOTATION_LIMITS.maxPoints) return
    draft.value = [...draft.value, p]
  } else {
    draft.value = [draft.value[0], p]
  }
}

function onAnnPointerUp(e: PointerEvent): void {
  if (!draft.value.length) return
  const p = pointFromEvent(e) ?? draft.value[draft.value.length - 1]
  if (annTool.value === 'path') {
    const pts = draft.value.length >= 2 ? draft.value : [draft.value[0], p]
    const ann: PhotoAnnotation = { kind: 'path', points: pts, color: annColor.value, width: 3 }
    commitAnnotations([...(local.annotations ?? []), ann])
  } else {
    const ann: PhotoAnnotation = {
      kind: 'arrow', x1: draft.value[0].x, y1: draft.value[0].y, x2: p.x, y2: p.y,
      color: annColor.value, width: 3,
    }
    commitAnnotations([...(local.annotations ?? []), ann])
  }
  draft.value = []
}

function onAnnPointerCancel(): void {
  draft.value = []
}

function onDeleteAnnotation(index: number): void {
  const list = [...(local.annotations ?? [])]
  if (index < 0 || index >= list.length) return
  list.splice(index, 1)
  commitAnnotations(list)
}

function onClearAnnotations(): void {
  commitAnnotations([])
}

// ---- D6：贴纸 / 相框 ----
const stickerSrcs = ref<Record<string, string>>({})
const stickerError = ref('')
let stickerCounter = 0

function makeStickerId(): string {
  stickerCounter += 1
  return `stk_${Date.now().toString(36)}${stickerCounter.toString(36)}`.slice(0, 24)
}

/** 解析自定义贴纸 idb: 引用 → 可用 src（异步，watch 缓存；不改 edits、不写 KV） */
async function refreshStickerSrcs(): Promise<void> {
  stickerSrcs.value = await resolveStickerSources(local.stickers)
}
// 挂载即解析已有自定义贴纸（打开一张带 idb: 贴纸的照片时立即显示）
onMounted(() => { void refreshStickerSrcs() })

function commitStickers(next: PhotoSticker[]): void {
  const normalized = normalizeStickers(next)
  if (normalized) local.stickers = normalized
  else delete local.stickers
  emit('edit-patch', { date: props.date, index: props.index, patch: { stickers: normalized } })
  void refreshStickerSrcs()
}

function onAddBuiltin(symbol: string): void {
  const st: PhotoSticker = {
    id: makeStickerId(), kind: 'emoji', x: 0.5, y: 0.5,
    scale: 1, rotation: 0, symbol,
  }
  commitStickers([...(local.stickers ?? []), st])
}

async function onStickerUpload(e: Event): Promise<void> {
  stickerError.value = ''
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || !file.type.startsWith('image/')) {
    stickerError.value = '请选择图片文件'
    return
  }
  if ((local.stickers ?? []).length >= STICKER_LIMITS.maxItems) {
    stickerError.value = '贴纸数量已达上限'
    return
  }
  try {
    const ref = await putMediaBlob(file) // idb:<id>，本体进 IndexedDB
    if (!ref.startsWith(IDB_PREFIX)) throw new Error('bad ref')
    const st: PhotoSticker = {
      id: makeStickerId(), kind: 'custom', x: 0.5, y: 0.5, scale: 1, rotation: 0, ref,
    }
    commitStickers([...(local.stickers ?? []), st])
  } catch {
    stickerError.value = '贴纸保存失败，请重试'
  } finally {
    input.value = ''
  }
}

function onDeleteSticker(index: number): void {
  const list = [...(local.stickers ?? [])]
  if (index < 0 || index >= list.length) return
  list.splice(index, 1)
  // 保守取舍：只移除引用，不 deleteMediaBlob（本体可能与其它引用共享，避免误删）
  commitStickers(list)
}

function onFrame(style: FrameStyle): void {
  const current = local.frame
  if (current?.style === style) {
    delete local.frame
    emit('edit-patch', { date: props.date, index: props.index, patch: { frame: undefined } })
    return
  }
  const frame = normalizeFrame({ style })
  if (frame) local.frame = frame
  emit('edit-patch', { date: props.date, index: props.index, patch: { frame } })
}

function onClearStickers(): void {
  delete local.stickers
  delete local.frame
  stickerSrcs.value = {}
  emit('edit-patch', { date: props.date, index: props.index, patch: { stickers: undefined, frame: undefined } })
}

// SVG 覆盖层几何换算（viewBox 1000；与导出 canvas 的 min(w,h) 缩放同口径）
const stickerFontSize = (st: PhotoSticker): number => Math.round(80 * st.scale)
const stickerSize = (st: PhotoSticker): number => Math.round(180 * st.scale)
const stickerHalf = (st: PhotoSticker): number => stickerSize(st) / 2
function stickerTransform(st: PhotoSticker): string {
  return `rotate(${st.rotation} ${vb(st.x)} ${vb(st.y)})`
}
function frameStroke(style: FrameStyle): number {
  return style === 'thick' ? 12 : style === 'rounded' ? 8 : 4
}

const imgSize = ref({ w: 0, h: 0 })
function onPreviewLoad(e: Event) {
  const img = e.target as HTMLImageElement
  imgSize.value = { w: img.naturalWidth || 0, h: img.naturalHeight || 0 }
}

const cropPresets: Array<{ id: CropPreset; label: string }> = [
  { id: 'free', label: '自由' },
  { id: '1:1', label: '1:1' },
  { id: '4:3', label: '4:3' },
  { id: '16:9', label: '16:9' },
]
type AdjustKey = keyof typeof DEFAULT_ADJUST
const adjustDefs: Array<{ id: AdjustKey; label: string; min: number; max: number; step: number }> = [
  { id: 'brightness', label: '亮度', min: 0.5, max: 1.5, step: 0.02 },
  { id: 'contrast', label: '对比度', min: 0.5, max: 1.5, step: 0.02 },
  { id: 'saturate', label: '饱和度', min: 0, max: 2, step: 0.02 },
  { id: 'exposure', label: '曝光', min: 0.5, max: 1.5, step: 0.02 },
  { id: 'temperature', label: '色温', min: -1, max: 1, step: 0.02 },
]
const cropPreset = computed<CropPreset>(() => {
  if (!local.crop) return 'free'
  const ar = local.crop.w / local.crop.h
  if (Math.abs(ar - 1) < 0.02) return '1:1'
  if (Math.abs(ar - 4 / 3) < 0.02) return '4:3'
  if (Math.abs(ar - 16 / 9) < 0.02) return '16:9'
  return 'free'
})

const blendValue = computed(() => normalizeFilterBlend(local.filterBlend))
const blendBelowOne = computed(() => blendValue.value < 1)

/** 原图叠层：几何变换/裁剪与成品一致，但不带滤镜、不透明 */
const previewBaseStyle = computed(() => {
  const style: Record<string, string> = {
    transform: `rotate(${local.rotateTurns * 90}deg) scaleX(${local.flipped ? -1 : 1})`,
  }
  if (local.crop) {
    const c = local.crop
    style.clipPath = `inset(${c.y * 100}% ${(1 - c.x - c.w) * 100}% ${(1 - c.y - c.h) * 100}% ${c.x * 100}%)`
  }
  return style
})

const previewStyle = computed(() => {
  const style: Record<string, string> = {
    transform: `rotate(${local.rotateTurns * 90}deg) scaleX(${local.flipped ? -1 : 1})`,
    filter: editToCssFilter(local, cssMap.value),
  }
  if (blendBelowOne.value) style.opacity = String(blendValue.value)
  if (local.crop) {
    const c = local.crop
    style.clipPath = `inset(${c.y * 100}% ${(1 - c.x - c.w) * 100}% ${(1 - c.y - c.h) * 100}% ${c.x * 100}%)`
  }
  return style
})

function rotate() {
  local.rotateTurns = (local.rotateTurns + 1) % 4
  emit('edit', { date: props.date, index: props.index, op: 'rotate' })
}
function flip() {
  local.flipped = !local.flipped
  emit('edit', { date: props.date, index: props.index, op: 'flip' })
}
function applyFilter(id: string) {
  local.filter = id
  emit('edit', { date: props.date, index: props.index, op: 'filter', filter: id })
}
function applyCrop(id: CropPreset) {
  const rect = cropRectForPreset(id, imgSize.value.w || 4, imgSize.value.h || 3)
  const next = setCrop(local, rect)
  Object.assign(local, next)
  delete local.crop
  if (next.crop) local.crop = next.crop
  emit('edit-patch', { date: props.date, index: props.index, patch: { crop: next.crop } })
}

function onAdjust(id: AdjustKey, raw: string) {
  const next = setAdjust(local, { [id]: Number(raw) })
  Object.assign(local, next)
  delete local.adjust
  if (next.adjust) local.adjust = next.adjust
  emit('edit-patch', { date: props.date, index: props.index, patch: { adjust: next.adjust } })
}

function onIntensity(raw: string) {
  const next = setFilterIntensity(local, Number(raw))
  Object.assign(local, next)
  if (next.filterIntensity === undefined) delete local.filterIntensity
  emit('edit-patch', { date: props.date, index: props.index, patch: { filterIntensity: next.filterIntensity } })
}

function onBlend(raw: string) {
  const next = setFilterBlend(local, Number(raw))
  Object.assign(local, next)
  if (next.filterBlend === undefined) delete local.filterBlend
  emit('edit-patch', { date: props.date, index: props.index, patch: { filterBlend: next.filterBlend } })
}

function onAddPreset() {
  presetError.value = ''
  const created = addFilterPreset(presetName.value, presetCss.value)
  if (!created) {
    presetError.value = '预设名称或 CSS 滤镜不合法（仅支持白名单滤镜函数）'
    return
  }
  customPresets.value = loadPhotoFilterPresets().presets
  presetName.value = ''
  presetCss.value = ''
}

function onDeletePreset(id: string) {
  // 内置预设不可删除（FILTER_PRESETS 只含内置 5 个）
  if (Object.prototype.hasOwnProperty.call(FILTER_PRESETS, id)) return
  customPresets.value = deleteFilterPreset(id).presets
  if (local.filter === id) {
    local.filter = 'none'
    emit('edit', { date: props.date, index: props.index, op: 'filter', filter: 'none' })
  }
}

function reset() {
  Object.assign(local, normalizeEdit(null))
  delete local.crop
  delete local.adjust
  delete local.filterIntensity
  delete local.filterBlend
  delete local.annotations
  delete local.stickers
  delete local.frame
  stickerSrcs.value = {}
  stickerError.value = ''
  draft.value = []
  emit('edit', { date: props.date, index: props.index, op: 'reset' })
}
</script>

<style scoped>
.pd-edit-mask {
  position: fixed;
  inset: 0;
  z-index: calc(var(--hf-z-overlay) + 1100);
  background: rgba(8, 10, 14, 0.78);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--hf-s-2xl);
}
.pd-edit-card {
  background: rgba(20, 26, 38, 0.96);
  border: 1px solid rgba(140, 160, 190, 0.22);
  border-radius: var(--hf-r-lg);
  padding: var(--hf-s-lg);
  width: min(420px, 92vw);
  max-height: 88vh;
  overflow-y: auto;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}
.pd-edit-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--hf-s-md);
}
.pd-edit-title {
  font-size: var(--hf-f-base);
  font-weight: var(--hf-fw-semibold);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.pd-edit-x {
  border: none;
  background: transparent;
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
  font-size: var(--hf-f-xl);
  cursor: pointer;
  line-height: 1;
}
.pd-edit-preview {
  position: relative;
  width: 100%;
  height: 220px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--hf-overlay-black-10);
  border-radius: var(--hf-r-md);
  overflow: hidden;
  margin-bottom: var(--hf-s-md);
}
.pd-edit-img {
  position: relative;
  z-index: 1;
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  transition: transform var(--hf-motion-sm) var(--hf-ease-base);
}
.pd-edit-row {
  display: flex;
  gap: var(--hf-s-sm);
  margin-bottom: var(--hf-s-sm);
}
.pd-edit-filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
  margin-bottom: var(--hf-s-md);
}
.pd-edit-filter {
  flex: 1;
  min-width: 56px;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: transparent;
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
  font-size: var(--hf-f-xs);
  cursor: pointer;
}
.pd-edit-filter.active {
  background: rgba(120, 150, 200, 0.22);
  border-color: rgba(140, 170, 220, 0.5);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
}
.pd-edit-img-orig {
  position: absolute;
  z-index: 0;
  inset: 0;
}
.pd-ann-overlay {
  position: absolute;
  z-index: 2;
  inset: 0;
  width: 100%;
  height: 100%;
  cursor: crosshair;
  touch-action: none;
}
.pd-ann-hint {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, #8a97ad);
  margin: 0 0 var(--hf-s-sm);
}
.pd-ann-tools {
  margin-bottom: var(--hf-s-md);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.pd-ann-row {
  display: flex;
  gap: var(--hf-s-xs);
  align-items: center;
  flex-wrap: wrap;
}
.pd-ann-colors { gap: 6px; }
.pd-ann-color {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
  padding: 0;
}
.pd-ann-color.active { border-color: rgb(var(--hf-ink-azure-220-228-240-rgb)); }
.pd-ann-tip {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, #8a97ad);
  margin: 0;
}
.pd-ann-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 120px;
  overflow-y: auto;
}
.pd-ann-empty { font-size: var(--hf-f-xs); color: #6d7a90; }
.pd-ann-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
}
.pd-ann-list button:disabled { opacity: 0.5; cursor: not-allowed; }
/* D6：贴纸/相框覆盖层铺满预览、置于最上层，但 pointer-events:none 不拦截 D4 标注采集 */
.pd-stk-overlay {
  position: absolute;
  z-index: 3;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.pd-stk-tools {
  margin-bottom: var(--hf-s-md);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.pd-stk-label {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, #8a97ad);
}
.pd-stk-emojis,
.pd-stk-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hf-s-xs);
}
.pd-stk-emoji {
  min-width: 32px;
  height: 32px;
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: rgba(8, 10, 14, 0.4);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
  font-size: var(--hf-f-base);
  cursor: pointer;
}
.pd-stk-upload {
  font-size: var(--hf-f-xs);
  color: var(--text-secondary, #8a97ad);
  max-width: 100%;
}
.pd-edit-crops { gap: var(--hf-s-xs); }
.pd-edit-adjust { margin-bottom: var(--hf-s-md); }
.pd-edit-presets {
  margin-bottom: var(--hf-s-md);
  display: flex;
  flex-direction: column;
  gap: var(--hf-s-xs);
}
.pd-edit-preset-add {
  display: flex;
  gap: var(--hf-s-xs);
  align-items: center;
}
.pd-edit-preset-input {
  flex: 1;
  min-width: 0;
  padding: var(--hf-s-xs) var(--hf-s-sm);
  border-radius: var(--hf-r-sm);
  border: 1px solid rgba(140, 160, 190, 0.25);
  background: rgba(8, 10, 14, 0.5);
  color: rgb(var(--hf-ink-azure-220-228-240-rgb));
  font-size: var(--hf-f-xs);
}
.pd-edit-preset-error {
  font-size: var(--hf-f-xs);
  color: #e08a8a;
  margin: 0;
}
.pd-edit-preset-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
  padding: 2px var(--hf-s-xs);
}
.pd-edit-preset-del {
  border: none;
  background: transparent;
  color: rgb(var(--hf-ink-azure-138-151-173-rgb));
  font-size: var(--hf-f-base);
  cursor: pointer;
  line-height: 1;
}
.pd-edit-adjust-row {
  display: grid;
  grid-template-columns: 52px 1fr 40px;
  align-items: center;
  gap: var(--hf-s-sm);
  font-size: var(--hf-f-xs);
  color: rgb(var(--hf-ink-azure-170-182-201-rgb));
  margin-bottom: 4px;
}
.pd-edit-adjust-row b { text-align: right; font-weight: normal; color: rgb(var(--hf-ink-azure-220-228-240-rgb)); }
.pd-edit-note {
  font-size: var(--hf-f-xs);
  color: #6d7a90;
  margin: var(--hf-s-sm) 0 0;
  text-align: center;
}
</style>
