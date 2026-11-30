// ============================================================
// 情绪花房 · 低情绪急救包 + 温和状态自评（从 EmotionGarden.vue 抽出的内聚逻辑）
// 急救包按当前情绪/强度温和浮现，不弹窗不推送；自评非诊断、必挂安全岛。
// type/intensity getter 注入保留响应式；原视图逐字迁移，零行为变化。
// ============================================================

import { ref, computed, type Ref, type ComputedRef } from 'vue'
import type { EmotionType } from './types'
import {
  buildFirstAid,
  isLowMood,
  type FirstAid,
  type FirstAidDeps,
} from './emotion-first-aid'
import { scoreSelfCheck, type SelfCheckResult } from './emotion-self-check'

export interface IEmotionFirstAidSelfCheck {
  firstAid: ComputedRef<FirstAid | null>
  selfCheckOpen: Ref<boolean>
  selfCheckAnswers: Ref<Record<string, number>>
  selfCheckResult: Ref<SelfCheckResult | null>
  openSelfCheck: () => void
  submitSelfCheck: () => void
  resetSelfCheck: () => void
}

/**
 * 急救包与自评的呈现状态。传 type/intensity getter（通常是
 * `() => selectedType.value` / `() => selectedIntensity.value`）保留响应式。
 * deps 文案与三个自评动作逐字迁移自原视图，零行为变化。
 */
export function useEmotionFirstAidSelfCheck(
  typeOf: () => EmotionType,
  intensityOf: () => number,
): IEmotionFirstAidSelfCheck {
  // INCR-556：低情绪急救包（复用安全岛光路语义，不弹窗不推送）
  const firstAidDeps: FirstAidDeps = {
    happyBoxItems: ['一段想重温的旧照片', '一首让自己放松的歌', '一句写给自己的话'],
    soundscapes: [
      { id: 'rain', name: '雨声' },
      { id: 'wave', name: '海浪' },
      { id: 'white', name: '白噪音' },
    ],
    sanctuaryRoute: 'sanctuary',
    sanctuaryLabel: '安全岛',
  }
  const firstAid = computed<FirstAid | null>(() =>
    isLowMood(typeOf(), intensityOf()) ? buildFirstAid(typeOf(), firstAidDeps) : null,
  )

  // INCR-557：温和状态自评（非诊断，必挂安全岛入口）
  const selfCheckOpen = ref(false)
  const selfCheckAnswers = ref<Record<string, number>>({})
  const selfCheckResult = ref<SelfCheckResult | null>(null)
  function openSelfCheck() {
    selfCheckAnswers.value = {}
    selfCheckResult.value = null
    selfCheckOpen.value = true
  }
  function submitSelfCheck() {
    selfCheckResult.value = scoreSelfCheck(selfCheckAnswers.value)
  }
  function resetSelfCheck() {
    selfCheckAnswers.value = {}
    selfCheckResult.value = null
  }

  return {
    firstAid,
    selfCheckOpen,
    selfCheckAnswers,
    selfCheckResult,
    openSelfCheck,
    submitSelfCheck,
    resetSelfCheck,
  }
}
