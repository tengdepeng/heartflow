// ============================================================
// 心流工坊 · 宪法面板门控（面板 ↔ 效果引擎显式联动 · L3 收口）
// ------------------------------------------------------------
// 缺口（2026-12-16 三维审查 L3）：宪法行为散落在各面板的注释与
// 开发者自觉里——例如 AudioNotePanel 的「第 1 条 本地私有」只是注释
// 声明，没有经过任何运行时门控；提交期审计也无法判断「面板源码里
// 到底有没有真的消费这根线」。
//
// 本表把「面板 → 条款 → 门控原语」升级为显式登记：
// - kernel ：内核条款（第 1 条本地私有），恒开、不随开关关闭；面板必须
//            在运行时调用 usePanelGate()，关键动作前用 blocked(clause) 校验；
// - elastic：弹性条款，绑定一个 EffectTarget；面板必须用 useEffect(target)
//            或 isTargetActive(target) 真实订阅（usePanelGate 内部即走
//            useEffect，与效果引擎同一广播通道）。
//
// 提交期闸门：scripts/gates/check-constitution-targets.mjs 的 H3 会校验
//   1) 登记的面板文件存在（相对 src/）；
//   2) 声明的 runtime 原语真的出现在面板源码里（剔除注释后）；
//   3) elastic 的 target 已在 EFFECT_CONSUMER_MAP 登记且不是 declared；
//   4) kernel 条款只允许第 1/2 条（内核条款），且不得绑 EffectTarget。
// ============================================================

import type { EffectTarget } from '../../engine/constitution-effects'
import { isTargetActive } from '../../engine/constitution-effect'
import { useEffect } from './use-effect'

/** 门控形态：内核条款恒开；弹性条款随效果引擎开关 */
export type TPanelGateMode = 'kernel' | 'elastic'

/** 面板消费的宪法门控原语（提交期闸门据此在面板源码里找真实调用） */
export type TPanelGateRuntime =
  | 'usePanelGate'
  | 'useEffect'
  | 'isTargetActive'
  | 'useExternalAIConsent'

export interface IPanelGateBinding {
  /** 面板文件（相对 src/，正斜杠） */
  panel: string
  /** 宪法条款号（未逐条定位到条款号时留空） */
  clause?: number
  mode: TPanelGateMode
  /** elastic 必填：绑定的效果目标；kernel 不得填 */
  target?: EffectTarget
  /** 面板源码中必须出现的门控原语 */
  runtime: TPanelGateRuntime
  /** 面板向用户的宪法承诺（用于展示，须与源码行为一致） */
  guarantee: string
}

/** 内核条款号（第 1 条本地私有 / 第 2 条超级自定义）——恒开、不随开关关闭 */
export const KERNEL_CLAUSES: readonly number[] = [1, 2]

export const PANEL_GATE_BINDINGS: readonly IPanelGateBinding[] = [
  {
    panel: 'components/AudioNotePanel.vue',
    clause: 1,
    mode: 'kernel',
    runtime: 'usePanelGate',
    guarantee: '录音 Blob 只写本机 IndexedDB，零网络端点；录音/保存前经 panel-gate 显式校验',
  },
  {
    panel: 'components/external-room/AIModelSettings.vue',
    clause: 1,
    mode: 'kernel',
    runtime: 'useExternalAIConsent',
    guarantee: '非本地 AI 端点须用户显式同意，未同意由 external-gate 出口闸 fail-closed 拦截',
  },
  {
    panel: 'components/ShadowReadingPanel.vue',
    clause: 1,
    mode: 'kernel',
    runtime: 'usePanelGate',
    guarantee: '跟读录音只在本机采集、解码、算分，零网络、零落盘；录音前经 panel-gate 显式校验第 1 条',
  },
  {
    panel: 'components/AutoArchivePanel.vue',
    mode: 'elastic',
    target: 'data:auto-archive',
    runtime: 'isTargetActive',
    guarantee: '仅当用户显式启用 data:auto-archive 才按阈值软归档，可还原、不静默删数据',
  },
  {
    panel: 'views/EmotionGarden.vue',
    mode: 'elastic',
    target: 'emotion:neutral',
    runtime: 'useEffect',
    guarantee: '中性呈现开启时去除冷暖/明暗倾向性着色（只呈现不评判）',
  },
  {
    panel: 'views/Study.vue',
    mode: 'elastic',
    target: 'note:fragment',
    runtime: 'useEffect',
    guarantee: '碎片速记入口受 note:fragment 门控，关闭后入口不渲染',
  },
]

/** 某面板登记的全部宪法门控绑定 */
export function panelGatesOf(panel: string): readonly IPanelGateBinding[] {
  return PANEL_GATE_BINDINGS.filter((b) => b.panel === panel)
}

/**
 * 某面板此刻是否被宪法门控拦截（纯读，非响应式）。
 * - kernel 绑定恒放行（内核条款不随开关关闭）；
 * - 指定 clause 时只检查该条款的绑定；未指定时检查该面板全部 elastic 绑定。
 */
export function isPanelGateBlocked(panel: string, clause?: number): boolean {
  for (const b of panelGatesOf(panel)) {
    if (clause !== undefined && b.clause !== clause) continue
    if (b.mode === 'kernel' || !b.target) continue
    if (!isTargetActive(b.target)) return true
  }
  return false
}

/** 某面板在指定条款（或第一条绑定）上的宪法承诺文本 */
export function panelGateGuaranteeOf(panel: string, clause?: number): string {
  const hit = panelGatesOf(panel).find((b) => (clause === undefined ? true : b.clause === clause))
  return hit?.guarantee ?? ''
}

export interface IPanelGateHandle {
  panel: string
  bindings: readonly IPanelGateBinding[]
  /** 响应式门控状态：elastic 绑定经 useEffect 订阅效果引擎，切换开关即时刷新 */
  blocked: (clause?: number) => boolean
  guaranteeOf: (clause?: number) => string
}

/**
 * 面板侧消费入口：在 <script setup> 顶层调用一次。
 * 内部对每个 elastic 绑定调用 useEffect(target)（效果引擎广播通道），
 * 面板据此在关键动作前显式校验 blocked()。
 */
export function usePanelGate(panel: string): IPanelGateHandle {
  const bindings = panelGatesOf(panel)
  const subs = bindings.map((b) =>
    b.mode === 'elastic' && b.target ? useEffect(b.target) : null,
  )

  function blocked(clause?: number): boolean {
    for (let i = 0; i < bindings.length; i++) {
      const b = bindings[i]
      if (clause !== undefined && b.clause !== clause) continue
      const sub = subs[i]
      if (sub && !sub.active.value) return true
    }
    return false
  }

  function guaranteeOf(clause?: number): string {
    const hit = bindings.find((b) => (clause === undefined ? true : b.clause === clause))
    return hit?.guarantee ?? ''
  }

  return { panel, bindings, blocked, guaranteeOf }
}
