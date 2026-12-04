// ============================================================
// 四诊辨证提示门控 + 跨视图跳转意图
// 宪法第58条 elastic-four-diagnosis-hint → tcm:four-diagnosis-hint。
// 关闭时零提示、deriveHints 不被调用；开关状态走宪法 store 持久化。
// 跳转意图纯内存、一次性消费，不改 navigateToRoom 签名、不改隐藏房状态。
// ============================================================

import { computed, getCurrentScope, onScopeDispose, ref } from 'vue'
import { isTargetActive, onEffectEvent } from '../engine/constitution-effect'
import { getKV } from '../engine/storage/kv'
import { useConstitutionStore } from '../stores/constitution'
import { BODY_WISDOM_STORAGE_KEYS } from '../modules/body-wisdom/types'
import {
  DIFFERENTIATION_DISCLAIMER,
  deriveHints,
  deriveCustomHints,
  loadCustomRules,
  listRecords,
} from '../modules/body-wisdom/four-diagnosis'
import type { ConstitutionAnalysis, MeridianRecord } from '../modules/body-wisdom/types'
import type { DifferentiationContext, DifferentiationHint } from '../modules/body-wisdom/four-diagnosis'

/** 门控目标（唯一真源，改动需与 engine/constitution-effects.ts 同步） */
export const FOUR_DIAGNOSIS_HINT_TARGET = 'tcm:four-diagnosis-hint' as const
/** 宪法弹性规则 id（唯一真源） */
export const FOUR_DIAGNOSIS_HINT_RULE_ID = 'elastic-four-diagnosis-hint' as const

// ---- 跨视图跳转意图（模块级内存，一次性消费） ----

let fourDiagnosisFocusPending = false

/** 标记「下一次进入藏象阁应定位到四诊合参」 */
export function setFourDiagnosisFocus(): void {
  fourDiagnosisFocusPending = true
}

/** 消费跳转意图；无论命中与否都归零，保证只生效一次 */
export function consumeFourDiagnosisFocus(): boolean {
  const pending = fourDiagnosisFocusPending
  fourDiagnosisFocusPending = false
  return pending
}

/** 仅供测试隔离：清空跳转意图 */
export function resetFourDiagnosisFocus(): void {
  fourDiagnosisFocusPending = false
}

/** 读取体质画像（单条 ConstitutionAnalysis，非数组） */
function readConstitution(): ConstitutionAnalysis | null {
  return getKV<ConstitutionAnalysis | null>(BODY_WISDOM_STORAGE_KEYS.CONSTITUTION, null)
}

/** 读取经络记录（getKV 数组守卫保证恒为数组） */
function readMeridianRecords(): MeridianRecord[] {
  return getKV<MeridianRecord[]>(BODY_WISDOM_STORAGE_KEYS.MERIDIANS, [])
}

/**
 * 辨证提示响应式接口。
 * 默认关闭时 hints 恒为空数组且 deriveHints 不被调用（彻底零副作用）。
 */
export function useFourDiagnosisHint() {
  const enabled = ref(isTargetActive(FOUR_DIAGNOSIS_HINT_TARGET))
  /** 数据变更计数器：写入四诊记录后由 UI 调 refresh() 触发重算 */
  const revision = ref(0)

  function refreshState(): void {
    enabled.value = isTargetActive(FOUR_DIAGNOSIS_HINT_TARGET)
  }

  const offEvent = onEffectEvent(() => refreshState())
  // 首帧后再评一次，确保宪法效果引擎（initConstitutionEffect）已先完成初始化
  const lateTimer = setTimeout(refreshState, 0)

  if (getCurrentScope()) {
    onScopeDispose(() => {
      offEvent()
      clearTimeout(lateTimer)
    })
  }

  const hints = computed<DifferentiationHint[]>(() => {
    // 门控短路：关闭时不读数据、不调用规则引擎，零副作用。
    if (!enabled.value) return []
    void revision.value // 建立依赖：记录变更后重算
    const records = listRecords()
    const latest: DifferentiationContext['latest'] = {}
    for (const record of records) {
      if (!latest[record.category]) latest[record.category] = record
    }
    const context: DifferentiationContext = {
      latest,
      allRecords: records,
      constitution: readConstitution(),
      meridianRecords: readMeridianRecords(),
    }
    // T1-9：自定义规则独立总开关，关闭时 deriveCustomHints 直接返回空数组
    return [...deriveHints(context), ...deriveCustomHints(context, loadCustomRules())]
  })

  /** 经宪法 store 持久化切换开关；effect 事件会驱动 enabled 响应式刷新 */
  function toggle(): void {
    useConstitutionStore().toggleRule(FOUR_DIAGNOSIS_HINT_RULE_ID)
    refreshState()
  }

  /** 四诊记录变更后手动触发提示重算 */
  function refresh(): void {
    revision.value += 1
    refreshState()
  }

  return {
    enabled,
    hints,
    disclaimer: DIFFERENTIATION_DISCLAIMER,
    toggle,
    refresh,
  }
}
