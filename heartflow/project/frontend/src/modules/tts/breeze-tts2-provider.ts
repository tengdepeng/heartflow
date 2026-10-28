// ============================================================
// Breeze TTS 2 · 可选本地大模型语音 Provider
// 接入用户自跑的本地推理服务（breezeblue-ai/breeze-tts）：
//   python -m breeze_infer.api <模型目录> --host 0.0.0.0 --port 7860
// 端点 POST /v1/audio/speech（multipart），返回流式 mono 24kHz 16-bit LE PCM。
// 宪法约束：默认不注册该 provider 为激活态、绝不打包权重、需用户自跑本地服务且
//   接受其研究/非商用许可（BreezeBlue Research and Non-Commercial License）。
// 商用需 RESONIA 书面授权——本实现只做可选本地功能，不提供任何云端计费 endpoint。
// 失败（服务未起 / 网络错误）→ 自动降级到 Web Speech，保证字典/幕僚朗读不中断。
// ============================================================
import type { TtsProvider, TtsSpeakOptions } from './tts-provider'
import { WebSpeechTtsProvider } from './web-speech-provider'
// 宪法第1条（本地私有）：TTS 端点必须落在本地边界，复用 sync 传输层同一套硬校验
import { isLocalBoundaryUrl } from '../sync/transport'

interface BreezeConfig {
  endpoint: string
  instruction: string
  cfgScale: number
}

const SAMPLE_RATE = 24000
const BITS = 16

async function readStreamToUint8(reader: ReadableStreamDefaultReader<Uint8Array>): Promise<Uint8Array> {
  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (value) { chunks.push(value); total += value.length }
  }
  const out = new Uint8Array(total)
  let off = 0
  for (const c of chunks) { out.set(c, off); off += c.length }
  return out
}

function encodeWav(pcm: Uint8Array, sampleRate: number, channels: number, bits: number): Uint8Array {
  const bytesPerSample = bits / 8
  const dataSize = pcm.length
  const buffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(buffer)
  let p = 0
  const writeStr = (s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(p++, s.charCodeAt(i)) }
  writeStr('RIFF'); view.setUint32(p, 36 + dataSize, true); p += 4
  writeStr('WAVE'); writeStr('fmt '); view.setUint32(p, 16, true); p += 4
  view.setUint16(p, 1, true); p += 2 // PCM
  view.setUint16(p, channels, true); p += 2
  view.setUint32(p, sampleRate, true); p += 4
  view.setUint32(p, sampleRate * channels * bytesPerSample, true); p += 4
  view.setUint16(p, channels * bytesPerSample, true); p += 2
  view.setUint16(p, bits, true); p += 2
  writeStr('data'); view.setUint32(p, dataSize, true); p += 4
  new Uint8Array(buffer).set(pcm, 44)
  return new Uint8Array(buffer)
}

let _audioCtx: AudioContext | null = null
function getAudioContext(): AudioContext {
  if (!_audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    _audioCtx = new Ctor()
  }
  if (_audioCtx.state === 'suspended') void _audioCtx.resume()
  return _audioCtx
}

export class BreezeTTS2Provider implements TtsProvider {
  readonly id = 'breeze-tts2'
  readonly label = 'Breeze TTS 2（本地大模型语音）'

  private endpoint = 'http://127.0.0.1:7860'
  private instruction = ''
  private cfgScale = 4
  private readonly webSpeech = new WebSpeechTtsProvider()
  private abort: AbortController | null = null
  private current: AudioBufferSourceNode | null = null

  configure(cfg: BreezeConfig): void {
    if (cfg.endpoint?.trim()) this.endpoint = cfg.endpoint.trim().replace(/\/+$/, '')
    this.instruction = cfg.instruction ?? ''
    this.cfgScale = Number.isFinite(cfg.cfgScale) && cfg.cfgScale > 0 ? cfg.cfgScale : 4
  }

  isSupported(): boolean {
    // 本地推理服务需用户自跑，无法预检连接；仅在已配置 endpoint 时视为可选可用。
    return this.endpoint.trim().length > 0
  }

  speak(text: string, opts?: TtsSpeakOptions): boolean {
    if (!text) return false
    this.cancel()
    const ac = new AbortController()
    this.abort = ac

    const form = new FormData()
    form.append('text', text)
    form.append('cfg_scale', String(this.cfgScale))
    if (this.instruction.trim()) form.append('instruction', this.instruction.trim())

    void (async () => {
      try {
        // 宪法第1条（本地私有）：端点恒为用户自跑的本地推理服务，先经本地边界硬校验，
        // 非本地一律拒绝 ⇒ 不可能外发到公网（fail-closed）。与 modules/sync/transport.ts 同范式。
        if (!isLocalBoundaryUrl(this.endpoint)) {
          throw new Error(`拒绝非本地 TTS 端点（违反宪法第1条本地私有）：${this.endpoint}`)
        }
        const resp = await fetch(`${this.endpoint}/v1/audio/speech`, {
          method: 'POST',
          body: form,
          signal: ac.signal,
        })
        if (!resp.ok || !resp.body) throw new Error(`Breeze TTS 2 响应异常 ${resp.status}`)
        const pcm = await readStreamToUint8(resp.body.getReader())
        if (ac.signal.aborted) return
        const wav = encodeWav(pcm, SAMPLE_RATE, 1, BITS)
        const ctx = getAudioContext()
        const audioBuf = await ctx.decodeAudioData(wav.buffer.slice(0))
        if (ac.signal.aborted) return
        const node = ctx.createBufferSource()
        node.buffer = audioBuf
        node.connect(ctx.destination)
        node.onended = () => { if (this.abort === ac) this.abort = null }
        this.current = node
        node.start()
      } catch (e) {
        if (e instanceof Error && e.name === 'AbortError') return
        // 降级：本地服务不可用 → 系统内置语音
        this.webSpeech.speak(text, opts)
      }
    })()

    return true
  }

  cancel(): void {
    this.abort?.abort()
    this.abort = null
    if (this.current) {
      try { this.current.stop() } catch { /* 已停止 */ }
      this.current = null
    }
  }
}
