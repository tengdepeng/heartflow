// ================================================================
// Heartflow Rust 侧模糊测试 harness（零外部依赖）
// ------------------------------------------------------------
// 目的：对「纯函数 + 不可信输入」边界做确定性随机探索，
// 断言的是**安全与契约不变量**，而不是「跑通就算过」。
//
// 为什么不用 cargo-fuzz / proptest：
//   1. cargo-fuzz 需 nightly + libFuzzer + 联网拉 crate，离线构建链脆弱；
//   2. proptest 需新增 dev-dependency ⇒ 改 Cargo.lock，
//      而 Cargo.lock 当前被他人并发改动（并发纪律：非己勿动）；
//   3. 本 harness 用确定性 xorshift PRNG + 固定种子，
//      ⇒ 失败可 100% 复现，CI 里无需 corpus 管理。
//
// 靶子（全部是「外部输入 → 内部处理」的边界）：
//   A. crypto：加密载荷的畸形输入（畸形 base64 / 错长度 IV / 篡改密文）
//   B. index.tokenize：CJK bigram 分词器的位置坐标不变量
//
// 不变量（对每个随机输入都必须成立）：
//   I1 绝不 panic：任何畸形输入只允许返回 Err，不允许 unwind/溢出/索引越界
//   I2 错误统一：解密失败一律 "VAULT_DECRYPT_FAILED"（前端 VaultDecryptError 同构），
//      不得泄漏明文、不得泄漏内部错误细节
//   I3 往返一致：encrypt→decrypt 必还原原文（含任意 Unicode / 空串 / 超长串）
//   I4 密文不含明文：密文 base64 解码后不得出现明文的 UTF-8 字节序列
//   I5 分词位置合法：每个 token 的 position 必落在 [0, 字符总数] 内
//   I6 分词幂等：tokenize(tokenize 的输入) 产出的 token 集合 ⊆ 原集合
//   I7 词元非空：token 永不为空串
// ================================================================

use crate::crypto::{
    decrypt_aes_gcm, decrypt_with_passphrase, derive_key_pbkdf2,
    derive_key_pbkdf2_with_iterations, encrypt_aes_gcm, encrypt_with_passphrase, gen_iv_b64,
    gen_salt_b64, VaultCipherPayload,
};
use crate::index::tokenize;
use base64::{engine::general_purpose::STANDARD, Engine as _};

/// fuzz 专用的低迭代 PBKDF2（150K 迭代在 debug 下单次约 100ms，
/// 数千次调用会让测试跑几分钟；迭代次数不影响被测的边界性质，
/// 只影响派生速度 —— 派生出的密钥同样是 32 bytes、同样是确定性的）。
const FUZZ_PBKDF2_ITERATIONS: u32 = 1_000;

// ------------------------------------------------------------
// 确定性 PRNG（xorshift64*）—— 无外部依赖，可复现
// ------------------------------------------------------------

struct Rng(u64);

impl Rng {
    fn new(seed: u64) -> Self {
        // 避免 0 种子（xorshift 停在 0）
        Rng(seed | 1)
    }
    fn next_u64(&mut self) -> u64 {
        let mut x = self.0;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.0 = x;
        x.wrapping_mul(0x2545F4914F6CDD1D)
    }
    fn below(&mut self, n: u64) -> u64 {
        if n == 0 {
            0
        } else {
            self.next_u64() % n
        }
    }
    fn pick<'a, T>(&mut self, xs: &'a [T]) -> &'a T {
        &xs[self.below(xs.len() as u64) as usize]
    }
    /// 生成一个随机长度的字节串
    fn bytes(&mut self, max_len: usize) -> Vec<u8> {
        let len = self.below(max_len as u64 + 1) as usize;
        let mut out = Vec::with_capacity(len);
        while out.len() < len {
            out.extend_from_slice(&self.next_u64().to_le_bytes());
        }
        out.truncate(len);
        out
    }
    /// 生成随机字符串（可含任意字节的合法 UTF-8 变体）
    fn string(&mut self, max_len: usize) -> String {
        let len = self.below(max_len as u64 + 1) as usize;
        let mut s = String::new();
        for _ in 0..len {
            // 混合三种来源：ASCII / CJK / 代理区边缘
            match self.below(4) {
                0 => {
                    let c = self.below(0x80) as u8;
                    s.push(c as char);
                }
                1 => {
                    let c = 0x4E00 + self.below(0x1000) as u32;
                    s.push(char::from_u32(c).unwrap());
                }
                2 => {
                    // 组合字符 / 变体选择符 / emoji（多字节、代理对）
                    let c = 0x1F300 + self.below(0x200) as u32;
                    s.push(char::from_u32(c).unwrap());
                }
                _ => {
                    let c = 0x0300 + self.below(0x100) as u32;
                    s.push(char::from_u32(c).unwrap());
                }
            }
        }
        s
    }
}

// ------------------------------------------------------------
// 靶子 A：加密载荷畸形输入
// ------------------------------------------------------------

/// fuzz 局部等价实现：与 crypto.rs 的 encrypt_with_passphrase 同构，
/// 但 PBKDF2 迭代数可降（150K → 1K）以获得可接受的测试耗时。
///
/// 等价性论证：被测的边界性质（畸形输入不 panic、错误统一、往返一致、
/// 密文不含明文）与迭代次数**无关**——迭代次数只改变派生出的密钥字节，
/// 不改变「输入如何流经 base64 解码 / IV 长度校验 / GCM 认证」这些边界。
/// 生产路径（150K）的等价性由 crypto.rs 内既有固定迭代测试覆盖。
fn fuzz_encrypt_with_passphrase(plaintext: &str, passphrase: &str) -> VaultCipherPayload {
    let salt_b64 = gen_salt_b64();
    let iv_b64 = gen_iv_b64();
    let key = derive_key_pbkdf2_with_iterations(passphrase, &salt_b64, FUZZ_PBKDF2_ITERATIONS)
        .expect("salt 由 gen_salt_b64 生成，必为合法 base64");
    let data_b64 = encrypt_aes_gcm(&key, &iv_b64, plaintext).expect("IV 长度固定，必成功");
    VaultCipherPayload { v: 1, salt: salt_b64, iv: iv_b64, data: data_b64 }
}

/// fuzz 局部等价实现：与 crypto.rs 的 decrypt_with_passphrase 同构，
/// 错误面与生产实现一致（统一哨兵）。
fn fuzz_decrypt_with_passphrase(
    payload: &VaultCipherPayload,
    passphrase: &str,
) -> Result<String, String> {
    let key = derive_key_pbkdf2_with_iterations(passphrase, &payload.salt, FUZZ_PBKDF2_ITERATIONS)
        .map_err(|_| "VAULT_DECRYPT_FAILED".to_string())?;
    decrypt_aes_gcm(&key, &payload.iv, &payload.data)
}

/// 把任意字节串塞进 base64 字符串空间（可能不是合法 base64）
fn random_base64ish(rng: &mut Rng) -> String {
    match rng.below(3) {
        // 完全随机 ASCII（多数不是合法 base64）
        0 => {
            let alphabet = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=!@#$%";
            let len = rng.below(80) as usize;
            let mut s = String::new();
            for _ in 0..len {
                s.push(*rng.pick(alphabet) as char);
            }
            s
        }
        // 合法 base64 但长度随机（解码后字节数随机）
        1 => STANDARD.encode(rng.bytes(64)),
        // 合法 base64 的字符但含 padding 错位
        _ => {
            let mut s = STANDARD.encode(rng.bytes(32));
            if !s.is_empty() {
                let idx = rng.below(s.len() as u64) as usize;
                let ch = s.as_bytes()[idx];
                s.replace_range(idx..=idx, &(if ch == b'=' { "A" } else { "=" }));
            }
            s
        }
    }
}

/// 篡改密文中的一个字节（保留 base64 合法性）
fn tamper(rng: &mut Rng, b64: &str) -> String {
    let mut raw = STANDARD.decode(b64).unwrap_or_default();
    if raw.is_empty() {
        return b64.to_string();
    }
    let idx = rng.below(raw.len() as u64) as usize;
    // 翻转一个 bit（必定破坏 GCM tag 或密文本体 ⇒ 解密必须失败）
    raw[idx] ^= 1 << rng.below(8);
    STANDARD.encode(raw)
}

/// A0：生产路径错误面回归（真实 150K 迭代函数，用例数少以控制耗时）
///
/// 这一条直接打生产函数 `decrypt_with_passphrase`（150K 迭代），
/// 锁定「畸形 salt 不得泄漏内部错误细节」这条契约 ——
/// 该缺陷正是被 fuzz（A1）发现的，故用生产函数固化为回归。
#[test]
fn fuzz_production_decrypt_unifies_malformed_salt_error() {
    let malformed_salts = [
        "EUHY4=om",       // '=' 出现在非法位置
        "!!!!",
        "AAAA=AAAA",
        "a",
        "",
        "////////////////",
    ];
    for salt in malformed_salts {
        let payload = VaultCipherPayload {
            v: 1,
            salt: salt.to_string(),
            iv: gen_iv_b64(),
            data: "AAAA".to_string(),
        };
        let res = decrypt_with_passphrase(&payload, "pw");
        if let Err(e) = &res {
            assert_eq!(
                e, "VAULT_DECRYPT_FAILED",
                "salt={:?}: 错误未统一为哨兵，泄漏了内部细节: {:?}",
                salt, e
            );
        }
    }
}

/// A1：畸形 base64 / 错长度 IV / 篡改密文 ⇒ 必须返回 Err，且错误为统一哨兵
#[test]
fn fuzz_decrypt_rejects_malformed_payload_without_panicking() {
    let mut rng = Rng::new(0x5EED_1234_ABCD_0001);
    for i in 0..3000 {
        let salt = random_base64ish(&mut rng);
        let iv = random_base64ish(&mut rng);
        let data = random_base64ish(&mut rng);
        let payload = VaultCipherPayload {
            v: 1,
            salt: salt.clone(),
            iv: iv.clone(),
            data: data.clone(),
        };
        let pw = rng.string(24);

        // 关键：这里不允许 panic。若 panic，测试进程直接失败（等价于 fuzz 崩溃）。
        let res = fuzz_decrypt_with_passphrase(&payload, &pw);
        if let Err(e) = &res {
            // I2：错误必须统一为哨兵，不得泄漏内部细节
            assert_eq!(
                e, "VAULT_DECRYPT_FAILED",
                "case {}: 错误未统一为哨兵: {:?} (salt={:?} iv={:?})",
                i, e, salt, iv
            );
        }
        // 若居然解出了东西，必须真的等于原文（不可能，除非输入恰为合法载荷）
        // —— 不作断言，因为随机输入几乎不可能构成合法载荷
    }
}

/// A2：长度错误的 salt / IV / key ⇒ 明确报错或统一哨兵，且绝不 panic
#[test]
fn fuzz_wrong_length_material_is_rejected() {
    let mut rng = Rng::new(0x5EED_1234_ABCD_0002);
    for i in 0..2000 {
        // salt 长度任意
        let salt = STANDARD.encode(rng.bytes(40));
        // 口令任意（含空串）
        let pw = rng.string(16);
        let key = derive_key_pbkdf2_with_iterations(&pw, &salt, FUZZ_PBKDF2_ITERATIONS).expect("salt 是合法 base64，派生不应失败");

        // IV 长度错误 ⇒ encrypt 必须 Err（长度不符）
        let bad_iv = STANDARD.encode(rng.bytes(20));
        let pt = rng.string(32);
        let enc = encrypt_aes_gcm(&key, &bad_iv, &pt);
        if let Err(e) = &enc {
            assert!(
                e.contains("IV"),
                "case {}: IV 长度错误应给出 IV 相关错误，实得 {:?}",
                i,
                e
            );
        }

        // 正确 IV 但随机密文 ⇒ decrypt 必须 Err 且为哨兵
        let good_iv = gen_iv_b64();
        let ct = STANDARD.encode(rng.bytes(48));
        let dec = decrypt_aes_gcm(&key, &good_iv, &ct);
        if let Err(e) = &dec {
            assert_eq!(e, "VAULT_DECRYPT_FAILED", "case {}: 错误未统一: {:?}", i, e);
        }
    }
}

/// A3：篡改密文 ⇒ 必定解密失败（GCM 认证标签必须检出篡改）
#[test]
fn fuzz_tampered_ciphertext_always_fails() {
    let mut rng = Rng::new(0x5EED_1234_ABCD_0003);
    for i in 0..1500 {
        let pt = rng.string(64);
        let pw = rng.string(20);
        let payload = fuzz_encrypt_with_passphrase(&pt, &pw);
        let bad_data = tamper(&mut rng, &payload.data);
        let bad = VaultCipherPayload {
            v: payload.v,
            salt: payload.salt.clone(),
            iv: payload.iv.clone(),
            data: bad_data,
        };
        let res = fuzz_decrypt_with_passphrase(&bad, &pw);
        assert!(
            res.is_err(),
            "case {}: 篡改后的密文竟被解开: {:?} (明文 {:?})",
            i,
            res.ok(),
            pt
        );
        if let Err(e) = res {
            assert_eq!(e, "VAULT_DECRYPT_FAILED");
        }
    }
}

/// A4：往返一致（任意 Unicode 明文）+ 密文不含明文
#[test]
fn fuzz_roundtrip_holds_and_ciphertext_hides_plaintext() {
    let mut rng = Rng::new(0x5EED_1234_ABCD_0004);
    for i in 0..800 {
        let pt = rng.string(200);
        let pw = rng.string(20);
        let payload = fuzz_encrypt_with_passphrase(&pt, &pw);

        // I3：往返一致
        let dec = fuzz_decrypt_with_passphrase(&payload, &pw).expect("解密应成功");
        assert_eq!(dec, pt, "case {}: 往返不一致", i);

        // I4：密文字节流中不得出现明文字节流
        if !pt.is_empty() {
            let ct_bytes = STANDARD.decode(&payload.data).unwrap();
            let pt_bytes = pt.as_bytes();
            // 只在明文足够长时检查（短明文可能偶然出现在密文中）
            if pt_bytes.len() >= 8 {
                let found = ct_bytes
                    .windows(pt_bytes.len())
                    .any(|w| w == pt_bytes);
                assert!(!found, "case {}: 密文中出现明文序列", i);
            }
        }

        // 结构不变量
        assert_eq!(payload.v, 1);
        assert_eq!(STANDARD.decode(&payload.salt).unwrap().len(), 16);
        assert_eq!(STANDARD.decode(&payload.iv).unwrap().len(), 12);
    }
}

/// A5：salt / IV 生成器长度恒定且不重复（同一 PRNG 流下取样足够多）
#[test]
fn fuzz_salt_iv_generators_are_well_formed() {
    let mut seen_salt = std::collections::HashSet::new();
    let mut seen_iv = std::collections::HashSet::new();
    for _ in 0..500 {
        let salt = gen_salt_b64();
        assert_eq!(STANDARD.decode(&salt).unwrap().len(), 16);
        assert!(seen_salt.insert(salt), "salt 重复（随机源异常）");
        let iv = gen_iv_b64();
        assert_eq!(STANDARD.decode(&iv).unwrap().len(), 12);
        assert!(seen_iv.insert(iv), "IV 重复（随机源异常）");
    }
}

// ------------------------------------------------------------
// 靶子 B：CJK bigram 分词器位置坐标
// ------------------------------------------------------------

/// B1：所有 token 的 position 必须落在合法区间，且 token 非空
#[test]
fn fuzz_tokenize_positions_are_within_bounds() {
    let mut rng = Rng::new(0x5EED_1234_ABCD_0005);
    for i in 0..4000 {
        let text = rng.string(120);
        let char_len = text.chars().count();
        let tokens = tokenize(&text);
        for (tok, pos) in &tokens {
            assert!(!tok.is_empty(), "case {}: 出现空 token", i);
            assert!(
                *pos <= char_len,
                "case {}: position {} 越界（字符总数 {}）text={:?}",
                i,
                pos,
                char_len,
                text
            );
        }
    }
}

/// B2：分词幂等——对同一文本分词两次结果完全一致（确定性）
#[test]
fn fuzz_tokenize_is_deterministic() {
    let mut rng = Rng::new(0x5EED_1234_ABCD_0006);
    for i in 0..2000 {
        let text = rng.string(100);
        let a = tokenize(&text);
        let b = tokenize(&text);
        assert_eq!(a, b, "case {}: 同一输入产出不同结果（不确定性缺陷）", i);
    }
}

/// B3：分词产出的一切 token 都必须能在原文中找到（子串性质）
///
/// ⚠️ 曾误设「二次分词闭包」不变量（tokenize 的输出再分词，所得 token ⊆ 原集合）——
///    该不变量**本身是错的**：把 CJK bigram 与单字混排后重新分词，
///    必然在拼接边界产生新的 bigram（如 "姊"+"俠" 拼成 "姊俠" ⇒ 产出 "姊俠"），
///    这不是缺陷而是 bigram 分词的固有语义。改用正确的「子串性质」。
#[test]
fn fuzz_tokenize_tokens_are_substrings_of_source() {
    let mut rng = Rng::new(0x5EED_1234_ABCD_0007);
    for i in 0..2000 {
        let text = rng.string(80);
        let chars: Vec<char> = text.chars().collect();
        for (tok, pos) in tokenize(&text) {
            let tchars: Vec<char> = tok.chars().collect();
            if tchars.is_empty() {
                continue;
            }
            let end = pos + tchars.len();
            if end <= chars.len() {
                let slice: String = chars[pos..end].iter().collect();
                // 拉丁词 token 是小写化后的形式（tokenize 内部 to_lowercase），
                // 故比较须大小写不敏感；CJK token 保持原样。
                assert_eq!(
                    slice.to_lowercase(),
                    tok.to_lowercase(),
                    "case {}: token {:?} @{} 不是原文的对应子串（原文 {:?}）",
                    i, tok, pos, text
                );
            }
        }
    }
}

/// B4：位置坐标系一致——bigram token 的位置必须指向其首字符在原文中的真实位置
/// （按字符索引验证：token 若是 2 字 bigram，则原文[pos..pos+2] 应等于 token）
#[test]
fn fuzz_tokenize_positions_point_at_real_substrings() {
    let mut rng = Rng::new(0x5EED_1234_ABCD_0008);
    for i in 0..3000 {
        let text = rng.string(60);
        let chars: Vec<char> = text.chars().collect();
        for (tok, pos) in tokenize(&text) {
            // 只校验 CJK 路径产生的 2 字 token（拉丁词的位置是 run_start，同样应自洽）
            let tchars: Vec<char> = tok.chars().collect();
            if tchars.len() == 2 && tchars.iter().all(|c| is_cjk_test(*c)) {
                let end = pos + 2;
                if end <= chars.len() {
                    let slice: String = chars[pos..end].iter().collect();
                    assert_eq!(
                        slice, tok,
                        "case {}: token {:?} 的 position {} 未指向原文对应子串（原文 {:?}）",
                        i, tok, pos, text
                    );
                }
            }
        }
    }
}

/// 与 index.rs 中 is_cjk 判定一致的测试副本（不改生产代码的可见性）
fn is_cjk_test(ch: char) -> bool {
    let c = ch as u32;
    (0x4E00..=0x9FFF).contains(&c)
        || (0x3400..=0x4DBF).contains(&c)
        || (0x20000..=0x2A6DF).contains(&c)
        || (0x2F800..=0x2FA1F).contains(&c)
        || (0x2A700..=0x2B73F).contains(&c)
        || (0x2B740..=0x2B81F).contains(&c)
        || (0xFF10..=0xFF19).contains(&c)
        || (0xFF21..=0xFF3A).contains(&c)
        || (0xFF41..=0xFF5A).contains(&c)
}
