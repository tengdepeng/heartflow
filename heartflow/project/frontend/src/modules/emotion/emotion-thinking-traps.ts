// ============================================================
// INCR-554：思维陷阱识别（对标 Moodnotes CBT 式认知扭曲识别）
// 纯规则引擎：从备注文本识别常见认知扭曲，给出温和重构提问。
// 只呈现不评判、不评分、不贴标签；严守宪法第 4 条。
// ============================================================

export interface ThinkingTrap {
  id: string
  name: string
  description: string
  keywords: string[]
  reframePrompt: string
}

/** 8 类常见思维陷阱（关键词命中，温和提示） */
export const THINKING_TRAPS: ThinkingTrap[] = [
  {
    id: 'catastrophe',
    name: '灾难化',
    description: '把可能的小事放大成最坏结局',
    keywords: ['完蛋', '毁了', '没救', '彻底', '崩', '完了', '最差', '撑不住'],
    reframePrompt: '最坏的情况真的会发生吗？更可能的结果是什么？',
  },
  {
    id: 'blackwhite',
    name: '非黑即白',
    description: '用全或无的方式看事',
    keywords: ['总是', '从不', '全都', '一点都', '完全', '一无是处', '没用'],
    reframePrompt: '有没有介于两极之间的中间地带？',
  },
  {
    id: 'mindread',
    name: '读心',
    description: '断定别人在负面评价自己',
    keywords: ['他肯定', '别人都以为', '他们一定', '肯定嫌', '觉得我'],
    reframePrompt: '你是在猜测，还是真的听到了？有没有别的解释？',
  },
  {
    id: 'overgeneralize',
    name: '以偏概全',
    description: '一次不顺就当成总是如此',
    keywords: ['每次都', '一直都', '又来了', '永远', '总是这样'],
    reframePrompt: '这一次能代表全部吗？有没有反例？',
  },
  {
    id: 'should',
    name: '应该式',
    description: '用「应该/必须」苛责自己',
    keywords: ['应该', '必须', '不该', '怎么能', '凭什么', '本来就该'],
    reframePrompt: '这个「应该」是谁定的？如果朋友这样，你会这样要求他吗？',
  },
  {
    id: 'emotionreason',
    name: '情绪化推理',
    description: '把感受当成事实',
    keywords: ['我感觉', '所以我就是', '肯定是因为我', '一定是我'],
    reframePrompt: '感觉是真的，但它等于事实吗？',
  },
  {
    id: 'label',
    name: '贴标签',
    description: '用一句话定义自己',
    keywords: ['我真没用', '我就是', '我太', '废物', '失败', '没出息'],
    reframePrompt: '这是一时的状态，还是你整个人的定义？',
  },
  {
    id: 'discount',
    name: '否定正面',
    description: '把好事说成不算数',
    keywords: ['不算', '只是运气', '没什么', '碰巧', '不值一提'],
    reframePrompt: '如果它真的不重要，为什么你心里会记得？',
  },
]

/** 从文本中识别命中的思维陷阱（去重，最多返回 3 个） */
export function detectThinkingTraps(text: string): ThinkingTrap[] {
  if (!text || typeof text !== 'string') return []
  const hits = new Map<string, ThinkingTrap>()
  for (const trap of THINKING_TRAPS) {
    for (const kw of trap.keywords) {
      if (text.includes(kw)) {
        hits.set(trap.id, trap)
        break
      }
    }
  }
  return [...hits.values()].slice(0, 3)
}

/** 取命中陷阱的温和重构提问 */
export function reframePrompts(traps: ThinkingTrap[]): string[] {
  return traps.map(t => t.reframePrompt)
}
