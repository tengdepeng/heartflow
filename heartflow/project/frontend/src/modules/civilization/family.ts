// ============================================================
// 家族谱系（本地存储 · 零联网）
//
// 对标第三方 App「万年日历」的 FamilyTreeActivity / AddFamilyTreeMemberActivity。
// 宪法约束：
//  ① 本地私有：全部数据存本机存储，不上传。
//  ② 超级自定义：称谓体系与字段可自定义（简体/繁体称谓表可替换）。
//  ③ 心流第一：只呈现不评判；成员增删就地生效，不弹窗打断。
// ============================================================

import { ref, type Ref } from 'vue'
import { storage } from '../../engine/storage'

const TREE_KEY = 'hf:family_tree'

/** 一位成员 */
export interface FamilyMember {
  id: string
  /** 姓名 */
  name: string
  /** 性别（用于称谓推断） */
  gender?: 'male' | 'female' | 'other'
  /** 出生日期 YYYY-MM-DD（可空） */
  birthDate?: string
  /** 逝世日期 YYYY-MM-DD（可空） */
  deathDate?: string
  /** 备注 */
  note?: string
  /** 父 id（根成员为空） */
  fatherId?: string
  /** 母 id */
  motherId?: string
  /** 配偶 id（一位） */
  spouseId?: string
  /** 子女 id 列表 */
  childIds?: string[]
  createdAt: string
}

const members = ref<FamilyMember[]>(load())

function load(): FamilyMember[] {
  try {
    const raw = storage.getKV<string>(TREE_KEY, '[]')
    const arr = JSON.parse(raw) as FamilyMember[]
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}

function save() {
  storage.setKV(TREE_KEY, JSON.stringify(members.value))
}

/** 全部成员（响应式；UI 直接消费） */
export function familyRef(): Ref<FamilyMember[]> {
  return members
}

/** 按 id 取成员 */
export function getMember(id: string): FamilyMember | undefined {
  return members.value.find((m) => m.id === id)
}

/** 子女列表 */
export function childrenOf(id: string): FamilyMember[] {
  return members.value.filter((m) => m.fatherId === id || m.motherId === id)
}

/** 父母列表 */
export function parentsOf(id: string): FamilyMember[] {
  const m = getMember(id)
  if (!m) return []
  const out: FamilyMember[] = []
  if (m.fatherId) { const f = getMember(m.fatherId); if (f) out.push(f) }
  if (m.motherId) { const mo = getMember(m.motherId); if (mo) out.push(mo) }
  return out
}

/** 兄弟姐妹列表（同父或同母，排除自己） */
export function siblingsOf(id: string): FamilyMember[] {
  const m = getMember(id)
  if (!m) return []
  return members.value.filter((x) => x.id !== id && (x.fatherId === m.fatherId || x.motherId === m.motherId) && (x.fatherId || x.motherId))
}

/** 配偶 */
export function spouseOf(id: string): FamilyMember | undefined {
  const m = getMember(id)
  if (!m?.spouseId) return undefined
  return getMember(m.spouseId)
}

// ---- 称谓推断（相对「本人」的称谓） ----

/** 对 target 而言，self 是其什么亲属 */
export type Relation = '本人' | '父亲' | '母亲' | '儿子' | '女儿' | '配偶' | '兄弟' | '姐妹' | '祖父' | '祖母' | '外祖父' | '外祖母'

/** 推断 self 相对 target 的称谓 */
export function relationOf(selfId: string, targetId: string): Relation | undefined {
  if (selfId === targetId) return '本人'
  const target = getMember(targetId)
  const self = getMember(selfId)
  if (!target || !self) return undefined

  // 配偶
  if (target.spouseId === selfId) return '配偶'
  // 父母
  if (target.fatherId === selfId) return '父亲'
  if (target.motherId === selfId) return '母亲'
  // 子女
  if (self.fatherId === targetId || self.motherId === targetId) {
    return self.gender === 'female' ? '女儿' : '儿子'
  }
  // 兄弟姐妹
  const shared =
    (target.fatherId && target.fatherId === self.fatherId) ||
    (target.motherId && target.motherId === self.motherId)
  if (shared) return self.gender === 'female' ? '姐妹' : '兄弟'
  // 祖辈：遍历「我的父母」的父母
  const parents = parentsOf(targetId)
  for (const p of parents) {
    for (const gp of parentsOf(p.id)) {
      if (gp.id !== selfId) continue
      // ⚠️ 判定母系看的是「p 是我的父亲还是母亲」，不是「p 的母亲是谁」。
      //    我母亲的父母 = 外祖父母；我父亲的父母 = 祖父母。
      const viaMother = target.motherId === p.id
      const female = gp.gender === 'female'
      if (viaMother) return female ? '外祖母' : '外祖父'
      return female ? '祖母' : '祖父'
    }
  }
  return undefined
}

// ---- 增删改 ----

/** 新增成员 */
export function addMember(data: Omit<FamilyMember, 'id' | 'createdAt'>): FamilyMember | null {
  const name = (data.name || '').trim()
  if (!name) return null
  const m: FamilyMember = {
    ...data,
    name,
    id: `fm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  }
  members.value = [...members.value, m]
  save()
  return m
}

/** 更新成员字段 */
export function updateMember(id: string, patch: Partial<Omit<FamilyMember, 'id' | 'createdAt'>>): boolean {
  const idx = members.value.findIndex((m) => m.id === id)
  if (idx === -1) return false
  const next = [...members.value]
  next[idx] = { ...next[idx], ...patch }
  members.value = next
  save()
  return true
}

/** 删除成员（同时断开其父母/配偶引用） */
export function removeMember(id: string): boolean {
  if (!getMember(id)) return false
  members.value = members.value
    .filter((m) => m.id !== id)
    .map((m) => ({
      ...m,
      fatherId: m.fatherId === id ? undefined : m.fatherId,
      motherId: m.motherId === id ? undefined : m.motherId,
      spouseId: m.spouseId === id ? undefined : m.spouseId,
      childIds: m.childIds?.filter((c) => c !== id),
    }))
  save()
  return true
}

/** 统计：总人数 / 世代数 */
export function familyStats(): { total: number; generations: number } {
  return { total: members.value.length, generations: generationCount() }
}

/** 计算世代数（自根向下） */
function generationCount(): number {
  if (members.value.length === 0) return 0
  const roots = members.value.filter((m) => !m.fatherId && !m.motherId)
  if (roots.length === 0) return 1
  let maxGen = 1
  const walk = (id: string, gen: number, seen: Set<string>) => {
    if (seen.has(id)) return // 防环
    seen.add(id)
    if (gen > maxGen) maxGen = gen
    for (const c of childrenOf(id)) walk(c.id, gen + 1, seen)
  }
  for (const r of roots) walk(r.id, 1, new Set())
  return maxGen
}

/** 重置（测试/清空用） */
export function resetFamily(): void {
  members.value = []
  storage.setKV(TREE_KEY, '[]')
}