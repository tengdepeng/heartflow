<template>
  <section class="fdform" :aria-label="`${categoryLabel}录入`">
    <div class="hf-panel-head fdform-head">
      <h4 class="hf-panel-title fdform-title">{{ categoryLabel }}记录</h4>
      <span class="fdform-mode">{{ editing ? '编辑中' : '新增' }}</span>
    </div>

    <!-- 望诊 -->
    <div v-if="category === 'inspection'" class="fdform-grid">
      <label class="fdform-field"><span>面色</span>
        <select v-model="form.complexion" class="fdform-select">
          <option value="">未记录</option>
          <option v-for="opt in optionSets.complexion" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
      </label>
      <label class="fdform-field"><span>舌质</span>
        <select v-model="form.tongueBody" class="fdform-select">
          <option value="">未记录</option>
          <option v-for="opt in optionSets.tongueBody" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
      </label>
      <label class="fdform-field"><span>舌苔</span>
        <select v-model="form.tongueCoating" class="fdform-select">
          <option value="">未记录</option>
          <option v-for="opt in optionSets.tongueCoating" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
      </label>
      <label class="fdform-field"><span>苔色</span>
        <select v-model="form.coatingColor" class="fdform-select">
          <option value="">未记录</option>
          <option v-for="opt in optionSets.coatingColor" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
      </label>
      <label class="fdform-field"><span>神态</span>
        <select v-model="form.spirit" class="fdform-select">
          <option value="">未记录</option>
          <option v-for="opt in optionSets.spirit" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
      </label>
      <label class="fdform-field"><span>爪甲</span>
        <select v-model="form.nails" class="fdform-select">
          <option value="">未记录</option>
          <option v-for="opt in optionSets.nails" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
      </label>
      <label class="fdform-field"><span>形体</span>
        <select v-model="form.bodyShape" class="fdform-select">
          <option value="">未记录</option>
          <option v-for="opt in optionSets.bodyShape" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
      </label>
    </div>

    <!-- 闻诊 -->
    <div v-if="category === 'auscultation'" class="fdform-grid">
      <label class="fdform-field"><span>语调</span>
        <select v-model="form.voiceTone" class="fdform-select">
          <option value="">未记录</option>
          <option v-for="opt in optionSets.voiceTone" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
      </label>
      <label class="fdform-field"><span>咳嗽</span>
        <select v-model="form.cough" class="fdform-select">
          <option value="">未记录</option>
          <option v-for="opt in optionSets.cough" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
      </label>
      <label class="fdform-field"><span>呼吸</span>
        <select v-model="form.breathing" class="fdform-select">
          <option value="">未记录</option>
          <option v-for="opt in optionSets.breathing" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
      </label>
      <label class="fdform-field"><span>呃逆/嗳气</span>
        <select v-model="form.hiccup" class="fdform-select">
          <option value="">未记录</option>
          <option v-for="opt in optionSets.hiccup" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
      </label>
      <label class="fdform-field"><span>口气</span>
        <select v-model="form.breathOdor" class="fdform-select">
          <option value="">未记录</option>
          <option v-for="opt in optionSets.odor" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
      </label>
      <label class="fdform-field"><span>汗味</span>
        <select v-model="form.sweatOdor" class="fdform-select">
          <option value="">未记录</option>
          <option v-for="opt in optionSets.odor" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
      </label>
      <label class="fdform-field"><span>二便气味</span>
        <select v-model="form.excretaOdor" class="fdform-select">
          <option value="">未记录</option>
          <option v-for="opt in optionSets.odor" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
      </label>
      <label class="fdform-field"><span>分泌物气味</span>
        <select v-model="form.secretionOdor" class="fdform-select">
          <option value="">未记录</option>
          <option v-for="opt in optionSets.odor" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
      </label>
    </div>

    <!-- 问诊 -->
    <div v-if="category === 'inquiry'" class="fdform-inquiry">
      <div class="fdform-grid">
        <label class="fdform-field fdform-wide"><span>主诉</span>
          <input v-model="form.chiefComplaint" class="fdform-input" type="text" placeholder="本次主要感受" />
        </label>
        <label class="fdform-field fdform-wide"><span>现病史</span>
          <input v-model="form.presentIllness" class="fdform-input" type="text" placeholder="起病与变化" />
        </label>
        <label class="fdform-field fdform-wide"><span>既往史</span>
          <input v-model="form.pastHistory" class="fdform-input" type="text" placeholder="既往情况" />
        </label>
        <label class="fdform-field fdform-wide"><span>过敏史</span>
          <input v-model="form.allergyHistory" class="fdform-input" type="text" placeholder="过敏情况" />
        </label>
      </div>
      <div class="hf-panel-sub fdform-subtitle">十问歌（选填）</div>
      <div class="fdform-grid">
        <label v-for="key in tenQuestionKeys" :key="key" class="fdform-field">
          <span>{{ tenQuestionLabel[key] }}</span>
          <input v-model="form.tenQuestions[key]" class="fdform-input" type="text" placeholder="选填" />
        </label>
      </div>
      <div class="fdform-grid">
        <label class="fdform-field"><span>引用体质画像</span>
          <select v-model="form.constitutionRef" class="fdform-select">
            <option value="">不引用</option>
            <option v-for="opt in constitutionOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
          </select>
        </label>
        <label class="fdform-field"><span>引用症状记录</span>
          <select v-model="form.symptomRef" class="fdform-select">
            <option value="">不引用</option>
            <option v-for="opt in symptomOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
          </select>
        </label>
      </div>
    </div>

    <!-- 切诊 -->
    <div v-if="category === 'palpation'" class="fdform-palpation">
      <div class="hf-panel-sub fdform-subtitle">脉象（可多选）</div>
      <div class="fdform-chips">
        <button
          v-for="opt in optionSets.pulseSigns"
          :key="opt.value"
          type="button"
          class="fdform-chip"
          :class="{ 'fdform-chip-on': form.pulseSigns.includes(opt.value as PulseSign) }"
          @click="toggleSign(form.pulseSigns, opt.value)"
        >{{ opt.label }}</button>
      </div>
      <div class="fdform-grid">
        <label class="fdform-field"><span>脉力</span>
          <select v-model="form.pulseStrength" class="fdform-select">
            <option value="">未记录</option>
            <option v-for="opt in optionSets.strength" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
          </select>
        </label>
      </div>
      <div class="hf-panel-sub fdform-subtitle">寸关尺三部</div>
      <div v-for="part in cunGuanChiParts" :key="part.key" class="fdform-part">
        <span class="fdform-part-label">{{ part.label }}</span>
        <div class="fdform-chips">
          <button
            v-for="opt in optionSets.pulseSigns"
            :key="opt.value"
            type="button"
            class="fdform-chip"
            :class="{ 'fdform-chip-on': form[part.signsKey].includes(opt.value as PulseSign) }"
            @click="toggleSign(form[part.signsKey], opt.value)"
          >{{ opt.label }}</button>
        </div>
        <select v-model="form[part.strengthKey]" class="fdform-select fdform-part-strength">
          <option value="">未记录</option>
          <option v-for="opt in optionSets.strength" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
        </select>
      </div>
      <div class="fdform-grid">
        <label class="fdform-field fdform-wide"><span>按诊·腹部</span>
          <input v-model="form.abdomen" class="fdform-input" type="text" placeholder="软硬 / 压痛" />
        </label>
        <label class="fdform-field fdform-wide"><span>按诊·肌肤</span>
          <input v-model="form.skin" class="fdform-input" type="text" placeholder="冷热" />
        </label>
        <label class="fdform-field fdform-wide"><span>按诊·手足</span>
          <input v-model="form.limbs" class="fdform-input" type="text" placeholder="温凉" />
        </label>
      </div>
    </div>

    <!-- 取景元数据引用（仅 id，不落原图） -->
    <div class="fdform-photo">
      <label class="fdform-field"><span>关联取景照片（仅元数据）</span>
        <select v-model="form.photoId" class="fdform-select">
          <option value="">不关联</option>
          <option v-for="rec in photoChoices" :key="rec.id" :value="rec.id">
            {{ sceneLabel(rec.sceneId) }} · {{ formatAt(rec.at) }}
          </option>
        </select>
      </label>
      <div class="fdform-photo-actions">
        <button
          type="button"
          class="fdform-fill"
          data-test="fdform-fill-capture"
          :disabled="!fillableCapture"
          @click="fillFromCapture"
        >从取景记录填充备注</button>
        <span class="fdform-fill-hint">只填场景 / 时间 / 画质，不改写其它字段</span>
      </div>
      <p v-if="photoExpired" class="fdform-expired">取景记录已过期，保存时将忽略该引用。</p>
    </div>

    <label class="fdform-field fdform-wide"><span>备注</span>
      <textarea v-model="form.note" class="fdform-textarea" rows="2" placeholder="只描述观察到什么，不写结论"></textarea>
    </label>

    <div class="fdform-actions">
      <button type="button" class="fdform-save" @click="save">保存记录</button>
      <button v-if="editing" type="button" class="fdform-cancel" @click="cancel">取消编辑</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { getKV } from '../engine/storage/kv'
import { reloadPhotoGuide, usePhotoGuide } from '../modules/photo-guide/photo-guide'
import { BODY_WISDOM_STORAGE_KEYS } from '../modules/body-wisdom/types'
import {
  BODY_SHAPE_LABELS,
  BREATHING_LABELS,
  COATING_COLOR_LABELS,
  COMPLEXION_LABELS,
  COUGH_LABELS,
  DIAGNOSIS_CATEGORY_LABEL,
  HICCUP_LABELS,
  NAILS_LABELS,
  ODOR_LEVEL_LABELS,
  PULSE_SIGN_LABELS,
  SPIRIT_LABELS,
  STRENGTH_LABELS,
  TEN_QUESTION_KEYS,
  TEN_QUESTION_LABEL,
  TONGUE_BODY_LABELS,
  TONGUE_COATING_LABELS,
  VOICE_TONE_LABELS,
  addRecord,
  updateRecord,
  appendCaptureDraft,
} from '../modules/body-wisdom/four-diagnosis'
import type { CaptureRecord } from '../modules/photo-guide/photo-guide'
import type {
  AuscultationFields,
  DiagnosisCategory,
  FourDiagnosisRecord,
  InspectionFields,
  PhotoRef,
  PulseSign,
  TenQuestionKey,
} from '../modules/body-wisdom/four-diagnosis'

const props = withDefaults(defineProps<{
  category: DiagnosisCategory
  editing?: FourDiagnosisRecord | null
}>(), { editing: null })

const emit = defineEmits<{
  (e: 'saved', record: FourDiagnosisRecord): void
  (e: 'cancelled'): void
}>()

interface Option { value: string; label: string }

type Strength = '' | 'strong' | 'weak'

interface FormState {
  note: string
  photoId: string
  complexion: InspectionFields['complexion'] | ''
  tongueBody: InspectionFields['tongueBody'] | ''
  tongueCoating: InspectionFields['tongueCoating'] | ''
  coatingColor: InspectionFields['coatingColor'] | ''
  spirit: InspectionFields['spirit'] | ''
  nails: InspectionFields['nails'] | ''
  bodyShape: InspectionFields['bodyShape'] | ''
  voiceTone: '' | 'high' | 'low'
  cough: string
  breathing: string
  hiccup: string
  breathOdor: string
  sweatOdor: string
  excretaOdor: string
  secretionOdor: string
  chiefComplaint: string
  presentIllness: string
  pastHistory: string
  allergyHistory: string
  tenQuestions: Partial<Record<TenQuestionKey, string>>
  constitutionRef: string
  symptomRef: string
  pulseSigns: PulseSign[]
  pulseStrength: Strength
  cunSigns: PulseSign[]
  cunStrength: Strength
  guanSigns: PulseSign[]
  guanStrength: Strength
  chiSigns: PulseSign[]
  chiStrength: Strength
  abdomen: string
  skin: string
  limbs: string
}

function emptyForm(): FormState {
  return {
    note: '', photoId: '',
    complexion: '', tongueBody: '', tongueCoating: '', coatingColor: '', spirit: '', nails: '', bodyShape: '',
    voiceTone: '', cough: '', breathing: '', hiccup: '',
    breathOdor: '', sweatOdor: '', excretaOdor: '', secretionOdor: '',
    chiefComplaint: '', presentIllness: '', pastHistory: '', allergyHistory: '',
    tenQuestions: {}, constitutionRef: '', symptomRef: '',
    pulseSigns: [], pulseStrength: '',
    cunSigns: [], cunStrength: '', guanSigns: [], guanStrength: '', chiSigns: [], chiStrength: '',
    abdomen: '', skin: '', limbs: '',
  }
}

const form = reactive<FormState>(emptyForm())
const categoryLabel = computed(() => DIAGNOSIS_CATEGORY_LABEL[props.category])
const tenQuestionKeys = TEN_QUESTION_KEYS
const tenQuestionLabel = TEN_QUESTION_LABEL

function toOptions(labels: Record<string, string>): Option[] {
  return Object.entries(labels).map(([value, label]) => ({ value, label }))
}

const optionSets = {
  complexion: toOptions(COMPLEXION_LABELS),
  tongueBody: toOptions(TONGUE_BODY_LABELS),
  tongueCoating: toOptions(TONGUE_COATING_LABELS),
  coatingColor: toOptions(COATING_COLOR_LABELS),
  spirit: toOptions(SPIRIT_LABELS),
  nails: toOptions(NAILS_LABELS),
  bodyShape: toOptions(BODY_SHAPE_LABELS),
  voiceTone: toOptions(VOICE_TONE_LABELS),
  cough: toOptions(COUGH_LABELS),
  breathing: toOptions(BREATHING_LABELS),
  hiccup: toOptions(HICCUP_LABELS),
  odor: toOptions(ODOR_LEVEL_LABELS),
  pulseSigns: toOptions(PULSE_SIGN_LABELS),
  strength: toOptions(STRENGTH_LABELS),
}

const cunGuanChiParts: Array<{
  key: 'cun' | 'guan' | 'chi'
  label: string
  signsKey: 'cunSigns' | 'guanSigns' | 'chiSigns'
  strengthKey: 'cunStrength' | 'guanStrength' | 'chiStrength'
}> = [
  { key: 'cun', label: '寸', signsKey: 'cunSigns', strengthKey: 'cunStrength' },
  { key: 'guan', label: '关', signsKey: 'guanSigns', strengthKey: 'guanStrength' },
  { key: 'chi', label: '尺', signsKey: 'chiSigns', strengthKey: 'chiStrength' },
]

function toggleSign(list: PulseSign[], value: string): void {
  const sign = value as PulseSign
  const idx = list.indexOf(sign)
  if (idx >= 0) list.splice(idx, 1)
  else list.push(sign)
}

// ---- 取景元数据引用 ----
reloadPhotoGuide()
const { records: photoRecords } = usePhotoGuide()
const photoChoices = computed<CaptureRecord[]>(() => {
  const all = photoRecords.value
  if (props.category === 'inspection') return all.filter(r => r.sceneId === 'tongue' || r.sceneId === 'face')
  if (props.category === 'palpation') return all.filter(r => r.sceneId === 'pulse')
  return all
})
const photoExpired = computed(() => !!form.photoId && !photoChoices.value.some(r => r.id === form.photoId))

/** 填充来源：优先当前选择；未选 / 已失效时取该诊类最近一条取景记录 */
const fillableCapture = computed<CaptureRecord | null>(() =>
  photoChoices.value.find(r => r.id === form.photoId) ?? photoChoices.value[0] ?? null,
)

/** T1-7：一键填充只写备注和 photoId，结构化字段一概不代填 */
function fillFromCapture(): void {
  const capture = fillableCapture.value
  if (!capture) return
  if (!form.photoId) form.photoId = capture.id
  form.note = appendCaptureDraft(form.note, capture)
}

function sceneLabel(sceneId: string): string {
  if (sceneId === 'tongue') return '舌诊'
  if (sceneId === 'face') return '面诊'
  if (sceneId === 'pulse') return '脉诊'
  return '取景'
}

function formatAt(at: string): string {
  const d = new Date(at)
  if (Number.isNaN(d.getTime())) return at
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

// ---- 既有数据引用（体质问卷 / 症状记录） ----
interface RefOption { value: string; label: string }

const constitutionOptions = computed<RefOption[]>(() => {
  const c = getKV<{ label?: string; type?: string; analyzedAt?: string } | null>(BODY_WISDOM_STORAGE_KEYS.CONSTITUTION, null)
  if (!c || !c.analyzedAt) return []
  return [{ value: c.analyzedAt, label: `${c.label || c.type || '体质画像'} · ${formatAt(c.analyzedAt)}` }]
})

const symptomOptions = computed<RefOption[]>(() => {
  const logs = getKV<Array<{ id?: string; type?: string; value?: { name?: string } }>>('hf:body_logs', [])
  return logs
    .filter(log => log.type === 'symptom' && typeof log.id === 'string')
    .map(log => ({ value: log.id as string, label: log.value?.name || log.id as string }))
})

// ---- 编辑回填 ----
watch(() => props.editing, (record) => {
  Object.assign(form, emptyForm())
  if (!record) return
  form.note = record.note ?? ''
  form.photoId = record.photoRefs?.[0]?.photoId ?? ''

  const ins = record.inspection
  if (ins) {
    form.complexion = ins.complexion ?? ''
    form.tongueBody = ins.tongueBody ?? ''
    form.tongueCoating = ins.tongueCoating ?? ''
    form.coatingColor = ins.coatingColor ?? ''
    form.spirit = ins.spirit ?? ''
    form.nails = ins.nails ?? ''
    form.bodyShape = ins.bodyShape ?? ''
  }
  const aus = record.auscultation
  if (aus) {
    form.voiceTone = (aus.voice?.tone ?? '') as FormState['voiceTone']
    form.cough = aus.voice?.cough ?? ''
    form.breathing = aus.voice?.breathing ?? ''
    form.hiccup = aus.voice?.hiccup ?? ''
    form.breathOdor = aus.odor?.breath ?? ''
    form.sweatOdor = aus.odor?.sweat ?? ''
    form.excretaOdor = aus.odor?.excreta ?? ''
    form.secretionOdor = aus.odor?.secretion ?? ''
  }
  const inq = record.inquiry
  if (inq) {
    form.chiefComplaint = inq.chiefComplaint ?? ''
    form.presentIllness = inq.presentIllness ?? ''
    form.pastHistory = inq.pastHistory ?? ''
    form.allergyHistory = inq.allergyHistory ?? ''
    form.tenQuestions = { ...(inq.tenQuestions ?? {}) }
    form.constitutionRef = inq.constitutionRef ?? ''
    form.symptomRef = inq.symptomRefs?.[0] ?? ''
  }
  const pal = record.palpation
  if (pal) {
    form.pulseSigns = [...(pal.pulseSigns ?? [])]
    form.pulseStrength = (pal.pulseStrength ?? '') as Strength
    form.cunSigns = [...(pal.cunGuanChi?.cun?.pulseSigns ?? [])]
    form.cunStrength = (pal.cunGuanChi?.cun?.strength ?? '') as Strength
    form.guanSigns = [...(pal.cunGuanChi?.guan?.pulseSigns ?? [])]
    form.guanStrength = (pal.cunGuanChi?.guan?.strength ?? '') as Strength
    form.chiSigns = [...(pal.cunGuanChi?.chi?.pulseSigns ?? [])]
    form.chiStrength = (pal.cunGuanChi?.chi?.strength ?? '') as Strength
    form.abdomen = pal.abdomen ?? ''
    form.skin = pal.skin ?? ''
    form.limbs = pal.limbs ?? ''
  }
}, { immediate: true })

// ---- 保存 ----
function buildPhotoRefs(): PhotoRef[] | undefined {
  if (!form.photoId || photoExpired.value) return undefined
  const hit = photoChoices.value.find(r => r.id === form.photoId)
  if (!hit) return undefined
  return [{ photoId: hit.id, sceneId: hit.sceneId }]
}

function compact<T extends Record<string, unknown>>(source: T): Partial<T> {
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(source)) {
    const value = source[key]
    if (value !== '' && value !== undefined && value !== null) out[key] = value
  }
  return out as Partial<T>
}

function save(): void {
  const common = {
    note: form.note.trim() || undefined,
    photoRefs: buildPhotoRefs(),
  }
  let payload: Omit<FourDiagnosisRecord, 'id' | 'recordedAt'>

  if (props.category === 'inspection') {
    payload = { ...common, category: 'inspection', inspection: compact({
      complexion: form.complexion,
      tongueBody: form.tongueBody,
      tongueCoating: form.tongueCoating,
      coatingColor: form.coatingColor,
      spirit: form.spirit,
      nails: form.nails,
      bodyShape: form.bodyShape,
    }) as InspectionFields }
  } else if (props.category === 'auscultation') {
    payload = {
      ...common,
      category: 'auscultation',
      auscultation: {
        voice: compact({
          tone: form.voiceTone, cough: form.cough, breathing: form.breathing, hiccup: form.hiccup,
        }) as NonNullable<AuscultationFields['voice']>,
        odor: compact({
          breath: form.breathOdor, sweat: form.sweatOdor,
          excreta: form.excretaOdor, secretion: form.secretionOdor,
        }) as NonNullable<AuscultationFields['odor']>,
      },
    }
  } else if (props.category === 'inquiry') {
    payload = {
      ...common,
      category: 'inquiry',
      inquiry: {
        chiefComplaint: form.chiefComplaint.trim() || undefined,
        presentIllness: form.presentIllness.trim() || undefined,
        pastHistory: form.pastHistory.trim() || undefined,
        allergyHistory: form.allergyHistory.trim() || undefined,
        tenQuestions: compact(form.tenQuestions) as Partial<Record<TenQuestionKey, string>>,
        constitutionRef: form.constitutionRef || undefined,
        symptomRefs: form.symptomRef ? [form.symptomRef] : undefined,
      },
    }
  } else {
    const cunGuanChi = {
      cun: compact({ pulseSigns: form.cunSigns, strength: form.cunStrength }),
      guan: compact({ pulseSigns: form.guanSigns, strength: form.guanStrength }),
      chi: compact({ pulseSigns: form.chiSigns, strength: form.chiStrength }),
    }
    payload = {
      ...common,
      category: 'palpation',
      palpation: {
        pulseSigns: form.pulseSigns.length > 0 ? [...form.pulseSigns] : undefined,
        pulseStrength: form.pulseStrength || undefined,
        cunGuanChi: compact(cunGuanChi) as NonNullable<FourDiagnosisRecord['palpation']>['cunGuanChi'],
        abdomen: form.abdomen.trim() || undefined,
        skin: form.skin.trim() || undefined,
        limbs: form.limbs.trim() || undefined,
      },
    }
  }

  const saved = props.editing
    ? updateRecord(props.editing.id, payload)
    : addRecord(payload)
  if (!saved) return
  emit('saved', saved)
  Object.assign(form, emptyForm())
}

function cancel(): void {
  Object.assign(form, emptyForm())
  emit('cancelled')
}
</script>

<style scoped>
.fdform {
  border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.12));
  border-radius: 12px;
  padding: 14px 16px;
  background: var(--hf-surface-soft, rgba(255, 255, 255, 0.04));
}
.fdform-head { display: flex; align-items: center; justify-content: space-between; }
.fdform-title { margin: 0; font-size: 0.95rem; color: var(--hf-text-primary, #e8e8ee); }
.fdform-mode { font-size: 0.72rem; color: var(--hf-text-muted, #757888); }
.fdform-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-top: 12px; }
.fdform-field { display: flex; flex-direction: column; gap: 4px; font-size: 0.78rem; color: var(--hf-text-secondary, #a9abb8); }
.fdform-wide { grid-column: 1 / -1; }
.fdform-subtitle { margin-top: 14px; font-size: 0.8rem; color: var(--hf-text-secondary, #a9abb8); }
.fdform-select, .fdform-input, .fdform-textarea {
  border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.16));
  border-radius: 8px;
  background: var(--hf-surface, rgba(0, 0, 0, 0.2));
  color: var(--hf-text-primary, #e8e8ee);
  padding: 6px 8px;
  font-size: 0.82rem;
  width: 100%;
  box-sizing: border-box;
}
.fdform-textarea { resize: vertical; }
.fdform-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.fdform-chip {
  border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.16));
  background: transparent;
  color: var(--hf-text-secondary, #a9abb8);
  border-radius: 999px;
  padding: 4px 10px;
  font-size: 0.78rem;
  cursor: pointer;
}
.fdform-chip-on { border-color: var(--hf-accent, #7dd3c0); color: var(--hf-accent, #7dd3c0); }
.fdform-part { margin-top: 10px; }
.fdform-part-label { font-size: 0.78rem; color: var(--hf-text-secondary, #a9abb8); }
.fdform-part-strength { max-width: 160px; margin-top: 6px; }
.fdform-photo { margin-top: 14px; }
.fdform-photo-actions { display: flex; align-items: center; gap: 8px; margin-top: 8px; flex-wrap: wrap; }
.fdform-fill {
  border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.16));
  border-radius: 8px;
  padding: 4px 10px;
  font-size: 0.76rem;
  cursor: pointer;
  background: transparent;
  color: var(--hf-text-secondary, #a9abb8);
}
.fdform-fill:disabled { opacity: 0.45; cursor: default; }
.fdform-fill-hint { font-size: 0.72rem; color: var(--hf-text-muted, #757888); }
.fdform-expired { margin: 6px 0 0; font-size: 0.74rem; color: var(--hf-warn, #e0b060); }
.fdform-actions { display: flex; gap: 8px; margin-top: 14px; }
.fdform-save, .fdform-cancel {
  border-radius: 8px;
  border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.16));
  padding: 6px 16px;
  font-size: 0.82rem;
  cursor: pointer;
  background: transparent;
  color: var(--hf-text-secondary, #a9abb8);
}
.fdform-save { border-color: var(--hf-accent, #7dd3c0); color: var(--hf-accent, #7dd3c0); }
</style>
