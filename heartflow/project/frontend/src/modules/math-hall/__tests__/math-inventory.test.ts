// ============================================================
// INCR-570：本应用模型库（math-inventory）测试
// 隔离文件：不触碰 math-catalog.test.ts 与任何并发 WIP 测试。
// 核心判据：收录纪律的机器可验证性——
//   ① app 条目必须有「文件:函数」出处，且该文件的确存在、的确导出该函数（防编造出处）
//   ② classic 条目不得带 origin / room
//   ③ 与规格 112 目录互不相交（编号空间分离：APP-/CLS- vs 1..112）
// ============================================================
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import {
  INVENTORY,
  INVENTORY_DOMAINS,
  SOURCE_LABEL,
  groupInventoryByDomain,
  countInventoryBySource,
} from '../math-inventory'
import type { InventoryModel } from '../math-inventory'
import { MATH_MODELS } from '../math-catalog'

const SRC_ROOT = path.resolve(__dirname, '../../..') // src/
const MODULES_ROOT = path.join(SRC_ROOT, 'modules')

const APP = INVENTORY.filter((m) => m.source === 'app')
const CLS = INVENTORY.filter((m) => m.source === 'classic')

describe('math-inventory 目录完整性', () => {
  it('编号全局唯一', () => {
    const ids = INVENTORY.map((m) => m.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('两类来源均有条目且合计一致', () => {
    expect(APP.length).toBeGreaterThan(0)
    expect(CLS.length).toBeGreaterThan(0)
    expect(APP.length + CLS.length).toBe(INVENTORY.length)
    const c = countInventoryBySource()
    expect(c.app).toBe(APP.length)
    expect(c.classic).toBe(CLS.length)
  })

  it('所有领域都在 INVENTORY_DOMAINS 中登记', () => {
    for (const m of INVENTORY) {
      expect(INVENTORY_DOMAINS).toContain(m.domain)
    }
  })

  it('与规格 112 目录编号空间分离（无数字编号混入）', () => {
    for (const m of INVENTORY) {
      expect(/^(APP|CLS)-\d{2,}$/.test(m.id)).toBe(true)
    }
    // 且 112 目录里没有任何 APP-/CLS- 编号
    for (const m of MATH_MODELS) {
      expect(typeof m.id).toBe('number')
    }
  })
})

describe('math-inventory 收录纪律', () => {
  it('app 条目必带「文件:函数」出处（允许多函数以 / 并列）', () => {
    for (const m of APP) {
      expect(m.origin, `${m.id} 缺 origin`).toBeTruthy()
      expect(m.origin!).toMatch(
        /^[A-Za-z0-9_\-/]+\.ts:(?:[A-Za-z0-9_]+(?:\s*\/\s*[A-Za-z0-9_]+)*)$/,
      )
    }
  })

  it('app 条目的出处文件真实存在', () => {
    for (const m of APP) {
      const file = m.origin!.split(':')[0]
      const p = path.join(MODULES_ROOT, file)
      expect(fs.existsSync(p), `出处文件不存在: ${m.origin}`).toBe(true)
    }
  })

  it('app 条目的出处文件确实定义该函数（防编造出处）', () => {
    // 笔记：部分函数是 composable 内部定义、经 return {…} 暴露（如 recovery-optimizer.ts），
    // 故判定「在文件中以 function / const 声明，或以属性名出现在 return/导出对象中」即可，
    // 不强求顶层 export 关键字。
    const fnExists = (src: string, name: string) =>
      new RegExp(`\\bfunction\\s+${name}\\b`).test(src) ||
      new RegExp(`\\bconst\\s+${name}\\b`).test(src) ||
      new RegExp(`(?:\\breturn\\s*{[^}]*|[,{]\\s*)${name}\\s*[,}:]`).test(src)

    for (const m of APP) {
      const [file, fns] = m.origin!.split(':')
      const src = fs.readFileSync(path.join(MODULES_ROOT, file), 'utf8')
      for (const fn of fns.split('/').map((s) => s.trim())) {
        expect(fnExists(src, fn), `${m.origin} 中未找到函数 ${fn}`).toBe(true)
      }
    }
  })

  it('app 条目若带 room 则为合法路由 path（以 / 开头）', () => {
    for (const m of APP) {
      if (m.room) expect(m.room.startsWith('/'), `${m.id} room 非法`).toBe(true)
    }
  })

  it('classic 条目不带 origin 与 room（未实现即不标注出处）', () => {
    for (const m of CLS) {
      expect(m.origin).toBeUndefined()
      expect(m.room).toBeUndefined()
    }
  })

  it('可能滑向处方的条目带宪法依据与呈现式口径', () => {
    const prescriptive = ['博弈与决策', '金融数学', '优化与搜索']
    for (const m of INVENTORY) {
      if (prescriptive.includes(m.domain) || m.domain === '财富与资源') {
        expect(m.clause, `${m.id} 缺宪法依据`).toBeTruthy()
        expect(m.presentation, `${m.id} 缺呈现式口径`).toBeTruthy()
      }
    }
  })

  it('SOURCE_LABEL 覆盖两类来源', () => {
    expect(SOURCE_LABEL.app).toBeTruthy()
    expect(SOURCE_LABEL.classic).toBeTruthy()
  })
})

describe('math-inventory 分组与筛选', () => {
  it('按领域分组不丢条目且顺序依 INVENTORY_DOMAINS', () => {
    const groups = groupInventoryByDomain()
    const flat = groups.flatMap((g) => g.models)
    expect(flat.length).toBe(INVENTORY.length)

    const order = groups.map((g) => g.domain)
    const expected = INVENTORY_DOMAINS.filter((d) => order.includes(d))
    expect(order).toEqual(expected)
  })

  it('筛选单一来源后分组只含该来源', () => {
    const onlyApp = groupInventoryByDomain(APP)
    expect(onlyApp.flatMap((g) => g.models).every((m) => m.source === 'app')).toBe(true)
    const onlyCls = groupInventoryByDomain(CLS)
    expect(onlyCls.flatMap((g) => g.models).every((m: InventoryModel) => m.source === 'classic')).toBe(true)
  })

  it('countInventoryBySource 对传入子集生效', () => {
    expect(countInventoryBySource(APP)).toEqual({ app: APP.length, classic: 0 })
    expect(countInventoryBySource(CLS)).toEqual({ app: 0, classic: CLS.length })
  })
})
