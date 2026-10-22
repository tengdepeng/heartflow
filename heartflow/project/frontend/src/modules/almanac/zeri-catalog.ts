// ============================================================
// 择吉事项库（本地静态 · 零联网）
//
// 为什么单独建这一层：
//   `almanac/index.ts` 的 BUILDING_YI / BUILDING_JI 只覆盖 31 个宜项 + 10 个忌项，
//   且**多数事项只有「宜」没有「忌」**（如「纳财」「入学」「立券」「祈福」），
//   既查不全也无法回答"某事项哪天不合适"。
//   本层把事项抽成**带类别的目录**，让「宜/忌/择吉筛选」都以事项为单位工作，
//   事项库可独立扩展而不必改算法层。
//
// 数据性质与口径：
//  · 条目本身取传统通书的通行分类（嫁娶/动土/安葬…），属**民俗口径**。
//  · 各家通书对同日宜忌的判定并不一致，本层**不宣称**某日宜某事项
//    （那需要逐日通书数据，超出本地可算范围）；此处提供的是
//    ① 事项目录与分类 ② 各事项的传统宜忌倾向说明 ③ 择吉筛选时的匹配口径。
//  · 判定仍由建除十二值 + 值神黄黑道给出（见 almanac/index.ts），
//    本层只负责"事项"这一侧的元数据。
//
// ⚠️ 宪法：只呈现，不评判。不出现「吉日/凶日/大吉」等断言。
// ============================================================

/** 事项类别 */
export type ZeriCategory =
  | 'human' // 人事（嫁娶、入学、任免…）
  | 'earth' // 土木（动土、建造、拆卸…）
  | 'wealth' // 财货（交易、纳财、开市…）
  | 'life' // 生命（安葬、疗病、祭祀…）
  | 'move' // 出行迁徙
  | 'house' // 居所（入宅、移徙…）
  | 'misc' // 其他（裁衣、捕捉、纳畜…）

export const ZERI_CATEGORY_LABEL: Record<ZeriCategory, string> = {
  human: '人事',
  earth: '土木',
  wealth: '财货',
  life: '生命',
  move: '出行',
  house: '居所',
  misc: '杂项',
}

/** 一个事项条目 */
export interface ZeriItem {
  /** 事项名（与宜忌文案用词一致，便于匹配） */
  name: string
  /** 类别 */
  category: ZeriCategory
  /** 该事项的传统说明（民俗口径，仅呈现） */
  note: string
}

/**
 * 事项目录（按传统通书分类整理，共 60 项）。
 *
 * 说明文本统一采用「传统上以为…」的表述，避免把民俗说法写成事实判断。
 */
export const ZERI_CATALOG: readonly ZeriItem[] = [
  // ---- 人事 ----
  { name: '嫁娶', category: 'human', note: '传统通书列为人生大事之一，择日多取天德、月德、三合等日。' },
  { name: '纳采', category: 'human', note: '纳采与嫁娶同属婚娶礼俗，传统上多同日并称。' },
  { name: '订盟', category: 'human', note: '订盟立约，传统上取与嫁娶相近的吉日。' },
  { name: '冠笄', category: 'human', note: '古代冠礼与笄礼，传统上视作人生礼制节点。' },
  { name: '入学', category: 'human', note: '传统上视为开启智慧的时点，择日多取清吉之日。' },
  { name: '赴任', category: 'human', note: '任官赴任，传统上取与出行、赴任同类的顺遂之日。' },
  { name: '出行', category: 'move', note: '外出远行，传统上最重「驿马」「天马」等神煞是否值日。' },
  { name: '词讼', category: 'human', note: '诉讼一项，传统通书多列于忌侧，取其争斗之意。' },
  { name: '求嗣', category: 'human', note: '求子传统上视作郑重之事，择日讲究较多。' },
  { name: '收养', category: 'human', note: '收养、过继之类，传统上多取安静之日。' },
  { name: '沐浴', category: 'life', note: '沐浴洁身，传统上取与「除服」相近的 cleansing 之日。' },
  { name: '理发', category: 'misc', note: '传统上理发与「彭祖百忌」相呼应，按日干支有相应忌讳。' },

  // ---- 土木 ----
  { name: '动土', category: 'earth', note: '动土为破土之首，传统上最重地势与土神是否相合。' },
  { name: '破土', category: 'earth', note: '破土与动土相近，传统上多同日并称。' },
  { name: '筑基', category: 'earth', note: '筑基动土，传统上视为工程的起始，取日多同动土。' },
  { name: '起基', category: 'earth', note: '起基与筑基相近，传统上取土神不动之日。' },
  { name: '建造', category: 'earth', note: '营造房屋，传统上与「动土」相参。' },
  { name: '修造', category: 'earth', note: '修造含修理与改建，传统上多与「建造」同论。' },
  { name: '拆卸', category: 'earth', note: '拆除本身带「破」义，传统上常列于忌侧。' },
  { name: '筑堤', category: 'earth', note: '筑堤治水，传统上取与「开沟」相近的日子。' },
  { name: '开渠', category: 'earth', note: '开渠引水，传统上属土功，与动土同类。' },
  { name: '填穴', category: 'earth', note: '填埋穴道，传统上多与「塞穴」同列。' },
  { name: '竖柱', category: 'earth', note: '立柱上梁为传统营造关键节点，取日较讲究。' },
  { name: '上梁', category: 'earth', note: '上梁为房屋最重要的工序，传统上多选吉日良辰。' },
  { name: '作灶', category: 'earth', note: '砌灶属土功，且与饮食相关，传统上有独立取法。' },
  { name: '安床', category: 'house', note: '安置床榻，传统上取与「安床」相应的安稳之日。' },

  // ---- 财货 ----
  { name: '开市', category: 'wealth', note: '开市贸易，传统上取「开」日或成日，取其兴盛之意。' },
  { name: '交易', category: 'wealth', note: '买卖交易，传统上与「纳财」相参。' },
  { name: '纳财', category: 'wealth', note: '纳财进宝，传统上取与「收」相合之日。' },
  { name: '立券', category: 'wealth', note: '立券签约，传统上多取「定」日，取其确定之意。' },
  { name: '出货财', category: 'wealth', note: '出货与「进货」相对，传统上择其顺。' },
  { name: '开仓', category: 'wealth', note: '开仓取粮，传统上与「进人口」相参。' },
  { name: '进人口', category: 'wealth', note: '买入人口或家畜，传统上取与「收」相合之日。' },
  { name: '索债', category: 'wealth', note: '索债讨还，传统上取与「收」相合之时。' },

  // ---- 生命 ----
  { name: '祭祀', category: 'life', note: '祭祖祀神，传统上取与「祭」相应之吉日。' },
  { name: '祈福', category: 'life', note: '祈福求福，传统上多取清洁或天德之日。' },
  { name: '安葬', category: 'life', note: '安葬事重，传统上最讲究「入土为安」，多取三合与安日。' },
  { name: '入殓', category: 'life', note: '传统通书把入殓视为丧仪一环，取日多同安葬。' },
  { name: '疗病', category: 'life', note: '治病求医，传统上与「服药」相参。' },
  { name: '服药', category: 'life', note: '服药就医，传统上取安静无冲之日。' },
  { name: '求医', category: 'life', note: '求医与疗病相近，传统上同一类取日。' },
  { name: '针灸', category: 'life', note: '针灸施治，传统上与疗病同类。' },
  { name: '破土安葬', category: 'life', note: '开墓动土，传统上与安葬的忌讳相类。' },
  { name: '斋醮', category: 'life', note: '斋醮法事，传统上多取清静之日。' },

  // ---- 出行 ----
  { name: '远行', category: 'move', note: '远行与出行相近，传统上同论。' },
  { name: '出行会同', category: 'move', note: '出行会友，传统上与「会亲友」相参。' },
  { name: '乘船', category: 'move', note: '乘船行水，传统上与「触水龙」等神煞相关。' },
  { name: '下葬', category: 'life', note: '下葬即安葬，传统上多与安葬同列。' },

  // ---- 居所 ----
  { name: '入宅', category: 'house', note: '迁入新居，传统上取与「安宅」相应的吉日良时。' },
  { name: '移徙', category: 'house', note: '移徙搬迁，传统上与「入宅」相类但略别。' },
  { name: '安宅', category: 'house', note: '安宅安居，传统上视为镇宅之举，取日较重。' },
  { name: '安门', category: 'house', note: '安门即装门，传统上属土木而落于居所。' },
  { name: '修门', category: 'house', note: '修缮门户，传统上与营造相近。' },

  // ---- 杂项 ----
  { name: '祭祀祈福', category: 'life', note: '传统上祭祀与祈福常并提，此为合并检索项。' },
  { name: '捕捉', category: 'misc', note: '捕网擒获，传统上按「执」日取。' },
  { name: '割蜜', category: 'misc', note: '割蜜取蜡，传统上按「收」意取日。' },
  { name: '栽种', category: 'earth', note: '栽种农事，传统上取与「种植」相类之日。' },
  { name: '种植', category: 'earth', note: '种植移苗，传统上与「栽种」同论。' },
  { name: '牧养', category: 'misc', note: '牧养牲畜，传统上按「收」意取。' },
  { name: '纳畜', category: 'misc', note: '纳畜入圈，传统上与牧养相近。' },
  { name: '造畜稠', category: 'misc', note: '造厩为传统牧事，属杂项。' },
  { name: '扫舍', category: 'house', note: '洒扫庭除，传统上多取「除」日，与「除服」相类。' },
  { name: '除服', category: 'life', note: '除服除丧，传统上取与「除」相合之日。' },
  { name: '解除', category: 'life', note: '解除消灾，传统上取与「除」相类之日。' },
  { name: '沐浴理发', category: 'life', note: '传统上沐浴与理发常并提，此为合并检索项。' },
  { name: '造庙', category: 'earth', note: '传统上建庙造祠视为大工，取日较重。' },
  { name: '竖柱上梁', category: 'earth', note: '传统上竖柱与上梁同为营造关键工序，此为合并检索项。' },

  // ---- 以下条目见于建除宜忌表，原目录漏收，按同一口径补齐 ----
  { name: '见贵', category: 'human', note: '传统上谒见尊贵者择日以图顺利。' },
  { name: '开池', category: 'earth', note: '传统上开池蓄水，按土神取日。' },
  { name: '掘井', category: 'earth', note: '传统通书列为土功，与动土、开渠相近，取日多同其类。' },
  { name: '造仓', category: 'earth', note: '传统上造仓建廪属土功，取与「收」相合之日。' },
  { name: '宴会', category: 'human', note: '传统上宴席会饮与「会亲友」相近，取其和顺之日。' },
  { name: '垒灶', category: 'earth', note: '传统上垒灶砌灶与「作灶」相类。' },
  { name: '庆典', category: 'human', note: '传统上庆典仪式取与「成」「开」相合之日。' },
  { name: '进货', category: 'wealth', note: '传统上进货与「开市」相对，取其流入得顺之时。' },
  { name: '坏垣', category: 'earth', note: '传统上坏垣拆墙属「破」义，常列于拆卸一类。' },
  { name: '治病', category: 'life', note: '传统上治病与「疗病」相近，同一类取日。' },
  { name: '修补', category: 'earth', note: '传统上修补零星工程与「修造」相类。' },
  { name: '登高', category: 'move', note: '传统上登高多依秋日俗例，择日较讲究。' },
  { name: '拆除', category: 'earth', note: '传统上拆除带「破」义，常列于忌侧，取日多在其类。' },
  { name: '收藏', category: 'wealth', note: '传统上收藏贮物取与「收」相合之日。' },
  { name: '破屋', category: 'earth', note: '传统上破屋拆毁属「破」义，多列于忌侧。' },
  { name: '就医', category: 'life', note: '传统上就医诊病与「疗病」「求医」同类取日。' },
  { name: '会亲友', category: 'human', note: '传统上会聚亲友取与「宴会」相近的吉日。' },
]

/** 事项名 → 事项（用于 O(1) 查表） */
const BY_NAME = new Map<string, ZeriItem>()
for (const it of ZERI_CATALOG) {
  if (!BY_NAME.has(it.name)) BY_NAME.set(it.name, it)
}

/** 取事项元信息（查不到返回 undefined） */
export function zeriItemOf(name: string): ZeriItem | undefined {
  return BY_NAME.get(name)
}

/** 按类别取事项 */
export function zeriItemsByCategory(cat: ZeriCategory): ZeriItem[] {
  return ZERI_CATALOG.filter((i) => i.category === cat)
}

/** 全部事项名（去重） */
export function allZeriNames(): string[] {
  return [...BY_NAME.keys()]
}

/**
 * 该事项在该日是否「宜」（口径：建除宜忌命中该事项名）。
 * ⚠️ 这是**呈现口径**的筛选，不是对事项成败的判断（宪法第 3 条）。
 */
export function isYiFor(yiList: readonly string[], name: string): boolean {
  return yiList.includes(name)
}

/**
 * 该事项在该日是否「忌」。
 * ⚠️ 若事项库未收录该日的忌项，则返回 false —— **不因"未收录"而断言可做**。
 */
export function isJiFor(jiList: readonly string[], name: string): boolean {
  return jiList.includes(name)
}