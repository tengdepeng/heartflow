// ============================================================
// 保险库口令加密 · 测试
// 使用 Node 真实 Web Crypto（globalThis.crypto.subtle）做往返验证
// ============================================================
import { describe, it, expect } from 'vitest'
import {
  encryptWithPassphrase,
  decryptWithPassphrase,
  VaultDecryptError,
} from '../vault-cipher'

describe('vault-cipher', () => {
  it('往返：加密后可用同一口令解密还原（默认 v2/600K）', async () => {
    const secret = '我的资产明细：银行卡尾号 8891，房产证在书房抽屉'
    const payload = await encryptWithPassphrase(secret, 'correct horse battery')
    expect(payload.v).toBe(2)
    expect(typeof payload.salt).toBe('string')
    expect(typeof payload.iv).toBe('string')
    expect(typeof payload.data).toBe('string')
    expect(payload.data.length).toBeGreaterThan(0)

    const back = await decryptWithPassphrase(payload, 'correct horse battery')
    expect(back).toBe(secret)
  })

  it('v1 旧格式仍可解密（向后兼容 150K）', async () => {
    const payload = await encryptWithPassphrase('历史存量', 'pw', 1)
    expect(payload.v).toBe(1)
    const back = await decryptWithPassphrase(payload, 'pw')
    expect(back).toBe('历史存量')
  })

  it('v1 与 v2 密文不同（迭代次数已升）', async () => {
    const p1 = await encryptWithPassphrase('x', 'pw', 1)
    const p2 = await encryptWithPassphrase('x', 'pw', 2)
    expect(p1.v).toBe(1)
    expect(p2.v).toBe(2)
    expect(p1.data).not.toBe(p2.data)
  })

  it('不同口令解密失败（抛 VaultDecryptError）', async () => {
    const payload = await encryptWithPassphrase('敏感内容', 'right-pass')
    await expect(decryptWithPassphrase(payload, 'wrong-pass')).rejects.toBeInstanceOf(
      VaultDecryptError,
    )
  })

  it('篡改密文后解密失败', async () => {
    const payload = await encryptWithPassphrase('原始内容', 'p@ss')
    const tampered = { ...payload, data: payload.data.slice(0, -2) + 'AA' }
    await expect(decryptWithPassphrase(tampered, 'p@ss')).rejects.toBeInstanceOf(
      VaultDecryptError,
    )
  })

  it('两次加密同一内容产生不同盐/IV（随机化）', async () => {
    const a = await encryptWithPassphrase('x', 'k')
    const b = await encryptWithPassphrase('x', 'k')
    expect(a.salt).not.toBe(b.salt)
    expect(a.iv).not.toBe(b.iv)
    expect(a.data).not.toBe(b.data)
  })

  it('空字符串也能正确往返', async () => {
    const payload = await encryptWithPassphrase('', 'k')
    expect(await decryptWithPassphrase(payload, 'k')).toBe('')
  })

  // ------------------------------------------------------------
  // 以下 3 条为「跨端 fuzz / wire format 验证」发现的缺陷固化：
  // 2026-10-25 由 Rust↔Web Crypto 双向向量比对（audit/verify_wire_vectors.mjs）
  // 与 Rust 侧 fuzz harness（src-tauri/src/fuzz.rs）共同发现。
  // ------------------------------------------------------------

  it('畸形 base64 的 salt/iv/data 一律抛 VaultDecryptError（不泄漏底层 DOMException）', async () => {
    // 跨端契约：Rust 侧对任何失败统一返回 "VAULT_DECRYPT_FAILED"，
    // 前端必须同构 —— 否则畸形载荷会抛 DOMException('Invalid character')，
    // 既与 Rust 不一致，也泄漏底层实现细节。
    const malformed = ['EUHY4=om', '!!!!', 'AAAA=AAAA', 'a', '////////////////']
    for (const bad of malformed) {
      await expect(
        decryptWithPassphrase({ v: 1, salt: bad, iv: 'AAAAAAAAAAAAAAAA', data: 'AAAA' }, 'k'),
      ).rejects.toBeInstanceOf(VaultDecryptError)

      await expect(
        decryptWithPassphrase(
          { v: 1, salt: 'AAAAAAAAAAAAAAAAAAAAAA==', iv: bad, data: 'AAAA' },
          'k',
        ),
      ).rejects.toBeInstanceOf(VaultDecryptError)

      await expect(
        decryptWithPassphrase(
          { v: 1, salt: 'AAAAAAAAAAAAAAAAAAAAAA==', iv: 'AAAAAAAAAAAAAAAA', data: bad },
          'k',
        ),
      ).rejects.toBeInstanceOf(VaultDecryptError)
    }
  })

  it('以 BOM 开头的明文往返后 BOM 不丢（与 Rust 侧 String::from_utf8 语义一致）', async () => {
    // 缺陷：默认 TextDecoder 会剥离开头的 U+FEFF，而 TextEncoder 保留它
    // ⇒ 往返会静默丢首字符，且与 Rust 侧（保留 BOM）不一致。
    const bom = '﻿'
    const payload = await encryptWithPassphrase(`${bom}BOM 前缀`, 'k')
    const back = await decryptWithPassphrase(payload, 'k')
    expect(back).toBe(`${bom}BOM 前缀`)
    expect(back.length).toBe(7)
    expect(back.charCodeAt(0)).toBe(0xfeff)
  })

  it('错误口令与错误载荷的错误信息完全一致（便于跨端统一判失败）', async () => {
    const payload = await encryptWithPassphrase('秘密', 'right')
    let wrongPassErr = ''
    try {
      await decryptWithPassphrase(payload, 'wrong')
    } catch (e) {
      wrongPassErr = (e as Error).message
    }
    let badPayloadErr = ''
    try {
      await decryptWithPassphrase({ ...payload, data: 'AAAA' }, 'right')
    } catch (e) {
      badPayloadErr = (e as Error).message
    }
    expect(wrongPassErr).toBe('VAULT_DECRYPT_FAILED')
    expect(badPayloadErr).toBe(wrongPassErr)
  })
})
