// ============================================================
// 知识炼金 · 本地启发式提取引擎（纯函数，零网络零副作用）
// ============================================================
// 四个产物：大纲 / 实体 / 关系 / 知识卡
// 原则：宁可少提，不可错提；每条关系带证据原文，可人工核验。
// ============================================================

import type {
  AlchemyArtifacts,
  AlchemyCard,
  AlchemyEntity,
  AlchemyOutlineItem,
  AlchemyRelation,
  ExtractOptions,
  SourceDoc,
} from './types'

const DEFAULTS: Required<ExtractOptions> = {
  maxEntities: 24,
  maxRelations: 40,
  maxCards: 12,
  minCoOccurrence: 2,
  cjkMin: 2,
  cjkMax: 6,
}

/** 中文停用词（高频无信息量） */
const CJK_STOP = new Set([
  '我们', '你们', '他们', '自己', '这个', '那个', '这些', '那些', '因为', '所以', '但是', '而且',
  '可以', '应该', '需要', '已经', '还是', '不是', '就是', '这样', '那样', '一些', '很多', '什么',
  '怎么', '为什么', '如果', '然后', '以及', '并且', '或者', '其实', '非常', '比较', '更加', '最',
  '一个', '一种', '没有', '只有', '这些', '那些', '时候', '现在', '开始', '结束', '通过', '进行',
  '对于', '关于', '以及', '其中', '之后', '之前', '之间', '上下', '左右', '里面', '外面', '之后',
  '认为', '发现', '表示', '指出', '提到', '说到', '知道', '觉得', '看到', '听到', '得到', '给出',
  '这里', '那里', '地方', '东西', '事情', '问题', '情况', '方式', '方法', '过程', '结果', '原因',
  '内容', '部分', '方面', '角度', '水平', '程度', '状态', '空间', '时间', '世界', '社会', '人生',
])

/** 中文虚词：作为词组边界，避免把「甲方案和乙方案」当成一个实体 */
const CJK_PARTICLES = [
  '因为', '所以', '因此', '但是', '然而', '并且', '以及', '或者', '由于', '从而',
  '这个', '那个', '这些', '那些', '可以', '应该', '需要', '已经', '还是', '不是',
  '对于', '关于', '通过', '进行', '使用', '一起', '出现', '我们', '他们', '你们',
  '和', '与', '及', '或', '在', '是', '的', '了', '但', '却', '也', '都', '而', '则',
]

/** 拉丁停用词 */
const LATIN_STOP = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were', 'have', 'has', 'had',
  'but', 'not', 'you', 'your', 'our', 'their', 'its', 'into', 'about', 'than', 'then', 'when',
  'what', 'which', 'who', 'how', 'why', 'can', 'will', 'would', 'should', 'could', 'may', 'might',
  'http', 'https', 'www', 'com', 'org', 'net', 'img', 'src', 'alt',
])

/** 因果信号词 */
const CAUSAL_WORDS = ['因为', '所以', '导致', '造成', '引起', '使得', '因此', '从而', '由于', '于是', '因而']
/** 对比信号词 */
const CONTRAST_WORDS = ['但是', '然而', '相反', '不同于', '相比', '反而', '却', '另一方面', '与此同时']

/** 把 Markdown 正文转成纯文本（去图片/链接/强调记号） */
export function markdownToPlainText(md: string): string {
  return md
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/[*_`~]/g, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/\|/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * 归一化源文档：补齐 id / text / stats 所需字段。
 * 纯函数，不做任何 I/O；I/O 由 ingest.ts 负责。
 */
export function normalizeDoc(input: Partial<SourceDoc> & Pick<SourceDoc, 'kind' | 'title' | 'markdown' | 'origin'>): SourceDoc {
  const markdown = input.markdown ?? ''
  return {
    id: input.id ?? stableId(`${input.kind}|${input.origin}|${markdown.slice(0, 256)}`),
    kind: input.kind,
    title: input.title || deriveTitle(markdown) || '未命名内容',
    markdown,
    text: input.text ?? markdownToPlainText(markdown),
    origin: input.origin,
    meta: input.meta ?? {},
    images: input.images ?? [],
    ocrApplied: input.ocrApplied ?? false,
  }
}

/** 稳定字符串散列（FNV-1a），不受 Math.random 影响 */
export function stableId(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return `al_${h.toString(36)}_${text.length.toString(36)}`
}

/** 从 Markdown 首行标题推导标题 */
function deriveTitle(md: string): string {
  for (const line of md.split('\n').slice(0, 12)) {
    const m = line.match(/^#{1,6}\s+(.+?)\s*$/)
    if (m) return m[1].replace(/[*_`]/g, '').slice(0, 80)
  }
  return ''
}

/**
 * 从 Markdown 提取大纲。
 * - 有标题层级：标题按 # 数映射 level，列表项挂到最近标题下一级
 * - 无标题层级：按段落首句降级成 level 0/1（标记 degraded）
 */
export function extractOutline(doc: SourceDoc): AlchemyOutlineItem[] {
  const items: AlchemyOutlineItem[] = []
  const lines = doc.markdown.split('\n')
  let inCode = false
  for (const raw of lines) {
    if (/^\s*```/.test(raw)) { inCode = !inCode; continue }
    if (inCode) continue
    const heading = raw.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/)
    if (heading) {
      const text = heading[2].replace(/[*_`]/g, '').trim()
      if (text) items.push({ level: Math.min(heading[1].length - 1, 5), text })
      continue
    }
    const bullet = raw.match(/^(\s*)(?:[-*+]|\d+\.)\s+(.+?)\s*$/)
    if (bullet && items.length) {
      const text = bullet[2].replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '').trim()
      if (text) {
        const indent = Math.floor(bullet[1].replace(/\t/g, '  ').length / 2)
        const baseLevel = items[items.length - 1].level + 1
        items.push({ level: Math.min(baseLevel + indent, 6), text: text.slice(0, 120) })
      }
    }
  }
  if (items.length >= 2) return dedupeOutline(items)

  // 降级：无标题层级时，取段落首句作为大纲节点
  const paragraphs = splitParagraphs(doc.text).filter((p) => p.length >= 12)
  const fallback: AlchemyOutlineItem[] = [{ level: 0, text: doc.title }]
  for (const p of paragraphs.slice(0, 16)) {
    const first = p.split(/[。！？.!?\n]/)[0].trim()
    if (first && first !== doc.title) fallback.push({ level: 1, text: first.slice(0, 100) })
  }
  return fallback
}

function dedupeOutline(items: AlchemyOutlineItem[]): AlchemyOutlineItem[] {
  const seen = new Set<string>()
  return items.filter((it) => {
    const key = `${it.level}|${it.text}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** 按空行切段，兼容 \r\n */
export function splitParagraphs(text: string): string[] {
  return text
    .split(/\r?\n\s*\r?\n|\r\n|\n/)
    .map((p) => p.trim())
    .filter(Boolean)
}

/**
 * 候选实体抽取：多通道召回 + 词频排序。
 * 通道：标题 / 加粗 / 书名号 / 中文 n-gram / 拉丁词
 */
export function extractEntities(doc: SourceDoc, options: ExtractOptions = {}): AlchemyEntity[] {
  const opt = { ...DEFAULTS, ...options }
  const found = new Map<string, AlchemyEntity>()
  const add = (name: string, source: AlchemyEntity['source'], boost = 0) => {
    const clean = name.trim().replace(/^[「『《"'"']+|[」』》"'"']+$/g, '')
    if (clean.length < 2 || clean.length > 40) return
    if (CJK_STOP.has(clean) || LATIN_STOP.has(clean.toLowerCase())) return
    if (/^\d+$/.test(clean)) return
    const at = doc.text.indexOf(clean)
    const prev = found.get(clean)
    if (prev) {
      prev.count += 1 + boost
    } else {
      found.set(clean, { name: clean, count: 1 + boost, firstAt: at < 0 ? doc.text.length : at, source })
    }
  }

  // 1. Markdown 标题（强信号，计 3 次）
  for (const line of doc.markdown.split('\n')) {
    const m = line.match(/^#{1,6}\s+(.+?)\s*#*$/)
    if (m) add(m[1].replace(/[*_`]/g, ''), 'heading', 3)
  }
  // 2. 加粗 / 书名号（较强信号）
  for (const m of doc.markdown.matchAll(/\*\*([^*]{2,40})\*\*|__([^_]{2,40})__/g)) add(m[1] || m[2], 'bold', 1)
  for (const m of doc.text.matchAll(/[《「『]([^》」』]{2,40})[》」』]/g)) add(m[1], 'bracket', 1)

  // 3. 中文 n-gram：先按虚词切成词组，再滑动窗口 + 频次
  //    例：「甲方案和乙方案」→ ["甲方案", "乙方案"]，而不是把整串当一个实体
  const cjkRuns = doc.text.match(/[\u4e00-\u9fff]{2,}/g) ?? []
  const ngram = new Map<string, number>()
  const hasParticle = (s: string) => CJK_PARTICLES.some((p) => s.includes(p))
  for (const run of cjkRuns) {
    const segments: string[] = []
    let buf = ''
    for (let i = 0; i < run.length;) {
      const particle = CJK_PARTICLES.find((p) => run.startsWith(p, i))
      if (particle) {
        if (buf.length >= opt.cjkMin) segments.push(buf)
        buf = ''
        i += particle.length
      } else {
        buf += run[i]
        i++
      }
    }
    if (buf.length >= opt.cjkMin) segments.push(buf)
    for (const seg of segments) {
      for (let n = opt.cjkMin; n <= opt.cjkMax; n++) {
        for (let i = 0; i + n <= seg.length; i++) {
          const gram = seg.slice(i, i + n)
          if (CJK_STOP.has(gram) || hasParticle(gram)) continue
          ngram.set(gram, (ngram.get(gram) ?? 0) + 1)
        }
      }
    }
  }
  const rankedGrams = [...ngram.entries()]
    .filter(([, c]) => c >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, opt.maxEntities * 3)
  for (const [gram, count] of rankedGrams) {
    // 若已被更长的词覆盖（频次接近），跳过短词
    const covered = rankedGrams.some(([g, c]) => g.length > gram.length && g.includes(gram) && c >= count * 0.8)
    if (covered) continue
    if (!found.has(gram)) add(gram, 'cjk')
    if (found.has(gram)) found.get(gram)!.count += count - 1
  }

  // 4. 拉丁词（≥3 字符）
  for (const m of doc.text.matchAll(/\b[A-Za-z][A-Za-z0-9+#.-]{2,39}\b/g)) add(m[0], 'latin')

  return [...found.values()]
    .sort((a, b) => b.count - a.count || a.firstAt - b.firstAt)
    .slice(0, opt.maxEntities)
}

/**
 * 关系抽取：三层
 * 1. 标题层级 → belongs（父子标题）
 * 2. 因果/对比信号词 → causal / contrast（同句两实体）
 * 3. 同段共现 → related
 */
export function extractRelations(
  doc: SourceDoc,
  entities: AlchemyEntity[],
  options: ExtractOptions = {},
): AlchemyRelation[] {
  const opt = { ...DEFAULTS, ...options }
  const names = entities.map((e) => e.name)
  const nameSet = new Set(names)
  const out: AlchemyRelation[] = []
  const seen = new Set<string>()
  const push = (source: string, target: string, type: AlchemyRelation['type'], evidence: string, weight: number) => {
    if (source === target || !nameSet.has(source) || !nameSet.has(target)) return
    const [a, b] = [source, target].sort()
    const key = `${a}|${b}|${type}`
    if (seen.has(key)) return
    seen.add(key)
    out.push({ source, target, type, evidence: evidence.slice(0, 160), weight })
  }

  // 1. 标题层级 → belongs（与大纲 level 对应）
  const headings: Array<{ level: number; text: string }> = []
  for (const line of doc.markdown.split('\n')) {
    const m = line.match(/^(#{1,6})\s+(.+?)\s*#*$/)
    if (m) headings.push({ level: m[1].length, text: m[2].replace(/[*_`]/g, '').trim() })
  }
  const stack: Array<{ level: number; text: string }> = []
  for (const h of headings) {
    while (stack.length && stack[stack.length - 1].level >= h.level) stack.pop()
    const parent = stack[stack.length - 1]
    if (parent && nameSet.has(parent.text) && nameSet.has(h.text)) {
      push(parent.text, h.text, 'belongs', `${parent.text} → ${h.text}`, 3)
    }
    stack.push(h)
  }

  // 2 & 3. 句子级：信号词规则 + 共现
  const coOccur = new Map<string, { count: number; evidence: string }>()
  const paragraphs = splitParagraphs(doc.text)
  for (const para of paragraphs) {
    // 按句子计共现（不是按段落）：同段两句各算一次，短文本也能达阈值
    for (const sent of para.split(/[。；;！？\n]/)) {
      if (sent.length < 8) continue
      const inSent = names.filter((n) => sent.includes(n))
      for (let i = 0; i < inSent.length; i++) {
        for (let j = i + 1; j < inSent.length; j++) {
          const [a, b] = [inSent[i], inSent[j]].sort()
          const key = `${a}|${b}`
          const prev = coOccur.get(key)
          if (prev) prev.count++
          else coOccur.set(key, { count: 1, evidence: sent })
        }
      }
    }
    // 按中文句号/分号切句，识别信号词
    for (const sent of para.split(/[。；;！？\n]/)) {
      if (sent.length < 8) continue
      const signal = CAUSAL_WORDS.find((w) => sent.includes(w)) ?? CONTRAST_WORDS.find((w) => sent.includes(w))
      if (!signal) continue
      const type: AlchemyRelation['type'] = CAUSAL_WORDS.includes(signal) ? 'causal' : 'contrast'
      const inSent = names.filter((n) => sent.includes(n))
      for (let i = 0; i < inSent.length; i++) {
        for (let j = i + 1; j < inSent.length; j++) {
          push(inSent[i], inSent[j], type, `${sent.trim()}（${signal}）`, 2)
        }
      }
    }
  }
  for (const [key, v] of coOccur) {
    if (v.count < opt.minCoOccurrence) continue
    const [source, target] = key.split('|')
    push(source, target, 'related', v.evidence, v.count)
  }

  const weightOrder: Record<AlchemyRelation['type'], number> = { belongs: 3, causal: 2, contrast: 2, related: 1 }
  return out
    .sort((a, b) => weightOrder[b.type] - weightOrder[a.type] || b.weight - a.weight)
    .slice(0, opt.maxRelations)
}

/**
 * 知识卡抽取：按段落生成可独立复读的卡片。
 * 过滤过短段/纯列表段，标题取段落内首个实体或首句。
 */
export function extractCards(
  doc: SourceDoc,
  entities: AlchemyEntity[],
  options: ExtractOptions = {},
): AlchemyCard[] {
  const opt = { ...DEFAULTS, ...options }
  const paragraphs = splitParagraphs(doc.text)
  const cards: AlchemyCard[] = []
  const topNames = entities.slice(0, 8).map((e) => e.name)

  paragraphs.forEach((para, idx) => {
    if (cards.length >= opt.maxCards) return
    if (para.length < 24 || para.length > 1200) return
    if (/^\s*[-*+]\s/.test(para) && para.split('\n').length > 4) return
    const firstSentence = para.split(/[。！？\n]/)[0].trim()
    if (firstSentence.length < 6) return
    const titleEntity = topNames.find((n) => firstSentence.includes(n))
    const title = titleEntity ?? firstSentence.slice(0, 32)
    const body = para.length > 600 ? `${para.slice(0, 580)}…` : para
    const tags = topNames.filter((n) => para.includes(n)).slice(0, 5)
    cards.push({
      id: `${doc.id}_c${idx}`,
      title: title.slice(0, 48),
      body,
      tags,
      paragraph: idx,
    })
  })

  return cards
}

/** 一键提取：从 SourceDoc 到完整产物 */
export function alchemize(doc: SourceDoc, options: ExtractOptions = {}): AlchemyArtifacts {
  const outline = extractOutline(doc)
  const entities = extractEntities(doc, options)
  const relations = extractRelations(doc, entities, options)
  const cards = extractCards(doc, entities, options)
  const paragraphs = splitParagraphs(doc.text)
  const hasHeading = doc.markdown.split('\n').some((l) => /^#{1,6}\s/.test(l))
  return {
    outline,
    entities,
    relations,
    cards,
    stats: {
      chars: doc.text.length,
      paragraphs: paragraphs.length,
      headings: outline.filter((it) => it.level < 6).length,
      entityCount: entities.length,
      relationCount: relations.length,
      cardCount: cards.length,
      degraded: !hasHeading && outline.length <= 3,
    },
  }
}
