// ============================================================
// 西方星座档案（本地静态表 · 零联网）
//
// 判别力：
//  · 88 条全覆盖，key 唯一且恰为 1..88（与 ConstellationDatabase.id 一一对应）
//  · 每条 cn / en / info 均非空；myth 允许为空（源表本就无神话）
//    ⇒ 源表占位符字面量 'empty' 须归一化为 ''，UI 走兜底文案而非直出占位符
//  · westernConstByAbbr 按 IAU 缩写命中 / 未命中返回 undefined（优雅降级契约）
//  · **数据伦理断言**：任何导出字段的值都不得含占星特征词
//    （源表第四列 Astrology —— 生辰 / 每日运程 / 占星术 —— 已剔除，零泄漏）
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  WESTERN_CONST_CONTENT,
  WESTERN_CONST_CONTENT_STATS,
  westernConstByAbbr,
} from '../western-constellation-content'

/**
 * 源表占位符：APK 用字面量 'empty' 表示「没有内容」，直接入库会让 UI 把
 * 「empty」五个字母当正文显示（真机缺陷：key=55 狐狸座 Vul）。
 * 生成脚本已归一化为 ''，此处断言它们确实没以字面量形式漏出。
 */
const PLACEHOLDERS: readonly string[] = ['empty', 'null', 'none', 'n/a', '-', '--']

/** 占星特征词：一旦出现在任何导出字段值里即判定 Astrology 列泄漏 */
const ASTRO_MARKERS: readonly string[] = [
  '出生日期',
  '运势',
  '星座运势',
  '幸运',
  '守护星',
  '幸运色',
  '幸运数字',
  '幸运石',
  'Astrology',
]

describe('西方星座档案：覆盖与完整性', () => {
  it('共 88 条，覆盖全天 88 星座', () => {
    expect(WESTERN_CONST_CONTENT).toHaveLength(88)
    expect(WESTERN_CONST_CONTENT_STATS.constellations).toBe(88)
  })

  it('key 唯一，且恰好覆盖 1..88（升序）', () => {
    const keys = WESTERN_CONST_CONTENT.map((c) => c.key)
    expect(new Set(keys).size).toBe(88)
    const expected: number[] = []
    for (let i = 1; i <= 88; i++) expected.push(i)
    expect(keys).toEqual(expected)
  })

  it('每条的 cn / en / info 均非空（myth 允许为空：源表本就无神话）', () => {
    for (const c of WESTERN_CONST_CONTENT) {
      expect(c.cn.trim(), `key=${c.key} cn`).not.toBe('')
      expect(c.en.trim(), `key=${c.key} en`).not.toBe('')
      expect(c.info.trim(), `key=${c.key} info`).not.toBe('')
    }
  })

  it('正文不是源表占位符 "empty"（数据哨兵 · 防止占位符直出到 UI）', () => {
    // 源表 Data_Constellation_Content.csv 里缺内容的格子填的是字面字符串 "empty"。
    // 「非空」断言抓不到它（"empty" 是非空串），但它会原样渲染到面板上。
    // 判别：命中即说明需要在生成脚本或 UI 层降级为「暂无记载」。
    const placeholders = WESTERN_CONST_CONTENT.filter(
      (c) => /^empty$/i.test(c.info.trim()) || /^empty$/i.test(c.myth.trim())
    )
    expect(
      placeholders.map((c) => `key=${c.key} ${c.abbr} ${c.cn}`),
      '以下条目正文是源表占位符 "empty"，不应直出到界面'
    ).toEqual([])
  })

  it('缩写互不相同（88 个 IAU 三字母缩写）', () => {
    const abbrs = WESTERN_CONST_CONTENT.map((c) => c.abbr)
    expect(new Set(abbrs).size).toBe(88)
    expect(WESTERN_CONST_CONTENT_STATS.abbrs).toBe(88)
    expect(WESTERN_CONST_CONTENT_STATS.withInfo).toBe(88)
    expect(WESTERN_CONST_CONTENT_STATS.withMyth).toBe(87)
  })

  it('占位符缺陷已修：狐狸座 Vul（key=55）源表填的是字面量 empty，现为空串', () => {
    const vul = westernConstByAbbr('Vul')
    expect(vul).toBeDefined()
    expect(vul?.key).toBe(55)
    expect(vul?.cn).toBe('狐狸座')
    // 关键断言：不能是 'empty' 五个字母，也不能是任何占位符
    expect(vul?.myth).toBe('')
    expect(vul?.info.length).toBeGreaterThan(0)
  })

  it('任何字段都不得残留占位符字面量（empty / null / none / n-a / -）', () => {
    for (const c of WESTERN_CONST_CONTENT) {
      const values: Array<[string, string]> = [
        ['abbr', c.abbr],
        ['cn', c.cn],
        ['en', c.en],
        ['info', c.info],
        ['myth', c.myth],
      ]
      for (const [field, v] of values) {
        const norm = v.trim().toLowerCase()
        for (const ph of PLACEHOLDERS) {
          expect(norm === ph, `key=${c.key} ${field} 是占位符「${ph}」`).toBe(false)
        }
      }
    }
  })
})

describe('westernConstByAbbr：按 IAU 缩写查档案', () => {
  it('Vir 命中：英文 Virgo，中文为「·女座」', () => {
    const v = westernConstByAbbr('Vir')
    expect(v).toBeDefined()
    expect(v?.en).toBe('Virgo')
    // 源表 cn 一栏写作「处女座」（非「室女座」），按数据实际值断言
    expect(v?.cn).toMatch(/女座$/)
    expect(v?.key).toBeGreaterThan(0)
  })

  it('大小写不敏感，未命中返回 undefined（调用方优雅降级）', () => {
    expect(westernConstByAbbr('vir')?.abbr).toBe('Vir')
    expect(westernConstByAbbr('ORI')?.abbr).toBe('Ori')
    expect(westernConstByAbbr('不存在的缩写')).toBeUndefined()
    expect(westernConstByAbbr('')).toBeUndefined()
  })
})

describe('数据伦理：Astrology（占星）列零泄漏', () => {
  it('任何导出字段的值都不含占星特征词', () => {
    for (const c of WESTERN_CONST_CONTENT) {
      const values: string[] = [c.abbr, c.cn, c.en, c.info, c.myth]
      for (const v of values) {
        for (const marker of ASTRO_MARKERS) {
          expect(v.includes(marker), `key=${c.key} 命中「${marker}」`).toBe(false)
        }
      }
    }
  })

  it('导出接口不含 Astrology 字段（字段集严格为 6 个）', () => {
    for (const c of WESTERN_CONST_CONTENT) {
      expect(Object.keys(c).sort()).toEqual(['abbr', 'cn', 'en', 'info', 'key', 'myth'])
    }
  })
})
