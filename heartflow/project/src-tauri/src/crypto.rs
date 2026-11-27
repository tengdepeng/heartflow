// ============================================================
// Heartflow Rust 侧加密引擎（INCR-601）
// 对标 1Password argon2id / Apple 健康加密
//
// 设计原则：
//   1. **wire format 必须与前端 vault-cipher.ts 完全兼容**——PBKDF2-SHA256
//      (迭代次数由 `v` 隐式决定：v1=150K / v2=600K) + AES-GCM-256 +
//      base64(salt/iv/data)，否则现有加密数据会变成不可解密（数据丢失灾难）
//   2. **不是 argon2id**——台账原设想 argon2id，但前端实际用 PBKDF2（Web Crypto
//      无 argon2id 内置），此处对齐前端。argon2id 加固模式留作 documented future
//   3. 加密数据结构 VaultCipherPayload: { v, salt:b64, iv:b64, data:b64 }
//      - v=1：PBKDF2 150K（历史存量数据，必须兼容读）
//      - v=2：PBKDF2 600K（2026-11 起新加密，离线暴力破解成本 ×4）
//      - 迭代次数不写入载荷，由版本号隐式决定 ⇒ 载荷形状不变、与前端完全同构、
//        旧 v1 数据零成本解密
//      Rust 输出格式 JSON 字符串，与前端 importKey / deriveKey / encrypt / decrypt
//      完全同构
//   4. 零文件操作 / 不引入网络 crate
//   5. GCM auth tag（16 字节）自动附加到密文末尾，Web Crypto 和 Rust aes-gcm 行为一致
//
// crate 选型：全 pure Rust
//   pbkdf2 = "0.12"    - PBKDF2 核心
//   sha2 = "0.10"      - SHA-256
//   aes-gcm = "0.10"   - AES-GCM 256-bit
//   base64 = "0.22"    - 编解码
// ============================================================

use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use base64::{engine::general_purpose::STANDARD, Engine as _};
// 实际派生走 pbkdf2::pbkdf2_hmac 全路径，无需导入裸 pbkdf2 函数。
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::Sha256;

// 与前端 vault-cipher.ts 对齐的常量
const SALT_BYTES: usize = 16;
const IV_BYTES: usize = 12;
const KEY_BYTES: usize = 32; // AES-256

// —— wire format 版本 → PBKDF2 迭代次数映射（INCR-PBKDF2-600K）——
// v1 = 150_000：历史存量数据，必须兼容读（不能让旧密文变砖）
// v2 = 600_000：2026-11 起新加密，离线暴力破解成本 ×4
// 迭代次数**不**写入载荷，由 `v` 字段隐式决定 —— 这样载荷形状
// {v,salt,iv,data} 保持不变，与前端 vault-cipher.ts 完全同构，
// 旧 v1 数据零成本解密，新数据更强。
pub const PBKDF2_ITERATIONS_V1: u32 = 150_000;
pub const PBKDF2_ITERATIONS_V2: u32 = 600_000;
pub const VAULT_CIPHER_VERSION_CURRENT: u8 = 2;
pub const PBKDF2_ITERATIONS_CURRENT: u32 = PBKDF2_ITERATIONS_V2;

/// 按 wire version 选择 PBKDF2 迭代次数。
/// v1 → 150K（兼容历史数据）；v2 → 600K（当前最强）；其它版本 → 报错。
fn iterations_for_version(v: u8) -> Result<u32, String> {
    match v {
        1 => Ok(PBKDF2_ITERATIONS_V1),
        2 => Ok(PBKDF2_ITERATIONS_V2),
        other => Err(format!("不支持的 vault 版本: {}", other)),
    }
}

// ============================================================
// 与前端 VaultCipherPayload 完全同构的结构
// ============================================================

#[derive(Serialize, Deserialize, Clone)]
pub struct VaultCipherPayload {
    pub v: u8,
    pub salt: String,
    pub iv: String,
    pub data: String,
}

// ============================================================
// 纯函数加密原语（可独立单元测试）
// ============================================================

/// 生成随机 salt（16 bytes base64）
pub fn gen_salt_b64() -> String {
    let mut salt = [0u8; SALT_BYTES];
    rand::thread_rng().fill_bytes(&mut salt);
    STANDARD.encode(salt)
}

/// 生成随机 IV（12 bytes base64）
pub fn gen_iv_b64() -> String {
    let mut iv = [0u8; IV_BYTES];
    rand::thread_rng().fill_bytes(&mut iv);
    STANDARD.encode(iv)
}

/// PBKDF2-SHA256 派生密钥（32 bytes），与前端 deriveKey 行为一致
///
/// `iterations` 参数仅供测试/模糊测试降低开销使用；
/// 生产路径一律走下方版本感知的 `derive_key_pbkdf2_for_version`，
/// 以保证与前端 vault-cipher.ts 的 wire format 严格一致（按 v 选迭代次数）。
pub fn derive_key_pbkdf2_with_iterations(
    passphrase: &str,
    salt_b64: &str,
    iterations: u32,
) -> Result<[u8; KEY_BYTES], String> {
    let salt = STANDARD
        .decode(salt_b64)
        .map_err(|e| format!("salt base64 解码失败: {}", e))?;
    let mut key = [0u8; KEY_BYTES];
    // pbkdf2_hmac 返回 ()，不返回 Result（HMAC 派生不会失败）
    pbkdf2::pbkdf2_hmac::<Sha256>(passphrase.as_bytes(), &salt, iterations, &mut key);
    Ok(key)
}

/// 版本感知的密钥派生：按 `v` 选择迭代次数（v1=150K / v2=600K）。
/// 解密路径使用：payload 自带 v，必须用它派生才能解出旧密文。
pub fn derive_key_pbkdf2_for_version(
    passphrase: &str,
    salt_b64: &str,
    v: u8,
) -> Result<[u8; KEY_BYTES], String> {
    let iterations = iterations_for_version(v)?;
    derive_key_pbkdf2_with_iterations(passphrase, salt_b64, iterations)
}

/// PBKDF2-SHA256 派生密钥（32 bytes），v1（150K）—— 保留作 v1 回归与低级原语。
pub fn derive_key_pbkdf2(passphrase: &str, salt_b64: &str) -> Result<[u8; KEY_BYTES], String> {
    derive_key_pbkdf2_for_version(passphrase, salt_b64, 1)
}

/// AES-GCM-256 加密（密钥 32 bytes, IV 12 bytes, 明文 UTF-8 字符串）
/// 返回 base64 密文（含自动附加的 16-byte GCM auth tag 在末尾）
pub fn encrypt_aes_gcm(key: &[u8; KEY_BYTES], iv_b64: &str, plaintext: &str) -> Result<String, String> {
    let iv_bytes = STANDARD.decode(iv_b64).map_err(|e| format!("IV base64 解码失败: {}", e))?;
    if iv_bytes.len() != IV_BYTES {
        return Err(format!("IV 必须是 {} 字节（实际 {}）", IV_BYTES, iv_bytes.len()));
    }
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|e| e.to_string())?;
    let nonce = Nonce::from_slice(&iv_bytes);
    let ct = cipher
        .encrypt(nonce, plaintext.as_bytes())
        .map_err(|e| format!("AES-GCM 加密失败: {}", e))?;
    Ok(STANDARD.encode(ct))
}

/// AES-GCM-256 解密（错误统一映射为 "VAULT_DECRYPT_FAILED" 以匹配前端 VaultDecryptError）
pub fn decrypt_aes_gcm(key: &[u8; KEY_BYTES], iv_b64: &str, ciphertext_b64: &str) -> Result<String, String> {
    let iv_bytes = STANDARD.decode(iv_b64).map_err(|_| "VAULT_DECRYPT_FAILED".to_string())?;
    let ct_bytes = STANDARD.decode(ciphertext_b64).map_err(|_| "VAULT_DECRYPT_FAILED".to_string())?;
    if iv_bytes.len() != IV_BYTES {
        return Err("VAULT_DECRYPT_FAILED".to_string());
    }
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|_| "VAULT_DECRYPT_FAILED".to_string())?;
    let nonce = Nonce::from_slice(&iv_bytes);
    let pt = cipher.decrypt(nonce, ct_bytes.as_slice()).map_err(|_| "VAULT_DECRYPT_FAILED".to_string())?;
    String::from_utf8(pt).map_err(|_| "VAULT_DECRYPT_FAILED".to_string())
}

/// 跨端 wire format 验证向量（确定性）。
///
/// 固定 salt / IV / 口令 ⇒ 固定密钥 ⇒ 固定密文。前端 vault-cipher.ts 用
/// Web Crypto（PBKDF2-SHA256 + AES-GCM-256）必须解出**完全相同**的明文；
/// 反向（前端加密 → Rust 解密）亦然。
///
/// 这是「Rust 与前端加密数据完全兼容」这条不变量的可执行表述 ——
/// 注释里写明「不一致 = 现有加密数据不可解密 = 数据丢失灾难」，
/// 光靠两侧各自的往返测试**证不了**它（两侧可以各自自洽却互不兼容）。
///
/// 字段：
///   - salt_b64 / iv_b64：固定（供前端复现同一密钥与非）
///   - key_hex：Rust 侧 PBKDF2 派生出的密钥（前端应派生出同一密钥）
///   - ciphertext_b64：Rust 侧 AES-GCM 密文（前端应解出 plaintext）
///   - plaintext：明文
pub struct WireVector {
    pub v: u8,
    pub iterations: u32,
    pub salt_b64: String,
    pub iv_b64: String,
    pub key_hex: String,
    pub ciphertext_b64: String,
    pub plaintext: String,
    pub passphrase: String,
}

/// 生成一条确定性 wire format 验证向量（按 `v` 选择迭代次数）。
/// v1=150K（历史兼容）、v2=600K（当前）。前端 verify_wire_vectors.mjs
/// 用 `iterations` 字段逐版本派生密钥，验证跨端互兼容。
pub fn wire_vector_with_version(
    passphrase: &str,
    salt_b64: &str,
    iv_b64: &str,
    plaintext: &str,
    v: u8,
) -> Result<WireVector, String> {
    let key = derive_key_pbkdf2_for_version(passphrase, salt_b64, v)?;
    let ciphertext_b64 = encrypt_aes_gcm(&key, iv_b64, plaintext)?;
    let iterations = iterations_for_version(v)?;
    Ok(WireVector {
        v,
        iterations,
        salt_b64: salt_b64.to_string(),
        iv_b64: iv_b64.to_string(),
        key_hex: key.iter().map(|b| format!("{:02x}", b)).collect(),
        ciphertext_b64,
        plaintext: plaintext.to_string(),
        passphrase: passphrase.to_string(),
    })
}

/// 兼容别名：默认按当前版本（v2/600K）产出向量。
pub fn wire_vector(passphrase: &str, salt_b64: &str, iv_b64: &str, plaintext: &str) -> Result<WireVector, String> {
    wire_vector_with_version(passphrase, salt_b64, iv_b64, plaintext, VAULT_CIPHER_VERSION_CURRENT)
}

/// 按指定版本加密（v1=150K / v2=600K）。
/// 仅用于测试/跨端向量产出；生产路径走下方 `encrypt_with_passphrase`（当前版本）。
pub fn encrypt_with_passphrase_versioned(
    plaintext: &str,
    passphrase: &str,
    v: u8,
) -> Result<VaultCipherPayload, String> {
    let salt_b64 = gen_salt_b64();
    let iv_b64 = gen_iv_b64();
    let mut key = derive_key_pbkdf2_for_version(passphrase, &salt_b64, v)?;
    // 派生密钥用完即清零：避免密钥材料长期驻留进程内存/崩溃转储。
    // 先算出结果再 zeroize，保证 `?` 提前返回路径同样清零（返回值不含密钥）。
    let result = encrypt_aes_gcm(&key, &iv_b64, plaintext).map(|data_b64| VaultCipherPayload {
        v,
        salt: salt_b64.clone(),
        iv: iv_b64.clone(),
        data: data_b64,
    });
    zeroize::Zeroize::zeroize(&mut key);
    result
}

/// 完整的口令加密流程（与前端 encryptWithPassphrase 等价），当前版本 v2（600K）。
pub fn encrypt_with_passphrase(plaintext: &str, passphrase: &str) -> Result<VaultCipherPayload, String> {
    encrypt_with_passphrase_versioned(plaintext, passphrase, VAULT_CIPHER_VERSION_CURRENT)
}

/// 完整的口令解密流程（与前端 decryptWithPassphrase 等价）
///
/// ⚠️ 错误面契约（fuzz 发现并修复，2026-10-25）：
///   任何失败（含 salt/iv/密文畸形、口令错误、密文被篡改）**必须**统一返回
///   "VAULT_DECRYPT_FAILED"，与前端 VaultDecryptError 完全同构。
///   此前 derive_key_pbkdf2 的 base64 解码错误会直接冒泡成
///   "salt base64 解码失败: Invalid symbol 61, offset 5." —— 既泄漏了
///   内部错误细节（base64 解码器的 offset），又与前端错误面不一致
///   （前端抛 VaultDecryptError('VAULT_DECRYPT_FAILED')），
///   跨端调用方无法用统一方式判失败。
pub fn decrypt_with_passphrase(payload: &VaultCipherPayload, passphrase: &str) -> Result<String, String> {
    // 按载荷自带版本派生密钥：v1→150K 解旧数据，v2→600K 解新数据。
    // 版本不支持（如未来 v99）统一回落 VAULT_DECRYPT_FAILED，与前端错误面同构。
    let mut key = derive_key_pbkdf2_for_version(passphrase, &payload.salt, payload.v)
        .map_err(|_| "VAULT_DECRYPT_FAILED".to_string())?;
    let out = decrypt_aes_gcm(&key, &payload.iv, &payload.data);
    // 同上：口令派生出的密钥用完即清零
    zeroize::Zeroize::zeroize(&mut key);
    out
}

/// 用原始 32-byte 密钥加密（对应 device-key 兜底路径）
pub fn encrypt_with_raw_key(key_b64: &str, plaintext: &str) -> Result<VaultCipherPayload, String> {
    let mut key_bytes = STANDARD.decode(key_b64).map_err(|e| format!("key base64 解码失败: {}", e))?;
    if key_bytes.len() != KEY_BYTES {
        // 即使长度非法（可能是误传的部分密钥材料）也清零后再报错
        zeroize::Zeroize::zeroize(&mut key_bytes);
        return Err(format!("密钥必须是 {} 字节（base64 解码后）", KEY_BYTES));
    }
    let mut key = [0u8; KEY_BYTES];
    key.copy_from_slice(&key_bytes);
    // 闭包隔离：内部 `?` 提前返回也不会跳过下面的 zeroize
    let result = (|| -> Result<VaultCipherPayload, String> {
        let iv_b64 = gen_iv_b64();
        let data_b64 = encrypt_aes_gcm(&key, &iv_b64, plaintext)?;
        // device-key 路径不需要 salt（密钥已预派生），但 VaultCipherPayload 结构需要
        let empty_salt = STANDARD.encode([0u8; SALT_BYTES]);
        Ok(VaultCipherPayload {
            v: 1,
            salt: empty_salt,
            iv: iv_b64,
            data: data_b64,
        })
    })();
    zeroize::Zeroize::zeroize(&mut key);
    zeroize::Zeroize::zeroize(&mut key_bytes);
    result
}

/// 用原始 32-byte 密钥解密（对应 device-key 兜底路径）
pub fn decrypt_with_raw_key(key_b64: &str, payload: &VaultCipherPayload) -> Result<String, String> {
    let mut key_bytes = STANDARD.decode(key_b64).map_err(|_| "VAULT_DECRYPT_FAILED".to_string())?;
    if key_bytes.len() != KEY_BYTES {
        zeroize::Zeroize::zeroize(&mut key_bytes);
        return Err("VAULT_DECRYPT_FAILED".to_string());
    }
    let mut key = [0u8; KEY_BYTES];
    key.copy_from_slice(&key_bytes);
    let out = decrypt_aes_gcm(&key, &payload.iv, &payload.data);
    zeroize::Zeroize::zeroize(&mut key);
    zeroize::Zeroize::zeroize(&mut key_bytes);
    out
}

// ============================================================
// Tauri Command（对外暴露 4 条 + 便捷版）
// ============================================================

#[tauri::command]
pub fn cmd_encrypt_with_passphrase(plaintext: String, passphrase: String) -> Result<String, String> {
    let payload = encrypt_with_passphrase(&plaintext, &passphrase)?;
    serde_json::to_string(&payload).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn cmd_decrypt_with_passphrase(payload_json: String, passphrase: String) -> Result<String, String> {
    let payload: VaultCipherPayload = serde_json::from_str(&payload_json).map_err(|e| e.to_string())?;
    decrypt_with_passphrase(&payload, &passphrase)
}

#[tauri::command]
pub fn cmd_encrypt_with_key(key_b64: String, plaintext: String) -> Result<String, String> {
    encrypt_with_raw_key(&key_b64, &plaintext).map(|p| {
        serde_json::to_string(&p).unwrap_or_default()
    })
}

#[tauri::command]
pub fn cmd_decrypt_with_key(key_b64: String, payload_json: String) -> Result<String, String> {
    let payload: VaultCipherPayload = serde_json::from_str(&payload_json).map_err(|e| e.to_string())?;
    decrypt_with_raw_key(&key_b64, &payload)
}

// ============================================================
// 主存储信封解密（B2 · 方案 B 双密文）
// ------------------------------------------------------------
// 前端 storage-encryption.ts 的 StorageEnvelope：
//   { __hf_enc: 1, primary: VaultCipherPayload, device: VaultCipherPayload }
//   - primary：用户口令加密（PBKDF2 v1=150K / v2=600K 版本感知）
//   - device ：设备密钥加密（PBKDF2(device_secret, DEVICE_SALT, 150K) 派生）
//
// 设计纪律（回应历史暂缓理由「第二套信封编排漂移」）：
//   本模块**不另造加解密实现**，只做「解析信封 → 选密文 → 调现有原语」，
//   与前端共用 crypto.rs::decrypt_with_passphrase / decrypt_with_raw_key，
//   wire format 的版本/迭代/base64 口径单点真源，从根上杜绝双实现漂移。
//
// 密钥边界：本模块只接收调用方提供的 secret 字符串，函数内用完即 zeroize；
//   不落盘、不进日志、不缓存。设备 secret 的读取仍归 lib.rs::cmd_get_device_secret
//   （本机文件 + 权限收紧），此处不重复实现。
// ============================================================

/// 前端 device-secret.ts 的固定 salt：
/// `new TextEncoder().encode('heartflow-device-').slice(0, 16)` = `heartflow-device`。
/// 前端 PBKDF2 用它派生 AES-GCM raw key；Rust 必须逐字节一致，否则 device 密文解不开。
const DEVICE_SALT_BYTES: &[u8; 16] = b"heartflow-device";

/// 与前端 `StorageEnvelope` 完全同构的持久化信封结构。
#[derive(Serialize, Deserialize, Clone)]
pub struct StorageEnvelope {
    pub __hf_enc: u8,
    pub primary: VaultCipherPayload,
    pub device: VaultCipherPayload,
}

/// 严格解析信封：__hf_enc 必须为 1，双密文 data 非空。
/// 任何失败统一映射为 VAULT_DECRYPT_FAILED（与前端 VaultDecryptError 同错误面）。
pub fn parse_envelope(raw: &str) -> Result<StorageEnvelope, String> {
    let env: StorageEnvelope = serde_json::from_str(raw)
        .map_err(|_| "VAULT_DECRYPT_FAILED".to_string())?;
    if env.__hf_enc != 1 || env.primary.data.is_empty() || env.device.data.is_empty() {
        return Err("VAULT_DECRYPT_FAILED".to_string());
    }
    Ok(env)
}

/// 用用户口令解 primary 密文（主路径）——直接复用版本感知原语。
pub fn decrypt_envelope_with_passphrase(raw: &str, passphrase: &str) -> Result<String, String> {
    let env = parse_envelope(raw)?;
    decrypt_with_passphrase(&env.primary, passphrase)
}

/// 用设备 secret 解 device 密文（兜底路径，锁定态可用）。
/// 派生口径与前端 `getDeviceKey()` 完全同构：
///   PBKDF2-SHA256(secret_bytes, DEVICE_SALT, 150K) → 32-byte AES-GCM raw key。
/// device 载荷的 salt 字段由前端随机填充但不参与派生（key 已预派生），
/// decrypt_with_raw_key 只读 iv/data，与此一致。
pub fn decrypt_envelope_with_device_secret(raw: &str, device_secret: &str) -> Result<String, String> {
    let env = parse_envelope(raw)?;
    let mut key = derive_key_pbkdf2_with_iterations(
        device_secret,
        &STANDARD.encode(DEVICE_SALT_BYTES),
        PBKDF2_ITERATIONS_V1,
    ).map_err(|_| "VAULT_DECRYPT_FAILED".to_string())?;
    let key_b64 = STANDARD.encode(key);
    zeroize::Zeroize::zeroize(&mut key);
    decrypt_with_raw_key(&key_b64, &env.device)
}

// ============================================================
// 跨端兼容性单元测试（Rust 加密 → Rust 解密 往返 + payload 结构验证）
// ============================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encrypt_decrypt_roundtrip() {
        let pt = "你好世界 Hello Heartflow 心流工坊 2026!";
        let pw = "我的超级口令 passphrase 123";
        let payload = encrypt_with_passphrase(pt, pw).unwrap();
        assert_eq!(payload.v, VAULT_CIPHER_VERSION_CURRENT);
        assert!(!payload.salt.is_empty());
        assert!(!payload.iv.is_empty());
        assert!(!payload.data.is_empty());
        let decrypted = decrypt_with_passphrase(&payload, pw).unwrap();
        assert_eq!(decrypted, pt);
    }

    #[test]
    fn wrong_passphrase_fails() {
        let pt = "秘密数据";
        let payload = encrypt_with_passphrase(pt, "正确口令").unwrap();
        let err = decrypt_with_passphrase(&payload, "错误口令");
        assert!(err.is_err());
        assert_eq!(err.unwrap_err(), "VAULT_DECRYPT_FAILED");
    }

    #[test]
    fn tampered_ciphertext_fails() {
        let pt = "秘密";
        let payload = encrypt_with_passphrase(pt, "口令").unwrap();
        // 篡改密文 base64 中间一个字符
        let mut tampered = payload.data.clone();
        let mid = tampered.len() / 2;
        let tampered_ch = if tampered.as_bytes()[mid] == b'A' { 'B' } else { 'A' };
        tampered.replace_range(mid..=mid, &tampered_ch.to_string());
        let bad_payload = VaultCipherPayload { v: 1, salt: payload.salt, iv: payload.iv, data: tampered };
        let err = decrypt_with_passphrase(&bad_payload, "口令");
        assert!(err.is_err());
    }

    #[test]
    fn salt_base64_decodes_to_16_bytes() {
        let salt = gen_salt_b64();
        let raw = STANDARD.decode(&salt).unwrap();
        assert_eq!(raw.len(), SALT_BYTES);
    }

    #[test]
    fn iv_base64_decodes_to_12_bytes() {
        let iv = gen_iv_b64();
        let raw = STANDARD.decode(&iv).unwrap();
        assert_eq!(raw.len(), IV_BYTES);
    }

    #[test]
    fn derive_key_is_deterministic_for_same_input() {
        let k1 = derive_key_pbkdf2("password123", "c2FsdA==").unwrap();
        let k2 = derive_key_pbkdf2("password123", "c2FsdA==").unwrap();
        assert_eq!(k1, k2);
        // 不同口令 → 不同密钥
        let k3 = derive_key_pbkdf2("different", "c2FsdA==").unwrap();
        assert_ne!(k1, k3);
    }

    #[test]
    fn device_key_roundtrip() {
        // 模拟前端设备密钥：32 bytes raw → base64
        let raw_dev_key = [0xABu8; 32];  // 模拟 32-byte 固定密钥
        let key_b64 = STANDARD.encode(raw_dev_key);
        let pt = "仅设备可解";
        let payload = encrypt_with_raw_key(&key_b64, pt).unwrap();
        let dec = decrypt_with_raw_key(&key_b64, &payload).unwrap();
        assert_eq!(dec, pt);
        // 错误密钥失败
        let wrong_key = STANDARD.encode([0xCDu8; 32]);
        let err = decrypt_with_raw_key(&wrong_key, &payload);
        assert!(err.is_err());
    }

    #[test]
    fn known_plaintext_with_known_salt_iv_produces_deterministic_ciphertext() {
        // 固定 salt/iv/口令 → 密文应该完全确定（便于与前端对比 wire format）
        let salt_b64 = STANDARD.encode([1u8; 16]);
        let iv_b64 = STANDARD.encode([2u8; 12]);
        let key = derive_key_pbkdf2("hello", &salt_b64).unwrap();
        let ct1 = encrypt_aes_gcm(&key, &iv_b64, "world").unwrap();
        let ct2 = encrypt_aes_gcm(&key, &iv_b64, "world").unwrap();
        assert_eq!(ct1, ct2);
        // 解回去还是 world
        let pt = decrypt_aes_gcm(&key, &iv_b64, &ct1).unwrap();
        assert_eq!(pt, "world");
    }

    #[test]
    fn v1_and_v2_keys_differ_for_same_input() {
        // 同一口令/盐 → v1(150K) 与 v2(600K) 必须派生出不同密钥；
        // 否则版本号就失去区分意义，旧 v1 密文会被新代码用错迭代次数解。
        let k1 = derive_key_pbkdf2_for_version("same-pw", "c2FsdA==", 1).unwrap();
        let k2 = derive_key_pbkdf2_for_version("same-pw", "c2FsdA==", 2).unwrap();
        assert_ne!(k1, k2);
    }

    #[test]
    fn v1_payload_decrypts_with_version_aware_path() {
        // 向后兼容：旧 v1(150K) 密文必须能被版本感知解密路径解开。
        let payload = encrypt_with_passphrase_versioned("历史存量数据", "pw", 1).unwrap();
        assert_eq!(payload.v, 1);
        let back = decrypt_with_passphrase(&payload, "pw").unwrap();
        assert_eq!(back, "历史存量数据");
    }

    #[test]
    fn v2_payload_decrypts_and_differs_from_v1() {
        // 新 v2(600K) 密文可解，且与同输入的 v1 密文不同（迭代次数已升）。
        let p1 = encrypt_with_passphrase_versioned("x", "pw", 1).unwrap();
        let p2 = encrypt_with_passphrase_versioned("x", "pw", 2).unwrap();
        assert_eq!(p1.v, 1);
        assert_eq!(p2.v, 2);
        assert_ne!(p1.data, p2.data);
        assert_eq!(decrypt_with_passphrase(&p2, "pw").unwrap(), "x");
    }

    #[test]
    fn unsupported_version_fails_with_vault_error() {
        // 不支持的版本号必须统一回落 VAULT_DECRYPT_FAILED（与前端错误面同构），
        // 不可暴露内部错误细节或 panic。
        let payload = VaultCipherPayload {
            v: 99,
            salt: STANDARD.encode([0u8; 16]),
            iv: STANDARD.encode([0u8; 12]),
            data: "AAAA".to_string(),
        };
        let err = decrypt_with_passphrase(&payload, "pw");
        assert!(err.is_err());
        assert_eq!(err.unwrap_err(), "VAULT_DECRYPT_FAILED");
        // derive 层单独也应报错（供其它调用方直接判定）
        assert!(derive_key_pbkdf2_for_version("pw", "c2FsdA==", 99).is_err());
    }

    #[test]
    fn current_encrypt_emits_v2() {
        // 生产加密路径默认产出 v2(600K)。
        let payload = encrypt_with_passphrase("新加密", "pw").unwrap();
        assert_eq!(payload.v, VAULT_CIPHER_VERSION_CURRENT);
        assert_eq!(payload.v, 2);
        assert_eq!(decrypt_with_passphrase(&payload, "pw").unwrap(), "新加密");
    }

    #[test]
    fn payload_json_roundtrip_matches_frontend_format() {
        let payload = encrypt_with_passphrase("测试 JSON 序列化", "pw").unwrap();
        let json = serde_json::to_string(&payload).unwrap();
        // 应该有 v / salt / iv / data 四个 key，完全匹配前端 VaultCipherPayload
        let parsed: serde_json::Value = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed["v"].as_u64().unwrap(), VAULT_CIPHER_VERSION_CURRENT as u64);
        assert!(parsed["salt"].is_string());
        assert!(parsed["iv"].is_string());
        assert!(parsed["data"].is_string());
        // 反序列化回来能解
        let payload2: VaultCipherPayload = serde_json::from_value(parsed).unwrap();
        let pt = decrypt_with_passphrase(&payload2, "pw").unwrap();
        assert_eq!(pt, "测试 JSON 序列化");
    }

    // ---- B2 主存储信封双密文解密 ----

    /// 按前端 encryptEnvelope 的口径造信封：primary 用口令、device 用派生 raw key。
    fn make_envelope(plaintext: &str, pw: &str, secret: &str) -> StorageEnvelope {
        let primary = encrypt_with_passphrase(plaintext, pw).unwrap();
        let mut dev_key = derive_key_pbkdf2_with_iterations(
            secret, &STANDARD.encode(DEVICE_SALT_BYTES), PBKDF2_ITERATIONS_V1,
        ).unwrap();
        let dev_key_b64 = STANDARD.encode(dev_key);
        zeroize::Zeroize::zeroize(&mut dev_key);
        let device = encrypt_with_raw_key(&dev_key_b64, plaintext).unwrap();
        StorageEnvelope { __hf_enc: 1, primary, device }
    }

    #[test]
    fn envelope_both_paths_decrypt_same_plaintext() {
        let pt = "{\"version\":10,\"notes\":[{\"text\":\"心流工坊私密笔记 🔐\"}]}";
        let env = make_envelope(pt, "主口令", "a1b2c3d4设备secret");
        let raw = serde_json::to_string(&env).unwrap();
        assert_eq!(decrypt_envelope_with_passphrase(&raw, "主口令").unwrap(), pt);
        assert_eq!(decrypt_envelope_with_device_secret(&raw, "a1b2c3d4设备secret").unwrap(), pt);
    }

    #[test]
    fn envelope_encrypted_never_contains_plaintext() {
        let pt = "绝密明文-不该出现在信封";
        let env = make_envelope(pt, "pw", "secret");
        let raw = serde_json::to_string(&env).unwrap();
        assert!(!raw.contains(pt), "信封不得含明文");
    }

    #[test]
    fn envelope_wrong_credentials_unify_error() {
        let env = make_envelope("secret", "正确口令", "正确secret");
        let raw = serde_json::to_string(&env).unwrap();
        assert_eq!(
            decrypt_envelope_with_passphrase(&raw, "错误口令").unwrap_err(),
            "VAULT_DECRYPT_FAILED"
        );
        assert_eq!(
            decrypt_envelope_with_device_secret(&raw, "错误secret").unwrap_err(),
            "VAULT_DECRYPT_FAILED"
        );
    }

    #[test]
    fn envelope_malformed_rejects_without_panic() {
        let cases = [
            "{}",                       // 缺字段
            "not json",                 // 非法 JSON
            r#"{"__hf_enc":2,"primary":{},"device":{}}"#, // 未知版本标记
            "",                          // 空串
        ];
        for raw in cases {
            assert_eq!(
                decrypt_envelope_with_passphrase(raw, "pw").unwrap_err(),
                "VAULT_DECRYPT_FAILED",
                "畸形输入必须统一错误面: {}", raw
            );
        }
    }
}
