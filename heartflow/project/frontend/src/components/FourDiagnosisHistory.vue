<template>
  <section class="fdhist" aria-label="四诊历史回溯">
    <div class="hf-panel-head fdhist-head">
      <h4 class="hf-panel-title fdhist-title">历史回溯</h4>
      <div class="fdhist-tools">
        <select v-model="filter" class="fdhist-select" aria-label="按诊类筛选">
          <option value="all">全部诊类</option>
          <option v-for="cat in categories" :key="cat" :value="cat">{{ categoryLabel[cat] }}</option>
        </select>
        <span class="fdhist-count">{{ records.length }} 条</span>
        <button type="button" class="fdhist-export" data-test="fdhist-export-all" @click="exportAll">导出全部 JSON</button>
        <button type="button" class="fdhist-export" data-test="fdhist-print-all" @click="printAll">打印 / PDF</button>
      </div>
    </div>

    <p v-if="exportNotice" class="fdhist-notice" data-test="fdhist-export-notice">{{ exportNotice }}</p>
    <p v-if="records.length === 0" class="fdhist-empty">还没有四诊记录。保存一条后即可在此按时间回溯。</p>

    <ul v-else class="fdhist-list">
      <li v-for="record in records" :key="record.id" class="fdhist-item">
        <button type="button" class="fdhist-row" @click="toggleExpand(record.id)">
          <span class="fdhist-cat" :class="`fdhist-cat-${record.category}`">{{ categoryLabel[record.category] }}</span>
          <span class="fdhist-time">{{ formatAt(record.recordedAt) }}</span>
          <span class="fdhist-summary">{{ summaryOf(record) }}</span>
          <span class="fdhist-arrow">{{ expanded === record.id ? '▾' : '▸' }}</span>
        </button>

        <div v-if="expanded === record.id" class="fdhist-detail">
          <dl class="fdhist-fields">
            <div v-for="(field, index) in describeRecord(record)" :key="index" class="fdhist-field">
              <dt>{{ field.label }}</dt>
              <dd>{{ field.value }}</dd>
            </div>
          </dl>
          <div v-if="record.photoRefs && record.photoRefs.length" class="fdhist-photos">
            <span
              v-for="(ref, index) in record.photoRefs"
              :key="index"
              class="fdhist-photo"
              :class="{ 'fdhist-photo-expired': isPhotoExpired(ref.photoId) }"
            >
              {{ isPhotoExpired(ref.photoId) ? '取景记录已过期' : `取景·${sceneLabel(ref.sceneId)}` }}
            </span>
          </div>
          <div class="fdhist-detail-actions">
            <button type="button" class="fdhist-edit" @click="startEdit(record)">编辑</button>
            <button type="button" class="fdhist-export" data-test="fdhist-export-single" @click="exportSingle(record)">导出这条 JSON</button>
            <button type="button" class="fdhist-remove" @click="remove(record.id)">删除</button>
          </div>
        </div>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { reloadPhotoGuide, usePhotoGuide } from '../modules/photo-guide/photo-guide'
import {
  BODY_SHAPE_LABELS,
  BREATHING_LABELS,
  COATING_COLOR_LABELS,
  COMPLEXION_LABELS,
  COUGH_LABELS,
  DIAGNOSIS_CATEGORIES,
  DIAGNOSIS_CATEGORY_LABEL,
  FOUR_DIAGNOSIS_FIELD_LABEL,
  HICCUP_LABELS,
  NAILS_LABELS,
  ODOR_LEVEL_LABELS,
  PULSE_SIGN_LABELS,
  SPIRIT_LABELS,
  STRENGTH_LABELS,
  TEN_QUESTION_LABEL,
  TONGUE_BODY_LABELS,
  TONGUE_COATING_LABELS,
  VOICE_TONE_LABELS,
  listRecords,
  removeRecord,
  downloadFourDiagnosisJson,
  printFourDiagnosis,
} from '../modules/body-wisdom/four-diagnosis'
import type { DiagnosisCategory, FourDiagnosisRecord } from '../modules/body-wisdom/four-diagnosis'

const emit = defineEmits<{
  (e: 'edit', record: FourDiagnosisRecord): void
  (e: 'changed'): void
}>()

const filter = ref<'all' | DiagnosisCategory>('all')
const expanded = ref<string | null>(null)
const revision = ref(0)
const exportNotice = ref('')
const categories = DIAGNOSIS_CATEGORIES
const categoryLabel = DIAGNOSIS_CATEGORY_LABEL

reloadPhotoGuide()
const { records: photoRecords } = usePhotoGuide()

const records = computed<FourDiagnosisRecord[]>(() => {
  void revision.value
  return listRecords(filter.value === 'all' ? undefined : filter.value)
})

function refresh(): void {
  revision.value += 1
}

function flash(message: string): void {
  exportNotice.value = message
  setTimeout(() => {
    if (exportNotice.value === message) exportNotice.value = ''
  }, 2500)
}

/** T1-8：全部/单条 JSON 导出，严格本地 Blob */
function exportAll(): void {
  const all = listRecords()
  if (!all.length) return flash('还没有可导出的四诊记录')
  downloadFourDiagnosisJson(all, 'all')
  flash(`已导出 ${all.length} 条四诊记录 JSON`)
}

function exportSingle(record: FourDiagnosisRecord): void {
  downloadFourDiagnosisJson([record], 'single')
  flash('已导出这条四诊记录 JSON')
}

function printAll(): void {
  const all = listRecords()
  if (!all.length) return flash('还没有可打印的四诊记录')
  if (!printFourDiagnosis(all)) flash('打印窗口被浏览器拦截，请允许弹出窗口后重试')
}

onMounted(refresh)

function isPhotoExpired(photoId: string): boolean {
  return !photoRecords.value.some(r => r.id === photoId)
}

function sceneLabel(sceneId: string): string {
  if (sceneId === 'tongue') return '舌诊'
  if (sceneId === 'face') return '面诊'
  if (sceneId === 'pulse') return '脉诊'
  return '取景'
}

function formatAt(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function label(labels: Record<string, string>, value: string | undefined): string {
  if (!value) return ''
  return labels[value] ?? value
}

function summaryOf(record: FourDiagnosisRecord): string {
  if (record.category === 'inspection') {
    return label(TONGUE_COATING_LABELS, record.inspection?.tongueCoating) || record.note || '望诊记录'
  }
  if (record.category === 'auscultation') {
    return label(COUGH_LABELS, record.auscultation?.voice?.cough) || record.note || '闻诊记录'
  }
  if (record.category === 'inquiry') {
    return record.inquiry?.chiefComplaint || record.note || '问诊记录'
  }
  const signs = record.palpation?.pulseSigns ?? []
  return signs.map(s => label(PULSE_SIGN_LABELS, s)).join('、') || record.note || '切诊记录'
}

function describeRecord(record: FourDiagnosisRecord): Array<{ label: string; value: string }> {
  const out: Array<{ label: string; value: string }> = []
  const push = (key: string, value: string | undefined): void => {
    if (value) out.push({ label: FOUR_DIAGNOSIS_FIELD_LABEL[key] ?? key, value })
  }

  if (record.inspection) {
    const i = record.inspection
    push('complexion', label(COMPLEXION_LABELS, i.complexion))
    push('tongueBody', label(TONGUE_BODY_LABELS, i.tongueBody))
    push('tongueCoating', label(TONGUE_COATING_LABELS, i.tongueCoating))
    push('coatingColor', label(COATING_COLOR_LABELS, i.coatingColor))
    push('spirit', label(SPIRIT_LABELS, i.spirit))
    push('nails', label(NAILS_LABELS, i.nails))
    push('bodyShape', label(BODY_SHAPE_LABELS, i.bodyShape))
  }

  if (record.auscultation) {
    const a = record.auscultation
    push('voiceTone', label(VOICE_TONE_LABELS, a.voice?.tone))
    push('cough', label(COUGH_LABELS, a.voice?.cough))
    push('breathing', label(BREATHING_LABELS, a.voice?.breathing))
    push('hiccup', label(HICCUP_LABELS, a.voice?.hiccup))
    push('breathOdor', label(ODOR_LEVEL_LABELS, a.odor?.breath))
    push('sweatOdor', label(ODOR_LEVEL_LABELS, a.odor?.sweat))
    push('excretaOdor', label(ODOR_LEVEL_LABELS, a.odor?.excreta))
    push('secretionOdor', label(ODOR_LEVEL_LABELS, a.odor?.secretion))
  }

  if (record.inquiry) {
    const q = record.inquiry
    push('chiefComplaint', q.chiefComplaint)
    push('presentIllness', q.presentIllness)
    push('pastHistory', q.pastHistory)
    push('allergyHistory', q.allergyHistory)
    for (const key of Object.keys(q.tenQuestions ?? {}) as Array<keyof typeof TEN_QUESTION_LABEL>) {
      push(TEN_QUESTION_LABEL[key], q.tenQuestions?.[key])
    }
    push('constitutionRef', q.constitutionRef)
    if (q.symptomRefs && q.symptomRefs.length) push('symptomRefs', q.symptomRefs.join('、'))
  }

  if (record.palpation) {
    const p = record.palpation
    push('pulseSigns', (p.pulseSigns ?? []).map(s => label(PULSE_SIGN_LABELS, s)).join('、'))
    push('pulseStrength', label(STRENGTH_LABELS, p.pulseStrength))
    const part = p.cunGuanChi
    if (part?.cun) push('cun', [...(part.cun.pulseSigns ?? []).map(s => label(PULSE_SIGN_LABELS, s)), label(STRENGTH_LABELS, part.cun.strength)].filter(Boolean).join('、'))
    if (part?.guan) push('guan', [...(part.guan.pulseSigns ?? []).map(s => label(PULSE_SIGN_LABELS, s)), label(STRENGTH_LABELS, part.guan.strength)].filter(Boolean).join('、'))
    if (part?.chi) push('chi', [...(part.chi.pulseSigns ?? []).map(s => label(PULSE_SIGN_LABELS, s)), label(STRENGTH_LABELS, part.chi.strength)].filter(Boolean).join('、'))
    push('abdomen', p.abdomen)
    push('skin', p.skin)
    push('limbs', p.limbs)
  }

  push('note', record.note)
  return out
}

function toggleExpand(id: string): void {
  expanded.value = expanded.value === id ? null : id
}

function startEdit(record: FourDiagnosisRecord): void {
  emit('edit', record)
}

function remove(id: string): void {
  if (!removeRecord(id)) return
  if (expanded.value === id) expanded.value = null
  refresh()
  emit('changed')
}

defineExpose({ refresh })
</script>

<style scoped>
.fdhist {
  border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.12));
  border-radius: 12px;
  padding: 14px 16px;
  background: var(--hf-surface-soft, rgba(255, 255, 255, 0.04));
}
.fdhist-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.fdhist-title { margin: 0; font-size: 0.95rem; color: var(--hf-text-primary, #e8e8ee); }
.fdhist-tools { display: flex; align-items: center; gap: 8px; }
.fdhist-select {
  border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.16));
  border-radius: 8px;
  background: var(--hf-surface, rgba(0, 0, 0, 0.2));
  color: var(--hf-text-primary, #e8e8ee);
  padding: 4px 8px;
  font-size: 0.78rem;
}
.fdhist-count { font-size: 0.74rem; color: var(--hf-text-muted, #757888); }
.fdhist-export {
  border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.16));
  background: transparent;
  color: var(--hf-text-secondary, #a9abb8);
  border-radius: 8px;
  padding: 4px 10px;
  font-size: 0.74rem;
  cursor: pointer;
  white-space: nowrap;
}
.fdhist-notice { margin: 8px 0 0; font-size: 0.74rem; color: var(--hf-accent, #7dd3c0); }
.fdhist-empty { margin: 16px 0 0; font-size: 0.8rem; color: var(--hf-text-muted, #757888); }
.fdhist-list { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.fdhist-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  text-align: left;
  border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.1));
  border-radius: 8px;
  background: transparent;
  color: var(--hf-text-primary, #e8e8ee);
  padding: 8px 10px;
  cursor: pointer;
  font-size: 0.82rem;
}
.fdhist-cat { flex: 0 0 auto; color: var(--hf-accent, #7dd3c0); font-size: 0.76rem; }
.fdhist-time { flex: 0 0 auto; color: var(--hf-text-muted, #757888); font-size: 0.74rem; }
.fdhist-summary { flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fdhist-arrow { flex: 0 0 auto; color: var(--hf-text-muted, #757888); }
.fdhist-detail { padding: 10px 12px 4px; }
.fdhist-fields { margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 6px 14px; }
.fdhist-field { display: flex; gap: 6px; font-size: 0.78rem; }
.fdhist-field dt { color: var(--hf-text-muted, #757888); flex: 0 0 auto; }
.fdhist-field dd { margin: 0; color: var(--hf-text-secondary, #a9abb8); }
.fdhist-photos { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.fdhist-photo { font-size: 0.72rem; color: var(--hf-accent, #7dd3c0); border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.12)); border-radius: 999px; padding: 2px 8px; }
.fdhist-photo-expired { color: var(--hf-warn, #e0b060); }
.fdhist-detail-actions { display: flex; gap: 8px; margin-top: 10px; }
.fdhist-edit, .fdhist-remove, .fdhist-detail-actions .fdhist-export {
  border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.16));
  background: transparent;
  color: var(--hf-text-secondary, #a9abb8);
  border-radius: 8px;
  padding: 4px 12px;
  font-size: 0.76rem;
  cursor: pointer;
}
</style>
