// ============================================================
// 阅览殿 · 跟读评分（纯本地声学节律估计）
// ------------------------------------------------------------
// 借鉴不背单词「语音跟读评测」的形态，但守宪法第 1 条（本地私有）：
//   - 录音只在 WebView 本机采集，解码后直接算特征，零网络、零落盘；
//   - 不做音素级声学模型（那需要本地大模型算力），只做**节律层**估计：
//       1) 有效发声时长 vs 目标句的期望时长（语速匹配度）
//       2) 能量峰个数 vs 期望音节数（节奏/是否漏词）
//       3) 音量与连续性（是否太轻/中途断掉）
// 结果只作为「读得像不像、要不要再读一遍」的温和参考，明确标注为估计值。
//
// 纯函数核心（无 DOM 依赖，可单测）：输入 Float32Array 单声道 PCM。
// ============================================================

export interface IShadowScoreOptions {
  /** 分析帧长（毫秒），默认 20 */
  frameMs?: number
  /** 每个音节的期望时长（毫秒）：英文默认 300，中文默认 260 */
  msPerSyllable?: number
}

export interface IShadowMetrics {
  /** 录音总时长 */
  durationMs: number
  /** 首末发声帧之间的有效发声时长 */
  speechMs: number
  /** 开头静音时长 */
  leadSilenceMs: number
  /** 结尾静音时长 */
  tailSilenceMs: number
  /** 能量峰个数（≈ 音节数估计） */
  syllablePeaks: number
  /** 目标文本期望音节数 */
  expectedSyllables: number
  /** 平均电平（dBFS，负值） */
  meanLevelDb: number
  /** 发声帧占录音总帧数的比例 0..1 */
  voicedRatio: number
}

export interface IShadowSubScore {
  key: 'duration' | 'rhythm' | 'clarity'
  label: string
  score: number
}

export interface IShadowScoreResult {
  /** 综合分 0..100 */
  overall: number
  /** 评级文案 */
  grade: string
  /** 分项分（时长 / 节奏 / 音量清晰度） */
  subs: IShadowSubScore[]
  metrics: IShadowMetrics
  /** 温和的具体建议（最多 3 条） */
  hints: string[]
}

/** 是否为中日韩文字（逐字计音节） */
function isCjk(ch: string): boolean {
  const c = ch.codePointAt(0) ?? 0
  return (
    (c >= 0x4e00 && c <= 0x9fff) ||
    (c >= 0x3400 && c <= 0x4dbf) ||
    (c >= 0x3040 && c <= 0x30ff) ||
    (c >= 0xac00 && c <= 0xd7af)
  )
}

/**
 * 目标文本的期望音节数。
 * - CJK：逐字计 1 音节；
 * - 拉丁词：元音组计数（a e i o u y 连续段算 1），词尾不发音的 e 扣 1，单词至少 1 音节。
 * 这是「够用的近似」，不追求音系学精确。
 */
export function expectedSyllablesOf(text: string): number {
  if (!text) return 0
  let cjk = 0
  for (const ch of text) if (isCjk(ch)) cjk++

  let latin = 0
  const words = text.toLowerCase().match(/[a-z][a-z'-]*/g) || []
  for (const w of words) {
    const groups = w.match(/[aeiouy]+/g) || []
    let n = groups.length
    if (n > 1 && /e$/.test(w) && !/(le|ee|ye)$/.test(w)) n -= 1
    latin += Math.max(1, n)
  }
  return cjk + latin
}

/** 按帧长切出每帧 RMS（线性 0..1） */
export function rmsEnvelope(samples: Float32Array | number[], sampleRate: number, frameMs = 20): number[] {
  const frame = Math.max(1, Math.round((sampleRate * frameMs) / 1000))
  const n = Math.floor(samples.length / frame)
  const out: number[] = new Array(n)
  for (let i = 0; i < n; i++) {
    let sum = 0
    const base = i * frame
    for (let j = 0; j < frame; j++) {
      const s = samples[base + j] ?? 0
      sum += s * s
    }
    out[i] = Math.sqrt(sum / frame)
  }
  return out
}

/** 线性 RMS → dBFS（下限 -100） */
export function toDbfs(rms: number): number {
  if (!(rms > 0)) return -100
  return Math.max(-100, 20 * Math.log10(rms))
}

/** 静音判定阈值（相对峰值 + 绝对地板），返回帧下标区间 [start, end]（含端点），无发声时返回 null */
export function voiceSpan(env: number[]): { start: number; end: number; peak: number } | null {
  if (env.length === 0) return null
  let peak = 0
  for (const v of env) if (v > peak) peak = v
  if (peak < 0.005) return null
  const th = Math.max(0.006, peak * 0.12)
  let start = -1
  let end = -1
  for (let i = 0; i < env.length; i++) {
    if (env[i] >= th) {
      if (start < 0) start = i
      end = i
    }
  }
  return start < 0 ? null : { start, end, peak }
}

/**
 * 能量峰计数（近似音节数）：
 * 在发声区间内以滞回阈值找「鼓起—回落」的段落，两次峰之间至少隔 minGapFrames 帧。
 * 连续拖长的一个元音算 1 个峰，不留神把静音算成峰。
 */
export function countSyllablePeaks(
  env: number[],
  span: { start: number; end: number; peak: number },
  minGapFrames = 3,
): number {
  const high = span.peak * 0.45
  const low = span.peak * 0.25
  let peaks = 0
  let armed = true
  let lastPeak = -Infinity
  for (let i = span.start; i <= span.end; i++) {
    const v = env[i]
    if (armed && v >= high && i - lastPeak >= minGapFrames) {
      peaks++
      lastPeak = i
      armed = false
    } else if (!armed && v <= low) {
      armed = true
    }
  }
  return peaks
}

/** 把比值折成 0..100 的「刚好」分：center 附近满分，偏离越远扣越多 */
function ratioScore(ratio: number, center = 1, soft = 0.35, hard = 0.9): number {
  const dev = Math.abs(Math.log(Math.max(ratio, 1e-3)) - Math.log(center))
  if (!isFinite(dev)) return 0
  const softEdge = Math.log(1 + soft)
  if (dev <= softEdge) return 100
  const k = (dev - softEdge) / Math.max(1e-6, Math.log(1 + hard) - softEdge)
  return Math.max(0, Math.round(100 * (1 - k)))
}

function levelScore(db: number): number {
  // -46 dBFS 以下算几乎听不清，-14 dBFS 以上给满分，线性过渡
  if (db <= -46) return 0
  if (db >= -14) return 100
  return Math.round(((db + 46) / 32) * 100)
}

/**
 * 给一次跟读打分。
 * @param target 目标文本（词/句）
 * @param samples 单声道 PCM
 * @param sampleRate 采样率
 */
export function scoreShadow(
  target: string,
  samples: Float32Array | number[],
  sampleRate: number,
  opts: IShadowScoreOptions = {},
): IShadowScoreResult {
  const frameMs = opts.frameMs ?? 20
  const expected = expectedSyllablesOf(target) || 1
  const env = rmsEnvelope(samples, sampleRate, frameMs)
  const span = voiceSpan(env)
  const totalFrames = env.length || 1

  const hasCjk = [...target].some((ch) => isCjk(ch))
  const msPerSyllable = opts.msPerSyllable ?? (hasCjk ? 260 : 300)

  if (!span) {
    const metrics: IShadowMetrics = {
      durationMs: Math.round((samples.length / Math.max(1, sampleRate)) * 1000),
      speechMs: 0,
      leadSilenceMs: 0,
      tailSilenceMs: 0,
      syllablePeaks: 0,
      expectedSyllables: expected,
      meanLevelDb: -100,
      voicedRatio: 0,
    }
    return {
      overall: 0,
      grade: '没录到声音',
      subs: [
        { key: 'duration', label: '时长', score: 0 },
        { key: 'rhythm', label: '节奏', score: 0 },
        { key: 'clarity', label: '音量', score: 0 },
      ],
      metrics,
      hints: ['靠近麦克风、略大声一点再读一次。'],
    }
  }

  let voicedFrames = 0
  let levelSum = 0
  let levelCount = 0
  const silenceFloor = Math.max(0.006, span.peak * 0.12)
  for (let i = span.start; i <= span.end; i++) {
    if (env[i] >= silenceFloor) {
      voicedFrames++
      levelSum += toDbfs(env[i])
      levelCount++
    }
  }

  const speechMs = (span.end - span.start + 1) * frameMs
  const durationMs = env.length * frameMs
  const leadSilenceMs = span.start * frameMs
  const tailSilenceMs = Math.max(0, (totalFrames - 1 - span.end) * frameMs)
  const peaks = countSyllablePeaks(env, span)

  const meanLevelDb = levelCount ? levelSum / levelCount : -100
  const voicedRatio = voicedFrames / totalFrames

  const expectedMs = expected * msPerSyllable
  const durationRatio = speechMs / expectedMs
  const seqRatio = peaks / expected

  const durationScore = ratioScore(durationRatio, 1, 0.3, 0.85)
  const rhythmScore =
    Math.abs(peaks - expected) <= 1
      ? 100
      : ratioScore(seqRatio, 1, 0.2, 0.8)

  // 连续性：发声区间内真正有声音的帧占比（中途断掉/被吞音会掉分）
  const spanFrames = span.end - span.start + 1
  let inSpanVoiced = 0
  for (let i = span.start; i <= span.end; i++) if (env[i] >= silenceFloor) inSpanVoiced++
  const continuity = spanFrames > 0 ? inSpanVoiced / spanFrames : 0
  const clarityScore = Math.round(levelScore(meanLevelDb) * 0.6 + continuity * 100 * 0.4)

  const overall = Math.max(0, Math.min(100, Math.round(durationScore * 0.4 + rhythmScore * 0.35 + clarityScore * 0.25)))

  const hints: string[] = []
  if (durationScore < 70) {
    hints.push(
      durationRatio < 1
        ? `这次读得偏快（约 ${(speechMs / 1000).toFixed(1)} 秒，目标约 ${(expectedMs / 1000).toFixed(1)} 秒），试着把每个音节读满一点。`
        : `这次读得偏慢（约 ${(speechMs / 1000).toFixed(1)} 秒，目标约 ${(expectedMs / 1000).toFixed(1)} 秒），可以稍微连贯些。`,
    )
  }
  if (rhythmScore < 70) {
    hints.push(
      peaks < expected
        ? `听出的音节约 ${peaks} 个，目标 ${expected} 个——可能漏词或几个词连在一起了。`
        : `听出的音节约 ${peaks} 个，目标 ${expected} 个——可能把长音读成了多个音节，或拖得太碎。`,
    )
  }
  if (clarityScore < 70) {
    hints.push(
      meanLevelDb < -40
        ? '音量偏轻，麦克风离嘴再近一点。'
        : '中途停顿/断续偏多，试着一口气把整句跟下来。',
    )
  }
  if (hints.length === 0) hints.push('节律与时长都对得上，保持这个语速。')

  const grade =
    overall >= 85 ? '很好' : overall >= 70 ? '不错' : overall >= 50 ? '再试试' : '差得有点多'

  return {
    overall,
    grade,
    subs: [
      { key: 'duration', label: '时长', score: durationScore },
      { key: 'rhythm', label: '节奏', score: rhythmScore },
      { key: 'clarity', label: '音量', score: clarityScore },
    ],
    metrics: {
      durationMs: Math.round(durationMs),
      speechMs,
      leadSilenceMs,
      tailSilenceMs,
      syllablePeaks: peaks,
      expectedSyllables: expected,
      meanLevelDb: Math.round(meanLevelDb * 10) / 10,
      voicedRatio: Math.round(voicedRatio * 1000) / 1000,
    },
    hints: hints.slice(0, 3),
  }
}

/** 把多声道 AudioBuffer 混成单声道 PCM（取均值） */
export function mixDownChannels(channels: Float32Array[], length: number): Float32Array {
  if (channels.length === 0) return new Float32Array(0)
  if (channels.length === 1) return channels[0].slice(0, length)
  const out = new Float32Array(length)
  for (const ch of channels) {
    for (let i = 0; i < length; i++) out[i] += (ch[i] ?? 0) / channels.length
  }
  return out
}
