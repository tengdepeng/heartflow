// ============================================================
// 省察室 · 执着本质自查数据层（向内看第二支）
//
// 与 CBT 支的边界（关键，不可混引导流）：
//   · CBT 支 —— 检验想法的真假（证据/分类/平衡说法）
//   · 本支 —— 看见执着的形状与代价；只看见、不辩论对错、不给"放下"建议
//
// 六步（对应传统自省 + 佛教内观 + 苏格拉底追问）：
//   1 我在抓着什么 → 2 它具体长什么样 → 3 它在替我守住什么（+ 驱动力分类）
//   → 4 它大概从哪来 → 5 抓着它的代价 → 6 看见它：它不是我
//
// 宪法边界：
//   · 本地私有 —— 全走 storage.getKV/setKV，零外网
//   · 不造假 —— 全字段留白由用户填写，系统不判定动机、不预填答案
//   · 不替判断 —— 驱动力可多选可自填，系统只列常见项
//   · 情绪复测复用 light-checkin 的 MeditationSnapshot + computeCheckinDiff，
//     只呈现事实数值，不评价好坏
// ============================================================

import { ref } from 'vue'
import { storage } from '../../engine/storage'
import {
  computeCheckinDiff,
  makeSnapshot,
  type MeditationCheckinDiff,
  type MeditationSnapshot,
} from '../light/light-checkin'

export const CLINGING_RECORDS_KEY = 'hf:introspection:clinging_records'

/**
 * 常见驱动力 —— 只是给用户勾选的提示项，不是系统对其动机的判定。
 * 'other' 由用户自填；never 由系统推断。
 */
export const DRIVE_KINDS = ['security', 'recognition', 'control', 'belonging', 'selfworth', 'other'] as const
export type DriveKind = typeof DRIVE_KINDS[number]

export const DRIVE_KIND_LABELS: Record<DriveKind, string> = {
  security: '安全感',
  recognition: '被认可',
  control: '掌控感',
  belonging: '联结 / 不孤独',
  selfworth: '自我价值',
  other: '其它（自己写）',
}

/** 一条执着自查记录 */
export interface ClingingRecord {
  id: string
  createdAt: string
  /** 1. 我在紧紧抓着什么（一个身份 / 评价 / 关系 / 结果 / "我必须是…"） */
  object: string
  /** 2. 它具体表现为——反复的念头 / 行为 / 回避的场景 */
  form: string
  /** 3. 如果在它松手，我最怕发生什么（挖真实动机，用户自述） */
  protection: string
  /** 3b. 用户自己勾选的驱动力分类（可多选、可为空、可选 other） */
  drives: DriveKind[]
  /** 3c. 选了 other 时用户自填的驱动力 */
  driveOther: string
  /** 4. 它大概从什么时候/什么事开始（可留白，不强迫追根源） */
  origin: string
  /** 5. 抓着它的代价（苏格拉底式追问：一直这样，我付出了什么） */
  cost: string
  /** 6. 看见它："我注意到我有一个执着是…，它不是我" —— 不辩论、不要求放下 */
  observation: string
  /** 当下情绪快照（进房间时） */
  moodBefore: MeditationSnapshot
  /** 复测情绪快照（可空——不强求） */
  moodAfter: MeditationSnapshot | null
}

/** 创建空记录（各字段留白，不预填任何"标准答案"或动机判断） */
export function makeClingingRecord(id: string, createdAt: string): ClingingRecord {
  return {
    id,
    createdAt,
    object: '',
    form: '',
    protection: '',
    drives: [],
    driveOther: '',
    origin: '',
    cost: '',
    observation: '',
    moodBefore: makeSnapshot(),
    moodAfter: null,
  }
}

/** 是否已填写至少一个实质字段（避免空记录入库） */
export function hasContent(r: ClingingRecord): boolean {
  return Boolean(
    r.object.trim() ||
    r.form.trim() ||
    r.protection.trim() ||
    r.drives.length > 0 ||
    r.driveOther.trim() ||
    r.origin.trim() ||
    r.cost.trim() ||
    r.observation.trim() ||
    r.moodAfter !== null,
  )
}

/** 情绪复测差值；未复测返回 null（不推测） */
export function recordMoodDiff(r: ClingingRecord): MeditationCheckinDiff | null {
  if (!r.moodAfter) return null
  return computeCheckinDiff(r.moodBefore, r.moodAfter)
}

// 模块级单例：跨组件实例共享同一份记录
const records = ref<ClingingRecord[]>([])

export function useClingingRecords() {
  function load() {
    const raw = storage.getKV<ClingingRecord[]>(CLINGING_RECORDS_KEY, [])
    records.value = Array.isArray(raw) ? raw : []
  }

  function save() {
    storage.setKV(CLINGING_RECORDS_KEY, records.value)
  }

  function add(r: ClingingRecord) {
    if (!hasContent(r)) return false
    records.value = [r, ...records.value]
    save()
    return true
  }

  function remove(id: string) {
    records.value = records.value.filter((r) => r.id !== id)
    save()
  }

  return { records, load, save, add, remove }
}
