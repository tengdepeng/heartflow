// ================================================================
// 跨端 wire format 验证器 · Rust 侧向量产出
// ------------------------------------------------------------
// 用法：cargo run --offline --bin wire_vectors
//
// 产出到 stdout（JSON 数组），供 Node 侧 verify_wire_vectors.mjs 消费：
//   - 固定 salt / IV / 口令 / 明文 ⇒ Rust 侧派生的密钥与密文是确定的
//   - Node 侧必须用 Web Crypto 派生出**同一密钥**、解出**同一明文**
//   - 反向：Node 侧加密（同一 salt/IV）⇒ Rust 侧必须能解出同一明文
//
// 这验证的是「两侧自洽且互兼容」，各自的往返测试证不了后者。
// ================================================================

use heartflow_core::crypto::{
    decrypt_with_passphrase, encrypt_with_passphrase_versioned, wire_vector_with_version,
};
use serde::Serialize;
use std::io::Write;

#[derive(Serialize)]
struct Vector {
    name: String,
    v: u8,
    iterations: u32,
    salt_b64: String,
    iv_b64: String,
    key_hex: String,
    ciphertext_b64: String,
    plaintext: String,
    passphrase: String,
}

#[derive(Serialize)]
struct NodeVector {
    name: String,
    salt_b64: String,
    iv_b64: String,
    passphrase: String,
    plaintext: String,
    /// Node 侧用 Web Crypto 算出的密文（Rust 侧须能解开）
    node_ciphertext_b64: String,
    /// Node 侧用 Web Crypto 算出的密钥 hex（Rust 侧须相同）
    node_key_hex: String,
}

fn b64(bytes: &[u8]) -> String {
    // 标准 base64（带 padding）—— 与前端 btoa 输出一致
    const T: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::new();
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = *chunk.get(1).unwrap_or(&0) as u32;
        let b2 = *chunk.get(2).unwrap_or(&0) as u32;
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(T[(n >> 18) as usize & 63] as char);
        out.push(T[(n >> 12) as usize & 63] as char);
        if chunk.len() > 1 {
            out.push(T[(n >> 6) as usize & 63] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(T[n as usize & 63] as char);
        } else {
            out.push('=');
        }
    }
    out
}

fn main() {
    // 固定 salt / IV（16 / 12 字节，全 1 / 全 2，便于人眼核对）
    let salt_b64 = b64(&[1u8; 16]);
    let iv_b64 = b64(&[2u8; 12]);

    let long_plaintext = "长".repeat(1000);
    let cases: Vec<(&str, &str, &str)> = vec![
        ("ascii", "hello", "hello world"),
        ("chinese", "我的超级口令 passphrase 123", "你好世界 Hello Heartflow 心流工坊 2026!"),
        ("empty", "pw", ""),
        ("long", "pw", long_plaintext.as_str()),
        ("emoji", "口令🔐", "混排 emoji 🎉 与中文 👨‍👩‍👧‍👦 家庭符号"),
        ("special", "p@ss w0rd!", "换行\n制表\t引号\"反斜杠\\结束"),
        ("bom", "pw", "\u{feff}BOM 前缀"),
        ("nul-ish", "pw", "控制字符 \u{0001}\u{001f} 测试"),
    ];

    let versions: Vec<u8> = vec![1, 2];
    let mut vectors: Vec<Vector> = Vec::new();
    for v in &versions {
        for (name, pw, pt) in &cases {
            let vtag = format!("{}-v{}", name, v);
            let wv = wire_vector_with_version(pw, &salt_b64, &iv_b64, pt, *v).expect("固定 salt/IV 必合法");
            vectors.push(Vector {
                name: vtag,
                v: wv.v,
                iterations: wv.iterations,
                salt_b64: wv.salt_b64,
                iv_b64: wv.iv_b64,
                key_hex: wv.key_hex,
                ciphertext_b64: wv.ciphertext_b64,
                plaintext: wv.plaintext,
                passphrase: (*pw).to_string(),
            });
        }
    }

    // 额外产出：Rust 侧「随机盐/IV」的完整载荷（验证前端能解开真实落盘数据）
    // 同时覆盖 v1(150K) 与 v2(600K) 两个版本的旧/新数据。
    let mut payload_samples: Vec<serde_json::Value> = Vec::new();
    for v in &versions {
        for (name, pw, pt) in &cases {
            let p = encrypt_with_passphrase_versioned(pt, pw, *v).expect("加密应成功");
            // 自洽校验：Rust 自己能解回
            let back = decrypt_with_passphrase(&p, pw).expect("解密应成功");
            assert_eq!(&back, pt, "Rust 侧往返失败 (v={})", v);
            payload_samples.push(serde_json::json!({
                "name": format!("{}-v{}", name, v),
                "version": v,
                "passphrase": pw,
                "plaintext": pt,
                "payload": {
                    "v": p.v,
                    "salt": p.salt,
                    "iv": p.iv,
                    "data": p.data,
                },
            }));
        }
    }

    let out = serde_json::json!({
        "vectors": vectors,
        "payloadSamples": payload_samples,
    });
    let mut stdout = std::io::stdout();
    stdout.write_all(serde_json::to_string_pretty(&out).unwrap().as_bytes()).unwrap();
    stdout.write_all(b"\n").unwrap();
}
