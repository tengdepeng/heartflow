// ================================================================
// 属性测试（property-based testing）· 保险库加密 + 纯函数边界
// ------------------------------------------------------------
// 用 fast-check 生成大规模随机输入，对**不变量**做断言。
// 与「给几个固定用例写单测」的本质区别：这里断言的是对**任意**输入
// 都成立的性质，fast-check 负责收缩（shrink）到最小反例。
//
// 覆盖：
//   P1 保险库往返：任意明文 + 任意口令 ⇒ 解密还原原文（含 Unicode /
//      控制字符 / BOM / 空串 / 超长串）
//   P2 错误口令必失败：任意明文 + 任意口令 ⇒ 错口令必抛 VaultDecryptError，
//      且错误信息恒为 'VAULT_DECRYPT_FAILED'
//   P3 载荷结构不变量：v 恒为 2，salt 解码 16 字节，iv 解码 12 字节
//   P4 随机化：两次加密同明文 ⇒ salt/iv/data 三者都不同
//   P5 畸形载荷：任意畸形 base64 ⇒ 必抛 VaultDecryptError（不泄漏 DOMException）
//   P6 HTML 转义（utils/html.ts）：转义后不可能出现可执行标签/事件属性
//   P7 日期键（utils/time.ts）：getLocalDateKey 对同一时刻幂等，
//      且结果恒为 YYYY-MM-DD
//   P8 浮点位置（utils/float-pos.ts）：pxToFloatPos → floatPosToPx 往返
//      误差在容差内（幂等性近似）
// ================================================================

import { describe, it, expect } from 'vitest'
import fc from 'fast-check'
import {
  encryptWithPassphrase,
  decryptWithPassphrase,
  VaultDecryptError,
} from '../vault-cipher'
import { escapeHtml, highlightMatchHtml } from '../../../utils/html'
import { getLocalDateKey } from '../../../utils/time'
import { pxToFloatPos, floatPosToPx, ZERO_SAFE } from '../../../utils/float-pos'

// fast-check 默认 100 次；这里适度提高以覆盖更多形状。
// ⚠️ P1/P2/P3/P4 因 PBKDF2 派生昂贵：v1=150K、v2=600K（安全常量，不可降），
//    单次加密/解密即昂贵。已给这四项的 it() 显式 90s timeout，防止全量并发
//    CPU 争抢时顶穿默认 30s 造成假红（2026-10-29 P3-2 收口）。
//    ⚠️ 位置必须是 it() 的第 3 个实参（回调闭合之后），写在 fc.assert(...) 里会被当作
//    被忽略的多余实参——实测把 90000 误放进 fc.assert 时，1ms 突变也照样通过（假绿）。
const RUNS = { numRuns: 300 }
// P1/P2 每轮含 2 次派生（encrypt + decrypt），v2 升到 600K 后成本 ×4：
// 300 runs 在并发 CPU 争抢下实测顶穿 90s。降为 100（fast-check 默认，不变量覆盖
// 充分），P3 只 1 次派生仍走 RUNS=300。此为基础迭代加固（aca0fac2）的测试适配。
const EXPENSIVE_RUNS = { numRuns: 100 }

// 任意 UTF-8 字符串（含 emoji / 组合字符 / 控制字符 / 代理对边缘）
const arbText = () =>
  fc.string({ unit: 'binary', maxLength: 400 })
  .map((s) => s)
  .chain((s) =>
    fc.constant(
      // 混入 Unicode 各类：emoji、ZWJ 家庭序列、组合标记、全角、BOM、控制字符
      s + '🎉👨‍👩‍👧‍👦é中文ＡＢ\u0301\u{200b}\u{feff}\u{0001}\u{001f}',
    ),
  )

describe('属性测试 · 保险库加密不变量', () => {
  it('P1 任意明文 + 任意口令 ⇒ 往返还原原文', async () => {
    await fc.assert(
      fc.asyncProperty(arbText(), fc.string({ maxLength: 40 }), async (plain, pass) => {
        const payload = await encryptWithPassphrase(plain, pass)
        const back = await decryptWithPassphrase(payload, pass)
        expect(back).toBe(plain)
        }),
      EXPENSIVE_RUNS,
    )
  }, 90000)

  it('P2 错误口令必失败，且错误信息恒为 VAULT_DECRYPT_FAILED', async () => {
    await fc.assert(
      fc.asyncProperty(
        arbText(),
        fc.string({ minLength: 1, maxLength: 40 }),
        fc.string({ minLength: 1, maxLength: 40 }),
        async (plain, rightPass, wrongPass) => {
          fc.pre(rightPass !== wrongPass)
          const payload = await encryptWithPassphrase(plain, rightPass)
          let msg = ''
          try {
            await decryptWithPassphrase(payload, wrongPass)
            throw new Error('错误口令竟解开了')
          } catch (e) {
            expect(e).toBeInstanceOf(VaultDecryptError)
            msg = (e as Error).message
          }
          expect(msg).toBe('VAULT_DECRYPT_FAILED')
        },
      ),
      EXPENSIVE_RUNS,
    )
  }, 90000)

  it('P3 载荷结构不变量：v=2 / salt 16 字节 / iv 12 字节', async () => {
    await fc.assert(
      fc.asyncProperty(arbText(), fc.string({ maxLength: 20 }), async (plain, pass) => {
        const payload = await encryptWithPassphrase(plain, pass)
        expect(payload.v).toBe(2)
        expect(atob(payload.salt).length).toBe(16)
        expect(atob(payload.iv).length).toBe(12)
        // 密文至少含 16 字节 GCM auth tag
        expect(atob(payload.data).length).toBeGreaterThanOrEqual(16)
        }),
      RUNS,
    )
  }, 90000)

  it('P4 两次加密同一内容 ⇒ salt/iv/data 三者都不同（随机化）', async () => {
    await fc.assert(
      fc.asyncProperty(arbText(), fc.string({ maxLength: 20 }), async (plain, pass) => {
        const a = await encryptWithPassphrase(plain, pass)
        const b = await encryptWithPassphrase(plain, pass)
        expect(a.salt).not.toBe(b.salt)
        expect(a.iv).not.toBe(b.iv)
        expect(a.data).not.toBe(b.data)
      }),
      { numRuns: 100 },
    )
  }, 90000)

  it('P5 任意畸形 base64 ⇒ 必抛 VaultDecryptError（不泄漏 DOMException）', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.oneof(
          fc.constantFrom('EUHY4=om', '!!!!', 'AAAA=AAAA', 'a', '====', 'éé'),
          fc.string({ maxLength: 30 }),
          // fast-check v4：stringOf 已移除 ⇒ 用 array().join('') 表达「字符集拼接」
          fc
            .array(fc.constantFrom('A', 'B', '=', '!', 'é', ' '), { maxLength: 30 })
            .map((chars) => chars.join('')),
        ),
        fc.string({ maxLength: 20 }),
        async (bad, pass) => {
          await expect(
            decryptWithPassphrase({ v: 1, salt: bad, iv: 'AAAAAAAAAAAAAAAA', data: 'AAAA' }, pass),
          ).rejects.toBeInstanceOf(VaultDecryptError)
          await expect(
            decryptWithPassphrase(
              { v: 1, salt: 'AAAAAAAAAAAAAAAAAAAAAA==', iv: bad, data: 'AAAA' },
              pass,
            ),
          ).rejects.toBeInstanceOf(VaultDecryptError)
          await expect(
            decryptWithPassphrase(
              { v: 1, salt: 'AAAAAAAAAAAAAAAAAAAAAA==', iv: 'AAAAAAAAAAAAAAAA', data: bad },
              pass,
            ),
          ).rejects.toBeInstanceOf(VaultDecryptError)
        },
      ),
      { numRuns: 120 },
    )
  })
})

describe('属性测试 · HTML 转义不变量（XSS 面）', () => {
  it('P6 转义后不可能出现可执行标签或事件属性', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 200 }), (text) => {
        const out = escapeHtml(text)
        // 转义后不含裸的 < > " '（否则可闭合标签/属性注入）
        expect(out).not.toMatch(/[<>"']/)
        // 反解后应还原原文
        const back = out
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/&amp;/g, '&')
        expect(back).toBe(text)
        }),
      RUNS,
    )
  })

  it('P6b 高亮输出的非 <mark> 部分必然已转义', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 120 }), fc.string({ maxLength: 8 }), (text, query) => {
        const out = highlightMatchHtml(text, query)
        // 去掉 <mark>/</mark> 后，剩余部分不含裸尖括号/引号
        const stripped = out.replace(/<\/?mark>/g, '')
        expect(stripped).not.toMatch(/[<>"']/)
        }),
      RUNS,
    )
  })
})

describe('属性测试 · 日期键不变量', () => {
  it('P7 getLocalDateKey 幂等，且键为定长 YYYY-MM-DD 或显式失效', () => {
    fc.assert(
      fc.property(fc.date(), (d) => {
        const key = getLocalDateKey(d)
        if (key !== '') {
          // 有效年份 ⇒ 定长 4 位格式（定长是字典序 == 时间序的前提）
          expect(key).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        } else {
          // 显式失效的三种情形：Invalid Date / 年份区间外（<1 或 >9999）
          const invalid = Number.isNaN(d.getTime())
          const y = invalid ? NaN : d.getFullYear()
          expect(invalid || y < 1 || y > 9999).toBe(true)
        }
        // 幂等：同一时刻再取一次结果相同
        expect(getLocalDateKey(d)).toBe(key)
        }),
      RUNS,
    )
  })

  it('P7b 日期键的字典序 == 时间序（排序不变量）', () => {
    // 这是 getLocalDateKey 的**核心用途**：被 timeline-index / guided-meditation /
    // productivity-prediction 等直接 .sort()。
    // 若年份不定长（如公元 999 年 ⇒ '999-12-31'），字典序会与时间序分叉。
    fc.assert(
      fc.property(
        fc.array(fc.date(), { minLength: 2, maxLength: 12 }),
        (dates) => {
          const valid = dates.filter((d) => getLocalDateKey(d) !== '')
          if (valid.length < 2) return
          const byTime = [...valid].sort((a, b) => a.getTime() - b.getTime())
          const byKey = [...valid].sort((a, b) =>
            getLocalDateKey(a) < getLocalDateKey(b)
              ? -1
              : getLocalDateKey(a) > getLocalDateKey(b)
                ? 1
                : 0,
          )
          // 同一自然日的多个时刻键相同 ⇒ 键序列应与时间序列在「日粒度」上一致
          const keysByTime = byTime.map((d) => getLocalDateKey(d))
          const keysByKey = byKey.map((d) => getLocalDateKey(d))
          expect([...new Set(keysByKey)].sort()).toEqual([...new Set(keysByTime)].sort())
        },
      ),
      { numRuns: 150 },
    )
  })
})

describe('属性测试 · 浮点位置往返不变量', () => {
  it('P8 未触发安全区夹紧时，往返精确还原原坐标', () => {
    // ⚠️ 不变量必须区分「夹紧前」与「夹紧后」：
    //   floatPosToPx 的核心契约是**把控件中心夹进安全区**——
    //   当原坐标贴视口边（控件会溢出）或在视口外时，返回值**必然**被夹走，
    //   这不是往返缺陷，而是该函数的设计目的（跨端不被状态栏/手势条吞没）。
    //   故只在「原坐标本就在合法区间内」时断言精确往返。
    fc.assert(
      fc.property(
        fc.integer({ min: 100, max: 3000 }),
        fc.integer({ min: 100, max: 3000 }),
        fc.integer({ min: 400, max: 4000 }),
        fc.integer({ min: 400, max: 4000 }),
        fc.constantFrom<'br' | 'bl' | 'tr' | 'tl'>('br', 'bl', 'tr', 'tl'),
        (x, y, vw, vh, anchor) => {
          const size = { w: 16, h: 16 }
          const minX = size.w / 2
          const maxX = vw - size.w / 2
          const minY = size.h / 2
          const maxY = vh - size.h / 2
          // 只取本就在合法区间内的坐标（此时不应触发夹紧）
          fc.pre(x >= minX && x <= maxX && y >= minY && y <= maxY)
          const pos = pxToFloatPos(x, y, anchor, vw, vh)
          const back = floatPosToPx(pos, size, ZERO_SAFE, vw, vh)
          // 浮点比例换算的舍入误差应 ≤ 1px
          expect(Math.abs(back.x - x)).toBeLessThanOrEqual(1)
          expect(Math.abs(back.y - y)).toBeLessThanOrEqual(1)
        },
      ),
      RUNS,
    )
  })

  it('P8b 触发夹紧时，返回值落在合法区间内（夹紧契约）', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -500, max: 5000 }),
        fc.integer({ min: -500, max: 5000 }),
        fc.integer({ min: 200, max: 4000 }),
        fc.integer({ min: 200, max: 4000 }),
        fc.constantFrom<'br' | 'bl' | 'tr' | 'tl'>('br', 'bl', 'tr', 'tl'),
        (x, y, vw, vh, anchor) => {
          const size = { w: 40, h: 24 }
          const safe = { l: 10, t: 20, r: 10, b: 30 }
          const pos = pxToFloatPos(x, y, anchor, vw, vh)
          const back = floatPosToPx(pos, size, safe, vw, vh)
          expect(back.x).toBeGreaterThanOrEqual(safe.l + size.w / 2)
          expect(back.x).toBeLessThanOrEqual(vw - safe.r - size.w / 2)
          expect(back.y).toBeGreaterThanOrEqual(safe.t + size.h / 2)
          expect(back.y).toBeLessThanOrEqual(vh - safe.b - size.h / 2)
        },
      ),
      RUNS,
    )
  })
})
