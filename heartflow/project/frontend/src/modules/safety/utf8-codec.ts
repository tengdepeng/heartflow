// ================================================================
// 保险库 UTF-8 解码 · BOM 保留语义
// ------------------------------------------------------------
// ⚠️ 为什么需要这个模块（跨端 fuzz 验证发现，2026-10-25）：
//
//   `new TextDecoder()` 的默认行为（ignoreBOM: false）是**剥离**开头的
//   U+FEFF BOM。而 `new TextEncoder().encode()` 会**原样保留** BOM 字节
//   （EF BB BF）。两者不对称 ⇒ 加密→解密往返对「以 BOM 开头的文本」
//   会**静默丢掉首字符**。
//
//   具体表现（已实证）：
//     原文 "\uFEFFBOM 前缀"（7 字符）
//     TextEncoder 编码 → ef bb bf 42 4f 4d 20 ...
//     默认 TextDecoder 解码 → "BOM 前缀"（6 字符）← 丢了 BOM
//
//   这不只是单端问题：Rust 侧用 String::from_utf8 解码，**保留** BOM。
//   两端行为不一致 ⇒ 跨端解密同一份密文会得到不同文本（数据不一致）。
//
//   故保险库加密链路（口令路径 / 设备密钥路径 / 奖励台账路径）统一走
//   本模块的解码器，语义与 Rust 侧对齐：**BOM 是普通字符，保留**。
//
//   注：ignoreBOM: true 的语义是「不要忽略 BOM」⇒ 输出中保留 BOM。
// ================================================================

/** 解码器实例（BOM 保留，与 Rust String::from_utf8 对齐） */
const BOM_PRESERVING_DECODER = new TextDecoder('utf-8', { ignoreBOM: true })

/**
 * UTF-8 解码，**保留**开头的 U+FEFF BOM。
 *
 * 与 `new TextDecoder().decode()` 的差异仅在「明文以 BOM 开头」时体现：
 * 前者保留 BOM，后者剥离。
 */
export function decodeUtf8PreservingBom(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  return BOM_PRESERVING_DECODER.decode(view)
}

/** UTF-8 编码（BOM 保留，与解码端对称） */
export function encodeUtf8PreservingBom(text: string): Uint8Array {
  return new TextEncoder().encode(text)
}
