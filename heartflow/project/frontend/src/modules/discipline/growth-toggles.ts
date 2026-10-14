// ============================================================
// 自律工坊 · 成长维度开关（第09类反哺 · 宪法第2条超级自定义）
// streak-system 的 5 项能力中，贴近第09类红线「拒绝 XP/等级/排行/积分」的部分
// （连续等级体系 / 徽章稀有度 / 捆绑倍率加成）由用户开关门控，默认关（fail-closed）；
// 合规的「成长维度」能力（习惯建议 / 失败分析 / 习惯捆绑编排）默认开。
// 全本地存储，不联网。
// ============================================================

import { ref } from 'vue'
import { storage } from '../../engine/storage'

/** 成长维度开关的存储键（测试与外部观测用） */
export const GROWTH_TOGGLE_KEY = 'hf:discipline:growth_toggles'

export interface GrowthToggles {
  /** 习惯建议（合规） */
  suggestions: boolean
  /** 失败分析（合规） */
  failureAnalysis: boolean
  /** 习惯捆绑编排（合规；倍率数值的展示另受 bonusMultiplier 控制） */
  bundles: boolean
  /** 连续等级体系（青铜→传说，贴近红线「等级」）——默认关 */
  streakLevels: boolean
  /** 成就徽章（含稀有度，贴近红线「游戏化收集」）——默认关 */
  badges: boolean
  /** 捆绑倍率加成数值（贴近红线「积分加成」）——默认关；关时只显示完成状态不显示倍率 */
  bonusMultiplier: boolean
}

/** 默认值：合规项开、贴近红线项关（fail-closed） */
export const DEFAULT_GROWTH_TOGGLES: GrowthToggles = {
  suggestions: true,
  failureAnalysis: true,
  bundles: true,
  streakLevels: false,
  badges: false,
  bonusMultiplier: false,
}

const toggles = ref<GrowthToggles>(loadToggles())

function loadToggles(): GrowthToggles {
  try {
    const raw = JSON.parse(storage.getKV<string>(GROWTH_TOGGLE_KEY, ''))
    if (raw && typeof raw === 'object') {
      // 与默认值合并：新增键有默认，缺键不穿透为 undefined
      return { ...DEFAULT_GROWTH_TOGGLES, ...(raw as Partial<GrowthToggles>) }
    }
  } catch {
    /* 落到默认 */ }
  return { ...DEFAULT_GROWTH_TOGGLES }
}

function saveToggles(): void {
  storage.setKV(GROWTH_TOGGLE_KEY, JSON.stringify(toggles.value))
}

/** 成长维度开关（模块级单例，响应式） */
export function useGrowthToggles() {
  function setToggle(key: keyof GrowthToggles, value: boolean): void {
    if (toggles.value[key] === value) return
    toggles.value = { ...toggles.value, [key]: value }
    saveToggles()
  }

  function resetToggles(): void {
    toggles.value = { ...DEFAULT_GROWTH_TOGGLES }
    saveToggles()
  }

  return { toggles, setToggle, resetToggles }
}

/** 测试专用：重置为默认并从存储清除 */
export function resetGrowthToggles(): void {
  toggles.value = { ...DEFAULT_GROWTH_TOGGLES }
  storage.setKV(GROWTH_TOGGLE_KEY, JSON.stringify(toggles.value))
}
