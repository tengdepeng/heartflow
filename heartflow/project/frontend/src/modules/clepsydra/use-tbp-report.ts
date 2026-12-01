// TimeBlockPanel: plan-vs-actual report and per-block focus comparison.
import { computed, type Ref } from 'vue'
import {
  aggregateFocusVsPlan,
  type FocusVsPlanRow,
  type PlanActualCategoryRow,
  type PlanActualReport,
} from './time-block'

export function useTbpReport(
  tb: any,
  clepsydra: any,
  deps: {
    viewMode: Ref<'day' | 'week'>
    weekDays: Ref<string[]>
    activeDate: Ref<string>
  },
) {
  const planActual = computed<PlanActualReport>(() =>
    deps.viewMode.value === 'week'
      ? tb.planActualForWeek(deps.weekDays.value)
      : tb.planActualForDate(deps.activeDate.value),
  )

  const focusByBlock = computed(() => {
    const rep = aggregateFocusVsPlan(tb.blocks.value, clepsydra.records.value, () => true)
    const m = new Map<string, FocusVsPlanRow>()
    for (const r of rep.rows) m.set(r.blockId, r)
    return m
  })
  function blockFocus(b: { id: string }): FocusVsPlanRow | null {
    return focusByBlock.value.get(b.id) ?? null
  }
  function focusDeltaClass(row: FocusVsPlanRow | null): string {
    if (!row) return ''
    if (row.deltaMin > 0) return 'tbp-block-focus--over'
    if (row.deltaMin < 0) return 'tbp-block-focus--under'
    return 'tbp-block-focus--even'
  }
  function focusBarPct(row: FocusVsPlanRow | null): number {
    if (!row || row.plannedMin <= 0) return 0
    return Math.min(100, Math.round((row.actualMin / row.plannedMin) * 100))
  }

  function signed(min: number): string {
    if (min > 0) return `+${min}′`
    if (min < 0) return `${min}′`
    return `0′`
  }
  const signedDelta = computed(() => signed(planActual.value.deltaMin))
  function deltaClass(): string {
    const d = planActual.value.deltaMin
    if (d > 0) return 'tbp-report-val--over'
    if (d < 0) return 'tbp-report-val--under'
    return 'tbp-report-val--even'
  }
  function deltaRowClass(row: PlanActualCategoryRow): string {
    if (row.deltaMin > 0) return 'tbp-report-cat-delta--over'
    if (row.deltaMin < 0) return 'tbp-report-cat-delta--under'
    return 'tbp-report-cat-delta--even'
  }

  return {
    planActual,
    focusByBlock,
    blockFocus,
    focusDeltaClass,
    focusBarPct,
    signed,
    signedDelta,
    deltaClass,
    deltaRowClass,
  }
}
