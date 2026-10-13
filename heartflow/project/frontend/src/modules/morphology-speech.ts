// ============================================================
// 古典语引 · 磨耳朵（已落地 8f26c2e6，打通「与三维 FSRS·磨耳朵联动」）
// 本地发音：复用浏览器 Web Speech API（speechSynthesis），全程本地、无云端依赖。
// ⚠️ 硬局限：项目内零古典语言发音资产（宪法红线禁止联网拉取），
//   能否播希腊/梵语/拉丁取决于用户系统安装的语音包；无对应包时降级为默认音色硬读或静默。
//   若后续提供本地音频资产，可在此接入 localAudioMap（form → 资产路径）扩展点。
// ============================================================
import type { ClassicalLanguage } from './morphology-langs'

// BCP-47 语言标签：古希腊无标准包（用现代希腊 el-GR 兜底）；梵语 sa-IN；拉丁 la（大多无包）；
// 阿拉伯语 ar（候选 D 新增；阿拉伯语 TTS 包相对更易得）
export const CLASSICAL_TTS_LANG: Record<ClassicalLanguage, string> = {
  greek: 'el-GR',
  sanskrit: 'sa-IN',
  latin: 'la',
  arabic: 'ar',
}

/** 当前环境是否支持本地 TTS（Web Speech API） */
export function isClassicalTtsSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  )
}

/**
 * 播报一个古典语词形。优先用本地音频资产映射（预留扩展点），否则走 speechSynthesis。
 * @returns 是否成功触发播报（环境不支持或文本为空返回 false）
 */
export function speakClassical(form: string, lang?: ClassicalLanguage): boolean {
  if (!form || !isClassicalTtsSupported()) return false
  // 预留扩展点：若提供本地音频资产（form → 资产路径），可在此 new Audio(path).play() 并 return。
  const synth = window.speechSynthesis
  synth.cancel() // 打断上一句，避免排队叠加
  const utter = new SpeechSynthesisUtterance(form)
  utter.lang = lang ? CLASSICAL_TTS_LANG[lang] : 'la'
  synth.speak(utter)
  return true
}
