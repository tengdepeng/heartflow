// ============================================================
// 自选奖励商店单测（深度借鉴第二轮 P1-4）
// 覆盖：默认关 · 归一化容错 · 可用成长值 · 幂等增删 · 兑换与不足提示 · 不改原成长值
// ============================================================
import { describe, expect, it } from 'vitest'
import {
  addRewardItem,
  availableRewardPoints,
  emptyRewardShop,
  normalizeRewardShop,
  redeemReward,
  removeRewardItem,
} from '../reward-shop'

function enabledShop() {
  const base = { ...emptyRewardShop(), enabled: true }
  return addRewardItem(base, '泡一壶茶', 30, 'r1')
}

describe('normalizeRewardShop / availableRewardPoints', () => {
  it('默认关且空项', () => {
    expect(emptyRewardShop()).toEqual({ enabled: false, items: [], spent: 0 })
    expect(normalizeRewardShop(null)).toEqual(emptyRewardShop())
  })

  it('脏数据容错：非法成本/非数组兑换记录不崩', () => {
    const s = normalizeRewardShop({
      enabled: true,
      spent: -5,
      items: [{ id: 'a', title: ' 散步 ', cost: 0, redeemedAt: 'bad' }, { title: '   ' }],
    })
    expect(s.enabled).toBe(true)
    expect(s.spent).toBe(0)
    expect(s.items).toEqual([{ id: 'a', title: '散步', cost: 1, redeemedAt: [] }])
  })

  it('可用成长值 = 累计 - 已兑换，下限 0', () => {
    expect(availableRewardPoints(100, 30)).toBe(70)
    expect(availableRewardPoints(20, 30)).toBe(0)
    expect(availableRewardPoints(NaN, 0)).toBe(0)
  })
})

describe('addRewardItem / removeRewardItem', () => {
  it('新增去重、纯函数不改入参；删除保留已消耗额度', () => {
    const base = enabledShop()
    const snapshot = JSON.stringify(base)
    expect(addRewardItem(base, ' 泡一壶茶 ', 20, 'r2')).toBe(base)
    const withTwo = addRewardItem(base, '看一集剧', 50, 'r2')
    expect(withTwo.items).toHaveLength(2)
    expect(JSON.stringify(base)).toBe(snapshot)
    expect(removeRewardItem(withTwo, 'r2').items).toHaveLength(1)
    expect(removeRewardItem(withTwo, 'missing')).toBe(withTwo)
  })
})

describe('redeemReward', () => {
  it('未开启拒绝；成长值不足给中性提示且不改状态', () => {
    const closed = emptyRewardShop()
    expect(redeemReward(addRewardItem(closed, '茶', 10, 'r1'), 'r1', 100).ok).toBe(false)
    const shop = enabledShop()
    const lack = redeemReward(shop, 'r1', 29, '2026-12-27T10:00:00.000Z')
    expect(lack.ok).toBe(false)
    expect(lack.message).toBe('成长值还不够，随时可以再来')
    expect(lack.state).toBe(shop)
  })

  it('达标兑换扣可用额度、记时间、可重复；原 totalPoints 不变', () => {
    const totalPoints = 70
    const first = redeemReward(enabledShop(), 'r1', totalPoints, '2026-12-27T10:00:00.000Z')
    expect(first.ok).toBe(true)
    expect(first.state.spent).toBe(30)
    expect(first.state.items[0].redeemedAt).toEqual(['2026-12-27T10:00:00.000Z'])
    expect(totalPoints).toBe(70)
    expect(availableRewardPoints(totalPoints, first.state.spent)).toBe(40)
    const second = redeemReward(first.state, 'r1', totalPoints, '2026-12-27T11:00:00.000Z')
    expect(second.ok).toBe(true)
    expect(second.state.spent).toBe(60)
    const cheap = addRewardItem(second.state, '深呼吸', 10, 'r2')
    const third = redeemReward(cheap, 'r2', totalPoints, '2026-12-27T12:00:00.000Z')
    expect(third.ok).toBe(true)
    expect(third.state.spent).toBe(70)
    expect(redeemReward(third.state, 'r2', totalPoints).ok).toBe(false)
  })
})
