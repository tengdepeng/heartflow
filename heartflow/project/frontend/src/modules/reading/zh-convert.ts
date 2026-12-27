// ============================================================
// 阅读器 · 简繁显示转换（P1-①，借鉴静读天下 4e）
// ------------------------------------------------------------
// 原则：**只作用于正文显示层，不动存储原文**。
// 三态：auto（原文逐字不变，默认/关）| simplified（强制简体）| traditional（强制繁体）。
// 用 opencc-js 词组级转换（"发现→發現"这类一字多繁靠上下文判定），纯本地字典、零网络。
// 字数守门：简繁理想一对一；若转换改变 UTF-16 长度则回退原文，保证
// 搜索命中区间 / 批注角标 / 段落定位的 index 与原文字串严格对齐。
// ============================================================

import { Converter } from 'opencc-js'

export type ZhVariant = 'auto' | 'simplified' | 'traditional'

type ConvertFn = (text: string) => string

let s2t: ConvertFn | null = null
let t2s: ConvertFn | null = null

function toTraditional(): ConvertFn {
  if (!s2t) s2t = Converter({ from: 'cn', to: 'tw' })
  return s2t
}

function toSimplified(): ConvertFn {
  if (!t2s) t2s = Converter({ from: 'tw', to: 'cn' })
  return t2s
}

/** 归一化外部传入的值，非法值回落 auto */
export function normalizeZhVariant(v: unknown): ZhVariant {
  return v === 'simplified' || v === 'traditional' ? v : 'auto'
}

/**
 * 把一段原文转为目标字形用于显示。
 * - auto：原样返回（逐字一致，可逆性的根基）
 * - traditional / simplified：词组转换；长度变化时回退原文以守住 index 对齐
 */
export function convertForDisplay(text: string, variant: ZhVariant): string {
  if (variant === 'auto' || !text) return text
  const converted = variant === 'traditional' ? toTraditional()(text) : toSimplified()(text)
  // 简繁一对一；异常长度（生僻字/异体扩展）回退，宁可不转也不错位
  return converted.length === text.length ? converted : text
}
