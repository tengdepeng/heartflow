// ============================================================
// INCR-566：数学殿堂 · 112 模型全集目录
// 数据来源：各类文件/规格/人生调度APP_架构B_V2_112模型全集与28岁演算.txt（V2.0 · 112 模型全集）
// 宪法约束：本应用「只呈现不评判、本地私有」。故：
//   - status='implemented'：该模型的数学形态已在某房间以「呈现式」落地（零网络、不评判），room 指向真实房间路由。
//   - status='redline'：与宪法红线硬冲突（评分/处方/优化器内核/健康建议/社交或财富评判），本应用刻意不实现，仅作公式科普参考。
//   - status='reference'：模型真实存在，但当前无数据底座或未接，仅作公式参考。
// 引擎对数据无感知，全部为静态目录 + 纯函数分组 helper。
// ============================================================

export type MathModelStatus = 'implemented' | 'redline' | 'reference'

export interface MathModel {
  /** 规格编号 1..112 */
  id: number
  name: string
  /** 资源池（规格索引分组） */
  pool: string
  /** 关键数学公式 / 表达式（符号形式，非计算值） */
  formula: string
  status: MathModelStatus
  /** 已落地房间路由 path（status='implemented' 时有效，用于跳转） */
  room?: string
  /** 注释：红线说明不实现原因 / 已实现说明落地房间 / 参考说明缺数据底座 */
  note?: string
}

/** 资源池顺序（与规格索引分组一致） */
export const MATH_POOLS: string[] = [
  '任务价值',
  '脑力精力',
  '记忆认知',
  '情绪',
  '意志力',
  '风险',
  '全局',
  '生理',
  '财富',
  '社交',
  '时间',
  '不确定性',
  '顶层',
  '人生',
  '健康衰老',
]

// 已落地房间 → 路由 path 映射（供 implemented 卡跳转）
const ROOM_GOALS = '/goals' // 留光阁
const ROOM_KNOWLEDGE = '/knowledge' // 经略阁
const ROOM_TIMELINE = '/time-corridor' // 时间长廊
const ROOM_WILL = '/discipline-workshop' // 自律工坊
const ROOM_GARDEN = '/garden' // 情绪花房
const ROOM_ANCHOR = '/anchor' // 逐日心锚（照片/日记）
const ROOM_WORKLOG = '/worklog' // 更漏

export const MATH_MODELS: MathModel[] = [
  // ---------------- 任务价值 ----------------
  { id: 1, name: 'RICE 优先级', pool: '任务价值', formula: 'Priority = (Impact × Confidence × Reach) / Effort', status: 'redline', note: '优先级评判类，撞模块十「拒四象限优先级评判」红线' },
  { id: 2, name: '时间衰减价值', pool: '任务价值', formula: 'V(t) = V₀ · e^(−λt)', status: 'redline', note: '价值重排/评判，本应用不做' },
  { id: 3, name: '机会成本', pool: '任务价值', formula: 'OC = max(Altᵢ) − chosen_return', status: 'redline', note: '决策处方类，刻意不实现' },
  { id: 12, name: '帕累托收益', pool: '任务价值', formula: '80% value from 20% tasks', status: 'redline', note: '优先级评判，撞红线' },
  { id: 14, name: '边际任务收益递减', pool: '任务价值', formula: 'dU/dq → 0', status: 'redline', note: '收益优化处方，刻意不实现' },
  { id: 15, name: '任务失败代价', pool: '任务价值', formula: 'Cost = P(fail) · Loss', status: 'redline', note: '风险处方，刻意不实现' },
  { id: 16, name: '依赖链拓扑权重', pool: '任务价值', formula: 'W = Σ dep_path_weights', status: 'redline', note: '编排评判，刻意不实现' },
  { id: 25, name: '机会价值贴现', pool: '任务价值', formula: 'PV = FV / (1+r)^t', status: 'redline', note: '财务/优化处方，刻意不实现' },
  { id: 27, name: '目标对齐余弦', pool: '任务价值', formula: 'Align = cos(θ) = (a·b) / (|a||b|)', status: 'redline', note: '目标重排评判，撞红线' },

  // ---------------- 脑力精力 ----------------
  { id: 4, name: '疲劳积分', pool: '脑力精力', formula: 'F = ∫ fatigue_rate dt', status: 'reference', note: '无实时疲劳采集底座，仅参考' },
  { id: 5, name: '90min 超日节律', pool: '脑力精力', formula: 'Rhythm(Δt) = |sin(π · (t mod 90) / 90)|', status: 'implemented', room: ROOM_TIMELINE, note: '已在时间长廊以「超日节律」呈现（#5）' },
  { id: 6, name: '精力恢复饱和', pool: '脑力精力', formula: 'R(s) = Rmax · (1 − e^(−s/τ))', status: 'reference', note: '无精力计量底座，仅参考' },
  { id: 17, name: '个性化昼夜余弦节律', pool: '脑力精力', formula: 'C(t) = cos(2π (t − φ) / 24)', status: 'implemented', room: ROOM_TIMELINE, note: '已在时间长廊以「昼夜余弦」呈现（#17）' },
  { id: 19, name: '任务切换损耗', pool: '脑力精力', formula: 'Switch = α · log(switches)', status: 'implemented', room: ROOM_WORKLOG, note: '已在更漏以「任务切换损耗」呈现（INCR-567，跨工作分类切换频度）' },

  // ---------------- 记忆认知 ----------------
  { id: 7, name: 'SM-2 记忆算法', pool: '记忆认知', formula: 'Iₙ₊₁ = Iₙ + Δ(I|R), EF = I × 2.5', status: 'implemented', room: ROOM_KNOWLEDGE, note: '已在经略阁闪卡面板以本地 SM-2 实现（easiness 初始 2.5 / 质量 q 0~5），间隔重复调度' },
  { id: 8, name: '记忆干扰衰减', pool: '记忆认知', formula: 'Retention = e^(−a · similarity)', status: 'reference', note: '无干扰实验底座，仅参考' },
  { id: 20, name: '认知负荷模型', pool: '记忆认知', formula: 'Load = w₁·intrinsic + w₂·extraneous', status: 'reference', note: '无负荷采样底座，仅参考' },
  { id: 21, name: '记忆泛化衰减', pool: '记忆认知', formula: 'G = e^(−distance / σ)', status: 'reference', note: '无泛化测量底座，仅参考' },
  { id: 22, name: '前摄/倒摄抑制', pool: '记忆认知', formula: 'Inhibit = f(overlap, order)', status: 'reference', note: '无序列学习底座，仅参考' },
  { id: 90, name: '记忆隆起（怀旧 bump）', pool: '记忆认知', formula: 'Bump：中年期回忆隆起', status: 'reference', note: '已由 #97 回忆权重高斯隆起细化落地于留光阁' },
  { id: 93, name: '生活事件遗忘曲线', pool: '记忆认知', formula: 'R = e^(−t / S)', status: 'implemented', room: ROOM_GOALS, note: '已在留光阁以「留存衰减」呈现（#93）' },
  { id: 94, name: '记忆显著性', pool: '记忆认知', formula: 'Salience = Σ neutral_signals (0~100)', status: 'implemented', room: ROOM_GOALS, note: '已在留光阁以「被触碰最久的印记」呈现（#94）' },
  { id: 95, name: '记忆压缩合并（重复日）', pool: '记忆认知', formula: 'compression = distinct_days / total', status: 'implemented', room: ROOM_GOALS, note: '已在留光阁以「聚集与铺展」呈现（#95）' },
  { id: 96, name: '叙事自我连续性', pool: '记忆认知', formula: 'continuity = coverage·0.7 + streak·0.3', status: 'implemented', room: ROOM_GOALS, note: '已在留光阁以「持续在场形态」呈现（#96）' },
  { id: 97, name: '回忆权重高斯隆起', pool: '记忆认知', formula: 'w = e^(−age² / 2σ²)', status: 'implemented', room: ROOM_GOALS, note: '已在留光阁以「回忆权重隆起」呈现（#97，细化 #90）' },
  { id: 98, name: '回忆检索成本', pool: '记忆认知', formula: 'cost = age·0.45 + anchor·0.3 + revisit·0.25', status: 'implemented', room: ROOM_GOALS, note: '已在留光阁以「唤起难易」呈现（#98）' },
  { id: 99, name: '记忆叙事效用 U_nar', pool: '记忆认知', formula: 'u_nar = Σ comp·w (0~1)', status: 'implemented', room: ROOM_GOALS, note: '已在留光阁以「叙事素材丰满度」呈现（#99，非生命效用优化）' },
  { id: 100, name: '负向印记（创伤）', pool: '记忆认知', formula: '—', status: 'redline', note: '宪法红线：不采集情绪效价、不作创伤评估，仅作公式科普' },
  { id: 101, name: '记忆重构偏差', pool: '记忆认知', formula: 'reconstruction drift', status: 'reference', note: '已在留光阁作科普卡；不推断偏差，仅参考' },
  { id: 102, name: '叙事熵', pool: '记忆认知', formula: 'H = −Σ pᵢ · log₂ pᵢ (bit)', status: 'implemented', room: ROOM_GOALS, note: '已在留光阁以「叙事铺开度」呈现（#102）' },
  { id: 108, name: '梦境记忆巩固', pool: '记忆认知', formula: 'C = k_d · DeepSleep_h', status: 'reference', note: '需手环深睡数据底座，当前无，仅参考' },
  { id: 109, name: '感官多通道编码', pool: '记忆认知', formula: 'Enc = 1 − Π(1 − wᵢ)', status: 'reference', note: '无多通道标签底座，仅参考' },
  { id: 110, name: '外部记忆强化（照片/日记）', pool: '记忆认知', formula: 'R = 1 + k_e · log(N_photo)', status: 'implemented', room: ROOM_ANCHOR, note: '照片/日记锚定已在逐日心锚落地（#110）' },
  { id: 111, name: '闪光灯记忆（高强度情绪）', pool: '记忆认知', formula: 'M = A_emotion · S_sig', status: 'reference', note: '无高强度事件标注底座，仅参考' },
  { id: 112, name: '情境场景记忆', pool: '记忆认知', formula: 'C_recall = Ctx_cue · M_rem', status: 'reference', note: '无场景编码底座，仅参考' },

  // ---------------- 情绪 ----------------
  { id: 9, name: '情绪基线回归', pool: '情绪', formula: 'E(t) = E_base + β·(state − E_base)', status: 'implemented', room: ROOM_GARDEN, note: '已在情绪花房以「情绪节律·呈现」落地（#9）' },
  { id: 23, name: '压力累积释放', pool: '情绪', formula: 'Stress = ∫(load − recover) dt', status: 'implemented', room: ROOM_GARDEN, note: '已在情绪花房以「压力累积」呈现（#23）' },
  { id: 29, name: '情绪多维向量（效价×唤醒）', pool: '情绪', formula: '(Valence, Arousal) ∈ [−1,1]²', status: 'implemented', room: ROOM_GARDEN, note: '已在情绪花房以「心情格」呈现（#29）' },
  { id: 30, name: '情绪惯性衰减', pool: '情绪', formula: 'I(t) = I₀ · e^(−t/τ)', status: 'implemented', room: ROOM_GARDEN, note: '已在情绪花房以「情绪惯性」呈现（#30）' },
  { id: 31, name: '情绪资源占用', pool: '情绪', formula: 'Occ = w · Σ |emotionᵢ|', status: 'implemented', room: ROOM_GARDEN, note: '已在情绪花房以「情绪资源占用」呈现（#31）' },
  { id: 32, name: '情绪切换代价', pool: '情绪', formula: 'Cost = ∂(emotion)/∂t · k', status: 'implemented', room: ROOM_GARDEN, note: '已在情绪花房以「情绪切换」呈现（#32）' },
  { id: 33, name: '情绪疲劳累积', pool: '情绪', formula: 'Fatigue = Σ (arousal − rest)', status: 'implemented', room: ROOM_GARDEN, note: '已在情绪花房以「情绪疲劳」呈现（#33）' },
  { id: 24, name: '期望落差（挫败）', pool: '情绪', formula: 'Δ = Expected − Actual', status: 'reference', note: '需期望输入，当前无采集，留作参考（INCR-560 跳过）' },

  // ---------------- 意志力 ----------------
  { id: 10, name: '意志力损耗（旧）', pool: '意志力', formula: 'W_loss = k · tasks', status: 'reference', note: '已由 #73 改进版取代，仅参考' },
  { id: 73, name: '意志力存量（改进）', pool: '意志力', formula: 'W = W₀ + gains − costs', status: 'reference', note: '无统一意志力计量底座，仅参考' },
  { id: 74, name: '意志力任务成本分类', pool: '意志力', formula: 'Cost = f(difficulty, tier)', status: 'implemented', room: ROOM_WILL, note: '已在自律工坊以「任务成本构成」呈现（#74）' },
  { id: 75, name: '意志力恢复饱和', pool: '意志力', formula: 'R = Rmax · (1 − e^(−s/τ))', status: 'reference', note: '无恢复采样底座，仅参考' },
  { id: 76, name: '启动阻力（拖延）', pool: '意志力', formula: 'Friction = k · (1 − momentum)', status: 'reference', note: '无启动事件底座，仅参考' },
  { id: 77, name: '意志力持久衰减', pool: '意志力', formula: 'W(t) = W₀ · e^(−t/τ)', status: 'reference', note: '无持续监测底座，仅参考' },
  { id: 78, name: '诱惑吸引力', pool: '意志力', formula: 'Pull = valence · proximity', status: 'reference', note: '无诱惑标注底座，仅参考' },
  { id: 79, name: '目标承诺强度', pool: '意志力', formula: 'Commit = Σ intention · weight', status: 'reference', note: '无承诺追踪底座，仅参考' },
  { id: 80, name: '意志力反弹透支（报复摆烂）', pool: '意志力', formula: 'Rebound = −W_overdraw', status: 'reference', note: '无透支事件底座，仅参考' },
  { id: 81, name: '环境诱惑负荷', pool: '意志力', formula: 'Load = Σ temptations', status: 'reference', note: '无环境标注底座，仅参考' },
  { id: 82, name: '习惯自动化（省意志力）', pool: '意志力', formula: 'Auto = strength_level', status: 'implemented', room: ROOM_WILL, note: '已在自律工坊以「习惯稳固度」呈现（#82）' },
  { id: 83, name: '意志力昼夜节律', pool: '意志力', formula: 'W(t) = base + A · sin(2πt/24)', status: 'implemented', room: ROOM_WILL, note: '已在自律工坊以「时段偏好」呈现（#83）' },
  { id: 84, name: '意志力-身心权衡', pool: '意志力', formula: 'Tradeoff(W,B) = εW − ζB', status: 'reference', note: '权衡无底座，仅参考' },

  // ---------------- 风险 ----------------
  { id: 11, name: '蒙特卡洛完成概率', pool: '风险', formula: 'P_done ≈ (1/N) · Σ I(completedᵢ)', status: 'reference', note: '需蒙特卡洛模拟底座，仅参考' },
  { id: 26, name: '卡尔曼滤波耗时校准', pool: '风险', formula: 'x̂ = K·z + (1−K)·x̂_prev', status: 'reference', note: '需时序观测底座，仅参考' },

  // ---------------- 全局 ----------------
  { id: 13, name: '任务熵', pool: '全局', formula: 'H = −Σ pᵢ · log pᵢ', status: 'implemented', room: ROOM_WORKLOG, note: '已在更漏以「任务熵」呈现（INCR-567，五大工作分类的时长分布）' },
  { id: 28, name: '稳态恢复裕度', pool: '全局', formula: 'Margin = capacity − load', status: 'reference', note: '无容量计量底座，仅参考' },
  { id: 50, name: '身心-财富权衡', pool: '全局', formula: 'Tradeoff(W, H) = αW − βH', status: 'redline', note: '财富/健康权衡评判，撞红线刻意不实现' },
  { id: 58, name: '社交-精力权衡', pool: '全局', formula: 'Tradeoff(S, E) = γS − δE', status: 'redline', note: '社交/精力权衡评判，撞红线刻意不实现' },
  { id: 69, name: '冗余安全缓冲', pool: '全局', formula: 'Buffer = capacity · (1 − util)', status: 'reference', note: '无系统容量底座，仅参考' },
  { id: 72, name: '系统韧性', pool: '全局', formula: 'Resilience = recover_rate / shock', status: 'reference', note: '无系统冲击底座，仅参考' },

  // ---------------- 生理 ----------------
  { id: 18, name: '睡眠债累积', pool: '生理', formula: 'Debt = Σ (need − slept)', status: 'reference', note: '需睡眠记录底座，仅参考' },
  { id: 34, name: 'HRV 自主神经恢复', pool: '生理', formula: 'HRV_rec = f(RMSSD)', status: 'reference', note: '需 HRV 采集底座，仅参考' },
  { id: 35, name: '躯体疲劳累积恢复', pool: '生理', formula: 'BF = load − recover', status: 'reference', note: '需躯体传感底座，仅参考' },
  { id: 36, name: '恢复窗口边际收益', pool: '生理', formula: 'MR = ∂(recover)/∂(time)', status: 'reference', note: '无恢复采样底座，仅参考' },
  { id: 37, name: '昼夜体温节律', pool: '生理', formula: 'T(t) = T₀ + A · sin(2πt/24)', status: 'reference', note: '需体温采集底座，仅参考' },
  { id: 38, name: '皮质醇节律', pool: '生理', formula: 'Cortisol = A · e^(−t/τ)（晨峰）', status: 'reference', note: '需皮质醇采集底座，仅参考' },
  { id: 39, name: '微损伤超量恢复', pool: '生理', formula: 'Supercomp = load · (1 + ε)', status: 'reference', note: '需训练负荷底座，仅参考' },
  { id: 40, name: '身体恢复熵', pool: '生理', formula: 'H_body = −Σ pᵢ · log pᵢ', status: 'reference', note: '无恢复分布底座，仅参考' },

  // ---------------- 财富 ----------------
  { id: 41, name: '净现金流', pool: '财富', formula: 'Net = Income − Expense', status: 'redline', note: '理财/财富评判，Heartflow 无理财房间，刻意不实现' },
  { id: 42, name: '复利资产增长', pool: '财富', formula: 'A = P · (1+r)^n', status: 'redline', note: '财富优化，刻意不实现' },
  { id: 43, name: '应急储备安全系数', pool: '财富', formula: 'Safety = reserve / monthly_burn', status: 'redline', note: '财富建议，刻意不实现' },
  { id: 44, name: '财富时间贴现', pool: '财富', formula: 'PV = FV / (1+r)^t', status: 'redline', note: '财务优化，刻意不实现' },
  { id: 45, name: '人力资本折现', pool: '财富', formula: 'HC = Σ earnings_t / (1+r)^t', status: 'redline', note: '财富/人力估值，刻意不实现' },
  { id: 46, name: '财富波动率', pool: '财富', formula: 'σ = sqrt(Var(returns))', status: 'redline', note: '财富风险，刻意不实现' },
  { id: 47, name: '储蓄边际效用递减', pool: '财富', formula: 'dU/ds → 0', status: 'redline', note: '财富效用评判，刻意不实现' },
  { id: 48, name: '通胀侵蚀', pool: '财富', formula: 'Real = Nominal / (1+π)^t', status: 'redline', note: '财富计量，刻意不实现' },
  { id: 49, name: '资本分配帕累托', pool: '财富', formula: 'alloc frontier', status: 'redline', note: '财富配置处方，刻意不实现' },

  // ---------------- 社交 ----------------
  { id: 51, name: '社交资本存量', pool: '社交', formula: 'SC = Σ tie_strength', status: 'redline', note: '社交评分/存量评判，撞模块十一「拒社交评分」红线' },
  { id: 52, name: '社交维护边际成本', pool: '社交', formula: 'MC = ∂(cost)/∂(tie)', status: 'redline', note: '社交成本优化，刻意不实现' },
  { id: 53, name: '关系信任向量', pool: '社交', formula: 'Trust = (cred, reli, inti)', status: 'redline', note: '关系评分，撞红线' },
  { id: 54, name: '社交机会转化率', pool: '社交', formula: 'Conv = gains / contacts', status: 'redline', note: '社交量化评判，刻意不实现' },
  { id: 55, name: '人际冲突应激冲击', pool: '社交', formula: 'Stress += shock', status: 'redline', note: '社交应激处方，刻意不实现' },
  { id: 56, name: '社交带宽（邓巴数）', pool: '社交', formula: 'Dunbar ≈ 150', status: 'redline', note: '社交上限评判，撞红线' },
  { id: 57, name: '社交回报贴现', pool: '社交', formula: 'PV = social / (1+r)^t', status: 'redline', note: '社交量化，刻意不实现' },

  // ---------------- 时间 ----------------
  { id: 59, name: '时间资产折旧', pool: '时间', formula: 'T_dep = T₀ · e^(−t/τ)', status: 'redline', note: '优化器内核/机会成本，撞「只呈现不评判」红线' },
  { id: 60, name: '时间机会成本向量', pool: '时间', formula: 'OC_vec = ∇(value / time)', status: 'redline', note: '优化器内核，刻意不实现' },
  { id: 61, name: '时间碎片化损耗', pool: '时间', formula: 'Fragm = Σ gaps / blocks', status: 'implemented', room: ROOM_TIMELINE, note: '已在时间长廊以「碎片化」呈现（#61）' },
  { id: 62, name: '生命效用累积 U_life', pool: '时间', formula: 'U_life = ∫ util dt', status: 'redline', note: '顶层优化器内核，撞「只呈现不评判」红线' },
  { id: 63, name: '时间稀缺感知', pool: '时间', formula: 'Scarcity = demand / capacity', status: 'implemented', room: ROOM_TIMELINE, note: '已在时间长廊以「稀缺感知」呈现（#63）' },
  { id: 64, name: '时间熵', pool: '时间', formula: 'H_t = −Σ pᵢ · log pᵢ', status: 'implemented', room: ROOM_TIMELINE, note: '已在时间长廊以「时间熵」呈现（#64）' },

  // ---------------- 不确定性 ----------------
  { id: 65, name: '贝叶斯信念更新', pool: '不确定性', formula: 'P(H|D) = P(D|H)·P(H) / P(D)', status: 'reference', note: '无信念追踪底座；已在经略阁以科普卡演示数学形态（INCR-568），不涉及个人数据' },
  { id: 66, name: '前景理论（损失厌恶）', pool: '不确定性', formula: 'v(x) = x^α (x≥0); −λ(−x)^β (x<0)', status: 'reference', note: '行为经济学参考，无决策底座；已在经略阁作科普卡（INCR-568）' },
  { id: 67, name: '能力置信区间', pool: '不确定性', formula: 'CI = μ ± z·σ/√n', status: 'reference', note: '无能力采样底座；已在经略阁以科普卡演示 √n 收窄形态（INCR-568）' },
  { id: 68, name: '实物期权价值', pool: '不确定性', formula: 'Option = max(0, S − K)', status: 'reference', note: '金融期权，仅参考' },
  { id: 70, name: '认知偏见叠加修正', pool: '不确定性', formula: 'bias_total = Π(1 + biasᵢ)', status: 'reference', note: '无偏见标注底座；已在经略阁作科普卡（INCR-568）' },

  // ---------------- 顶层 ----------------
  { id: 71, name: '多目标帕累托前沿', pool: '顶层', formula: 'Pareto = {x : ¬dominated}', status: 'reference', note: '优化器，仅参考' },

  // ---------------- 人生 ----------------
  { id: 85, name: '主观时间感知（年龄反比例）', pool: '人生', formula: 'T_subj ∝ 1 / Age', status: 'implemented', room: ROOM_KNOWLEDGE, note: '已在经略阁以「人生周期·常识镜」呈现（#85）' },
  { id: 86, name: '黄金分割人生阶段（φ=0.618）', pool: '人生', formula: 'kink₁ = L·(1−φ), kink₂ = L·φ', status: 'implemented', room: ROOM_KNOWLEDGE, note: '已在经略阁以「三阶段」呈现（#86）' },
  { id: 87, name: '剩余有效时间资产', pool: '人生', formula: 'T_eff = (L − Age) · η_phys', status: 'redline', note: '需年龄字段 + 优化器内核，撞红线（已作通用科普）' },
  { id: 88, name: '生命效用密度', pool: '人生', formula: 'u_d = HC′ + W′ + S′ − HealthLoss', status: 'redline', note: '生命效用优化，撞「只呈现不评判」红线' },
  { id: 89, name: '试错成本随年龄增长', pool: '人生', formula: 'C_trial = C₀ · e^(k_t · Age)', status: 'implemented', room: ROOM_KNOWLEDGE, note: '已在经略阁以「试错成本」呈现（#89）' },
  { id: 91, name: '生命资产跨期折现', pool: '人生', formula: 'PV = Σ asset_t / (1+r)^t', status: 'redline', note: '优化器内核，刻意不实现' },
  { id: 92, name: '人生阶段熵', pool: '人生', formula: 'H_life = −Σ p_stage · log p_stage', status: 'redline', note: '人生效用优化，刻意不实现' },
  { id: 107, name: '传承资产模型（代际）', pool: '人生', formula: 'Legacy = W_trans + S_trans + N_trans', status: 'reference', note: '无传承采集底座，仅参考' },

  // ---------------- 健康衰老 ----------------
  { id: 103, name: '生理机能衰减（Gompertz）', pool: '健康衰老', formula: 'M(t)=a·e^(b·t); Fit=e^(−∫M)', status: 'redline', note: '健康建议/寿命预测，撞模块十五「拒健康建议」红线' },
  { id: 104, name: '老年疾病累积风险', pool: '健康衰老', formula: 'D = Σ pᵢ(age)', status: 'redline', note: '健康风险预测，撞红线' },
  { id: 105, name: '流体/晶体智力双曲线', pool: '健康衰老', formula: 'FI=e^(−k_f(age−20)); CI=1−e^(−k_c·age)', status: 'redline', note: '健康/能力评估，撞红线' },
  { id: 106, name: '健康赤字累积', pool: '健康衰老', formula: 'HD = max(0, HD_prev + Damage − Repair)', status: 'redline', note: '健康赤字追踪，撞红线' },
]

// ----------------------------------------------------------------------------
// 纯函数 helper（视图消费，便于分组/计数/筛选）
// ----------------------------------------------------------------------------

/** 按资源池分组（保持 MATH_POOLS 顺序；池内按编号升序） */
export function groupModelsByPool(models: MathModel[] = MATH_MODELS): { pool: string; models: MathModel[] }[] {
  const map = new Map<string, MathModel[]>()
  for (const m of models) {
    if (!map.has(m.pool)) map.set(m.pool, [])
    map.get(m.pool)!.push(m)
  }
  const out: { pool: string; models: MathModel[] }[] = []
  for (const pool of MATH_POOLS) {
    const list = (map.get(pool) ?? []).slice().sort((a, b) => a.id - b.id)
    if (list.length) out.push({ pool, models: list })
  }
  return out
}

/** 统计各状态数量 */
export function countByStatus(models: MathModel[] = MATH_MODELS): Record<MathModelStatus, number> {
  const acc: Record<MathModelStatus, number> = { implemented: 0, redline: 0, reference: 0 }
  for (const m of models) acc[m.status]++
  return acc
}

/** 状态中文标签 */
export const STATUS_LABEL: Record<MathModelStatus, string> = {
  implemented: '已落地',
  redline: '红线 · 刻意不实现',
  reference: '参考',
}
