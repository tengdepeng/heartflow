// 跟读评分（本地声学节律估计）单测：合成 PCM 验证特征提取与评分方向
import { describe, it, expect } from 'vitest'
import {
  expectedSyllablesOf,
  rmsEnvelope,
  toDbfs,
  voiceSpan,
  countSyllablePeaks,
  scoreShadow,
  mixDownChannels,
} from '../shadow-score'

const SR = 16000

/** 合成「n 个音节」的音频：每音节 sine 鼓起 ~durMs，音节间留 gapMs 静音，前后各留 lead/tail 静音 */
function synth(
  syllables: number,
  opts: { durMs?: number; gapMs?: number; leadMs?: number; tailMs?: number; amp?: number; freq?: number } = {},
): Float32Array {
  const durMs = opts.durMs ?? 220
  const gapMs = opts.gapMs ?? 60
  const leadMs = opts.leadMs ?? 200
  const tailMs = opts.tailMs ?? 200
  const amp = opts.amp ?? 0.3
  const freq = opts.freq ?? 220
  const totalMs = leadMs + syllables * durMs + Math.max(0, syllables - 1) * gapMs + tailMs
  const n = Math.round((SR * totalMs) / 1000)
  const buf = new Float32Array(n)
  let t0 = leadMs
  for (let s = 0; s < syllables; s++) {
    const start = Math.round((SR * t0) / 1000)
    const len = Math.round((SR * durMs) / 1000)
    for (let i = 0; i < len; i++) {
      const env = Math.sin((Math.PI * i) / len) // 半波包络，起落明显
      buf[start + i] = amp * env * Math.sin((2 * Math.PI * freq * i) / SR)
    }
    t0 += durMs + gapMs
  }
  return buf
}

describe('expectedSyllablesOf 期望音节', () => {
  it('英文按元音组计，词尾不发音 e 不计', () => {
    expect(expectedSyllablesOf('cat')).toBe(1)
    expect(expectedSyllablesOf('hello')).toBe(2)
    expect(expectedSyllablesOf('make')).toBe(1)
    expect(expectedSyllablesOf('table')).toBe(2)
    expect(expectedSyllablesOf('beautiful')).toBe(3)
  })

  it('多词累加，忽略标点', () => {
    expect(expectedSyllablesOf('Hello, world!')).toBe(3)
  })

  it('中文逐字计音节', () => {
    expect(expectedSyllablesOf('春眠不觉晓')).toBe(5)
    expect(expectedSyllablesOf('今天 天气 好')).toBe(5)
  })

  it('空文本为 0', () => {
    expect(expectedSyllablesOf('')).toBe(0)
    expect(expectedSyllablesOf('   ')).toBe(0)
  })
})

describe('包络与发声区间', () => {
  it('rmsEnvelope 按帧长切分，长度 = floor(n/frame)', () => {
    const buf = new Float32Array(SR) // 1 秒
    const env = rmsEnvelope(buf, SR, 20)
    expect(env.length).toBe(50)
  })

  it('toDbfs：0 → -100，1 → 0，0.1 → 约 -20', () => {
    expect(toDbfs(0)).toBe(-100)
    expect(toDbfs(1)).toBe(0)
    expect(toDbfs(0.1)).toBeCloseTo(-20, 1)
  })

  it('voiceSpan 掐掉首尾静音，只留发声区间', () => {
    const s = synth(3, { leadMs: 300, tailMs: 400 })
    const env = rmsEnvelope(s, SR, 20)
    const span = voiceSpan(env)!
    expect(span).not.toBeNull()
    expect(span.start * 20).toBeGreaterThanOrEqual(280)
    expect(span.start * 20).toBeLessThanOrEqual(340)
    expect(span.end * 20).toBeLessThanOrEqual(env.length * 20 - 350)
  })

  it('全静音返回 null', () => {
    expect(voiceSpan(rmsEnvelope(new Float32Array(SR), SR, 20))).toBeNull()
    expect(voiceSpan([])).toBeNull()
  })

  it('countSyllablePeaks 数出 3 个鼓起', () => {
    const s = synth(3)
    const env = rmsEnvelope(s, SR, 20)
    const span = voiceSpan(env)!
    expect(countSyllablePeaks(env, span)).toBe(3)
  })

  it('连续长音只算 1 个峰（不把拖长当多个音节）', () => {
    const s = synth(1, { durMs: 900 })
    const env = rmsEnvelope(s, SR, 20)
    expect(countSyllablePeaks(env, voiceSpan(env)!)).toBe(1)
  })
})

describe('scoreShadow 评分', () => {
  it('读得对得上（3 音节词 3 个鼓起、时长合适）→ 高分', () => {
    const r = scoreShadow('beautiful', synth(3), SR)
    expect(r.overall).toBeGreaterThanOrEqual(80)
    expect(r.grade).toBe('很好')
    expect(r.metrics.syllablePeaks).toBe(3)
    expect(r.metrics.expectedSyllables).toBe(3)
    expect(r.hints[0]).toContain('保持')
  })

  it('漏读（只读了 1 个音）→ 节奏分明显低，并提示漏词', () => {
    const r = scoreShadow('beautiful', synth(1, { durMs: 600 }), SR)
    expect(r.subs.find((s) => s.key === 'rhythm')!.score).toBeLessThan(70)
    expect(r.hints.join('')).toMatch(/漏词|连在一起|音节/)
  })

  it('读得太短（只有一个短音去凑长句）→ 时长分低', () => {
    const r = scoreShadow('beautiful', synth(1, { durMs: 200 }), SR)
    expect(r.subs.find((s) => s.key === 'duration')!.score).toBeLessThan(70)
    expect(r.hints.join('')).toContain('偏快')
  })

  it('声音太轻 → 音量分低', () => {
    const loud = scoreShadow('hello', synth(2), SR)
    const quiet = scoreShadow('hello', synth(2, { amp: 0.004 }), SR)
    expect(quiet.subs.find((s) => s.key === 'clarity')!.score).toBeLessThan(
      loud.subs.find((s) => s.key === 'clarity')!.score,
    )
  })

  it('全静音 → 0 分、评级「没录到声音」且有提示', () => {
    const r = scoreShadow('hello', new Float32Array(SR), SR)
    expect(r.overall).toBe(0)
    expect(r.grade).toBe('没录到声音')
    expect(r.metrics.speechMs).toBe(0)
    expect(r.hints.length).toBeGreaterThan(0)
  })

  it('中文目标按逐字音节计（3 字 vs 3 个鼓起）→ 高分', () => {
    const r = scoreShadow('春眠觉', synth(3, { durMs: 200, gapMs: 40, leadMs: 120, tailMs: 120 }), SR)
    expect(r.metrics.expectedSyllables).toBe(3)
    expect(r.overall).toBeGreaterThanOrEqual(70)
  })

  it('综合分是三项加权（0.4/0.35/0.25）四舍五入，且各分项都在 0..100', () => {
    const r = scoreShadow('hello', synth(2), SR)
    const [d, rh, c] = r.subs
    expect(r.overall).toBe(Math.round(d.score * 0.4 + rh.score * 0.35 + c.score * 0.25))
    for (const s of r.subs) {
      expect(s.score).toBeGreaterThanOrEqual(0)
      expect(s.score).toBeLessThanOrEqual(100)
    }
  })

  it('前导静音很长也能评分（不因开头沉默判死）', () => {
    const r = scoreShadow('hello', synth(2, { leadMs: 1500 }), SR)
    expect(r.overall).toBeGreaterThanOrEqual(70)
    expect(r.metrics.leadSilenceMs).toBeGreaterThan(1000)
  })
})

describe('mixDownChannels 混单声道', () => {
  it('双声道取均值', () => {
    const a = new Float32Array([1, 0, -1, 0])
    const b = new Float32Array([0, 0, 1, 0])
    const out = mixDownChannels([a, b], 4)
    expect(Array.from(out)).toEqual([0.5, 0, 0, 0])
  })

  it('单声道原样复制（不改原数组）', () => {
    const a = new Float32Array([0.5, 0.25])
    const out = mixDownChannels([a], 2)
    expect(out).not.toBe(a)
    expect(Array.from(out)).toEqual([0.5, 0.25])
  })

  it('空输入返回空', () => {
    expect(mixDownChannels([], 0).length).toBe(0)
  })
})
