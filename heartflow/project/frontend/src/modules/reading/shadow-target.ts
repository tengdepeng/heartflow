// ============================================================
// 跟读目标句挑选（纯函数）
// 目的：给「跟读评分」挑一句像人话的短句当目标，避开版权页/声明页/
// 目录点线这类不该拿来朗读的段落（旧实现会把「本书纯属虚构…请随意转发」
// 这种版权声明当成目标句）。
// ============================================================
import { chunkText } from './tts'

/** 一次最多给几句候选（含「换一句」轮换） */
export const SHADOW_TARGET_LIMIT = 8

/** 版权页 / 声明页 / 目录等非正文特征（命中即跳过） */
const BOILERPLATE =
  /纯属虚构|雷同|版权所有|版权|ISBN|图书在版编目|CIP|出版发行|出版社|责任编辑|印刷|装帧|定价|请随意转发|随意转发|转载|免责声明|copyright|all rights reserved/i

const PUNCT = /[，,、；;。！？!?]/

/** 句块是否可作跟读目标：长度适中、不是版权声明、不是纯符号/目录点线 */
export function isShadowTargetUsable(chunk: string): boolean {
  const s = chunk.trim()
  if (s.length < 4 || s.length > 60) return false
  if (BOILERPLATE.test(s)) return false
  if (!/[\u4e00-\u9fff]|[A-Za-z]{2,}/.test(s)) return false
  return true
}

/**
 * 按优先级给出候选目标句：先「带标点、10~48 字」的自然句，再其余可用句块；
 * 去重后最多 limit 句。全文本仅返回 []（由调用方决定不挂跟读面板）。
 */
export function pickShadowTargets(text: string, limit = SHADOW_TARGET_LIMIT): string[] {
  if (!text) return []
  const chunks = chunkText(text)
    .map((c) => c.trim())
    .filter(Boolean)
  const usable = chunks.filter(isShadowTargetUsable)
  const natural = usable.filter((c) => c.length >= 10 && c.length <= 48 && PUNCT.test(c))
  const rest = usable.filter((c) => !natural.includes(c))
  const out: string[] = []
  for (const c of [...natural, ...rest]) {
    if (out.includes(c)) continue
    out.push(c)
    if (out.length >= limit) break
  }
  return out
}

/** 待机时的默认目标句（第一候选；无可用句块返回空串） */
export function pickIdleShadowTarget(text: string): string {
  return pickShadowTargets(text, 1)[0] ?? ''
}
