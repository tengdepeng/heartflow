// 幕僚交互共享能力层 · 三形态（应用内球 / 养成面板 / 桌面独立窗）单一真源
// 抽取自 MirrorSelf.vue 的内联点击反馈逻辑，与 tap-feedback.ts 纯函数真源配套：
//   - tap-feedback.ts   判据层：六档气质解析、台词表、动作 class（无状态、无 DOM）
//   - 本 composable     编排层：会话内序号、台词气泡显隐、一次性动作、定时器生命周期
// 三宿主挂同一份逻辑 ⇒ 台词轮换 / 动作 / 气泡时长 / active 态完全同源（消除异形反馈）。
// 不读写 KV、不碰路由、默认行为零变化；宿主专有能力（流星菜单/养成/拖拽）仍各自持有。

import { computed, getCurrentInstance, onBeforeUnmount, ref, toValue, type MaybeRefOrGetter } from 'vue'
import type { CompanionTemperament } from '../../types/advisor'
import {
  pickTapLine,
  resolveTapMood,
  tapReactionClass,
  type TTapFeedbackMood,
} from './tap-feedback'

export interface CompanionInteractionOptions {
  /** 用户显式选择的气质；未选时按时段态回落（与 orbState 同口径） */
  preferredMood: MaybeRefOrGetter<CompanionTemperament | undefined>
  /** 时段态标识（orb-night / orb-dusk / 其它），仅 preferredMood 为空时生效 */
  orbState: MaybeRefOrGetter<string>
  /** 气泡停留时长，默认 2600ms */
  lineDuration?: number
  /** 动作 class 移除时长，默认 500ms（460ms 动画 + 余量） */
  reactionDuration?: number
}

/**
 * 三形态共用的轻点反馈编排。
 * triggerTap(overrideLine?) 可传宿主定制台词（如桌面窗带名字的招呼）；
 * 不传则用共享 TAP_LINES 按会话内序号轮换。无论哪种都消耗一个序号、挂同一套动作。
 */
export function useCompanionInteraction(opts: CompanionInteractionOptions) {
  const tapLine = ref('')
  const tapLineShow = ref(false)
  const tapReaction = ref('')
  const tapSeq = ref(0)
  let lineTimer: number | undefined
  let reactionTimer: number | undefined

  const tapMood = computed<TTapFeedbackMood>(() =>
    resolveTapMood(toValue(opts.preferredMood), toValue(opts.orbState)),
  )

  function triggerTap(overrideLine?: string): void {
    const seq = tapSeq.value++
    tapLine.value = overrideLine || pickTapLine(tapMood.value, seq)
    tapLineShow.value = true
    tapReaction.value = tapReactionClass(tapMood.value)
    if (lineTimer) window.clearTimeout(lineTimer)
    lineTimer = window.setTimeout(() => { tapLineShow.value = false }, opts.lineDuration ?? 2600)
    if (reactionTimer) window.clearTimeout(reactionTimer)
    reactionTimer = window.setTimeout(() => { tapReaction.value = '' }, opts.reactionDuration ?? 500)
  }

  function dispose(): void {
    if (lineTimer) window.clearTimeout(lineTimer)
    if (reactionTimer) window.clearTimeout(reactionTimer)
    lineTimer = undefined
    reactionTimer = undefined
  }

  // 仅在组件 setup 上下文里注册自动清理；纯逻辑调用（测试/工具函数）由调用方显式 dispose。
  if (getCurrentInstance()) onBeforeUnmount(dispose)

  return {
    tapLine,
    tapLineShow,
    tapReaction,
    tapSeq,
    tapMood,
    triggerTap,
    dispose,
  }
}
