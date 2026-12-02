import { reactive, ref, type Ref } from 'vue'

export interface WAnalysis {
  words: { char: string; count: number; emotionColor: string }[]
  mood: { label: string; color: string; intensity: number } | null
  pairs: { pair: string; count: number }[]
  rhythm: { length: number; density: number }[]
  avgSpacing: string
  avgSentLen: number
}

export interface TWordAnalysisDeps {
  history: Ref<{ id: string; text: string; topWords: string[]; mood: string; at: string }[]>
  saveHistory: () => void
}

/** 文字分析：字频 / 情绪 / 词对 / 节奏，写入历史 */
export function useWordAnalysis(deps: TWordAnalysisDeps) {
  const { history, saveHistory } = deps
  const text = ref('')
  const analysis = reactive<WAnalysis>({ words: [], mood: null, pairs: [], rhythm: [], avgSpacing: '', avgSentLen: 0 })

  const emotionMap: Record<string, { label: string; color: string }> = {
    '开心|快乐|高兴|喜欢|爱|幸福|美好|感谢|感恩|笑|暖|亮|光|花': { label: '积极词汇', color: '#f0c040' },
    '难过|悲伤|痛苦|哭|累|疲惫|厌倦|烦|焦虑|怕|担心|害怕|紧张|暗|冷|灰': { label: '低沉词汇', color: '#9080b8' },
    '应该|必须|一定|要|得|不能|不许|必须|绝|绝对|永远': { label: '强约束词汇', color: '#c05050' },
    '可以|也许|可能|试试|慢慢|不急|随便|都行|让|等|放|允许|空|静': { label: '缓和词汇', color: '#80b8d0' },
    '愤怒|气|恨|讨厌|讨厌|厌恶|恶心|滚|滚蛋': { label: '强烈词汇', color: '#e87030' },
  }
  function getEmotionColor(char: string): string {
    for (const [pattern, info] of Object.entries(emotionMap)) {
      if (new RegExp(pattern).test(char)) return info.color
    }
    return 'rgba(255,255,255,0.5)'
  }
  function analyze() {
    const t = text.value.trim()
    if (!t) return
    const map = new Map<string, number>()
    const clean = t.replace(/\s/g, '')
    for (const c of clean) map.set(c, (map.get(c) || 0) + 1)
    const words = [...map.entries()].map(([char, count]) => ({ char, count, emotionColor: getEmotionColor(char) })).sort((a, b) => b.count - a.count)

    let mood: WAnalysis['mood'] = null
    for (const [pattern, info] of Object.entries(emotionMap)) {
      const matches = t.match(new RegExp(pattern))
      if (matches) { mood = { label: info.label, color: info.color, intensity: Math.min(Math.round(matches.length / t.length * 500), 100) }; break }
    }
    const pairMap = new Map<string, number>()
    for (let i = 0; i < clean.length - 1; i++) { const p = clean[i] + clean[i + 1]; pairMap.set(p, (pairMap.get(p) || 0) + 1) }
    const pairs = [...pairMap.entries()].filter(([, c]) => c >= 2).map(([pair, count]) => ({ pair, count })).sort((a, b) => b.count - a.count)
    const sentences = t.split(/[。！？\n]+/).filter(Boolean)
    const rhythm = sentences.map(s => ({ length: s.length, density: s.replace(/\s/g, '').length / Math.max(s.length, 1) }))
    const avgSentLen = Math.round(sentences.reduce((a, s) => a + s.length, 0) / Math.max(sentences.length, 1))
    const avgSpacing = rhythm.reduce((a, r) => a + r.density, 0) / Math.max(rhythm.length, 1) > 0.7 ? '紧密' : '舒缓'
    analysis.words = words; analysis.mood = mood; analysis.pairs = pairs
    analysis.rhythm = rhythm; analysis.avgSpacing = avgSpacing; analysis.avgSentLen = avgSentLen

    const top = words.slice(0, 5).map(w => w.char)
    history.value.unshift({ id: `wh${Date.now()}`, text: t.slice(0, 100), topWords: top, mood: mood?.label || '', at: new Date().toISOString() })
    if (history.value.length > 20) history.value.length = 20
    saveHistory()
    text.value = ''
  }

  return { text, analysis, emotionMap, getEmotionColor, analyze }
}
