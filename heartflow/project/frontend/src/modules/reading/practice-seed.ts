// ============================================================
// 阅览殿 · 读后成习（书 + 视频 → 可持续练习计划）
// ------------------------------------------------------------
// 把「书录内容」和「收藏的视频」聚合成一个可执行的练习种子，
// 再由幕僚即时生成推荐对话。借鉴用户提出的「八段锦书 + 站桩视频
// → 自动生成练习计划」场景，但严格遵守两条项目纪律：
//
//   1) 宪法「记录简化原则」：幕僚对话不落盘，全部即时生成；
//      本模块零 KV、零 IO，输入全部由调用方注入。
//   2) almanac「无把握一律 DEFER，不臆造权威」：内置的是
//      通用安全提示模板，明确标注「通用提示、非个体医嘱」，
//      绝不冒充已核对权威；未给出来源的口径一律进入 deferred。
//
// 长的计划不硬编码具体病症建议，只产出「渐进式时长 + 节奏 + 提醒」，
// 真正的医学口径留给可注入的 guidance（由有来源的数据源提供）。
// ============================================================

import { getLocalDateKey } from '../../utils/time'

/** 可被聚合的书（只读最小形状，避免耦合完整 Book） */
export interface IPracticeBook {
  id: string
  title: string
  tags?: string[]
  quotes?: { text: string }[]
}

/** 可被聚合的视频书签（复用 bookmarks 的 content_type=video） */
export interface IPracticeVideo {
  id: string
  title: string
  content_type?: string
  tags?: string[]
  created_at?: string
  note?: string
}

/** 练习主题（关键词 → 主题；可扩展，不写死诊疗结论） */
export interface IPracticeTopic {
  id: string
  label: string
  /** 命中任一关键词即归入该主题（大小写不敏感、子串匹配） */
  keywords: string[]
  /** 通用安全提示（非医嘱），每条带可选来源标注 */
  safety: { text: string; source?: string }[]
}

/** 内置主题词典：只做「归类 + 通用安全提醒」，不给个体诊疗建议 */
export const PRACTICE_TOPICS: IPracticeTopic[] = [
  {
    id: 'baduanjin',
    label: '八段锦 / 站桩',
    keywords: ['八段锦', '站桩', '桩功', 'baduanjin', 'zhan zhuang'],
    safety: [
      { text: '初学从短时、少量开始，以练后微热舒畅为度，不硬撑。', source: '通用运动安全提示' },
      { text: '膝盖不超脚尖、不内扣；关节刺痛立即停止。', source: '通用运动安全提示' },
      { text: '结束前慢走几步再坐下；过饱或空腹都不练。', source: '通用运动安全提示' },
      {
        text: '有严重心脑血管问题、骨关节病急性期或正在发热，先问医生再练。',
        source: '通用运动安全提示',
      },
    ],
  },
  {
    id: 'stretch',
    label: '拉伸 / 柔韧',
    keywords: ['拉伸', '柔韧', '瑜伽', '筋骨', 'stretch', 'yoga'],
    safety: [
      { text: '拉伸到轻微紧绷即可，出现刺痛或麻木立即停。', source: '通用运动安全提示' },
      { text: '不借助爆发力压腿，避免冷身硬拉。', source: '通用运动安全提示' },
    ],
  },
  {
    id: 'breathing',
    label: '呼吸 / 冥想',
    keywords: ['呼吸', '冥想', '正念', '静坐', 'breath', 'meditation'],
    safety: [
      { text: '自然呼吸，不刻意憋气；头晕就停下来。', source: '通用运动安全提示' },
      { text: '有严重心肺疾病或惊恐发作史，先问医生再练。', source: '通用运动安全提示' },
    ],
  },
]

/** DEFER 项：提醒 + 可核对来源；不把没核实的口径写成事实 */
export interface IPracticeDeferredItem {
  text: string
  source: string
  url?: string
}

export interface IPracticeSeed {
  topicId: string
  topicLabel: string
  /** 命中的书 id/title */
  books: { id: string; title: string }[]
  /** 命中的视频 id/title（最近在前） */
  videos: { id: string; title: string; when: string }[]
  /** 通用安全提示（带来源标注） */
  safety: { text: string; source?: string }[]
  /** 无法给出具体口径时进入的待定项（DEFER，不臆造） */
  deferred: IPracticeDeferredItem[]
}

/**
 * DEFER 来源按主题配置，避免把八段锦来源误挂到拉伸/呼吸主题。
 * 只摘取已核对的公开口径；个体化剂量仍保留 DEFER，不代医嘱。
 */
const DEFERRED_BY_TOPIC: Record<string, IPracticeDeferredItem[]> = {
  baduanjin: [
    {
      text: '具体时长与频率需按个人身体情况确定，此处不代医嘱。',
      source: '人民日报/人民网《动静相宜，八段锦这样练》（2026-10-15，链接《八段锦》团体标准）：初学者每日先 1 遍，适应后增至 2 遍；有基础者每天 2 遍、时长不少于 30 分钟；每周不少于 3 天。',
      url: 'https://app.people.cn/h5/detail/normal/7049417451357184',
    },
    {
      text: '视频内的具体口径未逐条核实，链接仅作线索，不作为依据。',
      source: '国家体育总局《八段锦有了团体标准》（2026-06-03，转自《中国体育报》）：慢性病群体切勿把健身气功视为药物和临床治疗的替代品；人民日报/人民网（2026-10-15）：运动负荷按自身具体情况确定。',
      url: 'https://www.sport.gov.cn/n20001280/n20001265/n20066978/c29671881/content.html',
    },
  ],
  stretch: [
    {
      text: '具体时长与频率需按个人身体情况确定，此处不代医嘱。',
      source: '国家体育总局《全民健身指南》：初期每次 10–20 分钟逐渐增至 30–40 分钟、3 天/周逐渐增至 5 天/周；牵拉练习有利于提高柔韧性。',
      url: 'https://www.sport.gov.cn/n315/n20067006/c20324479/content.html',
    },
    {
      text: '视频内的具体口径未逐条核实，链接仅作线索，不作为依据。',
      source: '国家体育总局《全民健身指南》解读：强度过小没有明显效果，强度过大可能造成运动伤害；可根据自身情况科学调整运动强度。',
      url: 'https://www.sport.gov.cn/n10503/c819330/content.html',
    },
  ],
  breathing: [
    {
      text: '具体时长与频率需按个人身体情况确定，此处不代医嘱。',
      source: '国家体育总局《健身气功的呼吸方法及习练要领》：吸气呼气要轻松缓慢、留有余地，不可强吸硬呼；屏气止气不可过于用力或拖长时间。',
      url: 'https://www.sport.gov.cn/qgzx/n5407/c862470/content.html',
    },
    {
      text: '视频内的具体口径未逐条核实，链接仅作线索，不作为依据。',
      source: '国家卫生健康委员会在线访谈：深呼吸等方式可帮助平静；焦虑、紧张等超过两周建议咨询专业机构。',
      url: 'https://www.nhc.gov.cn/wjw/zxft/hdjl_zxft_detail.shtml?id=b7c3088e59c74498863ae98df0e672a1',
    },
  ],
}

const DEFAULT_DEFERRED: IPracticeDeferredItem[] = [
  {
    text: '具体时长与频率需按个人身体情况确定，此处不代医嘱。',
    source: '国家体育总局《全民健身指南》解读：运动强度可根据自身情况科学调整。',
    url: 'https://www.sport.gov.cn/n10503/c819330/content.html',
  },
  {
    text: '视频内的具体口径未逐条核实，链接仅作线索，不作为依据。',
    source: 'Heartflow 项目纪律：权威口径无把握一律 DEFER，不臆造。',
  },
]

/** 判断标题/标签是否命中主题关键词 */
export function matchesTopic(topic: IPracticeTopic, text: string): boolean {
  const s = (text ?? '').toLowerCase()
  return topic.keywords.some(k => s.includes(k.toLowerCase()))
}

/**
 * 由书 + 视频聚合练习种子。
 * - 空输入返回 null（零行为变化）
 * - 未命中任何主题返回 null（不硬凑）
 * - 具体时长/个体化口径不产出，进 deferred
 */
export function buildPracticeSeed(
  books: IPracticeBook[],
  videos: IPracticeVideo[],
  topics: IPracticeTopic[] = PRACTICE_TOPICS,
): IPracticeSeed | null {
  const hitBooks = (books ?? []).filter(b =>
    topics.some(t => matchesTopic(t, b.title) || (b.tags ?? []).some(tag => matchesTopic(t, tag))))
  const hitVideos = (videos ?? []).filter(v =>
    v.content_type === 'video' &&
    topics.some(t => matchesTopic(t, v.title) || (v.tags ?? []).some(tag => matchesTopic(t, tag))))

  if (!hitBooks.length && !hitVideos.length) return null

  // 取命中最多的主题；并列时取 topics 顺序靠前者（确定性）
  const scores = topics.map(t => ({
    topic: t,
    score: hitBooks.filter(b => matchesTopic(t, b.title) || (b.tags ?? []).some(tag => matchesTopic(t, tag))).length
      + hitVideos.filter(v => matchesTopic(t, v.title) || (v.tags ?? []).some(tag => matchesTopic(t, tag))).length,
  }))
  const best = scores.filter(s => s.score > 0).sort((a, b) => b.score - a.score)[0].topic

  const sortedVideos = hitVideos
    .slice()
    .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))

  return {
    topicId: best.id,
    topicLabel: best.label,
    books: hitBooks.map(b => ({ id: b.id, title: b.title })),
    videos: sortedVideos.map(v => ({
      id: v.id, title: v.title, when: (v.created_at ?? '').slice(0, 10),
    })),
    safety: best.safety,
    deferred: DEFERRED_BY_TOPIC[best.id] ?? DEFAULT_DEFERRED,
  }
}

/** 可持续计划：渐进式节奏，不含具体医疗剂量 */
export interface IPracticePlanStep {
  phase: number
  label: string
  /** 建议时长描述（通用、非负、可按需调整） */
  durationHint: string
  cadence: string
}

export function buildProgressivePlan(seed: IPracticeSeed): IPracticePlanStep[] {
  if (!seed) return []
  return [
    { phase: 1, label: '起步', durationHint: '从很短的一段开始，练完微热即可', cadence: '每天 1 次，先建立习惯' },
    { phase: 2, label: '适应', durationHint: '比起步略长，保持舒展不硬撑', cadence: '每天 1 次，稳定一周' },
    { phase: 3, label: '日常', durationHint: '按身体状态维持在舒适时长', cadence: '每天 1–2 次，成为日常' },
  ]
}

/**
 * 把收藏日期说成人话：今天 / 昨天 / 12 月 10 日。
 * 输入是 seed 里已归一化的本地日期键 YYYY-MM-DD，按本地时间比较，不臆造「昨天」。
 */
export function formatCollectedDay(when: string, now: Date = new Date()): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(when ?? '')) return ''
  if (when === getLocalDateKey(now)) return '今天'
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  if (when === getLocalDateKey(yesterday)) return '昨天'
  const [, m, d] = when.split('-')
  return `${Number(m)} 月 ${Number(d)} 日`
}

/**
 * 幕僚推荐对话：即时生成，不落盘。
 * stance 固定「陪伴 + 提醒」，不评价用户、不冒充医生、不越界声称「核对过」。
 */
export function composeAdvisorNudge(seed: IPracticeSeed | null, now: Date = new Date()): string {
  if (!seed) return ''
  const latest = seed.videos[0]
  const day = latest ? formatCollectedDay(latest.when, now) : ''
  const anchor = latest
    ? `${day ? `你${day}收藏的` : '你最近收藏的'}「${latest.title}」`
    : `你书架上关于「${seed.topicLabel}」的内容`
  const safety = seed.safety.map(s => `· ${s.text}`).join('\n')
  return [
    `${anchor}，我按主题把书和这条视频放在一起看了。`,
    '以下是通用安全提示，不是针对你的医嘱；视频里的具体说法我只当线索，没逐条核实。',
    safety,
    '需要的话，我可以陪你把通用节奏排成容易坚持的一周。',
  ].join('\n')
}
