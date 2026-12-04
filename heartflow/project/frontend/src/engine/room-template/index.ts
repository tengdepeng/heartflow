// ============================================================
// 房间模板市场引擎 · 对标 #7/#8 深度填充
// ------------------------------------------------------------
// Heartflow 内置的本地模板库 —— 每个房间一个模板包，用户按需
// "吸取"到自己的本地存储。纯本地，零网络请求（宪法第 1 条合规）。
//
// 模板内容（每房间一个 RoomTemplate）：
//   - presetNotes: 预设笔记骨架（标题 + 内容 + [[双链]] + tags）
//   - checkinQuestions: 签到模板（每日 / 每周 / 特定房间的提问）
//   - suggestedGoals: 推荐关联 goal（用于留光阁自动关联）
//   - moodKeywords: 氛围关键词（用于 search / classify 分类引导）
//   - suggestedEngines: 推荐 engine（focus-score / checkin / link ...）
//   - adjacentHints: 推荐邻接房间（引导图谱连接）
//   - roomRitual: 房间仪式（进入房间时的引导 / 问候语）
//
// 两层模板：
//   A. 手写深度模板：主链路 + 核心世界房间（约 20 个）
//   B. 通用骨架模板：剩余房间，基于 room-graph 的 domain/group 自动推断
// ============================================================

import {
  getAllRooms,
  type RoomDomain,
  type RoomGroup,
} from '../room-graph'

// ============================================================
// 类型定义
// ============================================================

export interface PresetNote {
  title: string
  /** 骨架内容，支持 [[双链]] 占位符（如 [[anchor]] / [[garden]]） */
  skeleton: string
  tags: string[]
}

export interface RoomRitual {
  /** 进入房间时的一句话引导 */
  greeting: string
  /** 推荐的操作序列（轻量 checklist） */
  quickStart: string[]
}

export interface RoomTemplate {
  roomId: string
  /** 模板显示名（可与房间名不同） */
  displayName: string
  /** 一句话 tagline */
  tagline: string
  /** 对应房间领域（七领域） */
  domain: RoomDomain
  /** 对应物理分组（四分组） */
  group: RoomGroup
  /** 模板类型标签（让用户筛选：reflection / planning / tracking / knowledge / system） */
  flavor: 'reflection' | 'planning' | 'tracking' | 'knowledge' | 'system' | 'ritual' | 'creative'
  presetNotes: PresetNote[]
  checkinQuestions: string[]
  suggestedGoals: string[]
  moodKeywords: string[]
  suggestedEngines: string[]
  adjacentHints: string[]
  roomRitual: RoomRitual
}

// ============================================================
// 手写深度模板（22 个核心房间）
// ============================================================

const HANDWRITTEN_TEMPLATES: Record<string, RoomTemplate> = {
  // ---------- 主链路 ----------
  home: {
    roomId: 'home',
    displayName: '心流 · 万有引力',
    tagline: '一切的开始。从静场走入你的殿堂。',
    domain: 'inward',
    group: 'gravity',
    flavor: 'ritual',
    presetNotes: [
      { title: '静场日记', skeleton: '# 今日静场\n\n> 深呼吸三次。此刻在哪个房间？\n\n## 此刻的感受\n- \n\n## 今天最重要的一件事\n- \n\n[[anchor]] [[timeline]]', tags: ['静场', '每日'] },
    ],
    checkinQuestions: [
      '此刻最清晰的感受是什么？',
      '今天有多少时间在主链路上？',
      '今天想锚定哪个念头？',
    ],
    suggestedGoals: ['建立每日心流仪式', '连续 30 天打卡', '完成一次深度复盘'],
    moodKeywords: ['静', '呼吸', '此刻', '觉察', '心流'],
    suggestedEngines: ['checkin', 'focus-score'],
    adjacentHints: ['home-space', 'anchor', 'garden', 'timeline'],
    roomRitual: { greeting: '欢迎回家。深呼吸三次。这里是万有引力的中心。', quickStart: ['读一页静场日记', '做一次 30 秒呼吸', '写下此刻的感受'] },
  },
  'home-space': {
    roomId: 'home-space',
    displayName: '家 · 情感原点',
    tagline: '从这里走向所有房间，也从所有房间回到这里。',
    domain: 'outward',
    group: 'gravity',
    flavor: 'ritual',
    presetNotes: [
      { title: '家庭相册', skeleton: '# 家的模样\n\n## 成员\n- \n\n## 最近一次相聚\n- \n\n## 想做但还没做的事\n- \n\n[[relations]] [[roots]]', tags: ['家', '家庭', '关系'] },
    ],
    checkinQuestions: ['今天想和谁联系？', '家里有什么需要关注的？'],
    suggestedGoals: ['每周家庭时间', '和老友保持联系'],
    moodKeywords: ['家', '温暖', '归属', '原点'],
    suggestedEngines: ['checkin'],
    adjacentHints: ['home', 'roots', 'relations'],
    roomRitual: { greeting: '家是情感的原点。离开和回来都从这里开始。', quickStart: ['看看最近的家人笔记', '写一条感恩'] },
  },
  timeline: {
    roomId: 'timeline',
    displayName: '时间线枢纽',
    tagline: '结晶与回看。时间在这里凝固。',
    domain: 'time',
    group: 'main-path',
    flavor: 'tracking',
    presetNotes: [
      { title: '今日切片', skeleton: '# {date}\n\n## 今日心锚\n-\n\n## 专注流水\n-\n\n## 情绪花束\n-\n\n[[anchor]] [[garden]]', tags: ['时间', '切片', '每日'] },
      { title: '周结', skeleton: '# {week} 周结\n\n## 本周专注时长\n-\n\n## 情绪曲线\n-\n\n## 最有价值的 3 件事\n1.\n2.\n3.\n\n## 下周锚点\n-\n\n[[growth-garden]] [[goals]]', tags: ['周结', '复盘', '成长'] },
    ],
    checkinQuestions: ['今天的时间用在哪里了？', '本周专注目标完成多少？'],
    suggestedGoals: ['每天写时间切片', '每周做一次周结'],
    moodKeywords: ['时间', '结晶', '流逝', '凝固', '回看'],
    suggestedEngines: ['focus-score', 'checkin', 'link'],
    adjacentHints: ['anchor', 'archive', 'worklog'],
    roomRitual: { greeting: '时间在这里凝固。看看今天的切片。', quickStart: ['写今日切片', '检查专注流水', '回看昨日'] },
  },
  anchor: {
    roomId: 'anchor',
    displayName: '逐日心锚',
    tagline: '把念头安放。每天一个锚点。',
    domain: 'inward',
    group: 'main-path',
    flavor: 'reflection',
    presetNotes: [
      { title: '今日锚点', skeleton: '# 今日锚点 · {date}\n\n## 一句话锚定\n> \n\n## 背后的念头\n- \n\n## 和昨天的锚点有什么关系？\n- \n\n[[timeline]] [[goals]]', tags: ['锚点', '每日', '念头'] },
    ],
    checkinQuestions: ['今天想锚定什么？', '这个念头和昨天有什么关联？'],
    suggestedGoals: ['连续 30 天锚点', '锚点形成闭环'],
    moodKeywords: ['锚', '定', '念头', '安放', '根'],
    suggestedEngines: ['checkin', 'link'],
    adjacentHints: ['timeline', 'goals', 'garden'],
    roomRitual: { greeting: '每天一个锚点。你今天想安放什么念头？', quickStart: ['写下一句话锚定', '链接昨日锚点', '检查是否形成闭环'] },
  },
  garden: {
    roomId: 'garden',
    displayName: '情绪花房',
    tagline: '花开有时。每朵情绪都是一朵花。',
    domain: 'inward',
    group: 'main-path',
    flavor: 'reflection',
    presetNotes: [
      { title: '今日花束', skeleton: '# 今日花束 · {date}\n\n## 今天开了哪些花？\n| 情绪 | 浓度 | 触发源 |\n|------|------|--------|\n|      |      |        |\n\n## 最值得记住的一朵\n> \n\n## 需要修剪的枝叶\n> \n\n[[anchor]] [[sanctuary]]', tags: ['情绪', '花房', '每日'] },
    ],
    checkinQuestions: ['今天开了哪朵花？', '需要修剪什么枝叶？'],
    suggestedGoals: ['识别 7 种以上情绪', '情绪 journal 连续 30 天'],
    moodKeywords: ['情绪', '花', '感受', '开', '谢', '浓', '淡'],
    suggestedEngines: ['checkin', 'classify', 'link'],
    adjacentHints: ['anchor', 'sanctuary', 'touchpoints'],
    roomRitual: { greeting: '花开有时。今天的情绪是什么花？', quickStart: ['记录今天的情绪花束', '检查情绪浓度分布', '链接触发源'] },
  },
  sanctuary: {
    roomId: 'sanctuary',
    displayName: '安全岛',
    tagline: '静默庇护。暂停与恢复的地方。',
    domain: 'system',
    group: 'system',
    flavor: 'ritual',
    presetNotes: [
      { title: '进入安全岛', skeleton: '# 安全岛 · {date}\n\n> 暂停。什么都不做。\n\n## 此刻的身体感受\n- \n\n## 如果有一句话想说\n> \n\n## 离开前\n- 我准备好回到主链路了吗？\n\n[[garden]] [[body]]', tags: ['安全岛', '休息', '恢复'] },
    ],
    checkinQuestions: ['为什么来安全岛？', '身体哪里需要被照顾？'],
    suggestedGoals: ['每周至少进一次安全岛', '学会 3 种暂停方式'],
    moodKeywords: ['安静', '安全', '庇护', '暂停', '恢复'],
    suggestedEngines: ['checkin'],
    adjacentHints: ['garden', 'body', 'movement'],
    roomRitual: { greeting: '欢迎来到安全岛。在这里你什么都不用做。', quickStart: ['3 次深呼吸', '扫描身体感受', '写一句话', '准备离开'] },
  },
  // ---------- 世界空间核心 ----------
  goals: {
    roomId: 'goals',
    displayName: '留光阁',
    tagline: '目标体系。留光存志。',
    domain: 'inward',
    group: 'world',
    flavor: 'planning',
    presetNotes: [
      { title: '年度光', skeleton: '# 年度光 · {year}\n\n## 今年想成为什么样的人？\n> \n\n## 3 个支柱目标\n1. \n2. \n3. \n\n## 季度拆解\nQ1:\nQ2:\nQ3:\nQ4:\n\n[[growth-garden]] [[worklog]]', tags: ['目标', '年度', '规划'] },
      { title: '当前光', skeleton: '# 当前光 · {quarter}\n\n## 本季度 3 个核心目标\n1. \n2. \n3. \n\n## 每周锚点\n- \n\n## 和主链路的连接\n[[anchor]] [[timeline]]\n\n[[workhub]]', tags: ['目标', '季度', '拆解'] },
    ],
    checkinQuestions: ['目标和当前锚点对齐吗？', '最近的进展是什么？'],
    suggestedGoals: ['建立目标体系', '每季度做一次 review', '目标与主链路打通'],
    moodKeywords: ['光', '志', '目标', '方向', '留'],
    suggestedEngines: ['checkin', 'focus-score', 'link'],
    adjacentHints: ['anchor', 'workhub', 'worklog', 'unfinished'],
    roomRitual: { greeting: '留光阁。你的志向在这里被凝固成光。', quickStart: ['检查当前季度目标', '链接到今日锚点', '更新进展'] },
  },
  worklog: {
    roomId: 'worklog',
    displayName: '更漏',
    tagline: '专注日志。时间流水。',
    domain: 'work',
    group: 'world',
    flavor: 'tracking',
    presetNotes: [
      { title: '工作周', skeleton: '# {week} · 更漏\n\n## 专注流水\n| 日期 | 时长 | 任务 | 感受 |\n|------|------|------|------|\n|      |      |      |      |\n\n## 本周高光\n- \n\n## 需要调整的节奏\n- \n\n[[goals]] [[scar]]', tags: ['工作', '专注', '更漏'] },
    ],
    checkinQuestions: ['今天在更漏里待了多久？', '和目标对齐吗？'],
    suggestedGoals: ['每天 4 小时深度专注', '记录每周高光'],
    moodKeywords: ['专注', '工作', '时间', '流水', '更漏'],
    suggestedEngines: ['focus-score', 'checkin', 'link'],
    adjacentHints: ['goals', 'scar', 'craft', 'career', 'rest'],
    roomRitual: { greeting: '更漏。时间在流淌。今天在这里待了多久？', quickStart: ['写今日专注记录', '检查本周趋势', '链接到目标'] },
  },
  garden_ritual: { // 复用 garden 的仪式
    roomId: 'rest',
    displayName: '息壤',
    tagline: '工作间歇与休假。呼吸与生长。',
    domain: 'body',
    group: 'world',
    flavor: 'ritual',
    presetNotes: [
      { title: '歇一会儿', skeleton: '# 息壤 · {date}\n\n## 我休息的方式是\n- \n\n## 休息前后的感受对比\n| 之前 | 之后 |\n|------|------|\n|      |      |\n\n## 下一次休息在什么时候？\n-\n\n[[garden]] [[body]]', tags: ['休息', '呼吸', '恢复'] },
    ],
    checkinQuestions: ['上一次休息是什么时候？', '身体需要什么？'],
    suggestedGoals: ['每 45 分钟休息 5 分钟', '每周至少半天完全休息'],
    moodKeywords: ['休息', '呼吸', '生长', '间歇', '恢复'],
    suggestedEngines: ['checkin'],
    adjacentHints: ['worklog', 'garden', 'body'],
    roomRitual: { greeting: '息壤。在这里呼吸。', quickStart: ['做 3 次深呼吸', '活动身体', '喝一杯水'] },
  },
  reading: {
    roomId: 'reading',
    displayName: '阅览殿',
    tagline: '书卷与摘录。知识的接引。',
    domain: 'knowledge',
    group: 'world',
    flavor: 'knowledge',
    presetNotes: [
      { title: '当前在读', skeleton: '# 当前在读\n\n## 《书名》\n\n### 为什么读这本书？\n>\n\n### 最有共鸣的段落\n> \n\n### 想链接到哪个已有知识？\n[[knowledge]] [[dictionary]] [[wisdom]]', tags: ['阅读', '书', '摘录'] },
      { title: '概念卡片', skeleton: '# 概念：{term}\n\n> 来自：《XX》第 Y 页\n\n## 定义\n>\n\n## 和其他概念的关系\n- [[concept-a]]\n- [[concept-b]]\n\n## 这个概念改变了我什么？\n>\n\n[[dictionary]] [[knowledge]]', tags: ['概念', '卡片', '知识'] },
    ],
    checkinQuestions: ['最近读了什么？', '哪个概念让你停下来了？'],
    suggestedGoals: ['每月至少一本深度阅读', '每本书做至少 3 张概念卡'],
    moodKeywords: ['书', '阅读', '摘录', '知识', '纸', '安静'],
    suggestedEngines: ['link', 'classify'],
    adjacentHints: ['knowledge', 'dictionary', 'wisdom', 'bookmarks'],
    roomRitual: { greeting: '阅览殿。请慢翻一页。', quickStart: ['看一眼当前在读', '写一条摘录', '链接到已有知识'] },
  },
  knowledge: {
    roomId: 'knowledge',
    displayName: '经略阁',
    tagline: '知识体系。系统化学习。',
    domain: 'knowledge',
    group: 'world',
    flavor: 'knowledge',
    presetNotes: [
      { title: '知识地图', skeleton: '# {主题} 知识地图\n\n## 核心概念\n1. [[concept-1]] — \n2. [[concept-2]] — \n\n## 分支\n- 子主题 A：\n- 子主题 B：\n\n## 未回答的问题\n- \n\n[[dictionary]] [[reading]] [[wisdom]]', tags: ['知识', '体系', '地图'] },
    ],
    checkinQuestions: ['当前在建构哪张地图？', '哪个分支需要填补？'],
    suggestedGoals: ['为 3 个核心主题建知识地图', '每月更新一次地图'],
    moodKeywords: ['知识', '体系', '地图', '脉络', '结构'],
    suggestedEngines: ['link', 'classify', 'search'],
    adjacentHints: ['reading', 'dictionary', 'wisdom'],
    roomRitual: { greeting: '经略阁。知识的脉络在这里。', quickStart: ['检查当前地图', '填补一个空白', '链接到新概念'] },
  },
  relations: {
    roomId: 'relations',
    displayName: '羁绊之厅',
    tagline: '人物关系。羁绊编织。',
    domain: 'outward',
    group: 'world',
    flavor: 'reflection',
    presetNotes: [
      { title: '一个重要的人', skeleton: '# {name}\n\n## 我们的羁绊\n> \n\n## 最近一次深度交流\n> \n\n## 我想对 TA 说的话\n>\n\n## [[advisors]] 怎么看这段关系？\n\n[[roots]]', tags: ['关系', '人', '羁绊'] },
    ],
    checkinQuestions: ['最近想和谁联系？', '有什么羁绊需要重新编织？'],
    suggestedGoals: ['每周深度交流一次', '维护重要关系的密度'],
    moodKeywords: ['人', '关系', '羁绊', '连接', '靠近'],
    suggestedEngines: ['checkin', 'link'],
    adjacentHints: ['roots', 'advisors', 'exchange'],
    roomRitual: { greeting: '羁绊之厅。谁在你心上？', quickStart: ['看一眼重要的人', '写一句话给 TA', '链接到根脉'] },
  },
  body: {
    roomId: 'body',
    displayName: '身体温室',
    tagline: '生命节律。身体养护。',
    domain: 'body',
    group: 'world',
    flavor: 'tracking',
    presetNotes: [
      { title: '身体日志', skeleton: '# 身体日志 · {date}\n\n## 今天身体的状态\n> \n\n## 需要养护的部位\n- \n\n## 节律检查\n| 项 | 状态 |\n|----|------|\n| 睡眠 |      |\n| 水  |      |\n| 运动 |      |\n\n[[movement]] [[body-wisdom]] [[rest]]', tags: ['身体', '养护', '节律'] },
    ],
    checkinQuestions: ['今天身体最想要什么？', '节律有没有被打破？'],
    suggestedGoals: ['连续 30 天身体日志', '建立 3 个养护习惯'],
    moodKeywords: ['身体', '呼吸', '节律', '养护', '感觉'],
    suggestedEngines: ['checkin', 'focus-score'],
    adjacentHints: ['movement', 'body-wisdom', 'rest'],
    roomRitual: { greeting: '身体温室。你的身体今天想对你说什么？', quickStart: ['做一次身体扫描', '记录节律', '选择一种养护方式'] },
  },
  sanctuary_ritual: {
    roomId: 'sanctuary',
    displayName: '安全岛',
    tagline: '静默庇护。暂停与恢复的地方。',
    domain: 'system',
    group: 'system',
    flavor: 'ritual',
    presetNotes: [
      { title: '进入安全岛', skeleton: '# 安全岛 · {date}\n\n> 暂停。什么都不做。\n\n## 此刻的身体感受\n- \n\n## 如果有一句话想说\n> \n\n## 离开前\n- 我准备好回到主链路了吗？\n\n[[garden]] [[body]]', tags: ['安全岛', '休息', '恢复'] },
    ],
    checkinQuestions: ['为什么来安全岛？', '身体哪里需要被照顾？'],
    suggestedGoals: ['每周至少进一次安全岛', '学会 3 种暂停方式'],
    moodKeywords: ['安静', '安全', '庇护', '暂停', '恢复'],
    suggestedEngines: ['checkin'],
    adjacentHints: ['garden', 'body', 'movement'],
    roomRitual: { greeting: '欢迎来到安全岛。在这里你什么都不用做。', quickStart: ['3 次深呼吸', '扫描身体感受', '写一句话', '准备离开'] },
  },
  // ---------- 知识与创造 ----------
  'word-mirror': {
    roomId: 'word-mirror',
    displayName: '字镜阁',
    tagline: '文字镜像。表达与反思。',
    domain: 'knowledge',
    group: 'world',
    flavor: 'creative',
    presetNotes: [
      { title: '镜像时刻', skeleton: '# 镜像时刻 · {date}\n\n## 今天最想表达的\n>\n\n## 如果换一种说法\n>\n\n## 哪个词让我停下来了？\n>\n\n[[wisdom]] [[parallel]]', tags: ['表达', '反思', '文字'] },
    ],
    checkinQuestions: ['今天想表达什么？', '语言准确吗？'],
    suggestedGoals: ['每天写 100 字自由书写', '每周一次深度表达'],
    moodKeywords: ['表达', '文字', '反思', '镜像', '语言'],
    suggestedEngines: ['checkin', 'link'],
    adjacentHints: ['wisdom', 'parallel'],
    roomRitual: { greeting: '字镜阁。说出来的和藏起来的，哪个更真？', quickStart: ['写 10 分钟', '读一遍', '改一处'] },
  },
  wisdom: {
    roomId: 'wisdom',
    displayName: '知微阁',
    tagline: '见微知著。智慧沉淀。',
    domain: 'knowledge',
    group: 'world',
    flavor: 'knowledge',
    presetNotes: [
      { title: '一个洞察', skeleton: '# 洞察：{topic}\n\n## 触发性事件\n>\n\n## 深层模式\n>\n\n## 和过去的洞察有什么关联？\n- [[old-insight-1]]\n- [[old-insight-2]]\n\n## 这个洞察改变了我什么？\n>\n\n[[cognition]] [[word-mirror]]', tags: ['洞察', '模式', '智慧'] },
    ],
    checkinQuestions: ['最近有什么洞察？', '这个洞察让你做了什么不同的选择？'],
    suggestedGoals: ['每月至少 3 个洞察', '建立洞察回溯系统'],
    moodKeywords: ['洞察', '模式', '见微', '知著', '智慧'],
    suggestedEngines: ['link', 'checkin'],
    adjacentHints: ['cognition', 'word-mirror', 'knowledge'],
    roomRitual: { greeting: '知微阁。微小的变化里藏着模式。', quickStart: ['写一个洞察', '链接过去的洞察', '追踪后续影响'] },
  },
  cognition: {
    roomId: 'cognition',
    displayName: '释光阁',
    tagline: '认知觉察。素镜自照。',
    domain: 'inward',
    group: 'world',
    flavor: 'reflection',
    presetNotes: [
      { title: '一次认知觉察', skeleton: '# 觉察：{topic}\n\n## 触发点\n>\n\n## 我之前以为\n>\n\n## 现在我看到\n>\n\n## 这个觉察带来的行动变化\n>\n\n[[wisdom]] [[growth-garden]]', tags: ['认知', '觉察', '反思'] },
    ],
    checkinQuestions: ['最近有什么认知变化？', '这个觉察带来了什么？'],
    suggestedGoals: ['每月至少一次认知觉察', '建立认知变化记录'],
    moodKeywords: ['觉察', '认知', '模式', '改变', '素镜'],
    suggestedEngines: ['link', 'checkin'],
    adjacentHints: ['wisdom', 'seasonal', 'parallel'],
    roomRitual: { greeting: '释光阁。照亮之前没看到的角落。', quickStart: ['写一次觉察', '链接到智慧', '追踪行动变化'] },
  },
  'time-capsule': {
    roomId: 'time-capsule',
    displayName: '时光胶囊',
    tagline: '封存此刻心流，留给未来的自己开启。',
    domain: 'time',
    group: 'world',
    flavor: 'ritual',
    presetNotes: [
      { title: '封存一个胶囊', skeleton: '# 时光胶囊 · {date}\n\n## 此刻的我\n我是\n\n## 此刻最在意的\n\n## 给未来自己的一句话\n>\n\n## 开启日期\n{future_date}\n\n[[parallel]] [[timeline]]', tags: ['时光胶囊', '封存', '仪式'] },
    ],
    checkinQuestions: ['此刻值得封存什么？', '想对未来的自己说什么？'],
    suggestedGoals: ['每年封存至少一个胶囊', '生日时开启一个'],
    moodKeywords: ['封存', '未来', '此刻', '时间', '胶囊'],
    suggestedEngines: ['checkin', 'link'],
    adjacentHints: ['parallel', 'timeline', 'dream-nook'],
    roomRitual: { greeting: '此刻值得被封存。想给未来的自己留什么？', quickStart: ['写此刻的感受', '写一句话', '定开启日期'] },
  },
  // ---------- 系统与机制 ----------
  unfinished: {
    roomId: 'unfinished',
    displayName: '未完成花园',
    tagline: '暂存与沉淀。不是所有事都需要立刻完成。',
    domain: 'work',
    group: 'world',
    flavor: 'planning',
    presetNotes: [
      { title: '暂存清单', skeleton: '# 未完成花园\n\n## 正在搁置的\n| 项目 | 为什么搁置 | 何时回来 |\n|------|------------|----------|\n|      |            |          |\n\n## 可以放弃的\n- \n\n## 值得捡起来的\n- \n\n[[goals]] [[growth-garden]]', tags: ['未完成', '搁置', '清理'] },
    ],
    checkinQuestions: ['什么事正在搁置？', '有什么可以放弃了？'],
    suggestedGoals: ['每月清理一次未完成花园', '搁置清单不超过 10 项'],
    moodKeywords: ['搁置', '沉淀', '未完成', '时间', '花园'],
    suggestedEngines: ['checkin', 'focus-score'],
    adjacentHints: ['goals', 'anchor', 'timeline'],
    roomRitual: { greeting: '不是所有事都需要立刻完成。把暂时放下的放进来。', quickStart: ['看看搁置清单', '捡一个回来或放一个进去', '清理可以放弃的'] },
  },
  discipline: {
    roomId: 'discipline-workshop',
    displayName: '自律工坊',
    tagline: '习惯养成。自律规则与节律。',
    domain: 'work',
    group: 'world',
    flavor: 'planning',
    presetNotes: [
      { title: '当前习惯', skeleton: '# 习惯：{name}\n\n## 目标\n每天 \n\n## 追踪方式\n- \n\n## 连续天数\n🔥 {streak} 天\n\n## 成功因素\n- \n\n## 打断因素\n- \n\n[[worklog]] [[growth-garden]]', tags: ['习惯', '自律', '连续'] },
    ],
    checkinQuestions: ['最近哪个习惯保持得最好？', '有什么节律被打破了？'],
    suggestedGoals: ['连续 30 天一个习惯', '建立 5 个日常节律'],
    moodKeywords: ['习惯', '自律', '节律', '连续', '仪式'],
    suggestedEngines: ['checkin', 'focus-score'],
    adjacentHints: ['worklog', 'automation', 'touchpoints'],
    roomRitual: { greeting: '自律不是苦役，是节律。看看你的连续。', quickStart: ['检查当前习惯', '看连续天数', '庆祝小胜'] },
  },
  dream: {
    roomId: 'dream-nook',
    displayName: '梦乡小筑',
    tagline: '梦境记录。夜的痕迹。',
    domain: 'inward',
    group: 'world',
    flavor: 'reflection',
    presetNotes: [
      { title: '昨夜的梦', skeleton: '# 昨夜的梦 · {date}\n\n## 一句话记录\n> \n\n## 三个画面\n1. \n2. \n3. \n\n## 这个梦想说什么？\n>\n\n## 和白天的生活有什么关联？\n\n[[sanctuary]] [[cognition]]', tags: ['梦', '夜', '潜意识'] },
    ],
    checkinQuestions: ['昨夜有梦吗？', '这个梦在说什么？'],
    suggestedGoals: ['连续 30 天记梦', '建立梦境模式库'],
    moodKeywords: ['梦', '夜', '潜意识', '暗', '痕迹'],
    suggestedEngines: ['checkin', 'link'],
    adjacentHints: ['sanctuary', 'parallel', 'time-capsule'],
    roomRitual: { greeting: '昨夜的梦还记得吗？把它轻轻放进来。', quickStart: ['写一句话梦记', '画三个画面', '看和白天的关联'] },
  },
  rest_auto: {
    roomId: 'rest',
    displayName: '息壤',
    tagline: '工作间歇与休假。',
    domain: 'body',
    group: 'world',
    flavor: 'ritual',
    presetNotes: [
      { title: '歇一会儿', skeleton: '# 息壤 · {date}\n\n## 我休息的方式是\n- \n\n## 休息前后的感受对比\n| 之前 | 之后 |\n|------|------|\n|      |      |\n\n[[garden]] [[body]]', tags: ['休息', '呼吸', '恢复'] },
    ],
    checkinQuestions: ['上一次休息是什么时候？', '身体需要什么？'],
    suggestedGoals: ['每 45 分钟休息 5 分钟', '每周至少半天完全休息'],
    moodKeywords: ['休息', '呼吸', '生长', '间歇', '恢复'],
    suggestedEngines: ['checkin'],
    adjacentHints: ['worklog', 'garden', 'body'],
    roomRitual: { greeting: '息壤。在这里呼吸。', quickStart: ['做 3 次深呼吸', '活动身体', '喝一杯水'] },
  },
  growth: {
    roomId: 'growth-garden',
    displayName: '成长庭院',
    tagline: '缓慢生长。成长轨迹。',
    domain: 'inward',
    group: 'world',
    flavor: 'reflection',
    presetNotes: [
      { title: '成长轨迹', skeleton: '# 成长庭院\n\n## 过去一年的 3 个重大变化\n1. \n2. \n3. \n\n## 正在生长的\n- \n\n## 需要修剪的\n- \n\n## 和 [[timeline]] 的时间切片对照\n\n[[goals]] [[cognition]]', tags: ['成长', '变化', '生长'] },
    ],
    checkinQuestions: ['最近在生长什么？', '有什么需要修剪的？'],
    suggestedGoals: ['每季度做一次成长回顾', '建立成长里程碑'],
    moodKeywords: ['成长', '生长', '变化', '缓慢', '庭'],
    suggestedEngines: ['checkin', 'link'],
    adjacentHints: ['goals', 'anchor', 'cognition'],
    roomRitual: { greeting: '成长庭院。缓慢但确定。', quickStart: ['看正在生长的', '修剪枝叶', '链接到目标'] },
  },
  season: {
    roomId: 'seasonal',
    displayName: '岁时阁',
    tagline: '节律与纪念。每岁此时。',
    domain: 'time',
    group: 'world',
    flavor: 'ritual',
    presetNotes: [
      { title: '此刻岁时', skeleton: '# {season} · {year}\n\n## 今年此时的感受\n>\n\n## 和去年同时刻相比\n>\n\n## 这个岁时想做的仪式\n- \n\n[[roots]] [[body-wisdom]] [[timeline]]', tags: ['岁时', '仪式', '节律'] },
    ],
    checkinQuestions: ['此刻什么岁时？', '这个岁时想做什么？'],
    suggestedGoals: ['每季做一次岁时仪式', '每年生日封存一个时光胶囊'],
    moodKeywords: ['岁时', '仪式', '节律', '春', '夏', '秋', '冬'],
    suggestedEngines: ['checkin', 'link'],
    adjacentHints: ['roots', 'body-wisdom', 'cognition'],
    roomRitual: { greeting: '每岁此时。你的节律和自然同步吗？', quickStart: ['写此刻的感受', '链接去年同时刻', '做一个小仪式'] },
  },
}

// 去重：rest 在 HANDWRITTEN_TEMPLATES 里出现了两次（garden_ritual 和 rest_auto），用 rest_auto 覆盖
delete (HANDWRITTEN_TEMPLATES as any).garden_ritual
delete (HANDWRITTEN_TEMPLATES as any).sanctuary_ritual

// ============================================================
// 基于 domain/group 的通用骨架模板（自动推断）
// 用于覆盖所有未手写的房间
// ============================================================

const DOMAIN_TEMPLATES: Record<RoomDomain, Omit<RoomTemplate, 'roomId' | 'displayName' | 'adjacentHints' | 'roomRitual' | 'group' | 'tagline'>> = {
  inward: {
    domain: 'inward',
    flavor: 'reflection',
    presetNotes: [
      { title: '今日念头', skeleton: '# 今日 · {room}\n\n> 今天关于这个房间，我在想什么？\n\n## 念头\n- \n\n## 和主链路的连接\n[[anchor]] [[garden]]', tags: ['反思', '向内'] },
    ],
    checkinQuestions: ['今天在这个房间想了什么？', '这个念头和昨日有什么关联？'],
    suggestedGoals: ['保持每日反思', '念头形成闭环'],
    moodKeywords: ['念头', '感受', '此刻', '觉察'],
    suggestedEngines: ['checkin', 'link'],
  },
  outward: {
    domain: 'outward',
    flavor: 'reflection',
    presetNotes: [
      { title: '和外界的连接', skeleton: '# 今日 · {room}\n\n## 最近的连接\n- \n\n## 想对谁说什么\n>\n\n## 下一步行动\n- \n\n[[relations]]', tags: ['关系', '连接'] },
    ],
    checkinQuestions: ['最近想和谁联系？', '有什么羁绊需要维护？'],
    suggestedGoals: ['每周至少一次深度连接'],
    moodKeywords: ['连接', '关系', '羁绊', '靠近'],
    suggestedEngines: ['checkin', 'link'],
  },
  body: {
    domain: 'body',
    flavor: 'tracking',
    presetNotes: [
      { title: '身体节律', skeleton: '# {room} · {date}\n\n## 身体状态\n> \n\n## 节律检查\n| 项 | 状态 |\n|----|------|\n|    |      |\n\n[[body]] [[rest]]', tags: ['身体', '节律'] },
    ],
    checkinQuestions: ['今天身体最想对你说什么？', '节律被打破了吗？'],
    suggestedGoals: ['建立日常养护习惯'],
    moodKeywords: ['身体', '呼吸', '节律', '养护'],
    suggestedEngines: ['checkin', 'focus-score'],
  },
  knowledge: {
    domain: 'knowledge',
    flavor: 'knowledge',
    presetNotes: [
      { title: '当前探索', skeleton: '# {room}\n\n## 正在探索的主题\n>\n\n## 核心概念\n- \n\n## 关联已有知识\n[[knowledge]] [[reading]]', tags: ['知识', '探索'] },
    ],
    checkinQuestions: ['当前在探索什么？', '需要填补什么空白？'],
    suggestedGoals: ['建立主题知识库'],
    moodKeywords: ['知识', '探索', '脉络', '结构'],
    suggestedEngines: ['link', 'search', 'classify'],
  },
  work: {
    domain: 'work',
    flavor: 'tracking',
    presetNotes: [
      { title: '今日工作', skeleton: '# {room} · {date}\n\n## 今日任务\n- \n\n## 专注记录\n| 时段 | 任务 | 状态 |\n|------|------|------|\n|      |      |      |\n\n## 和目标的连接\n[[goals]] [[worklog]]', tags: ['工作', '专注'] },
    ],
    checkinQuestions: ['今天的专注时间够吗？', '和目标对齐吗？'],
    suggestedGoals: ['每天 4 小时深度专注'],
    moodKeywords: ['工作', '专注', '时间', '流水'],
    suggestedEngines: ['focus-score', 'checkin'],
  },
  time: {
    domain: 'time',
    flavor: 'reflection',
    presetNotes: [
      { title: '此刻与彼时', skeleton: '# {room}\n\n## 此刻\n>\n\n## 和彼时的关联\n[[timeline]] [[time-capsule]]\n\n## 时间想告诉我什么？\n>', tags: ['时间', '回看'] },
    ],
    checkinQuestions: ['此刻值得被凝固吗？', '想回看什么时刻？'],
    suggestedGoals: ['定期做时间切片'],
    moodKeywords: ['时间', '此刻', '回看', '凝固'],
    suggestedEngines: ['checkin', 'link'],
  },
  system: {
    domain: 'system',
    flavor: 'system',
    presetNotes: [
      { title: '机制笔记', skeleton: '# {room}\n\n## 这个机制是做什么的\n>\n\n## 如何使用\n1. \n2. \n\n## 和其他系统的关联\n- \n\n[[constitution]]', tags: ['系统', '机制'] },
    ],
    checkinQuestions: ['这个机制在你的生活里扮演什么角色？', '有什么需要调整的？'],
    suggestedGoals: ['理解 3 个核心机制'],
    moodKeywords: ['系统', '机制', '规则', '边界'],
    suggestedEngines: ['checkin'],
  },
}

// ============================================================
// 引擎 API
// ============================================================

/** 获取指定房间的模板。若无手写模板，用 domain 通用骨架。 */
export function getRoomTemplate(roomId: string): RoomTemplate | null {
  // 手写模板优先
  const handwritten = HANDWRITTEN_TEMPLATES[roomId]
  if (handwritten) return handwritten

  // 通用骨架
  const allRooms = getAllRooms()
  const room = allRooms.find((r) => r.id === roomId)
  if (!room) return null

  const domain = room.domain ?? 'inward'
  const skeleton = DOMAIN_TEMPLATES[domain] ?? DOMAIN_TEMPLATES.inward

  return {
    ...skeleton,
    roomId: room.id,
    displayName: `${room.name} · ${room.icon}`,
    tagline: room.description,
    group: room.group,
    presetNotes: skeleton.presetNotes.map((n) => ({
      ...n,
      skeleton: n.skeleton.replace('{room}', room.name),
    })),
    adjacentHints: room.adjacentTo.slice(0, 4),
    roomRitual: {
      greeting: `${room.name}。${room.description.slice(0, 20)}。`,
      quickStart: ['写今日笔记', '链接到邻接房间', '做一次 checkin'],
    },
  }
}

/** 获取所有房间模板（含手写 + 自动骨架） */
export function getAllRoomTemplates(): RoomTemplate[] {
  const allRooms = getAllRooms()
  return allRooms
    .map((r) => getRoomTemplate(r.id))
    .filter((t): t is RoomTemplate => t !== null)
}

/** 按 flavor 筛选模板 */
export function getTemplatesByFlavor(flavor: RoomTemplate['flavor']): RoomTemplate[] {
  return getAllRoomTemplates().filter((t) => t.flavor === flavor)
}

/** 按 domain 筛选模板 */
export function getTemplatesByDomain(domain: RoomDomain): RoomTemplate[] {
  return getAllRoomTemplates().filter((t) => t.domain === domain)
}

/** 获取模板的手写/自动来源 */
export function getTemplateSource(roomId: string): 'handwritten' | 'skeleton' | 'none' {
  if (HANDWRITTEN_TEMPLATES[roomId]) return 'handwritten'
  const allRooms = getAllRooms()
  if (allRooms.some((r) => r.id === roomId)) return 'skeleton'
  return 'none'
}

/** 获取手写模板覆盖的房间 ID 列表 */
export function getHandwrittenRoomIds(): string[] {
  return Object.keys(HANDWRITTEN_TEMPLATES)
}

/** 统计：手写模板数 / 自动骨架数 / 总房间数 */
export function getTemplateStats() {
  const allRooms = getAllRooms()
  const handwritten = Object.keys(HANDWRITTEN_TEMPLATES).length
  return {
    totalRooms: allRooms.length,
    handwritten,
    skeleton: allRooms.length - handwritten,
    coverage: Math.round((handwritten / allRooms.length) * 100),
  }
}
