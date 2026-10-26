// ============================================================
// Web Speech TTS Provider（默认实现）
// 复用浏览器/WebView 内置 speechSynthesis，全程本地、无云端依赖。
// 单飞策略（speak 前 cancel）沿用 modules/morphology-speech.ts 的成熟做法，避免多句排队叠加。
// ⚠️ 局限：中文/英文默认音色取决于系统已安装语音包；部分 WebView（尤其桌面端 Tauri）可能未提供中文语音，
//   此时朗读为空或静默——属环境限制，非实现缺陷。Breeze TTS 2 等本地模型可在此之上作为可选 provider 补位。
// ============================================================
import type { TtsProvider, TtsSpeakOptions } from './tts-provider'

const DEFAULT_LANG = 'zh-CN'
const DEFAULT_RATE = 1
const DEFAULT_PITCH = 1

function getSynth(): SpeechSynthesis | null {
  if (typeof window === 'undefined') return null
  return 'speechSynthesis' in window ? window.speechSynthesis : null
}

function hasSupport(): boolean {
  return getSynth() !== null && typeof SpeechSynthesisUtterance !== 'undefined'
}

export class WebSpeechTtsProvider implements TtsProvider {
  readonly id = 'web-speech'
  readonly label = '系统语音（Web Speech API）'

  isSupported(): boolean {
    return hasSupport()
  }

  cancel(): void {
    getSynth()?.cancel()
  }

  speak(text: string, opts: TtsSpeakOptions = {}): boolean {
    const synth = getSynth()
    if (!synth || !text) return false
    synth.cancel() // 打断上一句，避免排队叠加
    const utter = new SpeechSynthesisUtterance(text)
    utter.lang = opts.lang ?? DEFAULT_LANG
    utter.rate = opts.rate ?? DEFAULT_RATE
    utter.pitch = opts.pitch ?? DEFAULT_PITCH
    if (opts.voice) utter.voice = opts.voice
    synth.speak(utter)
    return true
  }
}
