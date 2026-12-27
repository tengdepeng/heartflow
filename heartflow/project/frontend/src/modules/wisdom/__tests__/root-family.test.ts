// 词根树（词族）单测：树干定位、枝叶归类、种子池一致性
import { describe, it, expect } from 'vitest'
import {
  COMMON_FAMILY_WORDS,
  findRootOf,
  buildRootFamily,
  listRootFamilies,
  decomposeWord,
} from '../word-roots'

describe('findRootOf 树干定位', () => {
  it('拆得出词根时返回该词根', () => {
    const r = findRootOf('export')
    expect(r?.text).toBe('port')
    expect(r?.meaning).toContain('搬运')
  })

  it('输入本身就是词根也认（port / spect）', () => {
    expect(findRootOf('port')?.text).toBe('port')
    expect(findRootOf('spect')?.text).toBe('spect')
  })

  it('大小写与空白不敏感', () => {
    expect(findRootOf('  Export  ')?.text).toBe('port')
  })

  it('拆不出词根时返回 null', () => {
    expect(findRootOf('zzzz')).toBeNull()
    expect(findRootOf('')).toBeNull()
  })
})

describe('buildRootFamily 词根树', () => {
  it('export 归到 port 族，按有无词缀分到四类枝', () => {
    const t = buildRootFamily('export')
    expect(t).not.toBeNull()
    expect(t!.root.text).toBe('port')
    expect(t!.base.map((w) => w.word)).toContain('port')
    expect(t!.prefixed.map((w) => w.word)).toEqual(expect.arrayContaining(['export', 'report', 'transport']))
    expect(t!.suffixed.map((w) => w.word)).toContain('portable')
    expect(t!.both.map((w) => w.word)).toContain('reporter')
  })

  it('每片叶子都带完整部件序列，且真的含该词根', () => {
    const t = buildRootFamily('export')!
    for (const leaf of [...t.base, ...t.prefixed, ...t.suffixed, ...t.both]) {
      expect(leaf.parts.some((p) => p.type === 'root' && p.text === 'port')).toBe(true)
      const d = decomposeWord(leaf.word)
      expect(d.parts.some((p) => p.type === 'root' && p.text === 'port')).toBe(true)
    }
  })

  it('叶子上的 prefix/suffix 与部件序列一致', () => {
    const t = buildRootFamily('export')!
    const reporter = t.both.find((w) => w.word === 'reporter')!
    expect(reporter.prefix).toBe('re')
    expect(reporter.suffix).toBe('er')
    const portable = t.suffixed.find((w) => w.word === 'portable')!
    expect(portable.prefix).toBeNull()
    expect(portable.suffix).toBe('able')
    const plain = t.base.find((w) => w.word === 'port')!
    expect(plain.prefix).toBeNull()
    expect(plain.suffix).toBeNull()
  })

  it('total 等于四类枝之和，且组间与组内无重复词', () => {
    const t = buildRootFamily('inspect')!
    const all = [...t.base, ...t.prefixed, ...t.suffixed, ...t.both].map((w) => w.word)
    expect(t.total).toBe(all.length)
    expect(new Set(all).size).toBe(all.length)
  })

  it('树上所有词都按词长升序（短词在前，便于从词根往派生读）', () => {
    for (const grp of [buildRootFamily('export')!.prefixed, buildRootFamily('ject')!.prefixed]) {
      const lens = grp.map((w) => w.word.length)
      expect(lens).toEqual([...lens].sort((a, b) => a - b))
    }
  })

  it('自定义词池只认池子里的词（不含内置种子）', () => {
    const t = buildRootFamily('export', ['import', 'transport'])
    expect(t!.prefixed.map((w) => w.word)).toEqual(expect.arrayContaining(['export', 'transport', 'import']))
    expect(t!.total).toBe(3)
  })

  it('池子为空时仍能返回只有种子词的单叶树', () => {
    const t = buildRootFamily('export', [])
    expect(t!.total).toBe(1)
    expect(t!.prefixed[0].word).toBe('export')
  })

  it('无词根词返回 null', () => {
    expect(buildRootFamily('zzzz')).toBeNull()
  })

  it('内置种子池里的词全部能被引擎拆出树（不存在挂不上树的死词）', () => {
    const dead = COMMON_FAMILY_WORDS.filter((w) => !findRootOf(w))
    expect(dead).toEqual([])
  })

  it('按词根看：ject 族含 ject/eject/object 与四个前缀派生', () => {
    const t = buildRootFamily('reject')!
    expect(t.root.text).toBe('ject')
    expect(t.base.map((w) => w.word)).toEqual(expect.arrayContaining(['eject', 'object']))
    expect(t.prefixed.map((w) => w.word)).toEqual(expect.arrayContaining(['inject', 'reject', 'project', 'subject']))
    expect(t.prefixed.map((w) => w.prefix)).toEqual(expect.arrayContaining(['in', 're', 'pro', 'sub']))
  })
})

describe('listRootFamilies 可点的词根入口', () => {
  it('返回 ≥2 词的词根并按词数降序', () => {
    const fams = listRootFamilies()
    expect(fams.length).toBeGreaterThanOrEqual(10)
    for (const f of fams) expect(f.count).toBeGreaterThanOrEqual(2)
    const counts = fams.map((f) => f.count)
    expect(counts).toEqual([...counts].sort((a, b) => b - a))
    expect(fams.map((f) => f.root.text)).toContain('port')
  })

  it('阈值可调：minWords=10 时结果变少', () => {
    const all = listRootFamilies()
    const strict = listRootFamilies(COMMON_FAMILY_WORDS, 10)
    expect(strict.length).toBeLessThan(all.length)
    for (const f of strict) expect(f.count).toBeGreaterThanOrEqual(10)
  })

  it('自定义小池：只有两种词时也能成族；阈值高于词数则为空', () => {
    expect(listRootFamilies(['export', 'report'], 2)).toEqual([
      { root: expect.objectContaining({ text: 'port' }), count: 2 },
    ])
    expect(listRootFamilies(['export', 'report'], 3)).toEqual([])
  })
})
