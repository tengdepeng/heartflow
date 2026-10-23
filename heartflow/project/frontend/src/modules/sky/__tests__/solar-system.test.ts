// ============================================================
// 太阳系天体档案（solar-system.ts）× AR星座 APK 原始数据 交叉校验
//
// 目的：该模块由 `.apk-probe/build_solar_system.py` 自动生成，易错点是
//   · **转义**（APK 正文用字面 `\n` 分段；源码写 `\\n`）
//   · **行内分隔符**（字段 `|`、参数项 `‖`、名值 `::`）—— 正文里若出现这些符号会串列
//   · **参数串解析**（szxx 是「名&值&名&值…」两两成对，奇数项会错位）
//   故把 APK 原文存为 fixture，**10 条全量逐字比对**。
//
// ⚠️ 非自证：fixture 是 APK 原始 CSV，与模块数据互不引用。
// ⚠️ 立场校验：本表**不含任何占星/运势内容**（APK 西方星座表的 Astrology 列一律不落地）。
// ============================================================
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import {
  SOLAR_SYSTEM,
  SOLAR_SYSTEM_COUNT,
  solarSystemOf,
  solarSystemDescLines,
} from '../solar-system'

const HERE = dirname(fileURLToPath(import.meta.url))
const apk = readFileSync(join(HERE, '__fixtures__', 'Data_SolarSystem.csv'), 'utf8')

/** 极简 CSV 解析：该文件字段值含逗号与换行，故按 RFC4180 处理引号（不引第三方库） */
function parseCsv(text: string): Array<Record<string, string>> {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQ = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i++
        } else inQ = false
      } else cell += c
      continue
    }
    if (c === '"') inQ = true
    else if (c === ',') {
      row.push(cell)
      cell = ''
    } else if (c === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else if (c !== '\r') cell += c
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  const head = rows[0] ?? []
  return rows
    .slice(1)
    .filter((r) => r.some((x) => x.trim()))
    .map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])))
}

const rows = parseCsv(apk)
const byName = new Map(rows.map((r) => [r.idcn.trim(), r]))

describe('太阳系天体档案 × APK 原文', () => {
  it('fixture 载入正常（10 条）', () => {
    expect(rows.length).toBe(10)
    expect(byName.size).toBe(10)
  })

  it('条数与 APK 一致，且十天体齐全（太阳/八大行星/月球/冥王星）', () => {
    expect(SOLAR_SYSTEM_COUNT).toBe(10)
    expect(SOLAR_SYSTEM_COUNT).toBe(byName.size)
    const names = SOLAR_SYSTEM.map((b) => b.name)
    for (const n of ['太阳', '水星', '金星', '月球', '火星', '木星', '土星', '天王星', '海王星', '冥王星']) {
      expect(names).toContain(n)
    }
  })

  it('每条正文与 APK 原文逐字相等（转义与分隔符均未串列）', () => {
    const bad: string[] = []
    for (const b of SOLAR_SYSTEM) {
      const src = byName.get(b.name)
      if (!src) {
        bad.push(`APK 无此天体 ${b.name}`)
        continue
      }
      if (b.desc !== src.descript.trim()) bad.push(`${b.name} 正文不符`)
      if (b.en !== (src.en ?? '').trim()) bad.push(`${b.name} 英文名不符`)
      if (b.key !== (src.key ?? '').trim()) bad.push(`${b.name} key 不符`)
    }
    expect(bad).toEqual([])
  })

  it('物理参数解析正确：szxx「名&值」两两成对，与 APK 前 6 对一致', () => {
    const bad: string[] = []
    for (const b of SOLAR_SYSTEM) {
      const src = byName.get(b.name)
      const p = (src?.szxx ?? '').split('&').filter((x) => x.trim())
      const want: Array<[string, string]> = []
      for (let i = 0; i + 1 < p.length && want.length < 6; i += 2) {
        want.push([p[i]!.trim(), p[i + 1]!.trim()])
      }
      if (JSON.stringify(b.facts) !== JSON.stringify(want)) {
        bad.push(`${b.name}: ${JSON.stringify(b.facts.slice(0, 2))} vs ${JSON.stringify(want.slice(0, 2))}`)
      }
    }
    expect(bad).toEqual([])
    // 太阳的半径参数作定点抽查（防整体错位却恰好成对）
    expect(solarSystemOf('太阳')!.facts[0]).toEqual(['半径', '695500公里'])
  })

  it('正文里的换行是字面 \\n（两字符），非真换行', () => {
    for (const b of SOLAR_SYSTEM) {
      expect(b.desc).not.toContain('\n')
    }
    const sun = solarSystemOf('太阳')!
    expect(solarSystemDescLines(sun).length).toBeGreaterThan(0)
  })

  it('按中文名取值：命中返回档案，未知名返回 null', () => {
    expect(solarSystemOf('木星')?.en).toBe('Jupiter')
    expect(solarSystemOf('不存在的天体')).toBeNull()
  })

  it('不含任何占星/运势内容（项目立场：与西方占星无涉）', () => {
    // APK 西方星座表里的 Astrology 列（出生日期/性格/运势）**未落地**，
    // 故档案里不应出现典型的占星话术关键词。
    const forbidden = ['出生日期', '星座运势', '上升星座', '幸运', '性格特点']
    for (const b of SOLAR_SYSTEM) {
      for (const w of forbidden) {
        expect(b.desc).not.toContain(w)
      }
    }
  })
})
