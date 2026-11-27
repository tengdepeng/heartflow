import { describe, expect, it } from 'vitest'
import { liuyaoOf } from '../liuyao'

/** 八宫纯卦纳甲天干（伏神须来自本宫首卦） */
const PURE_STEM: Record<string, string> = {
  乾: '甲', 坤: '乙', 震: '庚', 巽: '辛', 坎: '戊', 离: '己', 艮: '丙', 兑: '丁',
}
const FIVE_QIN = ['父母', '兄弟', '子孙', '妻财', '官鬼']

describe('六爻伏神（开源判据移植）', () => {
  it('本卦六亲不全时从本宫纯卦取伏神：一亲一伏、不在本卦出现、来自本宫纳甲', () => {
    let withHidden = 0
    let withoutHidden = 0
    for (let m = 1; m <= 12; m++) {
      for (let d = 1; d <= 28; d += 3) {
        const p = liuyaoOf(new Date(2026, m - 1, d, 10, 0, 0))
        const present = new Set(p.yao.map((y) => y.sixQin))
        const hidden = p.hiddenSpirits
        // 红灯点：字段未实现时为 undefined
        expect(Array.isArray(hidden), `${m}/${d} hiddenSpirits 未实现`).toBe(true)
        if (!hidden!.length) { withoutHidden++; continue }
        withHidden++
        const seen = new Set<string>()
        for (const h of hidden!) {
          expect(FIVE_QIN).toContain(h.sixQin)
          expect(present.has(h.sixQin), `伏神 ${h.sixQin} 不应在本卦六亲中`).toBe(false)
          expect(seen.has(h.sixQin), `一亲一伏：${h.sixQin} 重复`).toBe(false)
          seen.add(h.sixQin)
          expect(h.naJia[0], `伏神须来自${p.palace}宫纯卦纳甲`).toBe(PURE_STEM[p.palace])
          expect(h.position).toBeGreaterThanOrEqual(1)
          expect(h.position).toBeLessThanOrEqual(6)
          expect(h.flyingGod.length).toBeGreaterThan(0)
        }
      }
    }
    expect(withHidden, '应存在六亲不全的卦').toBeGreaterThan(0)
    expect(withoutHidden, '应存在六亲俱全的卦（零伏神）').toBeGreaterThan(0)
  })

  it('飞神=本卦同爻位六亲，伏神干支=本宫纯卦同爻位', () => {
    const p = liuyaoOf(new Date(2026, 1, 20, 4, 0, 0))
    expect(p.hiddenSpirits!.length).toBeGreaterThan(0)
    for (const h of p.hiddenSpirits!) {
      expect(h.flyingGod).toBe(p.yao[h.position - 1]?.sixQin)
    }
  })

  it('口径如实标注（notes 含伏神，且只呈现不判断）', () => {
    const p = liuyaoOf(new Date(2026, 5, 15, 14, 0, 0))
    expect(p.notes.some((n) => n.includes('伏神'))).toBe(true)
  })
})
