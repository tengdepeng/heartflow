// ============================================================
// 省察室 · CBT 情绪拆解数据层
//
// 认知行为疗法 thought record 七步：
//   1 触发事件 → 2 自动想法 → 3 情绪+强度 → 4 支持证据
//   → 5 反对证据 → 6 事实/主观评价/猜测区分 → 7 平衡想法 + 情绪复测
//
// 宪法边界：
//   · 本地私有 —— 全走 storage.getKV/setKV，零外网
//   · 超级自定义 —— 字段全由用户填写，系统不生成「正确答案」、不替用户判断真假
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

export const CBT_RECORDS_KEY = 'hf:introspection:cbt_records'

/** 第六步的三种认知分类 —— 用户自己判定，系统只提供选项 */
export const THOUGHT_KINDS = ['fact', 'judgment', 'guess'] as const
export type ThoughtKind = typeof THOUGHT_KINDS[number]

export const THOUGHT_KIND_LABELS: Record<ThoughtKind, string> = {
  fact: '事实',
  judgment: '主观评价',
  guess: '猜测',
}

/** 一条完整的 thought record */
export interface ThoughtRecord {
  id: string
  createdAt: string
  /** 1. 触发事件——用户自述发生了什么 */
  trigger: string
  /** 2. 自动想法——当时脑子里冒出来的原话 */
  automaticThought: string
  /** 3. 当下情绪快照（能量/愉悦/强度/情绪类型/身体感受） */
  moodBefore: MeditationSnapshot
  /** 4. 支持这个想法的证据 */
  evidenceFor: string
  /** 5. 反对这个想法的证据 */
  evidenceAgainst: string
  /** 6. 用户对该想法的事实/评价/猜测判定（可多选） */
  thoughtKinds: ThoughtKind[]
  /** 7. 用户自己写出的更平衡的想法 */
  balancedThought: string
  /** 7b. 复测情绪快照（可空——不强求用户一定要复测） */
  moodAfter: MeditationSnapshot | null
}

/** 创建空记录（各字段留白，不预填任何「标准答案」） */
export function makeThoughtRecord(id: string, createdAt: string): ThoughtRecord {
  return {
    id,
    createdAt,
    trigger: '',
    automaticThought: '',
    moodBefore: makeSnapshot(),
    evidenceFor: '',
    evidenceAgainst: '',
    thoughtKinds: [],
    balancedThought: '',
    moodAfter: null,
  }
}

/** 判定一条记录是否已填写至少一个实质字段（避免空记录入库） */
export function hasContent(r: ThoughtRecord): boolean {
  return Boolean(
    r.trigger.trim() ||
    r.automaticThought.trim() ||
    r.evidenceFor.trim() ||
    r.evidenceAgainst.trim() ||
    r.balancedThought.trim() ||
    r.thoughtKinds.length > 0 ||
    r.moodAfter !== null,
  )
}

/** 计算前后情绪差值；未复测返回 null（不做推测） */
export function recordMoodDiff(r: ThoughtRecord): MeditationCheckinDiff | null {
  if (!r.moodAfter) return null
  return computeCheckinDiff(r.moodBefore, r.moodAfter)
}

// 模块级单例：跨组件实例共享同一份记录
const records = ref<ThoughtRecord[]>([])

export function useCbtRecords() {
  function load() {
    const raw = storage.getKV<ThoughtRecord[]>(CBT_RECORDS_KEY, [])
    records.value = Array.isArray(raw) ? raw : []
  }

  function save() {
    storage.setKV(CBT_RECORDS_KEY, records.value)
  }

  function add(r: ThoughtRecord) {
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
