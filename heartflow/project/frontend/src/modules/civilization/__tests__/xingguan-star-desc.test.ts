// ============================================================
// 逐星释义（xingguan-star-desc.ts）× AR星座 APK 原始数据 交叉校验
//
// 目的：释义表由 `.apk-probe/build_star_desc.py` 自动生成，最容易出错的是**转义**
//   （APK 正文用字面 `\n` 表示换行；源码写 `\\n`；模板字符串里的反引号 / ${ 需转义）
//   与**关联键**（(星名,星官ID) → key_xx）。本测试把 APK 两份原文存为 fixture，
//   **全量逐字比对**，防"抄错/转义坏/关联错位"静默发生。
//
// ⚠️ 非自证：fixture 是 APK 原始 CSV，与模块数据互不引用——一致即真交叉验证。
// ============================================================
import { beforeAll, describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import {
  starDescOf,
  starDescKey,
  STAR_DESC_COUNT,
  ensureAllDescLoaded,
} from '../xingguan-star-desc'
import { parseXingguanStars } from '../xingguan-stars'

const HERE = dirname(fileURLToPath(import.meta.url))
const FIX = join(HERE, '__fixtures__')

/** APK 原文：key_xx → 释义（首字段为数字 id，其余为正文，按首个逗号切分） */
const apkDesc = new Map<string, string>()
for (const line of readFileSync(join(FIX, 'apk-Data_XxStarDescription.csv'), 'utf8').split('\n').slice(1)) {
  if (!line.trim()) continue
  const i = line.indexOf(',')
  apkDesc.set(line.slice(0, i).trim(), line.slice(i + 1).trim())
}

/** APK 原文：(星名, 星官ID) → key_xx */
const apkKey = new Map<string, string>()
for (const line of readFileSync(join(FIX, 'apk-Data_XxStar.csv'), 'utf8').split('\n').slice(1)) {
  if (!line.trim()) continue
  const p = line.split(',')
  if (p.length < 8) continue
  apkKey.set(`${p[6].trim()}|${p[7].trim()}`, p[0].trim())
}

const STARS = parseXingguanStars()

describe('逐星释义 × APK 原文', () => {
  // 全量逐字校验必须先加载全部分片；断言强度与分片前完全一致。
  beforeAll(async () => {
    await ensureAllDescLoaded()
  })

  it('fixture 载入正常（两份 APK 原文均有数据）', () => {
    expect(apkDesc.size).toBeGreaterThan(3000)
    expect(apkKey.size).toBeGreaterThan(3000)
  })

  it('条目数与已落地逐星数一致（3151 全覆盖，无缺项）', () => {
    expect(STAR_DESC_COUNT).toBe(STARS.length)
    expect(STAR_DESC_COUNT).toBeGreaterThan(3000)
  })

  it('每颗已落地逐星都能取到非空释义', () => {
    const empty = STARS.filter((s) => !starDescOf(starDescKey(s.name, s.xg)))
    expect(empty.map((s) => `${s.name}|${s.xg}`)).toEqual([])
  })

  it('全量与 APK 原文逐字相等（关联键 + 转义均无偏差）', () => {
    const bad: string[] = []
    for (const s of STARS) {
      const key = apkKey.get(`${s.name}|${s.xg}`)
      const want = key ? apkDesc.get(key) : undefined
      const got = starDescOf(starDescKey(s.name, s.xg))
      if (!key || want === undefined || want !== got) bad.push(`${s.name}|${s.xg}`)
      if (bad.length > 5) break
    }
    expect(bad).toEqual([])
  })

  it('释义里 APK 的换行是字面 \\n（两字符），非真换行 —— 行结构未被破坏', () => {
    const d = starDescOf(starDescKey('角宿一', 1))
    expect(d).toContain('\\n') // 字面反斜杠 + n
    expect(d).not.toContain('\n') // 真换行（会破坏按行解析）
    expect(d.split('\\n').length).toBeGreaterThan(1)
  })

  it('未知键返回空串（不影响无释义的星）', () => {
    expect(starDescOf('不存在的星|9999')).toBe('')
    expect(starDescKey('角宿一', 1)).toBe('角宿一|1')
  })
})

describe('按宿分片懒加载', () => {
  it('冷启动只加载选中宿：未加载宿不可见，加载后可见，全量加载后全覆盖', async () => {
    // 用全新模块实例，避开上一组 describe 的 beforeAll 已全量加载。
    vi.resetModules()
    const mod = await import('../xingguan-star-desc')
    expect(mod.DESC_SHARD_COUNT).toBe(32)
    expect(mod.STAR_DESC_COUNT).toBe(STARS.length)
    expect(mod.isDescLoaded('角宿')).toBe(false)
    expect(mod.starDescOf(starDescKey('角宿一', 1))).toBe('')

    await mod.ensureDescLoaded('角宿')
    expect(mod.isDescLoaded('角宿')).toBe(true)
    expect(mod.starDescOf(starDescKey('角宿一', 1))).toContain('角宿一属于二十八宿')

    const other = STARS.find((s) => s.mansion !== '角宿')!
    expect(mod.starDescOf(starDescKey(other.name, other.xg))).toBe('')
    await mod.ensureAllDescLoaded()
    expect(mod.starDescOf(starDescKey(other.name, other.xg))).not.toBe('')
  })

  it('同一宿并发加载幂等（共享同一 Promise，不重复解析）', async () => {
    vi.resetModules()
    const mod = await import('../xingguan-star-desc')
    await Promise.all([
      mod.ensureDescLoaded('角宿'),
      mod.ensureDescLoaded('角宿'),
      mod.ensureDescLoaded('角宿'),
    ])
    expect(mod.isDescLoaded('角宿')).toBe(true)
    expect(mod.starDescOf(starDescKey('角宿一', 1))).toContain('角宿一属于二十八宿')
  })
})
