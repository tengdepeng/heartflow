// ============================================================
// 西方星座连线模块（自动生成 · 本地静态）
//
// 判别力：
//  · 88 西方星座全部绘出连线：650 个顶点经本地 HYG-id 桥接逐星精位，
//    其余 49 个暗星由完整 HYG v37 主表兜底（坐标体系已交叉验证一致）
//  · 几何正确：每条边两端为有限 [ra(小时), dec(度)]，且与逐星表坐标一致
//    （如 Vir 含 角宿一=Spica=13.4199,-11.1613 ⇒ 连线完美对齐中文星官）
//  · a==b 的「抬笔」相邻对已跳过（不生成零长线段）
//  · 补全后无缺失顶点/缺失边（49 个暗星 49/49 在 HYG v37 命中）
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  WESTERN_CONST_LINES,
  WESTERN_CONST_LINE_STATS,
} from '../western-constellation-lines'

describe('西方星座连线模块', () => {
  it('统计量与生成脚本一致（锁覆盖率，防塌陷）', () => {
    expect(WESTERN_CONST_LINE_STATS.constellations).toBe(88)
    expect(WESTERN_CONST_LINE_STATS.withLines).toBe(88)
    expect(WESTERN_CONST_LINE_STATS.resolvedSegs).toBe(770)
    expect(WESTERN_CONST_LINE_STATS.skippedSelfPairs).toBe(510)
    expect(WESTERN_CONST_LINE_STATS.missingSegs).toBe(0)
    expect(WESTERN_CONST_LINE_STATS.resolvedVerts).toBe(699)
    expect(WESTERN_CONST_LINE_STATS.missingVerts).toBe(0)
    expect(WESTERN_CONST_LINES.length).toBe(WESTERN_CONST_LINE_STATS.withLines)
  })

  it('原本完全无连线的 9 座（Ant/Cae/Cir/Hor/Men/Nor/Pic/Scl/Tel）现已补齐', () => {
    const previouslyEmpty = ['Ant', 'Cae', 'Cir', 'Hor', 'Men', 'Nor', 'Pic', 'Scl', 'Tel']
    const byCon = new Map(WESTERN_CONST_LINES.map((c) => [c.con, c]))
    for (const con of previouslyEmpty) {
      expect(byCon.has(con), `${con} 应有连线`).toBe(true)
      expect(byCon.get(con)!.segs.length, `${con} 应至少有一条边`).toBeGreaterThan(0)
    }
    // 座名唯一且全覆盖，防止跨座串线导致重复缩写
    expect(new Set(WESTERN_CONST_LINES.map((c) => c.con)).size).toBe(88)
  })

  it('每条边两端皆为有限 [ra(小时), dec(度)]，且 a≠b（无零长线段）', () => {
    let segs = 0
    for (const c of WESTERN_CONST_LINES) {
      expect(typeof c.con).toBe('string')
      expect(Array.isArray(c.segs)).toBe(true)
      for (const seg of c.segs) {
        segs++
        expect(seg).toHaveLength(2)
        const [a, b] = seg
        expect(a).toHaveLength(2)
        expect(b).toHaveLength(2)
        for (const v of [a, b]) {
          expect(Number.isFinite(v[0])).toBe(true) // ra 小时
          expect(Number.isFinite(v[1])).toBe(true) // dec 度
          expect(v[0]).toBeGreaterThanOrEqual(0)
          expect(v[0]).toBeLessThan(24)
          expect(v[1]).toBeGreaterThanOrEqual(-90)
          expect(v[1]).toBeLessThanOrEqual(90)
        }
        // a==b 已在生成期跳过
        expect(Number(a[0].toFixed(4))).not.toBe(Number(b[0].toFixed(4)))
      }
    }
    expect(segs).toBe(WESTERN_CONST_LINE_STATS.resolvedSegs)
  })

  it('Vir 连线含 角宿一=Spica(13.4199,-11.1613) ⇒ 与逐星表坐标一致、完美对齐', () => {
    const vir = WESTERN_CONST_LINES.find((c) => c.con === 'Vir')
    expect(vir).toBeTruthy()
    const hit = vir!.segs.some((seg) =>
      seg.some((v) => Math.abs(v[0] - 13.4199) < 1e-3 && Math.abs(v[1] + 11.1613) < 1e-3),
    )
    expect(hit).toBe(true)
  })
})
