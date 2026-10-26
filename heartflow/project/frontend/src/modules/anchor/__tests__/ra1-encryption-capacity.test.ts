// ============================================================
// RA1 · 加密态容量预检单位对齐 —— QA 独立对抗验证（严过关）
// ------------------------------------------------------------
// 靶心：`photo-diary.ts` 的 hasRoomFor() 在加密态下把「密文信封长度 total」
//       与「明文长度 prevChars/nextChars」混算 ⇒ 加密用户被提前误杀。
//       修复：加密态改走 estimateEnvelopeLen() 投影 + CIPHERTEXT_SOFT_LIMIT_CHARS。
//
// 攻击面：
//   A  非加密态与改前**逐位等价**（旧公式翻转点 ±0）
//   B  加密态单位确实对齐（翻转点 == 密文公式；且与明文态**不同**）
//   C  量化：投影 vs 真实信封长度（真 AES-GCM 实测）+ 越过 5MB 墙的量化判断
//   D  6 个写入口全覆盖 + 无静默丢数据
//   E  状态错位（encryptionActive 与落盘形态不一致）不会放宽
//   F  关闭 LS 后端 ⇒ 永远放行（Tauri 文件后端无 5MB 墙）
//
// ⚠️ 纪律：本文件只做验证，不改任何实现文件；不 commit。
// ============================================================
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createMockStorage } from '../../../engine/storage/__tests__/test-utils'
import { invalidateCache } from '../../../engine/storage/core'

const PD_KEY = 'hf:anchor:photo_diary'
const STORAGE_KEY = 'heartflow:storage'
const PHOTO_SOFT_LIMIT_CHARS = 4_200_000
/** 源码 CIPHERTEXT_SOFT_LIMIT_CHARS（未导出，按文档同值重声明，用于交叉验证） */
const CIPHER_SOFT_LIMIT_CHARS = 4_200_000

// ------------------------------------------------------------
// QA 自有：从信封结构**独立推导**的密文长度投影（不抄实现）
//   AES-GCM-256：salt 16B / iv 12B / ct = utf8(明文) + 16B 标签，三段各自 base64
//   payload JSON：{"v":1,"salt":"","iv":"","data":""}
//   信封 JSON  ：{"__hf_enc":1,"primary":…,"device":…}
// ------------------------------------------------------------
const PAYLOAD_JSON_OVERHEAD = '{"v":1,"salt":"","iv":"","data":""}'.length // 35
const ENVELOPE_JSON_OVERHEAD = '{"__hf_enc":1,"primary":,"device":}'.length // 35
const B64_SALT = Math.ceil(16 / 3) * 4 // 24
const B64_IV = Math.ceil(12 / 3) * 4 // 16

/** 明文 n 个「UTF-8 字节」在双份密文信封中的字符数投影（QA 独立推导） */
function qaEstEnvelope(bytes: number): number {
  const perPayload = Math.ceil((bytes + 16) / 3) * 4 + B64_SALT + B64_IV + PAYLOAD_JSON_OVERHEAD
  return 2 * perPayload + ENVELOPE_JSON_OVERHEAD
}
/** 源码口径：入参是 JS 字符串长度（UTF-16 码元）。纯 ASCII 下 == utf8 字节数。 */
const qaEstEnvelopeChars = (n: number) => qaEstEnvelope(n)

const utf8Len = (s: string) => new TextEncoder().encode(s).length

// ------------------------------------------------------------
// 环境搭建
// ------------------------------------------------------------
function coreJson(kvStore: Record<string, any>) {
  return { version: 10, kvStore, sessions: [], crystals: [] }
}

/** 造一条长度**精确到 len** 的 heartflow:storage 值（合法 JSON + pad 吸收长度） */
function storageStrOfLen(len: number, kvStore: Record<string, any>): string {
  const withPad: any = { ...coreJson(kvStore), pad: '' }
  const base = JSON.stringify(withPad).length
  const extra = len - base
  if (extra < 0) throw new Error(`storageStrOfLen: len ${len} < base ${base}`)
  return JSON.stringify({ ...coreJson(kvStore), pad: 'x'.repeat(extra) })
}

// ⚠️ harness 把「组合式 API + 模块级 photoDiaryError」合并到单句柄上，
//    合并后的形状无法用模块命名空间类型表达 ⇒ 显式 any（测试侧，不影响实现类型安全）
type Diary = any
type Unlock = Awaited<ReturnType<typeof loadUnlock>>

async function loadDiary() {
  return await import('../photo-diary')
}
async function loadUnlock() {
  return await import('../../../engine/storage/unlock-state')
}

/**
 * 全新模块实例 + 受控 localStorage 总长。
 * @param enc     是否置为加密态（走 unlock-state 导出的 setEncryptionActive）
 * @param total   heartflow:storage 的字符总长；null ⇒ 不落该键（非 LS 后端）
 */
/** 造一条长度**精确到 len** 的密文信封形态值（__hf_enc=1 + pad 吸收长度） */
function envelopeStrOfLen(len: number): string {
  const core: any = { __hf_enc: 1, primary: { v: 1, salt: '', iv: '', data: '' }, device: { v: 1, salt: '', iv: '', data: '' } }
  const base = JSON.stringify({ ...core, pad: '' }).length
  const extra = len - base
  if (extra < 0) throw new Error(`envelopeStrOfLen: len ${len} < base ${base}`)
  return JSON.stringify({ ...core, pad: 'x'.repeat(extra) })
}

async function harness(opts: {
  enc?: boolean
  total?: number | null
  kv?: Record<string, any>
  /** 令 heartflow:storage 呈密文信封形态（用于验证 photoStorageDetail 的加密分支） */
  envelope?: boolean
}): Promise<{ diary: Diary; unlock: Unlock; mock: any; setTotal: (n: number) => void }> {
  vi.resetModules()
  const kv = opts.kv ?? { [PD_KEY]: [] }
  const mock = createMockStorage()
  if (opts.total !== null) {
    mock.setItem(
      STORAGE_KEY,
      opts.envelope ? envelopeStrOfLen(opts.total ?? 300_000) : storageStrOfLen(opts.total ?? 300_000, kv),
    )
  }
  ;(globalThis as any).localStorage = mock
  invalidateCache()
  const unlock = await loadUnlock()
  unlock.setEncryptionActive(!!opts.enc)
  const mod = await loadDiary()
  const api = mod.usePhotoDiary()
  api.load()
  // 组合式 API + 模块级错误 ref，方便单句柄断言
  const diary = Object.assign(api, { photoDiaryError: mod.photoDiaryError })
  const setTotal = (n: number) => {
    // ⚠️ 必须同时把全局 localStorage 指回本实例：多个 harness 并存时会互相抢全局引用
    ;(globalThis as any).localStorage = mock
    mock.setItem(STORAGE_KEY, storageStrOfLen(n, kv))
    invalidateCache()
  }
  return { diary, unlock, mock, setTotal }
}

/** 一条基准条目（n 张图，每张 image 定长，便于做字符数算术）。
 *  ⚠️ 必须显式钉死 id：alignEntry 兜底 id 含 Math.random().toString(36).slice(2,7)，
 *     长度 1~5 字符浮动 ⇒ 会让 ±1 字符的边界断言变成随机 flaky。 */
function baseEntry(date: string, n: number, imgLen: number) {
  return {
    id: 'qa-fixed-0001',
    date,
    images: Array.from({ length: n }, () => 'A'.repeat(imgLen)),
    thumbs: Array.from({ length: n }, () => 'T'.repeat(24)),
    captions: Array.from({ length: n }, () => 'c'),
    tags: Array.from({ length: n }, () => [] as string[]),
    edits: Array.from({ length: n }, () => null),
  }
}

const D = '2026-10-26'
const NEW_IMG = 'B'.repeat(50_000)
/** 用于 B2（需要把 next 推过加密态明文天花板 ≈1.575M） */
const BIG_IMG = 'B'.repeat(150_000)

beforeEach(() => {
  vi.restoreAllMocks()
})
afterEach(() => {
  // 铁律：加密态标志复位，绝不污染后续用例
  loadUnlock().then(m => m.setEncryptionActive(false))
  vi.useRealTimers()
})

// ------------------------------------------------------------
// A · 非加密态 == 改前行为（旧公式：total - prev + next <= 4_200_000）
// ------------------------------------------------------------
describe('RA1-A 非加密态：与改前逐位等价', () => {
  it('A1 旧公式翻转点：total = LIM + prev - next 通过，+1 拒绝（边界 ±0）', async () => {
    // 先量出 prev / next
    const h0 = await harness({ enc: false, total: 300_000, kv: { [PD_KEY]: [baseEntry(D, 1, 10_000)] } })
    const prev = JSON.stringify(h0.diary.entries.value).length
    const ok = h0.diary.addImages(D, [NEW_IMG], undefined, ['T'.repeat(24)], ['c'])
    expect(ok).not.toBeNull()
    const next = JSON.stringify(h0.diary.entries.value).length
    expect(next).toBeGreaterThan(prev)

    const flip = PHOTO_SOFT_LIMIT_CHARS + prev - next

    const hPass = await harness({ enc: false, total: flip, kv: { [PD_KEY]: [baseEntry(D, 1, 10_000)] } })
    expect(JSON.stringify(hPass.diary.entries.value).length).toBe(prev)
    expect(hPass.diary.addImages(D, [NEW_IMG], undefined, ['T'.repeat(24)], ['c'])).not.toBeNull()

    const hFail = await harness({ enc: false, total: flip + 1, kv: { [PD_KEY]: [baseEntry(D, 1, 10_000)] } })
    expect(hFail.diary.addImages(D, [NEW_IMG], undefined, ['T'.repeat(24)], ['c'])).toBeNull()
    expect(hFail.diary.photoDiaryError.value).toContain('空间不足')
  })

  it('A2 扫 9 个 total 量级：判定恒等于旧公式（无加密分支介入）', async () => {
    const kv = { [PD_KEY]: [baseEntry(D, 1, 10_000)] }
    const h0 = await harness({ enc: false, total: 300_000, kv })
    const prev = JSON.stringify(h0.diary.entries.value).length
    const r = h0.diary.addImages(D, [NEW_IMG], undefined, ['T'.repeat(24)], ['c'])
    expect(r).not.toBeNull()
    const next = JSON.stringify(h0.diary.entries.value).length

    const flip = PHOTO_SOFT_LIMIT_CHARS + prev - next
    for (const delta of [-1000, -10, -2, -1, 0, 1, 2, 10, 1000]) {
      const total = flip + delta
      const h = await harness({ enc: false, total, kv })
      const got = h.diary.addImages(D, [NEW_IMG], undefined, ['T'.repeat(24)], ['c']) !== null
      const want = total - prev + next <= PHOTO_SOFT_LIMIT_CHARS
      expect({ delta, got }).toEqual({ delta, got: want })
    }
  })

  it('A3 非加密态下 encryptionActive 即使为 true 之外的残留也不影响（默认 false）', async () => {
    const h = await harness({ enc: false, total: 300_000, kv: { [PD_KEY]: [baseEntry(D, 1, 10)] } })
    expect(h.unlock.encryptionActive.value).toBe(false)
    expect(h.diary.addImages(D, [NEW_IMG])).not.toBeNull()
  })
})

// ------------------------------------------------------------
// B · 加密态：单位确实对齐
// ------------------------------------------------------------
describe('RA1-B 加密态：密文单位对齐', () => {
  it('B1 加密态翻转点 == 密文公式，且与明文态翻转点**显著不同**', async () => {
    const kv = { [PD_KEY]: [baseEntry(D, 1, 10_000)] }

    // 量 prev / next（加密态下同样先跑一次小 total）
    const h0 = await harness({ enc: true, total: 300_000, kv })
    expect(h0.unlock.encryptionActive.value).toBe(true)
    const prev = JSON.stringify(h0.diary.entries.value).length
    expect(h0.diary.addImages(D, [NEW_IMG], undefined, ['T'.repeat(24)], ['c'])).not.toBeNull()
    const next = JSON.stringify(h0.diary.entries.value).length

    // 密文公式预测翻转点（QA 独立推导，容差 ±16 字符吸收 JSON 包裹口径差）
    const predict = CIPHER_SOFT_LIMIT_CHARS + qaEstEnvelopeChars(prev) - qaEstEnvelopeChars(next)
    const plainFlip = PHOTO_SOFT_LIMIT_CHARS + prev - next // 明文态翻转点，作对照
    expect(Math.abs(predict - plainFlip)).toBeGreaterThan(10_000) // 两态确实不是同一条线

    // 二分实测翻转点
    let lo = predict - 4096
    let hi = predict + 4096
    const passes = async (total: number) => {
      const h = await harness({ enc: true, total, kv })
      return h.diary.addImages(D, [NEW_IMG], undefined, ['T'.repeat(24)], ['c']) !== null
    }
    expect(await passes(lo)).toBe(true)
    expect(await passes(hi)).toBe(false)
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2)
      if (await passes(mid)) lo = mid
      else hi = mid
    }
    // lo = 通过的最大 total；实测翻转点 == lo
    expect(Math.abs(lo - predict)).toBeLessThanOrEqual(16)
    // 明文态下同一个 total=lo 必定**通过**（因为明文态更宽松）⇒ 证明分支真的换了公式
    const hp = await harness({ enc: false, total: lo, kv })
    expect(hp.diary.addImages(D, [NEW_IMG], undefined, ['T'.repeat(24)], ['c'])).not.toBeNull()
  })

  it('B2 修复方向正确：旧公式会**误放行**（真墙风险方向），新公式必须拒绝', async () => {
    // ⚠️ 方向校准：设 total = 写入前真实信封长度 estEnv(prev)，则
    //    旧式 = total - prev + next           （把明文增量当密文算 ⇒ 严重低估）
    //    新式 = total - estEnv(prev)+estEnv(next) = estEnv(next)（真实写入后信封长度）
    //    next > prev 时 新式值 = 旧式值 + 1.667·(next-prev) ⇒ 修复是**收紧**，不是放宽。
    const kv = { [PD_KEY]: [baseEntry(D, 1, 1_500_000)] }
    const h0 = await harness({ enc: true, total: 2_000_000, kv })
    const prev = JSON.stringify(h0.diary.entries.value).length
    expect(h0.diary.addImages(D, [BIG_IMG], undefined, ['T'.repeat(24)], ['c'])).not.toBeNull()
    const next = JSON.stringify(h0.diary.entries.value).length
    expect(next).toBeGreaterThan(prev)

    const total = qaEstEnvelopeChars(prev) // 其它模块为 0 时的真实信封长度
    const oldFormulaPass = total - prev + next <= PHOTO_SOFT_LIMIT_CHARS
    const newFormulaReject = total - qaEstEnvelopeChars(prev) + qaEstEnvelopeChars(next) > CIPHER_SOFT_LIMIT_CHARS
    // 旧公式放行 ⇒ 旧实现会让真实信封越过 4.2M（这正是 RA1 的真实危害方向）
    expect({ oldFormulaPass, newFormulaReject }).toEqual({ oldFormulaPass: true, newFormulaReject: true })

    const h = await harness({ enc: true, total, kv })
    expect(h.diary.addImages(D, [BIG_IMG], undefined, ['T'.repeat(24)], ['c'])).toBeNull()
    expect(h.diary.photoDiaryError.value).toContain('空间不足')
  })

  it('B3 不会放宽：同 total 下加密态允许的**明文增量**只有明文态的 1/2.667', () => {
    // 仿射反解：estEnv(n) ≈ (8/3)·n + CONST（CONST = 2×75 + 35 + (8/3)×16 ≈ 227.67）
    const slope = 8 / 3
    const CONST = 2 * (B64_SALT + B64_IV + PAYLOAD_JSON_OVERHEAD) + ENVELOPE_JSON_OVERHEAD + slope * 16
    const encPlainCeiling = (CIPHER_SOFT_LIMIT_CHARS - CONST) / slope
    // 明文态天花板 4.2e6 明文字符；加密态折算后 ≈1.575e6 明文字符（但同为 4.2e6 **落盘**字符）
    expect(encPlainCeiling).toBeLessThan(PHOTO_SOFT_LIMIT_CHARS / 2.6)
    expect(encPlainCeiling).toBeGreaterThan(PHOTO_SOFT_LIMIT_CHARS / 2.7)
    expect(PHOTO_SOFT_LIMIT_CHARS / encPlainCeiling).toBeCloseTo(2.667, 2)
  })

  it('B4 teardown 复位：加密标志不泄漏到下一个用例', async () => {
    const h = await harness({ enc: true, total: 300_000, kv: { [PD_KEY]: [] } })
    expect(h.unlock.encryptionActive.value).toBe(true)
    await loadUnlock().then(m => m.setEncryptionActive(false))
    expect((await loadUnlock()).encryptionActive.value).toBe(false)
  })
})

// ------------------------------------------------------------
// C · 量化：投影 vs 真实信封（真 AES-GCM），以及 5MB 墙判断
// ------------------------------------------------------------
describe('RA1-C 投影精度实测（真 crypto）', () => {
  const hasCrypto = typeof (globalThis as any).crypto?.subtle !== 'undefined'

  it.skipIf(!hasCrypto)('C1 纯 ASCII：投影与真实信封长度误差 < 0.5%', async () => {
    const { encryptEnvelope } = await import('../../../modules/safety/storage-encryption')
    const devKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, [
      'encrypt',
      'decrypt',
    ])
    for (const n of [1_000, 20_000, 100_000]) {
      const pt = 'a'.repeat(n)
      const env = await encryptEnvelope(pt, 'qa-pass', devKey)
      const real = JSON.stringify(env).length
      const est = qaEstEnvelopeChars(n)
      const err = Math.abs(real - est) / real
      expect({ n, errLessThanHalfPercent: err < 0.005 }).toEqual({ n, errLessThanHalfPercent: true })
      // 记录用：console 输出由 vitest 汇总，此处只断言方向（低估 or 高估）
      expect(real).toBeGreaterThan(est * 0.99)
      expect(real).toBeLessThan(est * 1.01)
    }
  })

  it.skipIf(!hasCrypto)('C2 中文（UTF-8 3 字节/码元）：投影**低估**，实测倍数 > 2.5×', async () => {
    const { encryptEnvelope } = await import('../../../modules/safety/storage-encryption')
    const devKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, [
      'encrypt',
      'decrypt',
    ])
    const pt = '照'.repeat(10_000)
    expect(utf8Len(pt)).toBe(30_000)
    const env = await encryptEnvelope(pt, 'qa-pass', devKey)
    const real = JSON.stringify(env).length
    const estByChars = qaEstEnvelopeChars(pt.length) // 源码口径：按 JS 长度 10000
    const estByBytes = qaEstEnvelope(utf8Len(pt)) // 正确口径：按 UTF-8 字节 30000
    expect(real / estByChars).toBeGreaterThan(2.5)
    expect(Math.abs(real - estByBytes) / real).toBeLessThan(0.005)
  })

  it.skipIf(!hasCrypto)('C3 emoji（UTF-8 4 字节/码元）：低估更严重', async () => {
    const { encryptEnvelope } = await import('../../../modules/safety/storage-encryption')
    const devKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, [
      'encrypt',
      'decrypt',
    ])
    const pt = '🌞'.repeat(2_500) // 5000 码元 / 10000 字节
    const env = await encryptEnvelope(pt, 'qa-pass', devKey)
    const real = JSON.stringify(env).length
    const estByChars = qaEstEnvelopeChars(pt.length) // 源码口径：按 JS 码元 5000
    const estByBytes = qaEstEnvelope(utf8Len(pt)) // 正确口径：按 UTF-8 字节 10000
    // 每个码元 4 字节 vs 投影按 1 字节/码元 ⇒ 低估约 2×（信封常数项摊薄后 1.98×）
    expect(real / estByChars).toBeGreaterThan(1.9)
    expect(Math.abs(real - estByBytes) / real).toBeLessThan(0.005)
  })

  it.skipIf(!hasCrypto)('C4 真实配比稀释：200KB base64 图 + 200 字中文说明 ⇒ 低估 < 2%', async () => {
    const { encryptEnvelope } = await import('../../../modules/safety/storage-encryption')
    const devKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, [
      'encrypt',
      'decrypt',
    ])
    const img = 'A'.repeat(200_000) // base64 ⇒ 纯 ASCII
    const caption = '照'.repeat(200)
    const pt = JSON.stringify({ images: [img], captions: [caption] })
    const env = await encryptEnvelope(pt, 'qa-pass', devKey)
    const real = JSON.stringify(env).length
    const est = qaEstEnvelopeChars(pt.length)
    const under = (real - est) / real
    expect(under).toBeGreaterThanOrEqual(0) // 仍是低估方向
    expect(under).toBeLessThan(0.02) // 但被 base64 稀释到 2% 以内
  })

  it('C5 量化结论：加密态落盘上限 == 明文态落盘上限（同为 4.2M **落盘字符**）', () => {
    // estEnv 是仿射函数，常数项在 total - estEnv(prev) + estEnv(next) 中**相消**
    const est = (x: number) => qaEstEnvelopeChars(x)
    const prev = 500_000
    const next = 700_000
    const deltaMarginal = est(next) - est(prev)
    const deltaNaive = est(next - prev) - est(0)
    expect(Math.abs(deltaMarginal - deltaNaive)).toBeLessThanOrEqual(8)
    // ⇒ 无论其它模块占了多少，边际增量只由 next-prev 决定，不会因常数项误放行
    // 落盘字符上限：两态同值
    expect(CIPHER_SOFT_LIMIT_CHARS).toBe(PHOTO_SOFT_LIMIT_CHARS)
    // 加密态折算出的"明文"天花板：estEnv(n) ≈ (8/3)n + CONST
    const slope = 8 / 3
    const CONST = 2 * (B64_SALT + B64_IV + PAYLOAD_JSON_OVERHEAD) + ENVELOPE_JSON_OVERHEAD + slope * 16
    const plainCeiling = (CIPHER_SOFT_LIMIT_CHARS - CONST) / slope
    expect(plainCeiling).toBeGreaterThan(1_574_500)
    expect(plainCeiling).toBeLessThan(1_575_400)
  })
})

// ------------------------------------------------------------
// D · 6 个写入口全覆盖 + 无静默丢数据
// ------------------------------------------------------------
describe('RA1-D 六个写入口：满容量下必须显式失败且不丢数据', () => {
  const FULL = PHOTO_SOFT_LIMIT_CHARS // 任何增长都必然越线

  function entryKv() {
    return { [PD_KEY]: [baseEntry(D, 3, 5_000)] }
  }

  async function full(enc: boolean) {
    const h = await harness({ enc, total: FULL, kv: entryKv() })
    const before = JSON.stringify(h.diary.entries.value)
    return { h, before }
  }

  it('D1 addImages：拒绝 + 报错 + entries 未变', async () => {
    for (const enc of [false, true]) {
      const { h, before } = await full(enc)
      const r = h.diary.addImages(D, [NEW_IMG])
      expect({ enc, r }).toEqual({ enc, r: null })
      expect(h.diary.photoDiaryError.value).toContain('空间不足')
      expect(JSON.stringify(h.diary.entries.value)).toBe(before)
    }
  })

  it('D2 addAudio：拒绝 + 报错 + entries 未变', async () => {
    for (const enc of [false, true]) {
      const { h, before } = await full(enc)
      const r = h.diary.addAudio(D, 'U'.repeat(20_000))
      expect({ enc, r }).toEqual({ enc, r: false })
      expect(h.diary.photoDiaryError.value).toContain('空间不足')
      expect(JSON.stringify(h.diary.entries.value)).toBe(before)
    }
  })

  it('D3 setImageTags：拒绝 + 报错 + entries 未变', async () => {
    for (const enc of [false, true]) {
      const { h, before } = await full(enc)
      const r = h.diary.setImageTags(D, 0, ['旅行', '海边'])
      expect({ enc, r }).toEqual({ enc, r: false })
      expect(h.diary.photoDiaryError.value).toContain('空间不足')
      expect(JSON.stringify(h.diary.entries.value)).toBe(before)
    }
  })

  it('D4 toggleImageTag：拒绝 + 报错 + entries 未变', async () => {
    for (const enc of [false, true]) {
      const { h, before } = await full(enc)
      const r = h.diary.toggleImageTag(D, 0, '海边')
      expect({ enc, r }).toEqual({ enc, r: null })
      expect(h.diary.photoDiaryError.value).toContain('空间不足')
      expect(JSON.stringify(h.diary.entries.value)).toBe(before)
    }
  })

  it('D5 applyImageEdit：拒绝 + 报错 + entries 未变', async () => {
    for (const enc of [false, true]) {
      const { h, before } = await full(enc)
      const r = h.diary.applyImageEdit(D, 0, 'rotate')
      expect({ enc, r }).toEqual({ enc, r: false })
      expect(h.diary.photoDiaryError.value).toContain('空间不足')
      expect(JSON.stringify(h.diary.entries.value)).toBe(before)
    }
  })

  it('D6 importJson：拒绝 + 返回 error + entries 未变', async () => {
    for (const enc of [false, true]) {
      const { h, before } = await full(enc)
      const payload = JSON.stringify({
        version: 1,
        entries: [{ date: '2026-01-01', images: ['C'.repeat(20_000)], thumbs: ['t'], captions: ['c'] }],
      })
      const r = h.diary.importJson(payload)
      expect({ enc, added: r.added }).toEqual({ enc, added: 0 })
      expect(r.error).toContain('空间不足')
      expect(JSON.stringify(h.diary.entries.value)).toBe(before)
    }
  })

  it('D7 未走 canWrite 的写入口盘点：净增量必须为 0 或极小（不得成为漏网增长口）', async () => {
    // refreshThumb / toggleFavorite / setDailyPick / moveImage / trashImage / restoreTrashItem
    // 逐一在「满容量」下执行，记录 entries 字符数净增量
    const { h } = await full(true)
    const d = h.diary
    const snap = () => JSON.stringify(d.entries.value).length
    const s0 = snap()
    d.refreshThumb(D, 0, 'T'.repeat(24))
    const s1 = snap()
    d.toggleFavorite(D, 1)
    const s2 = snap()
    d.setDailyPick(D, 2)
    const s3 = snap()
    d.moveImage(D, 0, 2)
    const s4 = snap()
    d.trashImage(D, 0)
    const s5 = snap()
    // 净增量：缩略图等长替换（0）+ favorites 数组（+N）+ pick（+小）+ 排序（0）+ 软删（-大）
    expect(s1 - s0).toBe(0)
    expect(s2 - s1).toBeLessThan(200)
    expect(s3 - s2).toBeLessThan(60)
    expect(s4 - s3).toBe(0)
    expect(s5 - s4).toBeLessThan(0) // 软删是净缩小
    // 全部 ≤ 200 字符量级 ⇒ 不构成"静默撑爆"风险
  })
})

// ------------------------------------------------------------
// E · 状态错位（标志与落盘形态不一致）只会更保守，不会放宽
// ------------------------------------------------------------
describe('RA1-E 状态错位不放宽', () => {
  it('E1 加密态标志=true 但落盘仍是明文 ⇒ 投影放大增量 ⇒ 更严格（不误放行）', async () => {
    const kv = { [PD_KEY]: [baseEntry(D, 1, 10_000)] }
    const h = await harness({ enc: true, total: 300_000, kv })
    const prev = JSON.stringify(h.diary.entries.value).length
    // 人为把 total 抬到"明文态恰好卡线"，加密态公式应判死（更严格）
    const nextProbe = await harness({ enc: false, total: 300_000, kv })
    nextProbe.diary.addImages(D, [NEW_IMG], undefined, ['T'.repeat(24)], ['c'])
    const next = JSON.stringify(nextProbe.diary.entries.value).length
    const plainFlip = PHOTO_SOFT_LIMIT_CHARS + prev - next
    h.setTotal(plainFlip)
    expect(h.diary.addImages(D, [NEW_IMG], undefined, ['T'.repeat(24)], ['c'])).toBeNull()
  })

  it('E2 加密态标志=false 但落盘是密文 ⇒ 退化为旧公式（过度严格，不误放行）', async () => {
    const kv = { [PD_KEY]: [baseEntry(D, 1, 10_000)] }
    const h = await harness({ enc: false, total: PHOTO_SOFT_LIMIT_CHARS - 1, kv })
    // 密文态真实 total 若为 4.2e6-1 而公式按明文算：任何增长都被判死 ⇒ 过度严格但安全
    expect(h.diary.addImages(D, [NEW_IMG])).toBeNull()
  })
})

// ------------------------------------------------------------
// G · 残余缺口探测：写入拦截口径 vs UI 存储视图口径（两态是否一致）
// ------------------------------------------------------------
describe('RA1-G 写入拦截口径 vs UI 展示口径', () => {
  it('G1 非加密态：照片撑满被拒时，UI 进度应接近 100%（口径一致）', async () => {
    // 其它模块占用 0（total ≈ prev），照片本身撑到 4.2M 才被拒
    const kv = { [PD_KEY]: [baseEntry(D, 1, 4_050_000)] }
    const h0 = await harness({ enc: false, total: 5_000_000, kv })
    const prev = JSON.stringify(h0.diary.entries.value).length
    const h = await harness({ enc: false, total: prev + 1_000, kv })
    expect(h.diary.addImages(D, [BIG_IMG])).toBeNull() // 被拒
    const d = h.diary.photoStorageDetail()
    const uiRatio = d.diaryChars / PHOTO_SOFT_LIMIT_CHARS
    console.log(`   [G1] 非加密态被拒时 UI 进度 ≈ ${(uiRatio * 100).toFixed(1)}%（diaryChars=${d.diaryChars}）`)
    expect(uiRatio).toBeGreaterThan(0.9)
  })

  it('G2 加密态：照片撑满被拒时，UI 进度只有 ~34%（写入口径已换密文，UI 仍按明文）', async () => {
    // ⚠️ RA1 修复后的**残余缺口**：hasRoomFor 已换密文单位，
    //    但 photoStorageDetail().diaryChars 仍是明文长度、预算仍是 4.2M 明文字符。
    //    ⇒ 加密用户进度条显示 ~34% 时写入就已被拒，UI 无法解释原因。
    const kv = { [PD_KEY]: [baseEntry(D, 1, 1_430_000)] }
    const h0 = await harness({ enc: true, total: 2_000_000, kv })
    const prev = JSON.stringify(h0.diary.entries.value).length
    const h = await harness({ enc: true, total: qaEstEnvelopeChars(prev), kv })
    expect(h.diary.addImages(D, [BIG_IMG])).toBeNull() // 被拒（真实信封会越过 4.2M）
    const d = h.diary.photoStorageDetail()
    const uiRatio = d.diaryChars / PHOTO_SOFT_LIMIT_CHARS
    console.log(`   [G2] 加密态被拒时 UI 进度 ≈ ${(uiRatio * 100).toFixed(1)}%（diaryChars=${d.diaryChars}, totalChars=${d.totalChars}）`)
    expect(uiRatio).toBeLessThan(0.45) // 明显低于 G1 的 >90% ⇒ 两态口径不一致（已知缺口，非本次回归）
  })

  it('G3 加密信封形态下 photoStorageDetail 的 totalChars 归零（UI 显「—」，设计如此）', async () => {
    const kv = { [PD_KEY]: [baseEntry(D, 1, 1_000)] }
    const h = await harness({ enc: true, total: 900_000, kv, envelope: true })
    const d = h.diary.photoStorageDetail()
    console.log(`   [G3] envelope 形态：${JSON.stringify(d)}`)
    expect(d.totalChars).toBe(0)
    expect(d.backend).toBe('localStorage')
    // ⚠️ 信封形态下 kvStore 不可读 ⇒ 分项退回内存序列化长度（本用例未播种 ⇒ '[]' = 2）
  })
})

// ------------------------------------------------------------
// F · 非 LS 后端（Tauri 文件后端）永远放行
// ------------------------------------------------------------
describe('RA1-F 非 localStorage 后端', () => {
  it('F1 heartflow:storage 不存在 ⇒ 两态都放行（文件后端无 5MB 墙）', async () => {
    for (const enc of [false, true]) {
      const h = await harness({ enc, total: null, kv: { [PD_KEY]: [] } })
      expect(h.diary.addImages(D, ['Z'.repeat(500_000)])).not.toBeNull()
      expect(h.diary.photoDiaryError.value).toBeNull()
    }
  })

  it('F2 localStorage 抛异常 ⇒ 安全放行（不因探针自身报错阻断写入）', async () => {
    vi.resetModules()
    const boom = {
      getItem: vi.fn(() => {
        throw new Error('SecurityError')
      }),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
      key: vi.fn(),
      length: 0,
    }
    ;(globalThis as any).localStorage = boom
    invalidateCache()
    const unlock = await loadUnlock()
    unlock.setEncryptionActive(true)
    const mod = await loadDiary()
    const diary = mod.usePhotoDiary()
    diary.load()
    expect(diary.addImages(D, ['Z'.repeat(1000)])).not.toBeNull()
  })
})
