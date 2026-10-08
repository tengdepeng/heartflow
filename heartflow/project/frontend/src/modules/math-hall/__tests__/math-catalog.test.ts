// ============================================================
// INCR-566：数学殿堂目录数据完整性测试
// 隔离文件：仅校验 math-catalog.ts 的静态目录与纯函数 helper，
// 不触碰任何并发 WIP 测试。
// 判别力前提：规格 112 模型全集，编号 1..112 唯一全覆盖。
// ============================================================
import { describe, expect, it } from 'vitest'
import {
  MATH_MODELS,
  MATH_POOLS,
  groupModelsByPool,
  countByStatus,
  STATUS_LABEL,
  type MathModelStatus,
} from '../math-catalog'

const VALID_STATUS: MathModelStatus[] = ['implemented', 'redline', 'reference']

describe('math-catalog 数据完整性', () => {
  it('总量为 112 且编号唯一覆盖 1..112', () => {
    expect(MATH_MODELS.length).toBe(112)
    const ids = MATH_MODELS.map((m) => m.id)
    expect(new Set(ids).size).toBe(112)
    const missing: number[] = []
    for (let i = 1; i <= 112; i++) if (!ids.includes(i)) missing.push(i)
    expect(missing, `缺失编号: ${missing.join(',')}`).toEqual([])
  })

  it('每条 status 合法', () => {
    for (const m of MATH_MODELS) {
      expect(VALID_STATUS.includes(m.status), `模型 #${m.id} status 非法: ${m.status}`).toBe(true)
    }
  })

  it('implemented 必有 room；redline 必无 room（互斥）', () => {
    for (const m of MATH_MODELS) {
      if (m.status === 'implemented') {
        expect(m.room, `已实现模型 #${m.id} 缺 room 跳转`).toBeTruthy()
      }
      if (m.status === 'redline') {
        expect(m.room, `红线模型 #${m.id} 不应有 room`).toBeUndefined()
      }
    }
  })

  it('每个资源池非空且全部池在 MATH_POOLS 中', () => {
    const seen = new Set<string>()
    for (const m of MATH_MODELS) {
      expect(MATH_POOLS.includes(m.pool), `模型 #${m.id} 池不在 MATH_POOLS: ${m.pool}`).toBe(true)
      seen.add(m.pool)
    }
    for (const pool of MATH_POOLS) {
      expect(seen.has(pool), `池 "${pool}" 为空`).toBe(true)
    }
  })

  it('groupModelsByPool 顺序与 MATH_POOLS 一致且池内按 id 升序', () => {
    const grouped = groupModelsByPool()
    expect(grouped.map((g) => g.pool)).toEqual(MATH_POOLS)
    for (const g of grouped) {
      const ids = g.models.map((m) => m.id)
      const sorted = [...ids].sort((a, b) => a - b)
      expect(ids, `池 "${g.pool}" 未升序`).toEqual(sorted)
    }
  })

  it('countByStatus 三态计数之和 = 总量；红线已按宪法全部解锁（redline 计 0）', () => {
    const c = countByStatus()
    expect(c.implemented + c.redline + c.reference).toBe(112)
    expect(c.implemented).toBeGreaterThan(0)
    // INCR-569：39 条原红线按弹性宪法第4条「只呈现不评判」重新界定为呈现式口径，全部解锁
    expect(c.redline).toBe(0)
    expect(c.reference).toBeGreaterThan(0)
  })

  it('39 条解锁项均带宪法依据与呈现式口径，且不再是红线', () => {
    const unlocked = MATH_MODELS.filter((m) => m.clause)
    expect(unlocked).toHaveLength(39)
    for (const m of unlocked) {
      expect(m.status, `模型 #${m.id} 解锁后不应仍为 redline`).not.toBe('redline')
      expect(m.presentation, `模型 #${m.id} 缺呈现式口径`).toBeTruthy()
    }
  })

  it('内核级宪法不可解锁：若出现 redline 必须可追溯到第1/2条', () => {
    // 内核级第1条本地私有 / 第2条超级自定义不可撼动；其余均应按第4条解锁为呈现式
    for (const m of MATH_MODELS) {
      if (m.status === 'redline') {
        expect(m.clause, `redline 模型 #${m.id} 必须标注内核级宪法依据`).toMatch(/第[12]条/)
      }
    }
  })

  it('STATUS_LABEL 含三态键', () => {
    expect(Object.keys(STATUS_LABEL).sort()).toEqual(['implemented', 'redline', 'reference'])
  })
})
