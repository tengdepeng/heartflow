// ============================================================
// 羁绊之厅 · 类型定义
// ============================================================

import { CATEGORY_PALETTE } from '../../theme/categoryColors'

/**
 * 联系人结构化档案（INCR-544）。
 * 全部选填、本地手填，不做联网 enrichment（对齐 compliance 约束）。
 */
export interface PersonProfile {
  /** 职位 / 头衔 */
  title?: string
  /** 公司 / 组织 */
  company?: string
  /** 所在地 */
  location?: string
  /** 生日（YYYY-MM-DD 或 MM-DD） */
  birthday?: string
  /** 如何相识 */
  metVia?: string
  /** 联系方式（电话 / 邮箱，本地手填） */
  contact?: string
  /** 社交账号（微信 / 微博 …） */
  social?: string
}

export interface Person {
  id: string
  name: string
  /** 关系类型: family/lover/friend/colleague/mentor/other */
  relation: 'family' | 'lover' | 'friend' | 'colleague' | 'mentor' | 'other'
  /** 自定义标签 */
  tags: string[]
  /**
   * 圈子（INCR-545）：具名分组，如「大学同学」「前同事」。
   * 与扁平 tags 互补——tags 是散点特征，circles 是"把人归堆"的维度。
   */
  circles?: string[]
  /** 自由笔记 */
  notes: string
  /** 联系频率 (0-1) */
  closeness: number
  /** 专属色调 */
  color: string
  /** 最近联系日期 */
  lastContact: string | null
  /**
   * 联系节奏（天）：为该联系人设定的「多久联系一次」。
   * 0 / 缺省 = 未设节奏（不参与触达提醒）。下次应联系日期由 relation-cadence 引擎推算。
   */
  contactCadenceDays?: number
  /** 重要日期（生日等） */
  importantDates: { label: string; date: string }[]
  /** 结构化档案（职位/公司/所在地/生日/如何相识/联系方式/社交账号） */
  profile?: PersonProfile
  /** 是否已逝 */
  deceased?: boolean
  /** 是否留座（失联/逝者保留位置） */
  isSeat?: boolean
  /** 留座原因 */
  seatReason?: string
  /** 纪念文字 */
  memorial?: string
  /** 留座时间 */
  seattedAt?: string
  createdAt: string
  updatedAt: string
}

export const RELATION_LABELS: Record<Person['relation'], string> = {
  family: '家人',
  lover: '伴侣',
  friend: '朋友',
  colleague: '同事',
  mentor: '导师',
  other: '其他',
}

export const RELATION_COLORS: Record<Person['relation'], string> = {
  family: '#f0c040',
  lover: CATEGORY_PALETTE[5],
  friend: CATEGORY_PALETTE[8],
  colleague: CATEGORY_PALETTE[11],
  mentor: CATEGORY_PALETTE[7],
  other: '#555',
}
