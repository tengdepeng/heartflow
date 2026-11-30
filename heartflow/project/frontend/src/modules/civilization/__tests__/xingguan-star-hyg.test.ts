// ============================================================
// 逐星「西文视角 + 传说」× AR星座 APK 原始数据 交叉校验
//
// 覆盖两个模块（均由 `.apk-probe/build_star_more.py` 自动生成）：
//   · xingguan-star-hyg.ts：key_hyg → 西文描述（589 条）/ 西文传说（16 条）
//   · xingguan-myth.ts：key_xx → 逐星传说（10 条）、key_xg → 星官传说（15 条）
//
// 最易出错的两处：**关联列取错**（Data_XxStar 的 key_hyg 在索引 5，误取 2 会
//   只剩 4 条命中，覆盖率 601 → 4 的静默塌陷）与**转义**（字面 \n / 全角｜）。
//   故本测试把 APK 四份原文存为 fixture，对**所有命中项逐字比对**。
//
// ⚠️ 非自证：fixture 是 APK 原始 CSV，与模块数据互不引用。
// ============================================================
import { beforeAll, describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import {
  hygDescOf,
  hygMythOf,
  STAR_HYG_DESC_COUNT,
  STAR_HYG_MYTH_COUNT,
  ensureAllHygLoaded,
} from '../xingguan-star-hyg'
import { starMythOf, xingguanMythOf, STAR_MYTH_COUNT, XINGGUAN_MYTH_COUNT } from '../xingguan-myth'
import { parseXingguanStars } from '../xingguan-stars'

const HERE = dirname(fileURLToPath(import.meta.url))
const FIX = join(HERE, '__fixtures__')

const read = (f: string) => readFileSync(join(FIX, f), 'utf8').split('\n')

/** APK 原文：(星名,星官ID) → [key_xx, key_hyg]（key_hyg 在索引 5） */
const apkKeys = new Map<string, [string, string]>()
for (const line of read('apk-Data_XxStar.csv').slice(1)) {
  if (!line.trim()) continue
  const p = line.split(',')
  if (p.length < 8) continue
  apkKeys.set(`${p[6].trim()}|${p[7].trim()}`, [p[0].trim(), p[5].trim()])
}

/** APK 原文：key_hyg → 西文描述（该 CSV **无表头**，首行即数据，按首个逗号切分） */
const apkHygDesc = new Map<string, string>()
for (const line of read('apk-Data_HygStarDescription.csv')) {
  if (!line.trim()) continue
  const i = line.indexOf(',')
  if (i < 0) continue
  apkHygDesc.set(line.slice(0, i).trim(), line.slice(i + 1).trim())
}

const firstCommaMap = (rows: string[]) => {
  const m = new Map<string, string>()
  for (const line of rows.slice(1)) {
    if (!line.trim()) continue
    const i = line.indexOf(',')
    if (i < 0) continue
    m.set(line.slice(0, i).trim(), line.slice(i + 1).trim())
  }
  return m
}

const apkHygMyth = firstCommaMap(read('apk-Data_HygStarMyth.csv'))
const apkXxMyth = firstCommaMap(read('apk-Data_XxStarMyth.csv'))
const apkXgMyth = firstCommaMap(read('apk-Data_XingguanMyth.csv'))

/** APK 原文：key_xg → 星官名 */
const apkXgName = new Map<string, string>()
for (const line of read('apk-Data_Xingguan.csv').slice(1)) {
  if (!line.trim()) continue
  const p = line.split(',')
  if (p.length < 2) continue
  apkXgName.set(p[0].trim(), p[1].trim())
}

const STARS = parseXingguanStars()

describe('逐星西文视角 × APK 原文', () => {
  // 全量逐字校验必须先加载全部分片；断言强度与分片前完全一致。
  beforeAll(async () => {
    await ensureAllHygLoaded()
  })

  it('fixture 载入正常', () => {
    expect(apkHygDesc.size).toBeGreaterThan(500)
    expect(apkHygMyth.size).toBeGreaterThan(10)
    expect(apkKeys.size).toBeGreaterThan(3000)
  })

  it('覆盖率与 APK 实测一致：601 颗有西文描述、16 颗有西文传说', () => {
    // ⚠️ 若此数塌陷到个位数，几乎必是 Data_XxStar 的列取错（key_hyg 在索引 5）
    expect(STAR_HYG_DESC_COUNT).toBe(601)
    expect(STAR_HYG_MYTH_COUNT).toBe(16)
  })

  it('凡 APK 有西文描述的星，取值与原文逐字相等（全量比对）', () => {
    const bad: string[] = []
    let hit = 0
    for (const s of STARS) {
      const k = apkKeys.get(`${s.name}|${s.xg}`)?.[1] ?? ''
      const want = k ? apkHygDesc.get(k) : undefined
      const got = hygDescOf(`${s.name}|${s.xg}`)
      if (want === undefined) {
        if (got !== '') bad.push(`空值不一致 ${s.name}|${s.xg}`)
        continue
      }
      hit++
      if (got !== want) bad.push(`西文描述不符 ${s.name}|${s.xg}`)
      if (bad.length > 5) break
    }
    expect(hit).toBe(601)
    expect(bad).toEqual([])
  })

  it('西文传说与 APK 原文逐字相等（16 条全比对）', () => {
    const bad: string[] = []
    for (const s of STARS) {
      const k = apkKeys.get(`${s.name}|${s.xg}`)?.[1] ?? ''
      const want = k ? apkHygMyth.get(k) : undefined
      const got = hygMythOf(`${s.name}|${s.xg}`)
      if ((want ?? '') !== got) bad.push(`${s.name}|${s.xg}`)
    }
    expect(bad).toEqual([])
    expect(STAR_HYG_MYTH_COUNT).toBe(apkHygMyth.size)
  })

  it('西文正文里的换行是字面 \\n（两字符），非真换行', () => {
    const d = hygDescOf('角宿一|1')
    expect(d.length).toBeGreaterThan(20)
    expect(d).not.toContain('\n')
    // 至少有一颗星的西文描述含字面换行（防整表被压成一行）
    const withNl = STARS.filter((s) => hygDescOf(`${s.name}|${s.xg}`).includes('\\n'))
    expect(withNl.length).toBeGreaterThan(0)
  })

  it('未知键返回空串', () => {
    expect(hygDescOf('不存在的星|9999')).toBe('')
    expect(hygMythOf('不存在的星|9999')).toBe('')
  })
})

describe('传说 × APK 原文', () => {
  it('逐星传说 10 条、星官传说 15 条，与 APK 条数一致', () => {
    expect(STAR_MYTH_COUNT).toBe(10)
    expect(STAR_MYTH_COUNT).toBe(apkXxMyth.size)
    expect(XINGGUAN_MYTH_COUNT).toBe(15)
    expect(XINGGUAN_MYTH_COUNT).toBe(apkXgMyth.size)
  })

  it('逐星传说与 APK 原文逐字相等（key_xx 关联）', () => {
    const bad: string[] = []
    for (const s of STARS) {
      const kxx = apkKeys.get(`${s.name}|${s.xg}`)?.[0] ?? ''
      const want = apkXxMyth.get(kxx)
      const got = starMythOf(`${s.name}|${s.xg}`)
      if ((want ?? '') !== got) bad.push(`${s.name}|${s.xg}`)
    }
    expect(bad).toEqual([])
  })

  it('星官传说与 APK 原文逐字相等（key_xg → 星官名）', () => {
    const bad: string[] = []
    for (const [kx, myth] of apkXgMyth) {
      const name = apkXgName.get(kx)
      if (!name) {
        bad.push(`key_xg ${kx} 无星官名`)
        continue
      }
      if (xingguanMythOf(name) !== myth) bad.push(`${name}(${kx})`)
    }
    expect(bad).toEqual([])
  })

  it('传说正文同样使用字面 \\n 分段，且未混入真换行', () => {
    const m = starMythOf('角宿一|1')
    expect(m.length).toBeGreaterThan(10)
    expect(m).not.toContain('\n')
    const xm = xingguanMythOf('角宿')
    expect(xm.length).toBeGreaterThan(10)
    expect(xm).not.toContain('\n')
  })

  it('未知键返回空串', () => {
    expect(starMythOf('不存在的星|9999')).toBe('')
    expect(xingguanMythOf('不存在的星官')).toBe('')
  })
})

describe('西文视角按宿分片懒加载', () => {
  it('冷启动未加载时为空，按宿加载后可见，全量加载后全覆盖', async () => {
    // 用全新模块实例，避开上一组 describe 的 beforeAll 已全量加载。
    vi.resetModules()
    const mod = await import('../xingguan-star-hyg')
    expect(mod.HYG_SHARD_COUNT).toBe(32)
    expect(mod.STAR_HYG_DESC_COUNT).toBe(601)
    expect(mod.STAR_HYG_MYTH_COUNT).toBe(16)

    const target = STARS.find((s) => hygDescOf(`${s.name}|${s.xg}`))!
    const key = `${target.name}|${target.xg}`
    expect(mod.isHygLoaded(target.mansion)).toBe(false)
    expect(mod.hygDescOf(key)).toBe('')

    await mod.ensureHygLoaded(target.mansion)
    expect(mod.hygDescOf(key)).toBe(hygDescOf(key))
    const other = STARS.find((s) => s.mansion !== target.mansion && hygDescOf(`${s.name}|${s.xg}`))!
    expect(mod.hygDescOf(`${other.name}|${other.xg}`)).toBe('')
    await mod.ensureAllHygLoaded()
    expect(mod.hygMythOf('角宿一|1')).not.toBe('')
  })
})
