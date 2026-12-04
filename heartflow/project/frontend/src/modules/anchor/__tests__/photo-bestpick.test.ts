// B6：dHash / 质量分 / 确定性聚类 / 撤销栈（不 import 浏览器侧 canvas 模块）
import { describe, it, expect, beforeEach } from 'vitest'
import { clearAll, flushStorage } from '../../../engine/storage/core'
import { setKV } from '../../../engine/storage/kv'
import {
  DEFAULT_PHOTO_BESTPICK,
  PHOTO_BESTPICK_KEY,
  PHOTO_BESTPICK_UNDO_KEY,
  clearBestPickUndo,
  dHashOf,
  exposureOf,
  groupSimilar,
  hammingOf,
  loadBestPickUndo,
  loadPhotoBestPick,
  normalizePhotoBestPick,
  popBestPickUndo,
  pushBestPickUndo,
  qualityScoreOf,
  setPhotoBestPickEnabled,
  sharpnessOf,
  type ScoredImageSample,
} from '../photo-bestpick'

type Pattern = 'A' | 'B' | 'C' | 'FLAT' | 'DARK' | 'SOFT' | 'OVER'

function grayOf(pattern: Pattern): number[] {
  const out: number[] = []
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (pattern === 'A') out.push(c % 2 === 0 ? 200 : 50)
      else if (pattern === 'B') out.push(c % 2 === 0 ? 50 : 200)
      else if (pattern === 'C') out.push(r < 2 ? c * 30 : (c % 2 === 0 ? 200 : 50))
      else if (pattern === 'DARK') out.push(0)
      // SOFT：与 A 同 dHash（同相邻大小关系），但对比度低 ⇒ 清晰度更低
      else if (pattern === 'SOFT') out.push(c % 2 === 0 ? 140 : 110)
      // OVER：与 A 同 dHash，但整体过曝 ⇒ 曝光分更低
      else if (pattern === 'OVER') out.push(c % 2 === 0 ? 255 : 250)
      else out.push(128)
    }
  }
  return out
}

function sample(date: string, pattern: Pattern, score: number, index = 0): ScoredImageSample {
  return { key: `${date}#${index}`, date, index, gray: grayOf(pattern), score }
}

/** 由真实灰度算分，避免手工传 score 掩盖「评分是否可分」的问题 */
function scored(date: string, pattern: Pattern, index = 0): ScoredImageSample {
  return { key: `${date}#${index}`, date, index, gray: grayOf(pattern), score: qualityScoreOf(grayOf(pattern)).score }
}

beforeEach(() => clearAll())

describe('photo-bestpick 开关与 KV', () => {
  it('默认关，脏数据 fail-soft', () => {
    expect(loadPhotoBestPick()).toEqual(DEFAULT_PHOTO_BESTPICK)
    expect(normalizePhotoBestPick({ enabled: 1 })).toEqual({ version: 1, enabled: false })
    expect(normalizePhotoBestPick({ enabled: true })).toEqual({ version: 1, enabled: true })
  })

  it('setter 写入独立 KV', async () => {
    expect(setPhotoBestPickEnabled(true)).toEqual({ version: 1, enabled: true })
    await flushStorage()
    const raw = JSON.parse(localStorage.getItem('heartflow:storage') as string || '{}')
    expect(raw.kvStore?.[PHOTO_BESTPICK_KEY]).toEqual({ version: 1, enabled: true })
  })
})

describe('dHash / 质量分纯函数', () => {
  it('相同与微扰哈希一致，完全不同哈希距离最大', () => {
    const a = dHashOf(grayOf('A'))
    const micro = [...grayOf('A')]
    micro[0] = 190 // 未跨越相邻比较阈值
    expect(hammingOf(a, dHashOf(micro))).toBe(0)
    expect(hammingOf(a, dHashOf(grayOf('B')))).toBe(64)
    expect(hammingOf(a, a)).toBe(0)
  })

  it('清晰度：高方差 > 低方差，曝光：均值 128 得高分', () => {
    expect(sharpnessOf(grayOf('FLAT'))).toBe(0)
    expect(sharpnessOf(grayOf('A'))).toBeGreaterThan(sharpnessOf(grayOf('FLAT')))
    expect(exposureOf(grayOf('FLAT'))).toBe(100)
    expect(exposureOf(grayOf('DARK'))).toBeLessThan(exposureOf(grayOf('FLAT')))
  })

  it('综合分确定性且严格等于加权取整', () => {
    const a = qualityScoreOf(grayOf('A'))
    const b = qualityScoreOf(grayOf('A'))
    expect(a).toEqual(b)
    expect(a.score).toBe(Math.round(0.6 * a.sharpness + 0.4 * a.exposure))
    expect(a.score).toBeGreaterThanOrEqual(0)
    expect(a.score).toBeLessThanOrEqual(100)
  })

  it('评分边界：同指纹不同锐度/曝光能分出高低，不是全平局', () => {
    // 三种图案相邻大小关系一致 ⇒ dHash 相同；但对比度/曝光不同 ⇒ 质量分严格可分
    expect(hammingOf(dHashOf(grayOf('A')), dHashOf(grayOf('SOFT')))).toBe(0)
    expect(hammingOf(dHashOf(grayOf('A')), dHashOf(grayOf('OVER')))).toBe(0)
    const hi = qualityScoreOf(grayOf('A'))
    const soft = qualityScoreOf(grayOf('SOFT'))
    const over = qualityScoreOf(grayOf('OVER'))
    expect(hi.score).toBeGreaterThan(soft.score)
    expect(soft.score).toBeGreaterThan(over.score)
    expect(hi.sharpness).toBeGreaterThan(soft.sharpness)
    expect(over.exposure).toBeLessThan(hi.exposure)
  })
})

describe('groupSimilar', () => {
  it('同指纹聚成一组，keep 取最高分，单张不成组', () => {
    const groups = groupSimilar([
      sample('2026-12-01', 'A', 40),
      sample('2026-12-02', 'A', 90),
      sample('2026-12-03', 'B', 70),
    ])
    expect(groups).toHaveLength(1)
    expect(groups[0].keep.key).toBe('2026-12-02#0')
    expect(groups[0].dups.map(s => s.key)).toEqual(['2026-12-01#0'])
    expect(groups[0].key).toBe('sim:2026-12-02#0')
    expect(groupSimilar([sample('2026-12-01', 'A', 90)])).toEqual([])
  })

  it('输入顺序无关，组内 score 降序 / 同分按 key，组间按 keep 日期倒序', () => {
    const input = [
      sample('2026-12-01', 'A', 40),
      sample('2026-12-02', 'A', 90),
      sample('2026-12-05', 'B', 30),
      sample('2026-12-06', 'B', 80),
    ]
    const a = groupSimilar(input)
    const b = groupSimilar([...input].reverse())
    expect(a.map(g => [g.key, g.keep.key, g.dups.map(s => s.key)])).toEqual(
      b.map(g => [g.key, g.keep.key, g.dups.map(s => s.key)]),
    )
    expect(a.map(g => g.keep.key)).toEqual(['2026-12-06#0', '2026-12-02#0'])
    expect(a[1].dups[0].key).toBe('2026-12-01#0')
  })

  it('超过距离阈值不合并；阈值放宽后合并', () => {
    const input = [sample('2026-12-01', 'A', 60), sample('2026-12-02', 'C', 70)]
    expect(groupSimilar(input, 4)).toEqual([])
    expect(groupSimilar(input, 8)).toHaveLength(1)
  })

  it('keep 由真实质量分决定：同指纹图里取最清晰那张，不是首张或平局', () => {
    // 输入顺序故意把低分放前面，验证 keep 不靠扫描顺序
    const groups = groupSimilar([
      scored('2026-12-01', 'OVER'), // 过曝低分
      scored('2026-12-02', 'SOFT'), // 低对比中分
      scored('2026-12-03', 'A'),    // 高对比高分
    ])
    expect(groups).toHaveLength(1)
    expect(groups[0].keep.key).toBe('2026-12-03#0')
    expect(groups[0].dups.map(s => s.key)).toEqual(['2026-12-02#0', '2026-12-01#0'])
    const scores = groups[0].members.map(s => s.score)
    expect(new Set(scores).size).toBe(3) // 三个分数互不相同，证明不是平局兜底
  })
})

describe('撤销栈 KV 往返', () => {
  it('只存回收站 id，push/pop 逆序且弹出后清空', async () => {
    expect(loadBestPickUndo()).toEqual({ version: 1, trashIds: [] })
    pushBestPickUndo(['t1', 't2', ''])
    expect(loadBestPickUndo().trashIds).toEqual(['t1', 't2'])
    expect(popBestPickUndo()).toEqual(['t2', 't1'])
    expect(loadBestPickUndo().trashIds).toEqual([])
    await flushStorage()
    const raw = JSON.parse(localStorage.getItem('heartflow:storage') as string || '{}')
    expect(raw.kvStore?.[PHOTO_BESTPICK_UNDO_KEY]).toEqual({ version: 1, trashIds: [] })
    expect(JSON.stringify(raw.kvStore?.[PHOTO_BESTPICK_UNDO_KEY])).not.toContain('data:image')
  })

  it('clearBestPickUndo 清空；脏数据 fail-soft', () => {
    pushBestPickUndo(['t1'])
    clearBestPickUndo()
    expect(loadBestPickUndo().trashIds).toEqual([])
    expect(popBestPickUndo()).toEqual([])
  })

  it('脏存储韧性：残缺/非数组 trashIds 直读不抛且归一为空', () => {
    setKV(PHOTO_BESTPICK_UNDO_KEY, { version: 1, trashIds: 'not-array' })
    expect(loadBestPickUndo()).toEqual({ version: 1, trashIds: [] })
    setKV(PHOTO_BESTPICK_UNDO_KEY, { version: 1, trashIds: ['t1', 2, '', null, ' t2 '] })
    expect(loadBestPickUndo().trashIds).toEqual(['t1', ' t2 '])
    setKV(PHOTO_BESTPICK_UNDO_KEY, 'garbage')
    expect(loadBestPickUndo().trashIds).toEqual([])
    expect(() => popBestPickUndo()).not.toThrow()
  })

  it('脏存储韧性：开关 KV 被写脏成非对象/数组仍默认关', () => {
    setKV(PHOTO_BESTPICK_KEY, 'garbage')
    expect(loadPhotoBestPick()).toEqual(DEFAULT_PHOTO_BESTPICK)
    setKV(PHOTO_BESTPICK_KEY, [1, 2, 3])
    expect(loadPhotoBestPick()).toEqual(DEFAULT_PHOTO_BESTPICK)
  })
})
