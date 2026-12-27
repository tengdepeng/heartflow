// ============================================================
// 自律工坊 · 自选奖励商店（深度借鉴第二轮 P1-4）
// 对标：人升「自定义奖励商店」——用户用成长值兑换自己设定的奖励。
// 宪法红线：纯正向自我激励；默认关、无排行、无惩罚、无连续签到压力、
// 不改动既有成长值计算规则（兑换单独记 spent，原 totalPoints 保持原样）。
// ============================================================

import { ref, computed } from 'vue'
import { storage } from '../../engine/storage'

export interface RewardShopItem {
  id: string
  title: string
  cost: number
  /** 兑换发生时间（ISO 字符串，可多次） */
  redeemedAt: string[]
}

export interface RewardShopState {
  enabled: boolean
  items: RewardShopItem[]
  /** 累计已兑换消耗的成长值（不回写原习惯统计） */
  spent: number
}

export function emptyRewardShop(): RewardShopState {
  return { enabled: false, items: [], spent: 0 }
}

/** 容错归一化：旧数据/脏字段不崩，成本为正整数，spent 非负 */
export function normalizeRewardShop(raw: unknown): RewardShopState {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const items: RewardShopItem[] = Array.isArray(obj.items)
    ? obj.items
        .filter((it): it is Record<string, unknown> => !!it && typeof it === 'object')
        .map((it, i) => ({
          id: typeof it.id === 'string' && it.id ? it.id : `rshop_${i}`,
          title: typeof it.title === 'string' ? it.title.trim() : '',
          cost: Math.max(1, Math.floor(Number(it.cost) || 1)),
          redeemedAt: Array.isArray(it.redeemedAt)
            ? it.redeemedAt.filter((x): x is string => typeof x === 'string')
            : [],
        }))
        .filter((it) => it.title)
    : []
  const spent = Math.max(0, Math.floor(Number(obj.spent) || 0))
  return { enabled: obj.enabled === true, items, spent }
}

/** 当前可用成长值（累计成长值 - 已兑换消耗，下限 0） */
export function availableRewardPoints(totalPoints: number, spent: number): number {
  if (!Number.isFinite(totalPoints) || !Number.isFinite(spent)) return 0
  return Math.max(0, Math.floor(totalPoints) - Math.floor(spent))
}

/** 新增自定义奖励项（纯函数，不改入参；成本限制 1..100000） */
export function addRewardItem(
  state: RewardShopState,
  title: string,
  cost: number,
  id: string,
): RewardShopState {
  const clean = title.trim()
  const amount = Math.min(100000, Math.max(1, Math.floor(Number(cost) || 1)))
  if (!clean || state.items.some((it) => it.title === clean)) return state
  return {
    ...state,
    items: [...state.items, { id, title: clean, cost: amount, redeemedAt: [] }],
  }
}

export function removeRewardItem(state: RewardShopState, id: string): RewardShopState {
  const target = state.items.find((it) => it.id === id)
  if (!target) return state
  return {
    ...state,
    // 已兑换历史消耗保留在 spent，不因删除奖励项而凭空返还成长值
    items: state.items.filter((it) => it.id !== id),
  }
}

export interface RedeemResult {
  state: RewardShopState
  ok: boolean
  message: string
}

/** 兑换一项奖励：达标才扣减可用额度并留痕；达标不足时给中性提示、不评判 */
export function redeemReward(
  state: RewardShopState,
  id: string,
  totalPoints: number,
  nowIso = new Date().toISOString(),
): RedeemResult {
  const item = state.items.find((it) => it.id === id)
  if (!state.enabled) return { state, ok: false, message: '自选奖励尚未开启' }
  if (!item) return { state, ok: false, message: '奖励项不存在' }
  if (availableRewardPoints(totalPoints, state.spent) < item.cost) {
    return { state, ok: false, message: '成长值还不够，随时可以再来' }
  }
  const next: RewardShopState = {
    ...state,
    spent: state.spent + item.cost,
    items: state.items.map((it) =>
      it.id === id ? { ...it, redeemedAt: [...it.redeemedAt, nowIso] } : it,
    ),
  }
  return { state: next, ok: true, message: `已兑换「${item.title}」` }
}

/** 本地 KV 单例（默认关，零网络） */
export function useRewardShop() {
  const state = ref<RewardShopState>(normalizeRewardShop(storage.getKV('hf:discipline:reward_shop', null)))
  function persist(next: RewardShopState) {
    state.value = next
    storage.setKV('hf:discipline:reward_shop', next)
  }
  return {
    state,
    enabled: computed(() => state.value.enabled),
    items: computed(() => state.value.items),
    spent: computed(() => state.value.spent),
    setEnabled(v: boolean) {
      persist({ ...state.value, enabled: v })
    },
    add(title: string, cost: number) {
      persist(addRewardItem(state.value, title, cost, `rshop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`))
    },
    remove(id: string) {
      persist(removeRewardItem(state.value, id))
    },
    redeem(id: string, totalPoints: number): RedeemResult {
      const res = redeemReward(state.value, id, totalPoints)
      if (res.ok) persist(res.state)
      return res
    },
  }
}
