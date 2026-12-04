/**
 * 阅览殿统一书架 · 功能书目录（2026-12-03）
 *
 * 把「相册与中医功能全景探查及补充清单」里的 19 个分组装订成 19 本书，
 * 110 个补充编号作为书的章节。纯数据 + 纯函数，不写 KV、不联网、不复制任何模块正文。
 * 真源文档：docs/相册与中医功能全景探查及补充清单-2026-12-03.md
 */
export type FeatureGroup = 'photo' | 'tcm'
export type FeaturePriority = 'P0' | 'P1' | 'P2' | 'P3'
export type FeatureRoom = 'anchor' | 'body-wisdom'

export interface FeatureChapter {
  id: string
  title: string
  priority: FeaturePriority
  room: FeatureRoom
  note?: string
}

export interface FeatureBook {
  id: string
  prefix: string
  title: string
  subtitle: string
  group: FeatureGroup
  priority: FeaturePriority
  chapters: FeatureChapter[]
}

const ANCHOR: FeatureRoom = 'anchor'
const TCM: FeatureRoom = 'body-wisdom'

const book = (
  prefix: string,
  title: string,
  subtitle: string,
  group: FeatureGroup,
  priority: FeaturePriority,
  rows: Array<[string, string, FeaturePriority, string?]>,
): FeatureBook => ({
  id: `${group}-${prefix}`,
  prefix,
  title,
  subtitle,
  group,
  priority,
  chapters: rows.map(([id, t, p, note]) => ({
    id,
    title: t,
    priority: p,
    room: group === 'photo' ? ANCHOR : TCM,
    ...(note ? { note } : {}),
  })),
})

export const FEATURE_BOOKS: FeatureBook[] = [
  // ===== 相册 A–J：10 本，49 章 =====
  book('A', '采集与导入', '照片进入系统的五条入口', 'photo', 'P1', [
    ['A1', '原图/压缩双轨与可配置压缩', 'P1'],
    ['A2', '文件夹递归导入与增量合并', 'P1'],
    ['A3', '第三方备份格式迁移', 'P1'],
    ['A4', '视频/GIF/PDF/手绘附件', 'P2'],
    ['A5', '活动照片离线收集包', 'P2'],
  ]),
  book('B', '组织与浏览', '从长廊到人物分组的六种看法', 'photo', 'P2', [
    ['B1', '视图顺序与默认视图记忆', 'P2'],
    ['B2', '精选集置顶排序隐藏 UI', 'P2'],
    ['B3', '端侧人脸聚类与手工命名', 'P1'],
    ['B4', '照片地点字段与地点相册', 'P2'],
    ['B5', '事件/场景自动分组', 'P2'],
    ['B6', '相似图评分与保留最佳', 'P2'],
  ]),
  book('C', '检索', '以文搜图与本地索引', 'photo', 'P1', [
    ['C1', '筛选条件保存为智能相册', 'P2'],
    ['C2', '本地多字段检索索引', 'P1'],
    ['C3', '照片内文字识别接入', 'P1'],
    ['C4', '颜色/主体/场景属性检索', 'P2'],
    ['C5', '语音搜索入口', 'P2'],
  ]),
  book('D', '编辑', '裁剪、调整与标注', 'photo', 'P1', [
    ['D1', '滤镜强度与预设扩展', 'P2'],
    ['D2', '裁剪与比例裁切', 'P1'],
    ['D3', '亮度/对比度/饱和度调整', 'P1'],
    ['D4', '涂鸦/文字标注层', 'P2'],
    ['D5', '端侧锐化/去噪/去模糊', 'P2'],
    ['D6', '贴纸/相框覆盖层', 'P2'],
  ]),
  book('E', '回忆与叙事', '让旧照片自己开口', 'photo', 'P2', [
    ['E1', '回忆触发频率与排除项', 'P2'],
    ['E2', '故事页/回忆影片本地导出', 'P2'],
    ['E3', '年度精选与年度一页', 'P2'],
    ['E4', '地图轨迹回放', 'P2'],
  ]),
  book('F', '共享与协作', '不联网也能交出去', 'photo', 'P2', [
    ['F1', '书册排版模板', 'P2'],
    ['F2', '离线加密共享包', 'P2'],
    ['F3', '共享包权限元数据', 'P2'],
    ['F4', '本地分享卡片 PNG', 'P2'],
  ]),
  book('G', '备份与同步', '备份完整性优先', 'photo', 'P0', [
    ['G1', '备份 v2 全表覆盖', 'P0'],
    ['G2', '原图/压缩备份选项', 'P1'],
    ['G3', '本地目录自动备份', 'P1'],
    ['G4', '离线介质同步包', 'P1'],
    ['G5', '回收站保留期与随备份恢复', 'P1'],
  ]),
  book('H', '隐私', '单图私密与容量口径', 'photo', 'P0', [
    ['H1', '锁超时与失败次数配置', 'P2'],
    ['H2', '单图私密与私密相册', 'P1'],
    ['H3', '隐藏相册二次解锁', 'P1'],
    ['H4', '预算键迁移到统一 KV', 'P0'],
    ['H5', '加密态容量区间估算', 'P2'],
  ]),
  book('I', '周边与硬件', '壁纸、托盘与相机', 'photo', 'P2', [
    ['I1', '照片设为壁纸', 'P2'],
    ['I2', '托盘入口', 'P2'],
    ['I3', '书册排版模板', 'P2', '同 F1'],
    ['I4', '相机直连导入', 'P2'],
  ]),
  book('J', '工程质量', '备份、存储与语义修正', 'photo', 'P0', [
    ['J1', '备份漏四表', 'P0', '同 G1'],
    ['J2', '预算键脱离引擎', 'P0', '同 H4'],
    ['J3', '文档挂载点更正', 'P3'],
    ['J4', '巨型文件拆分计划', 'P3'],
    ['J5', '孤儿导出清理', 'P3'],
  ]),

  // ===== 中医 T1–T9：9 本，61 章 =====
  book('T1', '四诊采集', '望闻问切的字段与采集链', 'tcm', 'P0', [
    ['T1-1', '采集完整度与时间戳', 'P2'],
    ['T1-2', '舌象结构化字段', 'P1'],
    ['T1-3', '面色分区结构化字段', 'P1'],
    ['T1-4', '脉象量表与按压力节律', 'P1'],
    ['T1-5', '闻诊录音与五音映射', 'P1'],
    ['T1-6', '问诊分支追问', 'P2'],
    ['T1-7', '拍照后一键填充', 'P0'],
    ['T1-8', '四诊记录本地导出', 'P0'],
    ['T1-9', '自定义辨证规则', 'P0'],
  ]),
  book('T2', '辨证与病案', '从证据到倾向，不越界', 'tcm', 'P2', [
    ['T2-1', '证型扩展与证据权重', 'P2'],
    ['T2-2', '四诊合参一致性检查', 'P2'],
    ['T2-3', '证型到治法方案映射', 'P2'],
    ['T2-4', '四层电子病案', 'P2'],
    ['T2-5', '四诊要素趋势曲线', 'P2'],
    ['T2-6', '病史与化验记录', 'P2'],
  ]),
  book('T3', '体质与运气', '九型量表与五运六气', 'tcm', 'P1', [
    ['T3-1', '量表版本与复测提醒', 'P2'],
    ['T3-2', '体质趋势与建议联动', 'P2'],
    ['T3-3', '五运六气完整算法接线', 'P1'],
    ['T3-4', '精确交节替换月份近似', 'P1'],
  ]),
  book('T4', '经络与针灸', '十四经、穴位与开穴', 'tcm', 'P2', [
    ['T4-1', '穴位百科字段扩充', 'P2'],
    ['T4-2', '本地 SVG 经络图与取穴', 'P2'],
    ['T4-3', '经脉循行逐步高亮', 'P2'],
    ['T4-4', '纳甲/纳子开穴计算', 'P2'],
    ['T4-5', '针灸推拿适宜术条目', 'P2'],
    ['T4-6', '按压提醒与计时记录', 'P2'],
    ['T4-7', '手足耳头面反射区', 'P2'],
  ]),
  book('T5', '知识库', '本草、方剂、医家与典籍', 'tcm', 'P2', [
    ['T5-1', '本草药材库', 'P2'],
    ['T5-2', '方剂条目库', 'P2'],
    ['T5-3', '中成药与 OTC 知识条目', 'P2'],
    ['T5-4', '历代医家与流派', 'P2'],
    ['T5-5', '经文内容映射修复', 'P1'],
    ['T5-6', '病症百科与医案', 'P2'],
    ['T5-7', '中医知识图谱', 'P2'],
    ['T5-8', '养生问答题库', 'P2'],
  ]),
  book('T6', '非药物疗法', '药膳、导引、五音与艾灸', 'tcm', 'P1', [
    ['T6-1', '药膳与体质联动', 'P1'],
    ['T6-2', '导引跟练', 'P2'],
    ['T6-3', '五音疗愈', 'P2'],
    ['T6-4', '艾灸/拔罐/刮痧/足浴', 'P2'],
    ['T6-5', '情志养生联动', 'P2'],
    ['T6-6', '子午流注与睡眠', 'P2'],
    ['T6-7', '六字诀跟练', 'P2'],
    ['T6-8', '每日养生计划', 'P2'],
  ]),
  book('T7', '健康档案与工具', '体征、宜忌与计算器', 'tcm', 'P2', [
    ['T7-1', '体征记录与趋势', 'P2'],
    ['T7-2', '本地健康计算器', 'P2'],
    ['T7-3', '慢病饮食宜忌', 'P2'],
    ['T7-4', '自检与四诊互引', 'P2'],
    ['T7-5', '三餐营养计划', 'P2'],
  ]),
  book('T8', '学习与社区', '离线课程、复习与问答', 'tcm', 'P2', [
    ['T8-1', '本地课程大纲与进度', 'P2'],
    ['T8-2', '艾宾浩斯复习计划', 'P2'],
    ['T8-3', '本地问答笔记', 'P2'],
    ['T8-4', '分享长图生成', 'P2'],
  ]),
  book('T9', '工程质量', '孤儿接线、口径统一与呈现边界', 'tcm', 'P0', [
    ['T9-1', '孤儿桥接引擎接线', 'P1'],
    ['T9-2', '零消费建议函数', 'P3'],
    ['T9-3', '响应式时辰时钟', 'P3'],
    ['T9-4', '时辰数据单一真源', 'P3'],
    ['T9-5', '节气推算统一精确层', 'P1', '同 T3-4'],
    ['T9-6', '经文占位修复', 'P1', '同 T5-5'],
    ['T9-7', '药膳体质口径统一', 'P1', '同 T6-1'],
    ['T9-8', 'import 位置归位', 'P3'],
    ['T9-9', 'PRD P2 三项交付', 'P0', '同 T1-7/8/9'],
    ['T9-10', '呈现层边界与门控', 'P3'],
  ]),
]

export function chaptersOf(bookId: string): FeatureChapter[] {
  return FEATURE_BOOKS.find(b => b.id === bookId)?.chapters ?? []
}

export interface FeatureBookStats {
  books: number
  chapters: number
  photoBooks: number
  tcmBooks: number
  byPriority: Record<FeaturePriority, number>
}

export function featureBookStats(): FeatureBookStats {
  const byPriority: Record<FeaturePriority, number> = { P0: 0, P1: 0, P2: 0, P3: 0 }
  let chapters = 0
  for (const b of FEATURE_BOOKS) {
    for (const c of b.chapters) {
      chapters += 1
      byPriority[c.priority] += 1
    }
  }
  return {
    books: FEATURE_BOOKS.length,
    chapters,
    photoBooks: FEATURE_BOOKS.filter(b => b.group === 'photo').length,
    tcmBooks: FEATURE_BOOKS.filter(b => b.group === 'tcm').length,
    byPriority,
  }
}

export function priorityOf(id: string): FeaturePriority | undefined {
  for (const b of FEATURE_BOOKS) {
    const found = b.chapters.find(c => c.id === id)
    if (found) return found.priority
  }
  return undefined
}
