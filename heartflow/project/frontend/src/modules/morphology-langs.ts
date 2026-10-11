// ============================================================
// 古典语引 · 多语言判别（波次②脚手架）
// 来源：古典语引规划文档 P0-1「词法形态生成引擎」；波次② 多语言扩展的入口层。
// 纯函数、零副作用、零网络；宪法红线：全本地静态数据，绝不联网、不硬编码密钥。
// 范围（本文件，脚手架）：定义支持语言枚举 + 基于文字系统的语言判别（希腊字母 / 天城体）。
//   各语言形态引擎（morphology-greek / morphology-sanskrit）的权威词形数据留待后续子切片填充。
// DEFER（波次② 后续子切片）：古希腊 εἰμί 等高频不规则动词 / 梵语 √as 等高频不规则根 / 连声(sandhi)子系统 /
//   易混淆形态标记 UI / 规则录入 UI / 与三维 FSRS·磨耳朵联动。
// ============================================================

/** 古典语引支持的语言标签 */
export type ClassicalLanguage = 'latin' | 'greek' | 'sanskrit'

/** 已纳入引擎的语言（latin 为波次① 已落地；greek/sanskrit 为波次② 脚手架） */
export const CLASSICAL_LANGUAGES: ClassicalLanguage[] = ['latin', 'greek', 'sanskrit']

/** 各语言中文名（供 UI 展示） */
export const CLASSICAL_LANGUAGE_LABELS: Record<ClassicalLanguage, string> = {
  latin: '拉丁语',
  greek: '古希腊语',
  sanskrit: '梵语',
}

/** 字符是否落在希腊字母 Unicode 区块（Greek and Coptic + Greek Extended） */
function isGreekScriptChar(ch: string): boolean {
  const cc = ch.codePointAt(0) ?? 0
  return (cc >= 0x0370 && cc <= 0x03ff) || (cc >= 0x1f00 && cc <= 0x1fff)
}

/** 字符是否落在天城体（Devanagari）Unicode 区块 */
function isDevanagariChar(ch: string): boolean {
  const cc = ch.codePointAt(0) ?? 0
  return cc >= 0x0900 && cc <= 0x097f
}

/**
 * 语言判别：基于文字系统（不依赖任何词库）。
 * - 含希腊字母 → 'greek'
 * - 含天城体 → 'sanskrit'
 * - 其余（拉丁字母 / 罗马化转写 / 空串）→ null（拉丁语由调用方显式按语言查，不在此自动判别）
 * 说明：罗马化转写（如 "eimi"）无法仅凭字符判别，需调用方携带语言上下文，本函数仅作「原生文字」粗判别。
 */
export function detectClassicalLanguage(form: string): ClassicalLanguage | null {
  if (!form) return null
  let hasDevanagari = false
  for (const ch of form) {
    if (isGreekScriptChar(ch)) return 'greek'
    if (isDevanagariChar(ch)) hasDevanagari = true
  }
  return hasDevanagari ? 'sanskrit' : null
}
