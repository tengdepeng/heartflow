// 业脉 · 技能图谱与里程碑摘要（模块 composable 集成）
import { computed, onMounted } from 'vue'
import { useCareerMilestones, useSkillMap } from './skill-map'

export function useCareerSkillMap() {
  const careerMilestones = useCareerMilestones()
  const skillMap = useSkillMap()

  onMounted(() => {
    skillMap.loadSkills()
    careerMilestones.loadMilestones()
  })

  const skillList = computed(() => skillMap.skills.value)
  const milestoneAll = computed(() => careerMilestones.milestones.value)
  const milestoneList = computed(() => {
    const ms = careerMilestones.milestones.value
    return ms.slice(0, 6).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  })

  const skillSummary = computed(() => {
    const skills = skillMap.skills.value
    if (!skills.length) return null
    const total = skills.length
    const avgScore = Math.round(skills.reduce((s, sk) => s + sk.proficiencyScore, 0) / total)
    const coreCount = skills.filter(sk => sk.isCore).length
    return { total, avgScore, coreCount }
  })

  return { skillList, milestoneAll, milestoneList, skillSummary }
}
