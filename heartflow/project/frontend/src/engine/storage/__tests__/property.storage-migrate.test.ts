// ================================================================
// 属性测试 · 存储 schema 迁移链的不变量
// ------------------------------------------------------------
// 目的：对**真实的** migrate() 实现（engine/storage/core.ts）做属性测试，
//       而非对模型 —— 上一波 audit/model_check.mjs 的 M1 是**模型**，
//       它只能证「模型自洽」，证不了「实现自洽」。本文件补上这一层。
//
// 验证的不变量（对任意随机旧版 schema 都必须成立）：
//   A1 幂等性：migrate(migrate(x)) ≡ migrate(x)
//   A2 版本单调：迁移后 version 恒为 SCHEMA_VERSION
//   A3 键集不减：迁移不丢顶层字段
//   A4 数据保全：既有数组/对象的**内容**不被改写（除非该版本规则明确要改）
//   A5 hydrate ≡ migrate：version ≠ 当前时两者结果一致
//   A6 幂等的**终态**：反复迁移 N 次结果恒定
//   A7 无异常：任意输入（含畸形）都不抛异常
// ================================================================

import { describe, it, expect } from 'vitest'
import fc from 'fast-check'
import { migrate, hydrate, SCHEMA_VERSION, DEFAULT_CONFIG } from '../core'

/** 任意 JSON 值（用于生成随机的旧版 schema 片段） */
const arbJsonValue = (): fc.Arbitrary<unknown> =>
  fc.oneof(
    fc.constant(null),
    fc.boolean(),
    fc.integer(),
    fc.double(),
    fc.string({ maxLength: 20 }),
    fc.array(fc.string({ maxLength: 10 }), { maxLength: 4 }),
    fc.dictionary(fc.string({ maxLength: 8 }), fc.string({ maxLength: 10 }), { maxKeys: 4 }),
  )

/** 随机的「旧版 schema」：版本号 + 若干可能存在的顶层字段 */
const arbLegacySchema = () =>
  fc
    .record(
      {
        version: fc.integer({ min: 0, max: SCHEMA_VERSION + 2 }),
        crystals: fc.array(
          fc.record({
            id: fc.string({ minLength: 1, maxLength: 8 }),
            shape: fc.string({ minLength: 1, maxLength: 8 }),
            intensity: fc.double({ min: 0, max: 1 }),
            color: fc.string({ minLength: 1, maxLength: 9 }),
            createdAt: fc.constant('2026-01-01T00:00:00Z'),
            position: fc.record({ x: fc.integer(), y: fc.integer() }),
          }),
          { maxLength: 4 },
        ),
        notes: fc.array(
          fc.record({
            id: fc.string({ minLength: 1, maxLength: 8 }),
            title: fc.string({ maxLength: 12 }),
            content: fc.string({ maxLength: 30 }),
          }),
          { maxLength: 4 },
        ),
        sessions: fc.array(fc.record({ id: fc.string({ minLength: 1, maxLength: 8 }) }), {
          maxLength: 3,
        }),
        kvStore: fc.dictionary(fc.string({ maxLength: 8 }), arbJsonValue(), { maxKeys: 3 }),
      },
      // fast-check v4：record 默认**全部键必需**，用 requiredKeys: [] 表达「都可缺省」
      // （即 {x, y} / {x} / {y} / {} 四种形状都可能生成）。
      { requiredKeys: [] },
    )
    .chain((base) => {
      // 随机剔除一部分字段，模拟「不同年代的数据形状差异很大」
      return fc
        .array(fc.constantFrom('crystals', 'notes', 'sessions', 'kvStore'), {
          maxLength: 4,
        })
        .map((drop) => {
          const out: Record<string, unknown> = { ...base }
          for (const d of drop) delete out[d]
          return out
        })
    })

describe('属性测试 · 存储迁移链不变量（直接驱动真实 migrate）', () => {
  it('A1/A2/A6 幂等性 + 版本单调 + 终态恒定', () => {
    fc.assert(
      fc.property(arbLegacySchema(), (raw) => {
        const once = migrate(raw as never)
        // A2：版本单调
        expect(once.version).toBe(SCHEMA_VERSION)
        // A1：幂等
        const twice = migrate(once as never)
        expect(JSON.stringify(twice)).toBe(JSON.stringify(once))
        // A6：反复迁移结果恒定
        const thrice = migrate(twice as never)
        expect(JSON.stringify(thrice)).toBe(JSON.stringify(once))
      }),
      { numRuns: 200 },
    )
  })

  it('A3 顶层键集不减（迁移不丢字段）', () => {
    fc.assert(
      fc.property(arbLegacySchema(), (raw) => {
        const before = new Set(Object.keys(raw))
        const after = new Set(Object.keys(migrate(raw as never)))
        for (const k of before) {
          expect(after.has(k)).toBe(true)
        }
      }),
      { numRuns: 200 },
    )
  })

  it('A4 既有数组内容不被改写（notes/sessions/kvStore）', () => {
    fc.assert(
      fc.property(arbLegacySchema(), (raw) => {
        const typed = raw as {
          version?: number
          crystals?: { id?: string; shape?: string; position?: unknown }[]
          notes?: unknown
          sessions?: unknown
          kvStore?: unknown
        }
        const out = migrate(raw as never)
        if (typed.notes) {
          expect(JSON.stringify(out.notes)).toBe(JSON.stringify(typed.notes))
        }
        if (typed.sessions) {
          expect(JSON.stringify(out.sessions)).toBe(JSON.stringify(typed.sessions))
        }
        if (typed.kvStore) {
          expect(JSON.stringify(out.kvStore)).toBe(JSON.stringify(typed.kvStore))
        }
        // crystals：v1→v2 会移除 position（这是**明确的版本规则**，非数据丢失）
        if (typed.crystals) {
          expect(out.crystals.length).toBe(typed.crystals.length)
          for (const c of out.crystals) {
            // position 的移除是「v1 → v2」的版本规则，只在 version < 2 时执行。
            // version ≥ 2 的数据本就不该含 position（正常流程里 v1 迁移已清掉），
            // 此时残留不构成缺陷 —— 故按版本分别断言。
            if ((typed.version ?? 0) < 2) {
              expect('position' in c).toBe(false)
            }
            expect('id' in c).toBe(true)
            expect('shape' in c).toBe(true)
          }
        }
      }),
      { numRuns: 200 },
    )
  })

  it('A5 hydrate ≡ migrate（version ≠ 当前时）', () => {
    fc.assert(
      fc.property(
        arbLegacySchema().filter((r) => (r as { version?: number }).version !== SCHEMA_VERSION),
        (raw) => {
          const m = migrate(raw as never)
          const h = hydrate(raw as never)
          expect(JSON.stringify(h)).toBe(JSON.stringify(m))
        },
      ),
      { numRuns: 200 },
    )
  })

  it('A7 任意畸形输入都不抛异常', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.constant({}),
          fc.constant({ version: 0 }),
          fc.constant({ version: 999 }),
          fc.constant({ version: -1 }),
          fc.constant({ config: null }),
          fc.constant({ config: 123 }),
          fc.constant({ crystals: 'not-an-array' }),
          fc.constant({ crystals: [null] }),
          fc.constant({ crystals: [undefined] }),
          fc.constant({ crystals: [42] }),
          fc.constant({ crystals: 'str' }),
          fc.constant({ notes: { a: 1 } }),
          fc.constant({ version: 1, config: { gestures: 'x' } }),
          fc.constant({ version: 1, config: { advisor: { dingyinThresholds: 5 } } }),
          fc.constant({ version: 1, config: { astrolabe: 5 } }),
          fc.constant({ version: 1, config: { lifecycle: null } }),
        ),
        (raw) => {
          expect(() => migrate(raw as never)).not.toThrow()
          expect(() => hydrate(raw as never)).not.toThrow()
        },
      ),
      { numRuns: 100 },
    )
  })

  it('A8 畸形数组不污染迁移结果（crystals 归一为数组）', () => {
    // 迁移是读用户存储的入口：畸形输入不该让应用起不来（白屏），
    // 也不该把畸形值原样带进后续的存储写入（否则污染会固化）。
    fc.assert(
      fc.property(
        fc.oneof(
          fc.constant('not-an-array'),
          fc.constant(42),
          fc.constant({ a: 1 }),
          fc.constant(true),
        ),
        (bad) => {
          const out = migrate({ version: 1, crystals: bad } as never)
          expect(Array.isArray(out.crystals)).toBe(true)
        },
      ),
      { numRuns: 50 },
    )
  })

  it('A9 默认值表正确性：migrate({}) 的 config 逐字段等于 DEFAULT_CONFIG', () => {
    // 项 7（2026-10-25 续作）：此前默认值仅被「既有单测」间接覆盖。
    // 此处对 DEFAULT_CONFIG 的每个顶层字段做**逐字段断言**，使「默认值表正确」
    // 成为显式可执行不变量 —— 将来改动 DEFAULT_CONFIG 或 migrate 漏补字段会立刻失败。
    // 注：migrate 会向 config 额外注入 DEFAULT_CONFIG 没有的字段（如 visualization），
    // 故用「逐字段保真」而非「整对象深相等」。
    const result = migrate({} as never)
    const keys = Object.keys(DEFAULT_CONFIG) as (keyof typeof DEFAULT_CONFIG)[]
    const cfg = result.config as unknown as Record<string, unknown>
    const def = DEFAULT_CONFIG as unknown as Record<string, unknown>
    for (const key of keys) {
      expect(cfg[key]).toEqual(def[key])
    }
  })
})
