// ============================================================
// 七曜 / 二十八宿 · 跨房间联动 composable
//
// 目的：把「某日的七曜 + 二十八宿（双体系）」封装成可响应的薄 composable，
//       供岁时阁以外的房间（首页 hub / 根脉之庭 / 身心 / 时间回廊 / 幕僚引导）
//       直接取「当日值」做联动展示，而无需各自重算历法。
//
// 宪法口径：
//  ① 本地私有：数据全部来自本地静态引擎（./index + ./seven-luminary），不联网。
//  ② 超级自定义：各房间自行决定是否渲染、是否展开双体系对照（组件层面开关，
//     本 composable 只吐数据，不替房间做呈现决策）。
// ============================================================

import { computed, type ComputedRef, type Ref } from 'vue'
import { almanacOf } from './index'
import {
  sevenLuminaryOf,
  sevenLuminaryEn,
  sevenLuminaryPlanet,
  mansionDualOf,
  luminaryBasisOf,
  type MansionDual,
  type SevenLuminary,
} from './seven-luminary'

/** 某日七曜 / 二十八宿的聚合视图（供跨房联动消费） */
export interface LuminaryInfo {
  /** 七曜（日月火水木金土） */
  luminary: SevenLuminary
  /** 七曜对应行星名（天文对应） */
  planet: string
  /** 七曜西文名 */
  en: string
  /** 二十八宿（体系 A 连缀轮值，已对在线万年历验证） */
  mansion: string
  /** 值宿双体系对照（两派说法可能不同，如实呈现） */
  mansionDual: MansionDual
  /** 推演依据（日支 + 七曜），便于房间自行核对口诀 */
  basis: { branch: string; luminary: SevenLuminary }
}

/** 运行时判断是否为 ref（避免依赖 vue 的 isRef 引入额外耦合） */
function isRef(x: unknown): x is Ref<unknown> {
  return !!x && typeof x === 'object' && 'value' in x
}

/** 归一：接受 Date 或 Ref<Date | undefined>，缺省取当前本地日期 */
function resolveDate(date?: Date | Ref<Date | undefined>): Date {
  if (isRef(date)) return (date.value as Date) ?? new Date()
  return (date as Date) ?? new Date()
}

/**
 * 取某日（或响应式日期）的七曜 / 二十八宿聚合信息。
 * 返回 ComputedRef —— 日期变化或依赖变化自动重算，房间端直接解包即用。
 *
 * @example
 *   const today = useLuminary()            // 今日
 *   const rootDay = useLuminary(someDateRef) // 纪念日当天
 */
export function useLuminary(date?: Date | Ref<Date | undefined>): ComputedRef<LuminaryInfo> {
  return computed<LuminaryInfo>(() => {
    const d = resolveDate(date)
    const a = almanacOf(d)
    const dual = mansionDualOf(d, a.mansion)
    const b = luminaryBasisOf(d)
    return {
      luminary: sevenLuminaryOf(d),
      planet: sevenLuminaryPlanet(d),
      en: sevenLuminaryEn(d),
      mansion: a.mansion,
      mansionDual: dual,
      basis: { branch: b.branch, luminary: b.luminary },
    }
  })
}

/** 便捷封装：取「今日」七曜 / 二十八宿（首页 hub 每日卡用） */
export function useAlmanacToday(): ComputedRef<LuminaryInfo> {
  return useLuminary()
}
