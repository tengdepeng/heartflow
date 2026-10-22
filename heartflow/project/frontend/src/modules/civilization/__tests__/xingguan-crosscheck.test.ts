// ============================================================
// 星官数据 × AR星座 APK 原始数据 交叉校验
//
// 目的： civilization 模块的星官表（`xingguan-data.ts`）源自 AR星座 APK 的
//   `assets/Data_Xingguan.csv` + `Data_Xingxiu.csv`。本测试把这两份 APK 原始
//   数据存为 fixture，**独立校验**模块数据，防"抄漏/抄错/归属错/顺序乱"静默发生。
//
// ⚠️ 非自证：fixture 是 APK 原始 CSV，与模块数据**互不引用**——一致即真交叉验证。
//
// 数据性质：星官/星宿属**传统天文口径的呈现**（三垣二十八宿 + 近南极星区），
//   各家星表（《仪象考成》《崇祯历书》等）星数与归属有出入，仅作呈现，不作判断。
//
// 历史：初版交叉校验查出模块在「柳宿」处截断（缺 110）；本轮已按 APK 补全至
//   313 条全覆盖，故本测试从"缺口追踪"改为"完整性 + 接地"守护。
// ============================================================
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { XINGGUAN, THREE_ENCLOSURES } from '../xingguan-data'
import { mansionNames } from '../index'

const HERE = dirname(fileURLToPath(import.meta.url))

/** 近南极星区：APK 宿列为空，模块标注为「近南极星区」（史实：徐光启《崇祯历书》补入的 23 个南天星官） */
const SOUTHERN = '近南极星区'

/** APK Data_Xingguan.csv → 全部「名|宿」配对集合（保留重名星官的不同宿版本） */
function loadApkPairs(): Set<string> {
  const raw = readFileSync(join(HERE, '__fixtures__/apk-Data_Xingguan.csv'), 'utf-8')
  const lines = raw.split(/\r?\n/)
  const pairs = new Set<string>()
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',')
    if (cols.length < 3) continue
    const name = cols[1].trim()
    if (name) pairs.add(`${name}|${cols[2].trim()}`)
  }
  return pairs
}

/** APK Data_Xingguan.csv → 唯一星官名集合 */
function loadApkNames(): Set<string> {
  const raw = readFileSync(join(HERE, '__fixtures__/apk-Data_Xingguan.csv'), 'utf-8')
  const names = new Set<string>()
  for (const line of raw.split(/\r?\n/).slice(1)) {
    const cols = line.split(',')
    if (cols.length >= 2 && cols[1].trim()) names.add(cols[1].trim())
  }
  return names
}

/** APK Data_Xingxiu.csv → 星宿名序列（28 宿 + 3 垣） */
function loadApkXingxiu(): string[] {
  const raw = readFileSync(join(HERE, '__fixtures__/apk-Data_Xingxiu.csv'), 'utf-8')
  return raw
    .split(/\r?\n/)
    .slice(1)
    .map((l) => l.split(',')[1]?.trim() ?? '')
    .filter(Boolean)
}

/** 模块条目规约成 APK 口径的「名|宿」（近南极星区 → 空宿，以便与 APK 配对比较） */
function modulePairInApkTerms(x: { name: string; mansion: string }): string {
  return `${x.name}|${x.mansion === SOUTHERN ? '' : x.mansion}`
}

describe('星官数据 × AR星座 APK 交叉校验', () => {
  const apkPairs = loadApkPairs()
  const apkNames = loadApkNames()
  const apkXX = loadApkXingxiu()

  it('APK fixture 载入：304 唯一星官名 / 313 (名,宿)配对 / 31 星宿', () => {
    expect(apkNames.size).toBe(304)
    expect(apkPairs.size).toBe(313)
    expect(apkXX).toHaveLength(31)
    expect(apkXX.slice(0, 28).join('')).toBe(
      '角宿亢宿氐宿房宿心宿尾宿箕宿斗宿牛宿女宿虚宿危宿室宿壁宿奎宿娄宿胃宿昴宿毕宿觜宿参宿井宿鬼宿柳宿星宿张宿翼宿轸宿',
    )
  })

  it('模块补全后覆盖 APK 全部 313 (名,宿) 配对（零缺失）', () => {
    const modPairs = new Set(XINGGUAN.map(modulePairInApkTerms))
    expect(XINGGUAN.length).toBe(313)
    const missing = [...apkPairs].filter((p) => !modPairs.has(p))
    expect(missing).toEqual([])
  })

  it('模块「三垣」常量与 APK 一致（紫微/太微/天市）', () => {
    expect([...THREE_ENCLOSURES]).toEqual(apkXX.slice(28))
  })

  it('二十八宿顺序与 APK 完全一致（角亢氐…轸，补全后为完整 28 宿）', () => {
    const apk28 = apkXX.slice(0, 28)
    const nonMansion = new Set<string>([...THREE_ENCLOSURES, SOUTHERN])
    const mod28 = mansionNames().filter((m) => !nonMansion.has(m))
    expect(mod28).toEqual(apk28)
  })

  it('模块每条星官都接地于 APK（近南极星区在 APK 记空宿、模块标注「近南极星区」）', () => {
    const ungrounded = XINGGUAN.filter((x) => !apkPairs.has(modulePairInApkTerms(x))).map(
      (x) => `${x.name}|${x.mansion}`,
    )
    expect(ungrounded).toEqual([])
  })

  it('模块无独有星官（全部名字都能在 APK 找到，严格子集）', () => {
    const moduleOnly = XINGGUAN.filter((x) => !apkNames.has(x.name)).map((x) => x.name)
    expect(moduleOnly).toEqual([])
  })

  it('近南极星区 23 个星官单独成类（APK 宿列为空的那批）', () => {
    const southern = XINGGUAN.filter((x) => x.mansion === SOUTHERN)
    expect(southern.length).toBe(23)
    for (const x of southern) {
      expect(apkPairs.has(`${x.name}|`), `${x.name} 应在 APK 里宿列为空`).toBe(true)
    }
  })

  it('三垣与近南极星区都有数据可筛（不再"只有常量、筛选为空"）', () => {
    expect(XINGGUAN.some((x) => THREE_ENCLOSURES.includes(x.mansion))).toBe(true)
    expect(XINGGUAN.some((x) => x.mansion === SOUTHERN)).toBe(true)
    // 面板的星宿筛选 chips 覆盖 28 宿 + 3 垣 + 近南极星区 = 32 类
    expect(mansionNames().length).toBe(32)
  })
})
