// ============================================================
// INCR-570：数学殿堂 · 本应用模型库（扩展全集）
// 与 math-catalog.ts（规格 112 模型全集）并列但互不相交：
//   - math-catalog.ts = 规格文档《112 模型全集》的 1..112 编号目录
//   - math-inventory.ts = 本应用代码里真实存在的数学模型 + 经典常模补全
// 收录纪律（实证优先）：
//   source='app'     → 必须能在 src 下给出 文件:函数 出处（origin），可跳转房间（room）
//   source='classic' → 教科书常模，纯科普卡，无本应用实现，room 为空
// 已收录在 112 目录里的（贝叶斯 #65 / 前景理论 #66 / 置信区间 #67 / 任务熵 #13
// / 任务切换 #19 / 帕累托 #12 / 现值 #25 等）此处不再重复，避免同表双份。
// 宪法：第4条「只呈现不评判」。凡可能滑向处方/建议的条目（决策、优化、金融、
// 认知效率）均带 clause + presentation，锁定呈现式口径。
// ============================================================

export type InventorySource = 'app' | 'classic'

export interface InventoryModel {
  /** 稳定编号：APP-01.. / CLS-01.. */
  id: string
  name: string
  /** 来源：本应用已实现 / 经典常模补全 */
  source: InventorySource
  /** 领域分组 */
  domain: string
  /** 数学表达式（符号形式，非计算值） */
  formula: string
  /** 本应用出处「文件:函数」（source='app' 时必有） */
  origin?: string
  /** 已落地房间路由（source='app' 且有消费方时有效） */
  room?: string
  /** 依据的宪法条款（弹性宪法第3~52条） */
  clause?: string
  /** 呈现式口径：第4条下「只呈现、不评判」的具体做法 */
  presentation?: string
  note?: string
}

// 已落地房间 → 路由 path（与 room-graph.ts 一致，逐个核实过消费方）
const R_GOALS = '/goals' // 留光阁
const R_TIME = '/time-corridor' // 时间长廊
const R_RELATIONS = '/relations' // 人际厅
const R_REWARD = '/reward' // 犒赏阁
const R_GROWTH = '/growth-garden' // 成长花园
const R_GUARD = '/guard' // 守夜阁
const R_STUDY = '/study' // 书斋
const R_HOMESPACE = '/home-space' // 起居空间
const R_WORKLOG = '/worklog' // 更漏
const R_DISCIPLINE = '/discipline-workshop' // 自律工坊
const R_SCAR = '/scar' // 伤痕馆
const R_BODY = '/body-wisdom' // 身体智慧

/** 领域顺序（app 在前，classic 常模在后） */
export const INVENTORY_DOMAINS: string[] = [
  '记忆与遗忘',
  '时间与节律',
  '情绪动力',
  '关系与连接',
  '财富与资源',
  '天文与历法',
  '成长与目标',
  '自律与效率',
  '身体与恢复',
  '知识与学习',
  '概率与统计',
  '信息论',
  '时间序列',
  '优化与搜索',
  '图与网络',
  '数与数列',
  '几何与分形',
  '动力与随机过程',
  '博弈与决策',
  '金融数学',
  '认知与心理定律',
  '尺度与分布',
]

export const SOURCE_LABEL: Record<InventorySource, string> = {
  app: '已实现',
  classic: '经典常模',
}

export const INVENTORY: InventoryModel[] = [
  // ================= 记忆与遗忘 =================
  {
    id: 'APP-01',
    name: '指数遗忘曲线',
    source: 'app',
    domain: '记忆与遗忘',
    formula: 'R(t) = exp(−t / S)',
    origin: 'light/memory-rhythm.ts:forgettingCurve',
    room: R_GOALS,
    note: 'S 为该事件的稳定度（stabilityOf）；retention < 0.3 记为「已显著淡出」。艾宾浩斯遗忘曲线的本应用形态。',
  },
  {
    id: 'APP-02',
    name: '记忆显著度',
    source: 'app',
    domain: '记忆与遗忘',
    formula: 'score = round(min(1, (recency·0.30 + revisited·0.20 + completion·0.20 + anchor·0.15 + tier·0.10) / 0.95) · 100)，recency = exp(−age / 60)',
    origin: 'light/memory-rhythm.ts:memorySalience',
    room: R_GOALS,
    note: '五因子加权，上限 0.95（SALIENCE_MAX）归一到百分制；tier 权重 vision 1 / target 0.7 / plan 0.4。',
  },
  {
    id: 'APP-03',
    name: '重复日压缩',
    source: 'app',
    domain: '记忆与遗忘',
    formula: 'byDay[k] = Σ 1{localDateKey(e.at) = k}',
    origin: 'light/memory-rhythm.ts:repeatedDayCompression',
    room: R_GOALS,
    note: '按本地日历日键聚合重访密度（非 UTC 切日，遵循禁裸 UTC 闸门）。',
  },
  {
    id: 'APP-04',
    name: '叙事熵',
    source: 'app',
    domain: '记忆与遗忘',
    formula: 'H = −Σ pᵢ · log₂ pᵢ（按事件桶归一）',
    origin: 'light/memory-rhythm.ts:narrativeEntropy',
    room: R_GOALS,
    note: '香农熵在「叙事题材分布」上的应用；通式见 CLS-11。',
  },
  {
    id: 'APP-05',
    name: '叙事连续性',
    source: 'app',
    domain: '记忆与遗忘',
    formula: 'coverage = min(1, activeMonths / round(spanDays / 30.4))',
    origin: 'light/memory-rhythm.ts:narrativeContinuity',
    room: R_GOALS,
    note: '活跃月份数 / 跨度月数；另有最长连续活跃月份串。',
  },
  {
    id: 'APP-06',
    name: '怀旧高斯核',
    source: 'app',
    domain: '记忆与遗忘',
    formula: 'w(a) = exp(−a² / (2σ²))，σ = 120 天',
    origin: 'light/memory-rhythm.ts:reminiscenceGaussian',
    room: R_GOALS,
    note: '回忆凸包（reminiscence bump）的高斯加权；σ=120 天为 RECALL_SIGMA 常量。',
  },
  {
    id: 'APP-07',
    name: '回忆成本',
    source: 'app',
    domain: '记忆与遗忘',
    formula: 'cost = (a / maxAge)·0.45 + (1 − anchorRatio)·0.30 + (未重访 ? 0.25 : 0)',
    origin: 'light/memory-rhythm.ts:recallCost',
    room: R_GOALS,
    note: '中性合成：年龄归一 0.45 + 锚点缺失 0.30 + 未被重访 0.25。',
  },
  {
    id: 'APP-08',
    name: '叙事效用',
    source: 'app',
    domain: '记忆与遗忘',
    formula: 'U = min(1, 熵·0.30 + 显著度·0.30 + 连续性·0.20 + 丰富度·0.20)，丰富度 = min(1, n / 50)',
    origin: 'light/memory-rhythm.ts:narrativeUtility',
    room: R_GOALS,
    note: '四分量加权合成，恒取 min(1, ·) 封顶。',
  },
  {
    id: 'APP-09',
    name: '知识年轮间隔重复',
    source: 'app',
    domain: '记忆与遗忘',
    formula: 'nextReview = lastReview + INTERVALS[rings]；回顾 rings+1，超窗遗忘 rings−1',
    origin: 'note/knowledge-ring.ts:recordReview / checkForget',
    room: R_STUDY,
    note: '年轮层数驱动间隔阶梯，另有 FORGET_WINDOW_DAYS 遗忘宽限窗口。',
  },

  // ================= 时间与节律 =================
  {
    id: 'APP-10',
    name: '超日节律（24 小时桶）',
    source: 'app',
    domain: '时间与节律',
    formula: 'share_h = count_h / Σ count',
    origin: 'timeline/time-perception.ts:ultradianRhythm',
    room: R_TIME,
    note: '专注会话按本地小时落 24 桶，呈现占比分布。',
  },
  {
    id: 'APP-11',
    name: '昼夜余弦拟合',
    source: 'app',
    domain: '时间与节律',
    formula: 'C(t) = A · cos(2π(t − φ) / 24) + b',
    origin: 'timeline/time-perception.ts:circadianCosine',
    room: R_TIME,
    note: '对 24 小时分钟量做余弦基拟合，输出振幅 A 与相位 φ。',
  },
  {
    id: 'APP-12',
    name: '专注碎片度',
    source: 'app',
    domain: '时间与节律',
    formula: '短(<10min) / 中(<30min) / 长(≥30min) 三段计数占比',
    origin: 'timeline/time-perception.ts:fragmentation',
    room: R_TIME,
    note: '阈值 10 / 30 分钟三档。',
  },
  {
    id: 'APP-13',
    name: '时间稀缺感',
    source: 'app',
    domain: '时间与节律',
    formula: '14 日窗口逐日占用（本地日键）',
    origin: 'timeline/time-perception.ts:scarcityPerception',
    room: R_TIME,
    note: 'windowDays 默认 14，逐日键由本地日历日生成。',
  },
  {
    id: 'APP-14',
    name: '时间熵',
    source: 'app',
    domain: '时间与节律',
    formula: 'H = −Σ pᵢ · log₂ pᵢ（按 tags 分桶）',
    origin: 'timeline/time-perception.ts:timeEntropy',
    room: R_TIME,
    note: '未标记会话归入「未标记」桶。',
  },

  // ================= 情绪动力 =================
  {
    id: 'APP-15',
    name: '效价基线',
    source: 'app',
    domain: '情绪动力',
    formula: '按本地日聚合均价态 + 最小二乘斜率 → trend ∈ {up, flat, down}',
    origin: 'emotion/emotion-dynamics.ts:valenceBaseline',
    note: 'EMOTION_VALENCE 为类型→效价映射表；无视图消费方，仅引擎层可用。',
  },
  {
    id: 'APP-16',
    name: '压力累积',
    source: 'app',
    domain: '情绪动力',
    formula: 'S(t) = Σ 1{压力类} − Σ 1{释放类}（逐条累计，记峰值）',
    origin: 'emotion/emotion-dynamics.ts:stressAccumulation',
    note: 'STRESS_TYPES 累加 +1，RELEASE_TYPES 触发释放并重置。',
  },
  {
    id: 'APP-17',
    name: '情绪惯性',
    source: 'app',
    domain: '情绪动力',
    formula: '最长同类连续串长度（run length）+ 各类型平均串长',
    origin: 'emotion/emotion-dynamics.ts:emotionInertia',
    note: '串越长表示情绪越「黏」。',
  },
  {
    id: 'APP-18',
    name: '情绪资源份额',
    source: 'app',
    domain: '情绪动力',
    formula: 'share_i = count_i / Σ count',
    origin: 'emotion/emotion-dynamics.ts:emotionResourceShare',
    note: '各情绪类型计数占比。',
  },
  {
    id: 'APP-19',
    name: '情绪切换率',
    source: 'app',
    domain: '情绪动力',
    formula: 'rate = transitions / (n − 1)；另记转移频次矩阵',
    origin: 'emotion/emotion-dynamics.ts:emotionSwitching',
    note: '相邻两条不同类型即一次转移。',
  },
  {
    id: 'APP-20',
    name: '情绪疲劳',
    source: 'app',
    domain: '情绪动力',
    formula: 'F(t) = Σ max(0, −vᵢ)（负效价绝对值逐条累计）',
    origin: 'emotion/emotion-dynamics.ts:emotionFatigue',
    note: '仅负效价计入，正效价不抵消。',
  },

  // ================= 关系与连接 =================
  {
    id: 'APP-21',
    name: '关系重要度',
    source: 'app',
    domain: '关系与连接',
    formula: 'I = closeness · 0.60 + w(relation) · 0.40',
    origin: 'relation/relation-decay.ts:importanceOf',
    room: R_RELATIONS,
    note: 'RELATION_WEIGHT 为关系类型权重表（lover=1 起）；结果保留两位小数。',
  },
  {
    id: 'APP-22',
    name: '期望联系间隔',
    source: 'app',
    domain: '关系与连接',
    formula: 'interval = cadence > 0 ? cadence : INTERVAL_LADDER.find(imp ≥ min).days ?? 90',
    origin: 'relation/relation-decay.ts:expectedIntervalDays',
    room: R_RELATIONS,
    note: '已设节奏优先，否则按重要度落档，兜底 90 天。',
  },
  {
    id: 'APP-23',
    name: '关系衰减风险',
    source: 'app',
    domain: '关系与连接',
    formula: 'risk = clamp(round(days / (interval · COLD_FACTOR) · 100))，COLD_FACTOR = 2',
    origin: 'relation/relation-decay.ts:decayRisk',
    room: R_RELATIONS,
    note: '越重要的人 interval 越短 ⟹ 同样空窗期风险更高。',
  },
  {
    id: 'APP-24',
    name: '转冷剩余天数',
    source: 'app',
    domain: '关系与连接',
    formula: 'daysToCold = round(interval · 2) − daysSinceAnchor',
    origin: 'relation/relation-decay.ts:daysToCold',
    room: R_RELATIONS,
    note: '锚点优先取最近互动/联系，回退建档时间。',
  },
  {
    id: 'APP-25',
    name: '衰减趋势',
    source: 'app',
    domain: '关系与连接',
    formula: '近窗口互动数 vs 前一同宽窗口互动数',
    origin: 'relation/relation-decay.ts:decayTrend',
    room: R_RELATIONS,
    note: 'windowDays 默认 30。',
  },
  {
    id: 'APP-26',
    name: '衰减等级分布',
    source: 'app',
    domain: '关系与连接',
    formula: 'warm / cooling / at-risk / cold 四档计数 + 最冷者',
    origin: 'relation/relation-decay.ts:summarizeDecay',
    room: R_RELATIONS,
    note: '四档由 DECAY_LEVEL_META 定义（rank 3→0）。',
  },

  // ================= 财富与资源 =================
  {
    id: 'APP-27',
    name: '可用额度',
    source: 'app',
    domain: '财富与资源',
    formula: 'available = max(0, creditLimit − balance)',
    origin: 'reward/credit-card.ts:availableCredit',
    room: R_REWARD,
    clause: '第4条·只呈现不评判',
    presentation: '呈现额度与已用的数值关系，不评价负债高低、不给出还款或消费建议',
  },
  {
    id: 'APP-28',
    name: '最低还款额',
    source: 'app',
    domain: '财富与资源',
    formula: 'minPayment = ceil(balance · 0.10)',
    origin: 'reward/credit-card.ts:minimumPayment',
    room: R_REWARD,
    clause: '第4条·只呈现不评判',
    presentation: '呈现按 10% 计得的最低还款数值，不推荐「还最低还是全额」',
  },
  {
    id: 'APP-29',
    name: '摊还计划',
    source: 'app',
    domain: '财富与资源',
    formula: 'monthly = ceil(bal / 12)；months = ceil(bal / monthly)',
    origin: 'reward/credit-card.ts:payoffPlan',
    room: R_REWARD,
    clause: '第4条·只呈现不评判',
    presentation: '呈现等额摊还的期数与月供数值，不替用户选择还款节奏',
  },
  {
    id: 'APP-30',
    name: '逾期天数',
    source: 'app',
    domain: '财富与资源',
    formula: 'overdueDays = floor((today − dueDate) / 86400000)',
    origin: 'reward/credit-card.ts:overdueDays',
    room: R_REWARD,
    clause: '第4条·只呈现不评判',
    presentation: '呈现逾期天数这一事实，不作提醒催促、不评判信用',
  },
  {
    id: 'APP-31',
    name: '52 周递增存钱',
    source: 'app',
    domain: '财富与资源',
    formula: '第 w 周 = base · w；全期 = base · Σ(1..52) = base · 1378',
    origin: 'reward/saving-plan.ts:weekDepositAmount / weekPlanTotal',
    room: R_REWARD,
    clause: '第4条·只呈现不评判',
    presentation: '呈现递增存钱法的数学结构与累计额，不劝导储蓄、不设目标',
  },
  {
    id: 'APP-32',
    name: '计划进度',
    source: 'app',
    domain: '财富与资源',
    formula: 'percent = min(round(current / target · 100), 100)',
    origin: 'reward/saving-plan.ts:planProgress',
    room: R_REWARD,
    clause: '第4条·只呈现不评判',
    presentation: '呈现当前/目标的比值，不评价进度快慢、不催办',
  },

  // ================= 天文与历法 =================
  {
    id: 'APP-33',
    name: '格林尼治恒星时',
    source: 'app',
    domain: '天文与历法',
    formula: 'GST = (280.46061837 + 360.98564736629 · t) mod 360，t = JD − 2451545.0',
    origin: 'sky/starfield.ts:gstDegrees',
    room: R_HOMESPACE,
    note: 'IAU 1982 多项式的一阶形式。',
  },
  {
    id: 'APP-34',
    name: '本地恒星时',
    source: 'app',
    domain: '天文与历法',
    formula: 'LST = (GST + lngDeg) mod 360（经度东正）',
    origin: 'sky/starfield.ts:lstDegrees',
    room: R_HOMESPACE,
  },
  {
    id: 'APP-35',
    name: '赤道坐标 → 地平坐标',
    source: 'app',
    domain: '天文与历法',
    formula: 'sin(alt) = sin φ sin δ + cos φ cos δ cos H；H = LST − α',
    origin: 'sky/starfield.ts:altAz',
    room: R_HOMESPACE,
    note: '标准球面天文变换，输出高度角 alt 与方位角 az。',
  },
  {
    id: 'APP-36',
    name: '星等 → 视觉尺寸',
    source: 'app',
    domain: '天文与历法',
    formula: 't = (clamp(mag, −1.5, 4.5) + 1.5) / 6；size = 2.6 + (1 − t) · 3.4',
    origin: 'sky/starfield.ts:sizeForMag',
    room: R_HOMESPACE,
    note: '越亮（星等越小）半径越大，线性映射到 2.6~6.0。',
  },
  {
    id: 'APP-37',
    name: '天球极坐标投影',
    source: 'app',
    domain: '天文与历法',
    formula: 'f = (90 − altDeg) / 90（天顶在圆心，地平圈在边缘）',
    origin: 'sky/starfield.ts:starToCanvas',
    room: R_HOMESPACE,
  },
  {
    id: 'APP-38',
    name: '日出日落时刻（NOAA 低精度）',
    source: 'app',
    domain: '天文与历法',
    formula: 'L₀ = (280.46646 + T(36000.76983 + 0.0003032T)) mod 360；M = 357.52911 + T(35999.05029 − 0.0001537T)；T = (JD − 2451545) / 36525',
    origin: 'guard/sun-schedule.ts:computeSunTimes',
    room: R_GUARD,
    note: '含太阳平黄经、平近点角、轨道离心率与时差方程，支持极昼/极夜判定。',
  },
  {
    id: 'APP-39',
    name: '昼相判定与切换倒计时',
    source: 'app',
    domain: '天文与历法',
    formula: 'phase ∈ {day, night, polar-day, polar-night}；minutesUntilTransition = round((next − now) / 60000)',
    origin: 'guard/sun-schedule.ts:dayPhaseAt / minutesUntilTransition',
    room: R_GUARD,
    note: '另有自定义夜间时段判定 isNightByCustom（时钟字符串解析）。',
  },

  // ================= 成长与目标 =================
  {
    id: 'APP-40',
    name: '成长势能',
    source: 'app',
    domain: '成长与目标',
    formula: '势能 = 开花率 · 40 + 其余分量加权（0~100）',
    origin: 'garden/growth-meteor.ts:growthMomentum',
    room: R_GROWTH,
    clause: '第4条·只呈现不评判',
    presentation: '呈现势能数值与分量构成，不排名、不催促「该加把劲」',
  },
  {
    id: 'APP-41',
    name: '目标阶段分布',
    source: 'app',
    domain: '成长与目标',
    formula: 'pct = round(count / total · 100)',
    origin: 'garden/growth-meteor.ts:stageDistribution',
    room: R_GROWTH,
    note: '五阶段：种子 / 发芽 / 生长中 / 已开花 / 休眠。',
  },
  {
    id: 'APP-42',
    name: '习惯连胜排序',
    source: 'app',
    domain: '成长与目标',
    formula: '按 streak 降序；strong = streak ≥ 3，stagnant = 0 < streak ≤ 1',
    origin: 'garden/growth-meteor.ts:habitReview',
    room: R_GROWTH,
  },
  {
    id: 'APP-43',
    name: '十二宫平衡度',
    source: 'app',
    domain: '成长与目标',
    formula: 'variance = Σ(r − avg)² / n → 映射 0~100（方差越小越平衡）',
    origin: 'self-mirror/twelve-houses.ts:assessBalance',
    note: '至少评估 3 个维度才计算；无视图消费方，仅引擎层可用。',
  },
  {
    id: 'APP-44',
    name: '宫位统计',
    source: 'app',
    domain: '成长与目标',
    formula: '均值 / 总分 / 优势集(rating ≥ 4) / 短板集(0 < rating ≤ 2)',
    origin: 'self-mirror/twelve-houses.ts:computeHouseStats',
    note: '12 宫：自我认知/情绪管理/身体健康/心智成长/事业工作/财富管理/家庭关系/社交关系…',
  },

  // ================= 自律与效率 =================
  {
    id: 'APP-45',
    name: '习惯完成率预测',
    source: 'app',
    domain: '自律与效率',
    formula: 'stdDev = sqrt(p · (1 − p) / 30)（30 日样本比例的标准误）',
    origin: 'discipline/habit-predictor.ts:predictCompletion',
    room: R_DISCIPLINE,
    clause: '第4条·只呈现不评判',
    presentation: '呈现完成率的区间估计，不承诺「你能坚持」、不设定目标',
  },
  {
    id: 'APP-46',
    name: '习惯健康度',
    source: 'app',
    domain: '自律与效率',
    formula: 'health = 一致性·0.30 + 完成率·0.25 + 多样性·0.15 + 成长·0.15 + 韧性·0.15',
    origin: 'discipline/habit-predictor.ts:calculateHealthScore',
    room: R_DISCIPLINE,
    clause: '第4条·只呈现不评判',
    presentation: '呈现五个分量各自的数值与合成值，不评判习惯好坏、不开处方',
  },
  {
    id: 'APP-47',
    name: '趋势方向与强度',
    source: 'app',
    domain: '自律与效率',
    formula: 'slope = (n·Σxy − Σx·Σy) / (n·Σx² − (Σx)²)；strength = min(1, |slope|·n / mean)',
    origin: 'discipline/habit-predictor.ts:analyzeTrendDirection',
    room: R_DISCIPLINE,
    note: '最小二乘斜率 + 归一化强度；同一形式亦见于 productivity-prediction.ts:computeTrend。',
  },
  {
    id: 'APP-48',
    name: '稳定性（变异系数）',
    source: 'app',
    domain: '自律与效率',
    formula: 'CV = σ / μ（μ > 0，否则取 1）',
    origin: 'discipline/habit-predictor.ts:calculateStability',
    room: R_DISCIPLINE,
    note: '同一指标亦见于 rest/sleep-quality.ts:standardDeviation 与 scar/healing-predict.ts:computeBaseline。',
  },
  {
    id: 'APP-49',
    name: '效率综合分',
    source: 'app',
    domain: '自律与效率',
    formula: 'score = Σ dimension_score · weight（多维加权）',
    origin: 'worklog/productivity-prediction.ts:scoreEfficiency',
    room: R_WORKLOG,
    clause: '第4条·只呈现不评判',
    presentation: '呈现各维度得分与权重构成，不给出「提高效率」的建议',
  },
  {
    id: 'APP-50',
    name: '线性外推预测',
    source: 'app',
    domain: '自律与效率',
    formula: 'predictionᵢ = avg + slope · (n + i)',
    origin: 'worklog/productivity-prediction.ts:predictNextWeek',
    room: R_WORKLOG,
    clause: '第4条·只呈现不评判',
    presentation: '呈现趋势线的数学外推值，不宣称「下周你会如何」',
  },

  // ================= 身体与恢复 =================
  {
    id: 'APP-51',
    name: '恢复度评分',
    source: 'app',
    domain: '身体与恢复',
    formula: 'overall = 肌肉·0.35 + 神经·0.25 + …（多维加权）',
    origin: 'movement/recovery-optimizer.ts:computeRecoveryScore',
    clause: '第4条·只呈现不评判',
    presentation: '呈现各恢复维度的数值与合成值，不给训练计划、不评判身体状态',
    note: '无视图消费方，仅引擎层可用。',
  },
  {
    id: 'APP-52',
    name: '过度训练严重度',
    source: 'app',
    domain: '身体与恢复',
    formula: 'severity = min(1, 连续高强度次数 · 0.25)',
    origin: 'movement/recovery-optimizer.ts:detectOvertraining',
    clause: '第4条·只呈现不评判',
    presentation: '呈现连续高强度的累进计数，不劝停、不开处方',
    note: '无视图消费方，仅引擎层可用。',
  },
  {
    id: 'APP-53',
    name: '伤痕愈合计权回归',
    source: 'app',
    domain: '身体与恢复',
    formula: 'weight = |1 − factor| · k（k = 2 / 2 / 1.5 按类型、严重度、部位）',
    origin: 'scar/healing-predict.ts:analyzeFactors',
    room: R_SCAR,
    clause: '第4条·只呈现不评判',
    presentation: '呈现各因子的权重构成与剩余天数基线，不承诺痊愈时间、不评判恢复快慢',
  },
  {
    id: 'APP-54',
    name: '指标趋势（回归 + 移动平均）',
    source: 'app',
    domain: '身体与恢复',
    formula: '斜率 / 周期 / 标准差 / 移动平均 / z-score 多指标并行',
    origin: 'body/metric-trends.ts:useMetricTrends',
    room: R_BODY,
    clause: '第4条·只呈现不评判',
    presentation: '呈现指标随时间的趋势与波动形态，不诊断、不给健康建议',
  },

  // ================= 知识与学习 =================
  {
    id: 'APP-55',
    name: '年轮统计',
    source: 'app',
    domain: '知识与学习',
    formula: 'avgRings = Σ rings / n；待回顾 / 已遗忘 / 已重逢 三类计数',
    origin: 'note/knowledge-ring.ts:computeRingStats',
    room: R_STUDY,
  },

  // ================= 概率与统计 =================
  { id: 'CLS-01', name: '正态分布', source: 'classic', domain: '概率与统计', formula: 'f(x) = 1/(σ√(2π)) · exp(−(x − μ)² / (2σ²))' },
  { id: 'CLS-02', name: '中心极限定理', source: 'classic', domain: '概率与统计', formula: '(X̄ − μ) / (σ / √n) → N(0, 1)' },
  { id: 'CLS-03', name: '大数定律', source: 'classic', domain: '概率与统计', formula: 'X̄ₙ → μ（n → ∞，依概率 / 几乎必然）' },
  { id: 'CLS-04', name: '泊松分布', source: 'classic', domain: '概率与统计', formula: 'P(k) = λᵏ · e^(−λ) / k!' },
  { id: 'CLS-05', name: '二项分布', source: 'classic', domain: '概率与统计', formula: 'P(k) = C(n, k) · pᵏ · (1 − p)^(n − k)' },
  { id: 'CLS-06', name: '指数分布', source: 'classic', domain: '概率与统计', formula: 'f(t) = λ · e^(−λt)' },
  { id: 'CLS-07', name: '经验法则 68–95–99.7', source: 'classic', domain: '概率与统计', formula: 'P(|X − μ| ≤ kσ) ≈ 68% / 95% / 99.7%（k = 1, 2, 3）' },
  { id: 'CLS-08', name: '相关系数', source: 'classic', domain: '概率与统计', formula: 'ρ = Cov(X, Y) / (σ_X · σ_Y)' },
  { id: 'CLS-09', name: '最小二乘回归', source: 'classic', domain: '概率与统计', formula: 'β = (XᵀX)⁻¹ Xᵀy' },
  { id: 'CLS-10', name: '变异系数', source: 'classic', domain: '概率与统计', formula: 'CV = σ / μ' },

  // ================= 信息论 =================
  { id: 'CLS-11', name: '香农熵', source: 'classic', domain: '信息论', formula: 'H = −Σ pᵢ · log₂ pᵢ', note: '通式；本应用的应用形态见 APP-04 叙事熵、APP-14 时间熵与规格 #13 任务熵。' },
  { id: 'CLS-12', name: '联合熵与条件熵', source: 'classic', domain: '信息论', formula: 'H(X, Y) = H(X) + H(Y | X)' },
  { id: 'CLS-13', name: '互信息', source: 'classic', domain: '信息论', formula: 'I(X; Y) = H(X) − H(X | Y)' },
  { id: 'CLS-14', name: 'KL 散度', source: 'classic', domain: '信息论', formula: 'D_KL(P ‖ Q) = Σ pᵢ · log(pᵢ / qᵢ)' },
  { id: 'CLS-15', name: '交叉熵', source: 'classic', domain: '信息论', formula: 'H(P, Q) = H(P) + D_KL(P ‖ Q)' },
  { id: 'CLS-16', name: '信道容量', source: 'classic', domain: '信息论', formula: 'C = max_{p(x)} I(X; Y)' },

  // ================= 时间序列 =================
  { id: 'CLS-17', name: '简单移动平均', source: 'classic', domain: '时间序列', formula: 'SMA_t = (Σ_{i=0..k−1} x_{t−i}) / k' },
  { id: 'CLS-18', name: '指数移动平均', source: 'classic', domain: '时间序列', formula: 'EMA_t = α · x_t + (1 − α) · EMA_{t−1}' },
  { id: 'CLS-19', name: 'Holt 线性趋势', source: 'classic', domain: '时间序列', formula: '水平 ℓ_t 与趋势 b_t 双参数指数平滑' },
  { id: 'CLS-20', name: 'Holt-Winters 季节模型', source: 'classic', domain: '时间序列', formula: '水平 / 趋势 / 季节 三参数递推（加法或乘法季节）' },
  { id: 'CLS-21', name: '自相关函数 ACF', source: 'classic', domain: '时间序列', formula: 'ρ(k) = Cov(x_t, x_{t−k}) / Var(x_t)' },
  { id: 'CLS-22', name: '离散傅里叶变换', source: 'classic', domain: '时间序列', formula: 'X_k = Σₙ xₙ · e^(−2πi·k·n / N)' },
  { id: 'CLS-23', name: '自回归 AR(p)', source: 'classic', domain: '时间序列', formula: 'x_t = c + Σᵢ φᵢ · x_{t−i} + ε_t' },

  // ================= 优化与搜索 =================
  { id: 'CLS-24', name: '梯度下降', source: 'classic', domain: '优化与搜索', formula: 'θ ← θ − η · ∇J(θ)', clause: '第4条·只呈现不评判', presentation: '呈现迭代过程的数学形态，不替用户优化任何人生变量' },
  { id: 'CLS-25', name: '牛顿法', source: 'classic', domain: '优化与搜索', formula: 'θ ← θ − J′(θ) / J″(θ)', clause: '第4条·只呈现不评判',
  presentation: '呈现迭代 / 搜索算法的数学形态，不替用户优化任何人生变量、不评判方案优劣' },
  { id: 'CLS-26', name: '拉格朗日乘子法', source: 'classic', domain: '优化与搜索', formula: 'L(x, λ) = f(x) − λ · g(x)', clause: '第4条·只呈现不评判',
  presentation: '呈现迭代 / 搜索算法的数学形态，不替用户优化任何人生变量、不评判方案优劣' },
  { id: 'CLS-27', name: '线性规划（单纯形）', source: 'classic', domain: '优化与搜索', formula: 'max cᵀx，s.t. Ax ≤ b，x ≥ 0', clause: '第4条·只呈现不评判',
  presentation: '呈现迭代 / 搜索算法的数学形态，不替用户优化任何人生变量、不评判方案优劣' },
  { id: 'CLS-28', name: '模拟退火', source: 'classic', domain: '优化与搜索', formula: 'P(接受劣解) = exp(−ΔE / T)', clause: '第4条·只呈现不评判',
  presentation: '呈现迭代 / 搜索算法的数学形态，不替用户优化任何人生变量、不评判方案优劣' },
  { id: 'CLS-29', name: '遗传算法', source: 'classic', domain: '优化与搜索', formula: '选择 / 交叉 / 变异 三轮迭代', clause: '第4条·只呈现不评判',
  presentation: '呈现迭代 / 搜索算法的数学形态，不替用户优化任何人生变量、不评判方案优劣' },
  { id: 'CLS-30', name: '二分查找', source: 'classic', domain: '优化与搜索', formula: 'T(n) = O(log n)', clause: '第4条·只呈现不评判',
  presentation: '呈现迭代 / 搜索算法的数学形态，不替用户优化任何人生变量、不评判方案优劣' },
  { id: 'CLS-31', name: 'A* 启发式搜索', source: 'classic', domain: '优化与搜索', formula: 'f(n) = g(n) + h(n)', clause: '第4条·只呈现不评判',
  presentation: '呈现迭代 / 搜索算法的数学形态，不替用户优化任何人生变量、不评判方案优劣' },

  // ================= 图与网络 =================
  { id: 'CLS-32', name: 'Dijkstra 最短路', source: 'classic', domain: '图与网络', formula: 'dist[v] = min(dist[v], dist[u] + w(u, v))' },
  { id: 'CLS-33', name: 'PageRank', source: 'classic', domain: '图与网络', formula: 'PR(i) = (1 − d) / N + d · Σ_j PR(j) / L(j)' },
  { id: 'CLS-34', name: '最小生成树', source: 'classic', domain: '图与网络', formula: 'Kruskal（按权升序并查集）/ Prim（贪心扩点）' },
  { id: 'CLS-35', name: '度分布与幂律', source: 'classic', domain: '图与网络', formula: 'P(k) ∝ k^(−γ)' },
  { id: 'CLS-36', name: '六度分隔 / 小世界', source: 'classic', domain: '图与网络', formula: '平均路径长 ≈ ln N / ln ⟨k⟩' },
  { id: 'CLS-37', name: '中心性指标', source: 'classic', domain: '图与网络', formula: '度中心性 / 介数中心性 / 接近中心性' },
  { id: 'CLS-38', name: '欧拉路径判定', source: 'classic', domain: '图与网络', formula: '连通且奇度顶点恰为 0 或 2 个' },

  // ================= 数与数列 =================
  { id: 'CLS-39', name: '斐波那契数列', source: 'classic', domain: '数与数列', formula: 'F(n) = F(n − 1) + F(n − 2)，F(0) = 0，F(1) = 1' },
  { id: 'CLS-40', name: '黄金分割', source: 'classic', domain: '数与数列', formula: 'φ = (1 + √5) / 2 ≈ 1.618' },
  { id: 'CLS-41', name: '等差数列求和', source: 'classic', domain: '数与数列', formula: 'Sₙ = n(a₁ + aₙ) / 2（本应用 52 周存钱即其特例，见 APP-31）' },
  { id: 'CLS-42', name: '等比数列求和', source: 'classic', domain: '数与数列', formula: 'Sₙ = a₁(1 − qⁿ) / (1 − q)' },
  { id: 'CLS-43', name: '素数定理', source: 'classic', domain: '数与数列', formula: 'π(x) ≈ x / ln x' },
  { id: 'CLS-44', name: 'Collatz 迭代', source: 'classic', domain: '数与数列', formula: 'n → n / 2（偶）；n → 3n + 1（奇）' },
  { id: 'CLS-45', name: '欧拉恒等式', source: 'classic', domain: '数与数列', formula: 'e^(iπ) + 1 = 0' },

  // ================= 几何与分形 =================
  { id: 'CLS-46', name: '勾股定理', source: 'classic', domain: '几何与分形', formula: 'a² + b² = c²' },
  { id: 'CLS-47', name: '欧拉多面体公式', source: 'classic', domain: '几何与分形', formula: 'V − E + F = 2' },
  { id: 'CLS-48', name: '分形维数（盒计数）', source: 'classic', domain: '几何与分形', formula: 'D = lim_{ε→0} log N(ε) / log(1 / ε)' },
  { id: 'CLS-49', name: '曼德博集', source: 'classic', domain: '几何与分形', formula: 'z_{n+1} = zₙ² + c（不逃逸者入集）' },
  { id: 'CLS-50', name: '维诺图', source: 'classic', domain: '几何与分形', formula: 'V(pᵢ) = {x | d(x, pᵢ) ≤ d(x, pⱼ), ∀j}' },
  { id: 'CLS-51', name: '德劳内三角剖分', source: 'classic', domain: '几何与分形', formula: '最大化最小角（空外接圆性质）' },
  { id: 'CLS-52', name: 'Haversine 球面距离', source: 'classic', domain: '几何与分形', formula: 'd = 2R · arcsin(√(sin²(Δφ/2) + cos φ₁ cos φ₂ sin²(Δλ/2)))' },

  // ================= 动力与随机过程 =================
  { id: 'CLS-53', name: '马尔可夫链稳态', source: 'classic', domain: '动力与随机过程', formula: 'π P = π，Σ πᵢ = 1' },
  { id: 'CLS-54', name: '随机游走', source: 'classic', domain: '动力与随机过程', formula: 'E[|Xₙ|] ∝ √n' },
  { id: 'CLS-55', name: 'Logistic 映射', source: 'classic', domain: '动力与随机过程', formula: 'x_{n+1} = r · xₙ · (1 − xₙ)' },
  { id: 'CLS-56', name: '洛伦兹吸引子', source: 'classic', domain: '动力与随机过程', formula: 'ẋ = σ(y − x)，ẏ = x(ρ − z) − y，ż = xy − βz' },
  { id: 'CLS-57', name: '指数增长与衰减', source: 'classic', domain: '动力与随机过程', formula: 'N(t) = N₀ · e^(kt)（本应用遗忘曲线即 k < 0 特例，见 APP-01）' },
  { id: 'CLS-58', name: '半衰期', source: 'classic', domain: '动力与随机过程', formula: 't½ = ln 2 / λ' },
  { id: 'CLS-59', name: '泊松过程', source: 'classic', domain: '动力与随机过程', formula: 'N(t) ~ Poisson(λt)' },

  // ================= 博弈与决策 =================
  { id: 'CLS-60', name: '期望值', source: 'classic', domain: '博弈与决策', formula: 'EV = Σ pᵢ · xᵢ', clause: '第4条·只呈现不评判', presentation: '呈现各结果的概率与数值对照，不替用户选择' },
  { id: 'CLS-61', name: '期望效用', source: 'classic', domain: '博弈与决策', formula: 'EU = Σ pᵢ · u(xᵢ)', clause: '第4条·只呈现不评判',
  presentation: '呈现概率与决策结构的纯数学形式，不替用户做选择、不评判得失对错' },
  { id: 'CLS-62', name: '纳什均衡', source: 'classic', domain: '博弈与决策', formula: '∀i：uᵢ(sᵢ*, s₋ᵢ*) ≥ uᵢ(sᵢ, s₋ᵢ*)', clause: '第4条·只呈现不评判',
  presentation: '呈现概率与决策结构的纯数学形式，不替用户做选择、不评判得失对错' },
  { id: 'CLS-63', name: '囚徒困境', source: 'classic', domain: '博弈与决策', formula: 'T > R > P > S 且 2R > T + S', clause: '第4条·只呈现不评判',
  presentation: '呈现概率与决策结构的纯数学形式，不替用户做选择、不评判得失对错' },
  { id: 'CLS-64', name: '决策树与逆向归纳', source: 'classic', domain: '博弈与决策', formula: '从叶节点回推 max / min（或期望）', clause: '第4条·只呈现不评判',
  presentation: '呈现概率与决策结构的纯数学形式，不替用户做选择、不评判得失对错' },
  { id: 'CLS-65', name: '蒙特卡洛估计', source: 'classic', domain: '博弈与决策', formula: 'θ̂ = (1/N) · Σ f(xᵢ)，xᵢ ~ p(x)', clause: '第4条·只呈现不评判',
  presentation: '呈现概率与决策结构的纯数学形式，不替用户做选择、不评判得失对错' },
  { id: 'CLS-66', name: '多臂老虎机（ε-greedy / UCB）', source: 'classic', domain: '博弈与决策', formula: 'UCB = x̄ᵢ + √(2 ln t / nᵢ)', clause: '第4条·只呈现不评判', presentation: '呈现探索/利用的数学权衡，不作行为引导或推荐' },

  // ================= 金融数学 =================
  { id: 'CLS-67', name: '复利', source: 'classic', domain: '金融数学', formula: 'A = P · (1 + r/n)^(nt)', clause: '第4条·只呈现不评判', presentation: '呈现复利的数学形态，不作理财建议' },
  { id: 'CLS-68', name: '年金现值', source: 'classic', domain: '金融数学', formula: 'PV = PMT · (1 − (1 + r)^(−n)) / r', clause: '第4条·只呈现不评判', presentation: '呈现贴现计算，不推荐任何产品与方案' },
  { id: 'CLS-69', name: '72 法则', source: 'classic', domain: '金融数学', formula: '翻倍年数 ≈ 72 / r(%)', clause: '第4条·只呈现不评判', presentation: '呈现翻倍周期的近似估算，不用于投资引导' },
  { id: 'CLS-70', name: '内部收益率 IRR', source: 'classic', domain: '金融数学', formula: 'Σ_t CF_t / (1 + IRR)^t = 0', clause: '第4条·只呈现不评判', presentation: '呈现现金流折现求解，不评价项目好坏' },
  { id: 'CLS-71', name: '夏普比率', source: 'classic', domain: '金融数学', formula: '(R_p − R_f) / σ_p', clause: '第4条·只呈现不评判', presentation: '呈现风险调整收益的定义式，不作投资建议' },
  { id: 'CLS-72', name: 'Black-Scholes 期权定价', source: 'classic', domain: '金融数学', formula: 'C = S₀N(d₁) − K e^(−rt) N(d₂)', clause: '第4条·只呈现不评判', presentation: '呈现定价公式的数学结构，不涉及任何交易引导' },
  { id: 'CLS-73', name: '最大回撤', source: 'classic', domain: '金融数学', formula: 'MDD = max_{t} (peak_t − valley_t) / peak_t', clause: '第4条·只呈现不评判', presentation: '呈现峰谷落差这一事实量，不评判风险高低' },

  // ================= 认知与心理定律 =================
  { id: 'CLS-74', name: '韦伯-费希纳定律', source: 'classic', domain: '认知与心理定律', formula: 'S = k · ln(I / I₀)' },
  { id: 'CLS-75', name: '希克定律', source: 'classic', domain: '认知与心理定律', formula: 'T = a + b · log₂(n + 1)' },
  { id: 'CLS-76', name: '菲茨定律', source: 'classic', domain: '认知与心理定律', formula: 'T = a + b · log₂(D / W + 1)' },
  { id: 'CLS-77', name: '米勒定律 7±2', source: 'classic', domain: '认知与心理定律', formula: '工作记忆容量 ≈ 7 ± 2 个组块' },
  { id: 'CLS-78', name: '蔡格尼克效应', source: 'classic', domain: '认知与心理定律', formula: '未完成任务的回忆率高于已完成任务' },
  { id: 'CLS-79', name: '耶基斯-多德森定律', source: 'classic', domain: '认知与心理定律', formula: '绩效 ~ 倒 U 型（关于唤醒水平）', clause: '第4条·只呈现不评判', presentation: '呈现倒 U 曲线形态，不宣称「你的压力刚刚好 / 过头了」' },
  { id: 'CLS-80', name: '学习曲线（幂律）', source: 'classic', domain: '认知与心理定律', formula: 'Tₙ = T₁ · n^(−b)', clause: '第4条·只呈现不评判', presentation: '呈现练习次数与耗时的幂律关系，不评判学习快慢' },
  { id: 'CLS-81', name: '间隔效应', source: 'classic', domain: '认知与心理定律', formula: '同等总时长下，分散复习的保持率高于集中复习', note: '本应用的应用形态见 APP-09 知识年轮间隔重复与规格 #7 SM-2。' },

  // ================= 尺度与分布 =================
  { id: 'CLS-82', name: '齐夫定律', source: 'classic', domain: '尺度与分布', formula: 'f · r = C（频次 × 排名 ≈ 常数）' },
  { id: 'CLS-83', name: '本福特定律', source: 'classic', domain: '尺度与分布', formula: 'P(d) = log₁₀(1 + 1 / d)' },
  { id: 'CLS-84', name: '长尾分布', source: 'classic', domain: '尺度与分布', formula: '尾部累计量可观：Σ_{r>R} f(r) 不可忽略' },
  { id: 'CLS-85', name: '基尼系数', source: 'classic', domain: '尺度与分布', formula: 'G = A / (A + B)（洛伦兹曲线与绝对平等线之间的面积比）' },
  { id: 'CLS-86', name: '洛伦兹曲线', source: 'classic', domain: '尺度与分布', formula: 'L(p) = 累计份额（关于人口累计占比 p）' },
  { id: 'CLS-87', name: '对数正态分布', source: 'classic', domain: '尺度与分布', formula: 'ln X ~ N(μ, σ²)' },
  { id: 'CLS-88', name: '圣彼得堡悖论', source: 'classic', domain: '尺度与分布', formula: 'EV = Σ 2⁻ⁿ · 2ⁿ → ∞（期望值发散）' },
]

/** 按领域分组（保持 INVENTORY_DOMAINS 顺序，未列出的领域排最后） */
export function groupInventoryByDomain(models: InventoryModel[] = INVENTORY): Array<{
  domain: string
  models: InventoryModel[]
}> {
  const map = new Map<string, InventoryModel[]>()
  for (const m of models) {
    const arr = map.get(m.domain) ?? []
    arr.push(m)
    map.set(m.domain, arr)
  }
  const ordered = INVENTORY_DOMAINS.filter((d) => map.has(d)).map((d) => ({
    domain: d,
    models: map.get(d)!,
  }))
  for (const [d, arr] of map) {
    if (!INVENTORY_DOMAINS.includes(d)) ordered.push({ domain: d, models: arr })
  }
  return ordered
}

/** 按来源计数 */
export function countInventoryBySource(models: InventoryModel[] = INVENTORY): Record<
  InventorySource,
  number
> {
  const acc: Record<InventorySource, number> = { app: 0, classic: 0 }
  for (const m of models) acc[m.source]++
  return acc
}
