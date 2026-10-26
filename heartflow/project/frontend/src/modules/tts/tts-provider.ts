// ============================================================
// 语音合成（TTS）· 提供方抽象层
// 设计目标：字典朗读 / 幕僚发声共用一套可插拔接口。
// 默认实现 WebSpeechTtsProvider（浏览器 Web Speech API，零依赖、全程本地、符合「本地私有」宪法原则）。
// 扩展点：本地大模型语音（如 Breeze TTS 2）作为可选 provider 注册（见 index.ts 的 registerTtsProvider + 预留 BreezeTTS2Provider），
//   默认关闭、需用户自跑本地推理服务且接受其研究/非商用许可，绝不打包权重/默认开启。
// ============================================================

export interface TtsSpeakOptions {
  /** BCP-47 语言标签，如 zh-CN / en-US。缺省由 provider 决定（WebSpeech 默认 zh-CN）。 */
  lang?: string
  /** 语速，1 = 正常。 */
  rate?: number
  /** 音高，1 = 正常。 */
  pitch?: number
  /** 指定语音（如用户选定音色）。 */
  voice?: SpeechSynthesisVoice | null
}

export interface TtsProvider {
  readonly id: string
  readonly label: string
  /** 当前环境是否支持该 provider（用于 UI 显隐/禁用）。 */
  isSupported(): boolean
  /** 朗读文本。返回是否成功触发播报（环境不支持或文本为空返回 false）。 */
  speak(text: string, opts?: TtsSpeakOptions): boolean
  /** 打断当前播报（避免排队叠加）。 */
  cancel(): void
}
