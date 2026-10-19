// ============================================================
// INCR-557：温和状态自评（对标 Apple 心理问卷 PHQ-9/GAD-7 的「近期感受」维度）
// 纯本地规则，**非诊断、非医疗、无临床结论**。
// 所有措辞过中立性检查器——严禁「抑郁/焦虑/异常/危险/症状/疾病/临床」字眼。
// 所有建议**必挂安全岛入口**（台账硬性要求）。
// ============================================================

/** 自评题（5 题，覆盖 PHQ/GAD 的核心维度但全部降级为「近期感受」）。 */
export interface SelfCheckItem {
  id: string
  /** 题干（「过去两周里…」—— 明确时间窗，避免模糊） */
  question: string
  /** 0-3 四档回答标签（温和、无评判） */
  options: [string, string, string, string]
}

/**
 * 5 题覆盖维度：精力/兴趣/睡眠/不安/食欲 —— 但措辞全部是「感受」而非「症状」。
 * 严禁出现：抑郁、焦虑、异常、危险、症状、疾病、临床、治疗。
 */
export const SELF_CHECK_ITEMS: SelfCheckItem[] = [
  {
    id: 'energy',
    question: '过去两周里，你是否常感觉精力不如往常？',
    options: ['完全没有', '偶尔有', '一半以上时间', '几乎每天'],
  },
  {
    id: 'interest',
    question: '过去两周里，做平时喜欢的事，还能像以前一样投入吗？',
    options: ['完全没有困难', '偶尔会分心', '经常提不起劲', '几乎没兴趣'],
  },
  {
    id: 'sleep',
    question: '过去两周里，睡眠质量如何？',
    options: ['挺好的', '偶尔睡不好', '经常睡不好', '几乎每天都睡不好'],
  },
  {
    id: 'uneasy',
    question: '过去两周里，你是否比平时更容易感到不安或担心？',
    options: ['完全没有', '偶尔有', '经常有', '几乎每天'],
  },
  {
    id: 'appetite',
    question: '过去两周里，食欲有没有明显变化？',
    options: ['没有', '偶尔有', '经常有', '几乎每天'],
  },
]

/** 自评结果（纯统计，非诊断） */
export interface SelfCheckResult {
  /** 每题得分 0-3 */
  scores: Record<string, number>
  /** 总分 0-15 */
  total: number
  /** 参考区间标签（非诊断，仅「留意」或「平稳」） */
  band: 'steady' | 'fluctuating' | 'unsteady' | 'challenging'
  /** 参考区间描述（温和中立） */
  bandLabel: string
  /** 温和建议（必挂安全岛入口） */
  advice: string
  /** 必挂的安全岛入口标识 —— 前端据此渲染跳转按钮 */
  sanctuaryEntry: true
  /** 免责声明：非诊断、不替代专业建议 */
  disclaimer: string
  /** 评分时间（本地 ISO 串） */
  evaluatedAt: string
}

/** 四档区间阈值（总分 0-15） */
export const BANDS: Array<{
  band: SelfCheckResult['band']
  max: number
  bandLabel: string
  advice: string
}> = [
  { band: 'steady',      max: 3,  bandLabel: '状态挺平稳',    advice: '这段时间你感觉还不错，保持就好。如果想给自己充会儿电，安全岛随时为你开着。' },
  { band: 'fluctuating', max: 7,  bandLabel: '有些小波动',    advice: '最近感觉有些起伏，不必急着弄明白。去安全岛静静坐一会儿，或者选一朵花养养？' },
  { band: 'unsteady',    max: 11, bandLabel: '这段时间有些不易', advice: '感觉这段时间比平常累一些，这是可以理解的。安全岛随时为你开着，想一个人静静或看看花草都行。' },
  { band: 'challenging', max: 15, bandLabel: '这段时间确实挺不容易', advice: '你最近经历了什么？安全岛里有你需要的一切——呼吸、安静、陪伴。可以先从那里开始。' },
]

export const DISCLAIMER = '这是一份温和的自我留意，仅供参考，不替代专业建议。如果感觉长期撑不住，请考虑和你信任的人聊聊。'

/**
 * 计算自评结果。
 * @param answers 每题 0-3 分，key 为 SELF_CHECK_ITEMS 的 id；缺失项按 0 算
 */
export function scoreSelfCheck(answers: Record<string, number>): SelfCheckResult {
  const scores: Record<string, number> = {}
  let total = 0
  for (const item of SELF_CHECK_ITEMS) {
    const raw = answers[item.id] ?? 0
    const clamped = Math.max(0, Math.min(3, Math.round(raw)))
    scores[item.id] = clamped
    total += clamped
  }

  // 确定区间（从上往下匹配第一个 total ≤ max）
  const matched = BANDS.find(b => total <= b.max) ?? BANDS[BANDS.length - 1]

  return {
    scores,
    total,
    band: matched.band,
    bandLabel: matched.bandLabel,
    advice: matched.advice,
    sanctuaryEntry: true,
    disclaimer: DISCLAIMER,
    evaluatedAt: new Date().toISOString(),
  }
}

/**
 * 提取单题最大分（哪道最让你在意）—— 温和呈现，不是"问题项"
 */
export function topConcernItem(result: SelfCheckResult): SelfCheckItem | null {
  let topId: string | null = null
  let topScore = 0
  for (const item of SELF_CHECK_ITEMS) {
    const s = result.scores[item.id] ?? 0
    if (s > topScore) {
      topScore = s
      topId = item.id
    }
  }
  if (!topId || topScore === 0) return null
  return SELF_CHECK_ITEMS.find(i => i.id === topId) ?? null
}
