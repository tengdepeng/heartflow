<template>
  <section class="fdp" aria-label="四诊合参">
    <div class="fdp-main-tabs">
      <button
        v-for="item in mainTabs"
        :key="item.key"
        type="button"
        class="fdp-main-tab"
        :class="{ 'fdp-main-tab-on': mainTab === item.key }"
        @click="mainTab = item.key"
      >{{ item.label }}</button>
    </div>

    <!-- ========== 四诊记录 ========== -->
    <div v-if="mainTab === 'record'" class="fdp-record">
      <div class="fdp-sub-tabs">
        <button
          v-for="cat in categories"
          :key="cat"
          type="button"
          class="fdp-sub-tab"
          :class="{ 'fdp-sub-tab-on': category === cat }"
          @click="selectCategory(cat)"
        >{{ categoryLabel[cat] }}</button>
      </div>

      <FourDiagnosisRecordForm
        :key="category + (editing ? editing.id : '')"
        :category="category"
        :editing="editing"
        @saved="onSaved"
        @cancelled="editing = null"
      />

      <DifferentiationHint ref="hintRef" />
      <CustomDifferentiationRules @changed="onChanged" />

      <!-- 体质记录 + 十二时辰养生同屏（复用既有面板，无写冲突） -->
      <div class="fdp-same-screen">
        <div class="fdp-column">
          <h4 class="fdp-column-title">体质记录</h4>
          <ConstitutionPanel />
          <ConstitutionTrendPanel />
        </div>
        <div class="fdp-column">
          <h4 class="fdp-column-title">十二时辰养生</h4>
          <div class="fdp-meridian">
            <div
              v-for="m in meridianHours"
              :key="m.hour"
              class="fdp-mer-row"
              :class="{ 'fdp-mer-now': isCurrentHour(m.hour) }"
            >
              <span class="fdp-mer-time">{{ pad(m.hour) }}:00–{{ pad((m.hour + 2) % 24) }}:00</span>
              <span class="fdp-mer-organ">{{ m.organ }}·{{ m.meridian }}</span>
              <span class="fdp-mer-advice">{{ m.advice }}</span>
            </div>
          </div>
          <TcmPanel />
        </div>
      </div>
    </div>

    <!-- ========== 历史回溯 ========== -->
    <div v-else class="fdp-history">
      <FourDiagnosisHistory ref="historyRef" @edit="onEdit" @changed="onChanged" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useCurrentHour } from '../composables/use-current-hour'
import ConstitutionPanel from './ConstitutionPanel.vue'
import ConstitutionTrendPanel from './ConstitutionTrendPanel.vue'
import TcmPanel from './TcmPanel.vue'
import DifferentiationHint from './DifferentiationHint.vue'
import CustomDifferentiationRules from './CustomDifferentiationRules.vue'
import FourDiagnosisRecordForm from './FourDiagnosisRecordForm.vue'
import FourDiagnosisHistory from './FourDiagnosisHistory.vue'
import { MERIDIAN_HOURS } from '../modules/body-wisdom/types'
import {
  DIAGNOSIS_CATEGORIES,
  DIAGNOSIS_CATEGORY_LABEL,
} from '../modules/body-wisdom/four-diagnosis'
import type { DiagnosisCategory, FourDiagnosisRecord } from '../modules/body-wisdom/four-diagnosis'

type MainTab = 'record' | 'history'

const mainTabs: Array<{ key: MainTab; label: string }> = [
  { key: 'record', label: '四诊记录' },
  { key: 'history', label: '历史回溯' },
]

const mainTab = ref<MainTab>('record')
const category = ref<DiagnosisCategory>('inspection')
const editing = ref<FourDiagnosisRecord | null>(null)
const categories = DIAGNOSIS_CATEGORIES
const categoryLabel = DIAGNOSIS_CATEGORY_LABEL
const meridianHours = MERIDIAN_HOURS

const hintRef = ref<InstanceType<typeof DifferentiationHint> | null>(null)
const historyRef = ref<InstanceType<typeof FourDiagnosisHistory> | null>(null)

const currentHour = useCurrentHour()

function pad(hour: number): string {
  return String(hour).padStart(2, '0')
}

function isCurrentHour(hour: number): boolean {
  const now = currentHour.value
  if (hour === 23) return now >= 23 || now < 1
  return now >= hour && now < hour + 2
}

function selectCategory(cat: DiagnosisCategory): void {
  category.value = cat
  editing.value = null
}

function onSaved(): void {
  editing.value = null
  hintRef.value?.refresh()
  historyRef.value?.refresh()
}

function onChanged(): void {
  hintRef.value?.refresh()
}

function onEdit(record: FourDiagnosisRecord): void {
  category.value = record.category
  editing.value = record
  mainTab.value = 'record'
}
</script>

<style scoped>
.fdp { padding: 8px 0; }
.fdp-main-tabs { display: flex; gap: 8px; margin-bottom: 12px; }
.fdp-main-tab, .fdp-sub-tab {
  border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.16));
  background: transparent;
  color: var(--hf-text-secondary, #a9abb8);
  border-radius: 999px;
  padding: 5px 14px;
  font-size: 0.8rem;
  cursor: pointer;
}
.fdp-main-tab-on, .fdp-sub-tab-on { border-color: var(--hf-accent, #7dd3c0); color: var(--hf-accent, #7dd3c0); }
.fdp-sub-tabs { display: flex; gap: 8px; margin-bottom: 12px; }
.fdp-same-screen { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px; margin-top: 16px; }
.fdp-column { min-width: 0; }
.fdp-column-title { font-size: 0.9rem; color: var(--hf-text-primary, #e8e8ee); margin: 0 0 8px; }
.fdp-meridian { display: flex; flex-direction: column; gap: 3px; margin-bottom: 14px; }
.fdp-mer-row {
  display: grid;
  grid-template-columns: 116px 110px 1fr;
  gap: 8px;
  align-items: center;
  font-size: 0.74rem;
  color: var(--hf-text-secondary, #a9abb8);
  border: 1px solid var(--hf-border, rgba(255, 255, 255, 0.08));
  border-radius: 6px;
  padding: 4px 8px;
}
.fdp-mer-now { border-color: var(--hf-accent, #7dd3c0); color: var(--hf-accent, #7dd3c0); }
.fdp-mer-time { font-variant-numeric: tabular-nums; }
</style>
