// ============================================================
// 业脉 · 成长闭环联动引擎
// ------------------------------------------------------------
// 四房数据关联：业脉技能/里程碑 × 留光阁目标 × 匠庐作品。
// 只呈现本地数据的语义关联与温和提示，不做职业判断、不代做决策。
// 纯函数引擎 + 默认关 composable，与 Rest 恢复闭环同范式。
// type-only import 保证不产生模块环。
// ============================================================

import { ref, computed } from 'vue'
import { storage } from '../../engine/storage'
import type { SkillNode, CareerMilestone } from './skill-map'
import type { Goal } from '../goal/types'
import type { CraftWork } from '../craft/types'

export interface GrowthLink {
  id: string
  title: string
  detail: string
  /** 目标房间 */
  to: string
  strength: number
}

export interface CareerGrowthReport {
  aligned: GrowthLink[]
  gaps: GrowthLink[]
  evidence: GrowthLink[]
  /** 目标-技能对齐度 0-100 */
  alignment: number
  summary: string
  hasData: boolean
  counts: { skills: number; goals: number; works: number; milestones: number }
}

const ENABLED_KEY = 'hf:career:growth-loop-on'

/** 归一化：小写、去空白与常见标点，保留中文字与 ASCII 词 */
function normalize(text: string): string {
  return String(text || '').toLowerCase().replace(/[\s，。、；：（）()[\]{}/·-]/g, '')
}

/** 提取 2-gram（中文按字滑窗，ASCII 保留整词），作为弱语义匹配的共同话题 */
function grams(text: string): Set<string> {
  const s = normalize(text)
  const out = new Set<string>()
  for (let i = 0; i + 2 <= s.length; i += 1) out.add(s.slice(i, i + 2))
  return out
}

function overlapCount(a: Set<string>, b: Set<string>): number {
  let n = 0
  for (const g of a) if (b.has(g)) n += 1
  return n
}

function clamp(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)))
}

function skillText(s: SkillNode): string {
  // 不把 category/domain 这类泛词纳入 gram，否则 'technical' 的 'ic' 会误命中任意英文目标
  return `${s.name} ${s.relatedPositions?.join(' ') || ''}`
}

function goalText(g: Goal): string {
  return `${g.title} ${g.description || ''}`
}

/**
 * 目标 ↔ 技能对齐：共同 2-gram 命中即为弱关联；
 * 命中 2 个以上 gram 视为强关联。只呈现关联，不判断是否该做。
 */
export function findGoalSkillLinks(goals: Goal[], skills: SkillNode[]): {
  aligned: GrowthLink[]
  gaps: GrowthLink[]
} {
  const skillGrams = skills.map(s => ({ skill: s, grams: grams(skillText(s)) }))
  const aligned: GrowthLink[] = []
  const gaps: GrowthLink[] = []
  for (const goal of goals) {
    const gg = grams(goalText(goal))
    const hits = skillGrams
      .map(({ skill, grams: sg }) => ({ skill, n: overlapCount(gg, sg) }))
      .filter(x => x.n > 0)
      .sort((a, b) => b.n - a.n)
    if (hits.length === 0) {
      gaps.push({
        id: `gap-${goal.id}`,
        title: goal.title,
        detail: '暂未找到名称或领域相近的技能，可到经略阁手动关联。',
        to: '/goals',
        strength: 0,
      })
    } else {
      aligned.push({
        id: `aligned-${goal.id}`,
        title: goal.title,
        detail: `与技能「${hits.slice(0, 3).map(x => x.skill.name).join('、')}」话题相近`,
        to: '/career',
        strength: clamp(hits[0].n * 20),
      })
    }
  }
  return { aligned, gaps }
}

/**
 * 技能 ↔ 作品/里程碑呼应：作品标签或描述含技能话题，
 * 或里程碑 relatedSkills 指名技能，即视为一条真实产出证据。
 */
export function findSkillEvidence(
  skills: SkillNode[],
  works: CraftWork[],
  milestones: CareerMilestone[],
): GrowthLink[] {
  const evidence: GrowthLink[] = []
  const seen = new Set<string>()
  for (const skill of skills) {
    const sg = grams(skill.name)
    if (sg.size === 0) continue
    for (const work of works) {
      const wg = grams(`${work.name} ${work.tags?.join(' ') || ''} ${work.description || ''}`)
      const n = overlapCount(sg, wg)
      if (n === 0) continue
      const id = `work-${work.id}-${skill.id}`
      if (seen.has(id)) continue
      seen.add(id)
      evidence.push({
        id,
        title: `作品「${work.name}」呼应「${skill.name}」`,
        detail: `话题重合 ${n} 处 · ${work.status === 'completed' ? '已完成' : '进行中'} · ${work.type}`,
        to: '/craft',
        strength: clamp(n * 25),
      })
    }
    for (const m of milestones) {
      const named = (m.relatedSkills || []).some(id => id === skill.id || id === skill.name)
      const matched = named || overlapCount(sg, grams(`${m.title} ${m.description || ''}`)) > 0
      if (!matched) continue
      const id = `milestone-${m.id}-${skill.id}`
      if (seen.has(id)) continue
      seen.add(id)
      evidence.push({
        id,
        title: `里程碑「${m.title}」呼应「${skill.name}」`,
        detail: `${m.date} · 影响 ${m.impact}/10`,
        to: '/career',
        strength: named ? 100 : 60,
      })
    }
  }
  return evidence.sort((a, b) => b.strength - a.strength).slice(0, 8)
}

/** 汇总成长闭环报告 */
export function buildCareerGrowthReport(
  skills: SkillNode[],
  milestones: CareerMilestone[],
  goals: Goal[],
  works: CraftWork[],
): CareerGrowthReport {
  const { aligned, gaps } = findGoalSkillLinks(goals, skills)
  const evidence = findSkillEvidence(skills, works, milestones)
  const counts = {
    skills: skills.length,
    goals: goals.length,
    works: works.length,
    milestones: milestones.length,
  }
  const hasData = skills.length > 0 && goals.length > 0
  const alignment = goals.length === 0
    ? 0
    : clamp((aligned.length / goals.length) * 70 + Math.min(evidence.length, 5) / 5 * 30)
  const summary = !hasData
    ? '先记录几项技能和目标，才能看到它们之间的呼应。'
    : `${goals.length} 个目标中 ${aligned.length} 个与现有技能话题相近，找到 ${evidence.length} 条真实产出证据。`
  return { aligned, gaps, evidence, alignment, summary, hasData, counts }
}

/** 默认关闭的 composable：四源 fail-soft，不写任何原始数据 */
export function useCareerGrowthLoop() {
  const enabled = ref<boolean>(readEnabled())
  const report = ref<CareerGrowthReport | null>(null)
  const summary = computed(() => report.value)

  function setEnabled(value: boolean): void {
    enabled.value = value
    storage.setKV(ENABLED_KEY, String(value))
  }
  function toggleEnabled(): void { setEnabled(!enabled.value) }

  function refresh(): CareerGrowthReport {
    let skills: SkillNode[] = []
    let milestones: CareerMilestone[] = []
    let goals: Goal[] = []
    let works: CraftWork[] = []
    try { const v = storage.getKV<SkillNode[]>('hf:career:skills', []); skills = Array.isArray(v) ? v : [] } catch { /* fail-soft */ }
    try { const v = storage.getKV<CareerMilestone[]>('hf:career:milestones', []); milestones = Array.isArray(v) ? v : [] } catch { /* fail-soft */ }
    try { const v = storage.getGoals(); goals = Array.isArray(v) ? v : [] } catch { /* fail-soft */ }
    try { const v = storage.getKV<CraftWork[]>('hf:craft:works', []); works = Array.isArray(v) ? v : [] } catch { /* fail-soft */ }
    const result = buildCareerGrowthReport(skills, milestones, goals, works)
    report.value = result
    return result
  }

  return { enabled, report, summary, setEnabled, toggleEnabled, refresh }
}

function readEnabled(): boolean {
  try { return storage.getKV<string>(ENABLED_KEY, '') === 'true' } catch { return false }
}
