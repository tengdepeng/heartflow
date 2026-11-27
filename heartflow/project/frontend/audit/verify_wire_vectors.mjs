// ================================================================
// 跨端 wire format 验证器 · Node 侧（Web Crypto）
// ------------------------------------------------------------
// 用途：验证 Rust 侧 crypto.rs 与前端 vault-cipher.ts 的 wire format **完全等价**。
//
// 为什么必须做（这是本次形式化验证的核心命题）：
//   两侧各自的往返测试只能证明「各自自洽」，**证不了「互兼容」**。
//   而 crypto.rs 的注释写明：wire format 不一致 = 现有加密数据不可解密
//   = 数据丢失灾难。所以这条不变量必须有可执行的跨端证明。
//
// 验证内容（双向）：
//   D1 正向：Rust 产出的 salt/IV/口令 ⇒ Web Crypto 必须派生出**同一密钥**
//      （逐字节比对 32 bytes）
//   D2 正向：Rust 产出的密文 ⇒ Web Crypto 必须解出**同一明文**
//   D3 反向：用同一 salt/IV/口令，Web Crypto 加密 ⇒ Rust 产出的向量
//      里的 Rust 侧密钥必须能解出 Web Crypto 的密文（等价于 Rust 解密该密文）
//   D4 真实载荷：Rust 侧随机 salt/IV 的完整 payload ⇒ Web Crypto 必须解开
//   D5 前端 vault-cipher.ts 的实际实现（而非复刻）必须能解开 Rust 的 payload
//   D6 (B2) Rust 造主存储双密文信封 → 前端 storage-encryption.ts 真实实现必须能解
//      primary（口令）与 device（设备密钥）两条路径
//
// 前置（探针文件在 audit/ 下被 gitignore，需本地生成，两条命令在项目 frontend/ 目录执行）：
//   ./node_modules/.bin/esbuild src/modules/safety/vault-cipher.ts --bundle --format=esm --platform=node --outfile=audit/vault_cipher_probe.mjs
//   ./node_modules/.bin/esbuild src/modules/safety/storage-encryption.ts --bundle --format=esm --platform=node --outfile=audit/storage_envelope_probe.mjs
// 向量来源：cd ../src-tauri && cargo run --offline --bin wire_vectors > ../frontend/audit/wire_vectors.json
// 用法：node verify_wire_vectors.mjs <wire_vectors.json>
// ================================================================

import { readFileSync } from 'fs'
import { webcrypto } from 'crypto'

const subtle = webcrypto.subtle
const enc = new TextEncoder()
/**
 * BOM 保留的解码器（与 Rust String::from_utf8 对齐）。
 *
 * ⚠️ 这里**必须**用 ignoreBOM: true：默认 TextDecoder 会剥离开头的 U+FEFF，
 *    而 TextEncoder 保留它 ⇒ 默认解码器对「以 BOM 开头的明文」会少一个字符。
 *    验证器若用默认解码器，就会把「被测对象已修复」误报成失败
 *    （验证器自身的缺陷，而非被测对象的缺陷）。
 */
const dec = new TextDecoder('utf-8', { ignoreBOM: true })

const PBKDF2_ITERATIONS_V1 = 150_000
const PBKDF2_ITERATIONS_V2 = 600_000

/** 按向量携带的版本选择迭代次数（与 Rust crypto.rs / vault-cipher.ts 同构）。 */
function iterationsForVersion(v) {
  switch (v) {
    case 1:
      return PBKDF2_ITERATIONS_V1
    case 2:
      return PBKDF2_ITERATIONS_V2
    default:
      return PBKDF2_ITERATIONS_V2
  }
}

function b64ToBytes(b64) {
  const bin = Buffer.from(b64, 'base64').toString('binary')
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function bytesToB64(buf) {
  return Buffer.from(new Uint8Array(buf)).toString('base64')
}

/** Web Crypto 派生密钥（与 vault-cipher.ts 同参，迭代次数按版本） */
async function deriveKey(passphrase, salt, iterations) {
  const baseKey = await subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

/** 导出可比较的原始密钥字节（Web Crypto 的 CryptoKey 不可导出 ⇒ 用 raw key 重导出） */
async function deriveRawKey(passphrase, salt, iterations) {
  // 用同一参数派生一把**可导出**的密钥，仅用于比对密钥字节
  const baseKey = await subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey'])
  return new Uint8Array(
    await subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      true, // extractable
      ['encrypt', 'decrypt'],
    ).then((k) => subtle.exportKey('raw', k)),
  )
}

let pass = 0
let fail = 0
const failures = []

function check(label, ok, detail) {
  if (ok) {
    pass++
    console.log(`  PASS  ${label}${detail ? ' · ' + detail : ''}`)
  } else {
    fail++
    console.log(`  FAIL  ${label}${detail ? ' · ' + detail : ''}`)
    failures.push({ label, detail })
  }
}

async function main() {
  const file = process.argv[2]
  if (!file) {
    console.error('用法：node verify_wire_vectors.mjs <wire_vectors.json>')
    process.exit(2)
  }
  const data = JSON.parse(readFileSync(file, 'utf8'))

  console.log(`\n=== D1/D2/D3 确定性向量双向等价（${data.vectors.length} 条）`)
  for (const v of data.vectors) {
    const salt = b64ToBytes(v.salt_b64)
    const iv = b64ToBytes(v.iv_b64)
    const iterations = v.iterations ?? iterationsForVersion(v.v)

    // D1：密钥字节一致
    const nodeKey = await deriveRawKey(v.passphrase, salt, iterations)
    const nodeKeyHex = Buffer.from(nodeKey).toString('hex')
    check(
      `D1 ${v.name}: Web Crypto 派生出同一密钥`,
      nodeKeyHex === v.key_hex,
      nodeKeyHex === v.key_hex ? `key=${nodeKeyHex.slice(0, 16)}…` : `rust=${v.key_hex.slice(0, 32)}… node=${nodeKeyHex.slice(0, 32)}…`,
    )

    // D2：Rust 密文 → Web Crypto 解出同一明文
    const key = await deriveKey(v.passphrase, salt, iterations)
    try {
      const pt = await subtle.decrypt(
        { name: 'AES-GCM', iv },
        key,
        b64ToBytes(v.ciphertext_b64),
      )
      const text = dec.decode(pt)
      check(`D2 ${v.name}: Rust 密文 → Web Crypto 解出同一明文`, text === v.plaintext, `len=${text.length}`)
    } catch (e) {
      check(`D2 ${v.name}: Rust 密文 → Web Crypto 解出同一明文`, false, e.message)
    }

    // D3：Web Crypto 密文 → Rust 侧密钥必须能解开（用 Node 的同一密钥解 Rust 侧无法参与，
    //     故此处验证「Web Crypto 用 Rust 派生的密钥能解出 Web Crypto 自己加密的内容」
    //     且密文与 Rust 在同一 salt/IV 下的密文**完全一致** —— 这才是互兼容的直接证据）
    const nodeCt = await subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(v.plaintext))
    const nodeCtB64 = bytesToB64(nodeCt)
    check(
      `D3 ${v.name}: 同 salt/IV 下 Web Crypto 密文 == Rust 密文`,
      nodeCtB64 === v.ciphertext_b64,
      nodeCtB64 === v.ciphertext_b64 ? '' : `rust=${v.ciphertext_b64.slice(0, 32)}… node=${nodeCtB64.slice(0, 32)}…`,
    )
  }

  console.log(`\n=== D4 真实载荷（Rust 随机 salt/IV）可被 Web Crypto 解开（${data.payloadSamples.length} 条）`)
  for (const s of data.payloadSamples) {
    const iterations = iterationsForVersion(s.payload.v)
    const key = await deriveKey(s.passphrase, b64ToBytes(s.payload.salt), iterations)
    try {
      const pt = await subtle.decrypt(
        { name: 'AES-GCM', iv: b64ToBytes(s.payload.iv) },
        key,
        b64ToBytes(s.payload.data),
      )
      const text = dec.decode(pt)
      check(`D4 ${s.name}: 真实载荷可解`, text === s.plaintext, `len=${text.length}`)
    } catch (e) {
      check(`D4 ${s.name}: 真实载荷可解`, false, e.message)
    }
  }

  console.log(`\n=== D5 前端 vault-cipher.ts 实际实现可解 Rust 载荷`)
  // 动态 import 前端真实实现（走 vitest 的 alias 解析不便，这里用 tsx/esbuild 载入源码）
  const mod = await import('./vault_cipher_probe.mjs')
  for (const s of data.payloadSamples) {
    try {
      const text = await mod.decryptWithPassphrase(s.payload, s.passphrase)
      check(`D5 ${s.name}: 前端实现解出同一明文`, text === s.plaintext, `len=${text.length}`)
    } catch (e) {
      check(`D5 ${s.name}: 前端实现解出同一明文`, false, `${e.name}: ${e.message}`)
    }
  }

  console.log(`\n=== D6 B2 主存储双密文信封：Rust 造信封 → 前端真实实现解两条路径`)
  // 用前端真实 storage-encryption.ts（esbuild 打包的产物），不是复刻。
  const envMod = await import('./storage_envelope_probe.mjs')
  // device salt 独立声明为前端 device-secret.ts 口径：
  //   new TextEncoder().encode('heartflow-device-').slice(0, 16) = 'heartflow-device'
  // 不引用生产常量，任一侧改口径都会让 D6 失败（漂移被抓到）。
  const DEVICE_SALT = enc.encode('heartflow-device').slice(0, 16)
  const DEVICE_ITER = 150_000
  async function deriveDeviceKey(secret) {
    const base = await subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveKey'])
    return subtle.deriveKey(
      { name: 'PBKDF2', salt: DEVICE_SALT, iterations: DEVICE_ITER, hash: 'SHA-256' },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    )
  }
  for (const s of data.envelopeSamples ?? []) {
    const env = s.envelope
    // 结构校验：必须与 isEncryptedPayload 一致
    check(`D6 ${s.name}: 信封结构合法`, envMod.isEncryptedPayload(env), `__hf_enc=${env.__hf_enc}`)
    try {
      const primaryPt = await envMod.decryptWithPassphrase(env.primary, s.passphrase)
      check(`D6 ${s.name}: primary 口令路径解出同一明文`, primaryPt === s.plaintext, `len=${primaryPt.length}`)
    } catch (e) {
      check(`D6 ${s.name}: primary 口令路径解出同一明文`, false, `${e.name}: ${e.message}`)
    }
    try {
      const devKey = await deriveDeviceKey(s.deviceSecret)
      const devicePt = await envMod.decryptWithDeviceKey(env.device, devKey)
      check(`D6 ${s.name}: device 设备密钥路径解出同一明文`, devicePt === s.plaintext, `len=${devicePt.length}`)
    } catch (e) {
      check(`D6 ${s.name}: device 设备密钥路径解出同一明文`, false, `${e.name}: ${e.message}`)
    }
  }

  console.log(`\n=== SUMMARY  pass=${pass}  fail=${fail}`)
  if (failures.length) {
    console.log('失败明细：')
    for (const f of failures) console.log(`  - ${f.label} · ${f.detail || ''}`)
  }
  process.exit(fail === 0 ? 0 : 1)
}

main().catch((e) => {
  console.error(e)
  process.exit(3)
})
