// ============================================================
// TTS 提供方注册中心
// 默认仅 Web Speech（全平台可用、零依赖、本地私有）。
// Breeze TTS 2 作为可选本地大模型语音 provider，默认关闭：需用户自跑本地推理服务
//   （http://127.0.0.1:7860 流式 PCM）且接受其研究/非商用许可，应用绝不打包权重、绝不默认开启
//   —— 与「本地私有 + 超级自定义」宪法一致。
// 偏好由设置层（TtsSettingsPanel）经 setTtsPreferences 注入，本模块不耦合 pinia。
// ============================================================
import type { TtsProvider, TtsSpeakOptions } from './tts-provider'
import { WebSpeechTtsProvider } from './web-speech-provider'
import { BreezeTTS2Provider } from './breeze-tts2-provider'

export interface TtsPreferences {
  /** 当前激活 provider。'breeze-tts2' 仅在用户接受非商用许可且已配置 endpoint 时生效，否则回落 web-speech。 */
  activeProvider: 'web-speech' | 'breeze-tts2'
  breeze: { endpoint: string; instruction: string; cfgScale: number; acceptedNonCommercial: boolean }
}

const webSpeech = new WebSpeechTtsProvider()
const breeze = new BreezeTTS2Provider()
const providers: TtsProvider[] = [webSpeech, breeze]
let activeId: 'web-speech' | 'breeze-tts2' = 'web-speech'

/** 注册可选 provider（如未来新增云端 TTS 等）；按 id 去重。 */
export function registerTtsProvider(p: TtsProvider): void {
  if (!providers.some((x) => x.id === p.id)) providers.push(p)
}

/** 由设置层在 config 变更时注入当前 TTS 偏好（模块不耦合 pinia）。 */
export function setTtsPreferences(prefs: TtsPreferences): void {
  breeze.configure(prefs.breeze)
  const wantBreeze = prefs.activeProvider === 'breeze-tts2' && prefs.breeze.acceptedNonCommercial
  activeId = wantBreeze ? 'breeze-tts2' : 'web-speech'
}

export function getTtsProviders(): readonly TtsProvider[] {
  return providers
}

export function getActiveTtsProvider(): TtsProvider {
  return providers.find((p) => p.id === activeId) ?? webSpeech
}

/** 当前激活 provider 是否可用。 */
export function isTtsSupported(): boolean {
  return getActiveTtsProvider().isSupported()
}

/** 朗读文本（走当前激活 provider）。返回是否成功触发。 */
export function speakText(
  text: string,
  opts?: TtsSpeakOptions,
): boolean {
  if (!text) return false
  const p = getActiveTtsProvider()
  if (!p.isSupported()) return false
  return p.speak(text, opts)
}

/** 打断当前播报。 */
export function cancelTts(): void {
  getActiveTtsProvider().cancel()
}
