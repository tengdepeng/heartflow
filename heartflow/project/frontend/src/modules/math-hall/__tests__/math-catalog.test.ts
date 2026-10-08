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

  it('countByStatus 三态计数之和 = 总量且各态非空', () => {
    const c = countByStatus()
    expect(c.implemented + c.redline + c.reference).toBe(112)
    expect(c.implemented).toBeGreaterThan(0)
    expect(c.redline).toBeGreaterThan(0)
    expect(c.reference).toBeGreaterThan(0)
  })

  it('STATUS_LABEL 含三态键', () => {
    expect(Object.keys(STATUS_LABEL).sort()).toEqual(['implemented', 'redline', 'reference'])
  })
})
