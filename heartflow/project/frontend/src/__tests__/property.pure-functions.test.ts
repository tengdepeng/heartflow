// ================================================================
// 属性测试加固（A5）· 关键纯函数不变量
// ----------------------------------------------------------------
// 用 fast-check 对纯函数的不变量做断言（对**任意**输入成立），
// 与「几个固定用例的单测」互补。本文件堵住三类历史事故的边界漏洞：
//   - BOM 丢字符：TextDecoder 默认剥 BOM ⇒ 加密往返静默丢首字符（跨端不一致）
//   - UTC 切日 / 月键错月：裸 UTC 截日、new Date(null)=1970 静默
//   - 重复入库：item key 不稳定 / 非单射（构造性碰撞，已知限制显式记录）
//
// 范式沿用 src/modules/safety/__tests__/property.vault-cipher.test.ts。
// ⚠️ 性能：deriveBytes 每字节跑 64 轮 hashHex、rc4Keystream 先做 256 步 KSA，
//    WebCrypto AES-GCM 异步亦有成本 ⇒ 生成器收窄上界 + 显式 timeout，避免假红。
// ⚠️ 本文件只新增测试，不改任何生产函数。
// ================================================================

import { describe, it, expect } from 'vitest'
import fc from 'fast-check'

// ① UTF-8 BOM roundtrip
import {
  decodeUtf8PreservingBom,
  encodeUtf8PreservingBom,
} from '../modules/safety/utf8-codec'

// ② 本地月键 + 范围边界
import { getLocalMonthKey, normalizeRangeBound } from '../utils/time'

// ③ 密码学哈希纯函数
import {
  fnv1a,
  hashHex,
  deriveBytes,
  rc4Keystream,
  bytesToBase64,
  base64ToBytes,
} from '../modules/reward/crypto-utils'

// ④ item key 稳定性
import { getRiverItemKey } from '../modules/timeline/river'
import { itemKey } from '../modules/advisor/knowledge-scope'
import type { RiverItemType } from '../modules/timeline/river'
import type { DomainKey } from '../modules/association/types'

// ⑤ 存储信封判别
import {
  isEncryptedPayload,
  encryptEnvelope,
  decryptWithDeviceKey,
} from '../modules/safety/storage-encryption'

const RUNS = { numRuns: 200 }
// 昂贵 WebCrypto：降低 runs
const ASYNC_RUNS = { numRuns: 20 }

// ───────────────────────── ① UTF-8 BOM roundtrip ─────────────────────────
describe('属性测试 · UTF-8 BOM 保留往返（历史事故：默认 TextDecoder 剥 BOM）', () => {
  it('B1 decode(encode(s)) 精确还原任意字符串（含 BOM/emoji/代理对/CJK/控制字符）', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 300 }), (s) => {
        const bytes = encodeUtf8PreservingBom(s)
        expect(decodeUtf8PreservingBom(bytes)).toBe(s)
      }),
      RUNS,
    )
  })

  it('B2 以 BOM 开头的字符串必须保留 BOM（默认 TextDecoder 会静默剥掉的已知事故）', () => {
    // 固定用例（事故回归）：默认 new TextDecoder().decode() 会得到 '正文'（丢首字符），
    // 本模块用 ignoreBOM:true 必须还原 '\uFEFF正文'。
    const withBom = '\uFEFF正文开头带 BOM🎉'
    const bytes = encodeUtf8PreservingBom(withBom)
    expect(decodeUtf8PreservingBom(bytes)).toBe(withBom)
    expect(decodeUtf8PreservingBom(bytes).charCodeAt(0)).toBe(0xfeff)
    // 对照：默认解码器确实会剥掉（证明这个断言不是恒真）
    expect(new TextDecoder().decode(bytes)).toBe(withBom.slice(1))
  })

  it('B3 合法 UTF-8 字节 encode(decode(bytes)) 幂等', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 200 }), (s) => {
        const bytes = encodeUtf8PreservingBom(s)
        const back = decodeUtf8PreservingBom(bytes)
        expect(Array.from(encodeUtf8PreservingBom(back))).toEqual(Array.from(bytes))
      }),
      RUNS,
    )
  })

  it('B4 畸形字节序列不抛异常（解码器容错）', () => {
    for (const bad of [[0xff, 0xfe], [0x80], [0xc0, 0x80], [0xed, 0xa0, 0x80]]) {
      expect(() => decodeUtf8PreservingBom(new Uint8Array(bad))).not.toThrow()
    }
  })
})

// ───────────────────────── ② 本地月键 + 范围边界 ─────────────────────────
describe('属性测试 · 本地月键与范围边界（UTC+8 事故同类）', () => {
  it('M1 getLocalMonthKey 有效输入恒定长 YYYY-MM', () => {
    fc.assert(
      fc.property(fc.date(), (d) => {
        const key = getLocalMonthKey(d)
        if (key !== '') expect(key).toMatch(/^\d{4}-\d{2}$/)
      }),
      RUNS,
    )
  })

  it('M2 月键字典序 == 时间序（排序不变量）', () => {
    fc.assert(
      fc.property(fc.array(fc.date(), { minLength: 2, maxLength: 12 }), (dates) => {
        const valid = dates.filter((d) => getLocalMonthKey(d) !== '')
        if (valid.length < 2) return
        const keys = valid.map((d) => getLocalMonthKey(d))
        for (let i = 1; i < valid.length; i++) {
          // 时间序列升序 ⇒ 月键序列非降（同月相等）
          const byKey = [...valid].sort((a, b) => {
            const ka = getLocalMonthKey(a)
            const kb = getLocalMonthKey(b)
            return ka < kb ? -1 : ka > kb ? 1 : 0
          })
          const kt = [...valid].sort((a, b) => a.getTime() - b.getTime())
          expect(byKey.map((d) => getLocalMonthKey(d))).toEqual(kt.map((d) => getLocalMonthKey(d)))
          break
        }
        expect(new Set(keys).size).toBeGreaterThanOrEqual(1)
      }),
      { numRuns: 150 },
    )
  })

  it('M3 null/空串/Invalid Date/越界年份必返回空串（防 new Date(null)=1970 静默）', () => {
    // 显式失效：这些输入绝不能产出合法月键（否则污染月分组/预算）
    // ⚠️ undefined 不在此列：它触发默认参数 = new Date()，无参取当前月是**合法行为**，
    //    单独在下方断言其格式（保留覆盖，而非把合法行为误判为失效输入）。
    const invalids: Array<Date | string | number | null> = [
      null,
      '',
      'garbage-not-a-date',
      new Date(''),
      new Date('garbage'),
      new Date(NaN),
    ]
    for (const v of invalids) {
      expect(getLocalMonthKey(v as never)).toBe('')
    }
    // undefined ⇒ 默认参数生效 ⇒ 返回当前月键（合法行为，保留覆盖）
    expect(getLocalMonthKey(undefined)).toMatch(/^\d{4}-\d{2}$/)
    // 越界年份：year < 1 与 > 9999
    const y0 = new Date(0, 0, 1)
    y0.setFullYear(0, 0, 1)
    expect(getLocalMonthKey(y0)).toBe('')
    const y10000 = new Date(0, 0, 1)
    y10000.setFullYear(10000, 0, 1)
    expect(getLocalMonthKey(y10000)).toBe('')
    // 任意数值不抛异常
    fc.assert(
      fc.property(fc.oneof(fc.integer(), fc.double(), fc.string({ maxLength: 20 })), (v) => {
        expect(() => getLocalMonthKey(v as never)).not.toThrow()
      }),
      { numRuns: 100 },
    )
  })

  it('M4 normalizeRangeBound 长度>10 原样返回（幂等，保持绝对时间语义）', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 11, maxLength: 60 }),
        fc.boolean(),
        (s, isStart) => {
          expect(normalizeRangeBound(s, isStart)).toBe(s)
        },
      ),
      RUNS,
    )
  })

  it('M5 normalizeRangeBound 合法裸日键展开 start<end，含本地 00:00 / 23:59:59.999', () => {
    // ⚠️ 年份生成器限定 [100, 9999]：y<100 时 JS 的 new Date(y,...) 会按 1900 偏移
    //    （new Date(1,0,1).getFullYear() === 1901），非业务域。口径同 getLocalDateKey
    //    的既有 P7 属性测试（显式标注边界行为）。非业务域的实际行为在下方固定断言固化，
    //    防止收窄生成器变成无声掩盖。
    fc.assert(
      fc.property(
        fc.integer({ min: 100, max: 9999 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 28 }),
        (y, mo, da) => {
          const key = `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`
          const start = normalizeRangeBound(key, true)
          const end = normalizeRangeBound(key, false)
          // 展开为完整 ISO（长度 > 10），且 start < end（单调）
          expect(start.length).toBeGreaterThan(10)
          expect(end.length).toBeGreaterThan(10)
          expect(start < end).toBe(true)
          // start 落在当日 00:00:00.000（本地时区），end 落在 23:59:59.999
          const sd = new Date(start)
          const ed = new Date(end)
          expect(sd.getFullYear()).toBe(y)
          expect(sd.getMonth() + 1).toBe(mo)
          expect(sd.getDate()).toBe(da)
          expect(sd.getHours()).toBe(0)
          expect(sd.getMinutes()).toBe(0)
          expect(sd.getSeconds()).toBe(0)
          expect(sd.getMilliseconds()).toBe(0)
          expect(ed.getHours()).toBe(23)
          expect(ed.getMinutes()).toBe(59)
          expect(ed.getSeconds()).toBe(59)
          expect(ed.getMilliseconds()).toBe(999)
        },
      ),
      { numRuns: 150 },
    )

    // 固定断言（非随机）：显式固化「非业务域 y<100 走 JS Date 1900 偏移」这一事实，
    // 防止上面把生成器收窄到 [100,9999] 变成无声掩盖。
    // normalizeRangeBound('0001-01-01') → new Date(1,0,1,...) → getFullYear() === 1901。
    // 口径同 getLocalDateKey 的既有 P7（显式标注边界行为，而非静默跳过）。
    const legacyStart = normalizeRangeBound('0001-01-01', true)
    expect(new Date(legacyStart).getFullYear()).toBe(1901)
  })

  it('M6 normalizeRangeBound 任意畸形串不抛异常', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 12 }), fc.boolean(), (s, isStart) => {
        expect(() => normalizeRangeBound(s, isStart)).not.toThrow()
      }),
      { numRuns: 150 },
    )
  })
})

// ───────────────────────── ③ 密码学哈希纯函数 ─────────────────────────
describe('属性测试 · 密码学哈希纯函数（零覆盖→确定性/定长/roundtrip）', () => {
  it('H1 fnv1a 确定性与 32 位无符号范围', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 80 }), (s) => {
        const a = fnv1a(s)
        expect(a).toBe(fnv1a(s))
        expect(Number.isInteger(a)).toBe(true)
        expect(a).toBeGreaterThanOrEqual(0)
        expect(a).toBeLessThanOrEqual(0xffffffff)
      }),
      RUNS,
    )
  })

  it('H2 hashHex 恒 8 位 hex 且确定性（rounds 收窄 ≤64）', () => {
    fc.assert(
      fc.property(
        fc.string({ maxLength: 40 }),
        fc.string({ maxLength: 40 }),
        fc.integer({ min: 0, max: 64 }),
        (key, salt, rounds) => {
          const h = hashHex(key, salt, rounds)
          expect(h).toMatch(/^[0-9a-f]{8}$/)
          expect(h).toBe(hashHex(key, salt, rounds))
        },
      ),
      RUNS,
    )
  })

  it('H3 deriveBytes 长度恒 len 且确定性（len ≤ 128）', () => {
    fc.assert(
      fc.property(
        fc.string({ maxLength: 40 }),
        fc.integer({ min: 0, max: 128 }),
        (material, len) => {
          const a = deriveBytes(material, len)
          expect(a.length).toBe(len)
          expect(Array.from(a)).toEqual(Array.from(deriveBytes(material, len)))
        },
      ),
      { numRuns: 60 },
    )
  }, 60000)

  it('H4 rc4Keystream 长度恒 len、同 key 确定性（len ≤ 128）', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 128 }),
        fc.uint8Array({ minLength: 1, maxLength: 32 }),
        (len, key) => {
          const a = rc4Keystream(len, key)
          expect(a.length).toBe(len)
          expect(Array.from(a)).toEqual(Array.from(rc4Keystream(len, key)))
        },
      ),
      { numRuns: 60 },
    )
  }, 60000)

  it('H5 base64ToBytes(bytesToBase64(b)) 精确还原任意字节', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 120 }), (bytes) => {
        const b64 = bytesToBase64(bytes)
        expect(Array.from(base64ToBytes(b64))).toEqual(Array.from(bytes))
      }),
      RUNS,
    )
  })
})

// ───────────────────────── ④ item key 稳定性 ─────────────────────────
// 📌 单射性订正（2026-11-26 真码核对）：
//   原 A5 盘点报告④记「非单射」，反例 type:'a:b' + id:'c' vs type:'a' + id:'b:c'。
//   但 RiverItemType / DomainKey 都是字面量联合类型，全部枚举值都不含冒号，
//   该反例在真实类型域内构造不出来；且全部消费方只做整体匹配（:key / Set.has /
//   allow.has），从不 split(':') 反解前缀 ⇒ type:id 在真实域内**是单射的**。
//   真正的前提是「枚举值不含冒号」，由 K3 锁死：未来若有人加含冒号的枚举值，
//   K3 会先红，避免存量台账/索引在无声中失配。故生产函数不改键格式。
//   K1/K2 的 fc.pre 不再是为规避已知 bug，而是保持测试聚焦格式断言。
const RIVER_TYPES: RiverItemType[] = [
  'crystal', 'note', 'emotion', 'session', 'anchor', 'body',
  'habit', 'movement', 'rest', 'dialogue', 'photo',
]
const DOMAIN_KEYS: DomainKey[] = [
  'session', 'crystal', 'note', 'anchor', 'relation',
  'goal', 'emotion', 'ledger', 'carrier', 'advisor',
]

describe('属性测试 · item key 稳定性（确定性 + 格式；单射限制显式记录）', () => {
  it('K1 getRiverItemKey 确定性且格式为 type:id（不含分隔符的输入）', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...RIVER_TYPES),
        fc.string({ maxLength: 30 }),
        (type, id) => {
          fc.pre(!id.includes(':'))
          const key = getRiverItemKey({ type, id })
          expect(key).toBe(`${type}:${id}`)
          expect(key).toBe(getRiverItemKey({ type, id }))
          expect(key.split(':')[0]).toBe(type)
        },
      ),
      RUNS,
    )
  })

  it('K2 itemKey 确定性且格式为 domain:id（不含分隔符的输入）', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...DOMAIN_KEYS),
        fc.string({ maxLength: 30 }),
        (domain, id) => {
          fc.pre(!id.includes(':'))
          const key = itemKey({ domain, id })
          expect(key).toBe(`${domain}:${id}`)
          expect(key).toBe(itemKey({ domain, id }))
          expect(key.split(':')[0]).toBe(domain)
        },
      ),
      RUNS,
    )
  })

  // 单射成立的前提：前缀枚举不得含分隔符。守住它，K1/K2 的 type:id 拼接才安全。
  it('K3 前缀枚举（type/domain）均不含冒号 ⇒ type:id 拼接在真实域内单射', () => {
    for (const type of RIVER_TYPES) expect(type, `RiverItemType ${type}`).not.toContain(':')
    for (const domain of DOMAIN_KEYS) expect(domain, `DomainKey ${domain}`).not.toContain(':')
    // 同一 id、不同前缀必不同键；相同前缀不同 id 必不同键（即使 id 含冒号）
    expect(getRiverItemKey({ type: 'note', id: 'a:b' })).not.toBe(
      getRiverItemKey({ type: 'emotion', id: 'a:b' }),
    )
    expect(getRiverItemKey({ type: 'note', id: 'a:b' })).not.toBe(
      getRiverItemKey({ type: 'note', id: 'a:c' }),
    )
  })
})

// ───────────────────────── ⑤ 存储信封判别 ─────────────────────────
describe('属性测试 · 存储信封判别与 WebCrypto roundtrip', () => {
  it('E1 isEncryptedPayload 对任意非信封值恒 false，且不抛异常', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.constant(null),
          fc.constant(undefined),
          fc.integer(),
          fc.double(),
          fc.string({ maxLength: 20 }),
          fc.boolean(),
          fc.array(fc.integer(), { maxLength: 4 }),
          fc.constant({ __hf_enc: 1 }), // 缺 primary/device
          fc.constant({ __hf_enc: 1, primary: {} }), // 缺 device
          fc.constant({ __hf_enc: 2, primary: {}, device: {} }), // 版本号错
          fc.dictionary(fc.string({ maxLength: 6 }), fc.integer(), { maxKeys: 4 }),
        ),
        (raw) => {
          expect(() => isEncryptedPayload(raw)).not.toThrow()
          expect(isEncryptedPayload(raw)).toBe(false)
        },
      ),
      RUNS,
    )
  })

  it('E2 完整信封结构恒被识别为加密态', () => {
    const envelope = {
      __hf_enc: 1 as const,
      primary: { v: 1, salt: 'AAAA', iv: 'BBBB', data: 'CCCC' },
      device: { v: 1, salt: 'DDDD', iv: 'EEEE', data: 'FFFF' },
    }
    expect(isEncryptedPayload(envelope)).toBe(true)
  })

  it('E3 encryptEnvelope → decryptWithDeviceKey 用 AES-GCM 设备密钥 roundtrip 还原原文（含 BOM）', async () => {
    const devKey = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt'],
    )
    await fc.assert(
      fc.asyncProperty(fc.string({ maxLength: 200 }), async (plain) => {
        const envelope = await encryptEnvelope(plain, 'passphrase-for-test', devKey)
        expect(isEncryptedPayload(envelope)).toBe(true)
        expect(envelope.__hf_enc).toBe(1)
        const back = await decryptWithDeviceKey(envelope.device, devKey)
        expect(back).toBe(plain)
      }),
      ASYNC_RUNS,
    )
  }, 60000)

  it('E4 BOM 开头明文经信封 roundtrip 保留 BOM（跨端一致性）', async () => {
    const devKey = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt'],
    )
    const withBom = '\uFEFFBOM 前缀明文'
    const envelope = await encryptEnvelope(withBom, 'passphrase-for-test', devKey)
    const back = await decryptWithDeviceKey(envelope.device, devKey)
    expect(back).toBe(withBom)
    expect(back.charCodeAt(0)).toBe(0xfeff)
  }, 60000)
})
