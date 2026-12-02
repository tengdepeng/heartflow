import { ref, reactive, computed } from 'vue'
import { severityLabels, levelLabels } from './workhub-meta'

export interface WorkHubStore {
  load<T = any>(key: string): T[]
  save<T = any>(key: string, value: T[]): void
}

interface Mark { id: string; part: string; desc: string; severity: string; at: string }
interface Value { id: string; text: string; type: string; at: string }
interface Work { id: string; title: string; desc: string; at: string }
interface Net { id: string; name: string; role: string; at: string }
interface Skill { id: string; name: string; level: number; at: string }
interface Break { id: string; text: string; type: string; at: string }

/** 工作中心六类条目的本地 CRUD 与分组派生（仅写本机，宪法第 1 条） */
export function useWorkHubCrud(wh: WorkHubStore) {
  const fmt = (iso: string) => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()}` }
  const getYear = (iso: string) => new Date(iso).getFullYear()

  // ===== 工痕：身体印记 =====
  const marks = ref<Mark[]>(wh.load<Mark>('marks'))
  const markForm = reactive({ part: '', desc: '', severity: 'mild' })
  const severityFilter = ref('all')

  const severityGroups = computed(() => {
    const filtered = severityFilter.value === 'all'
      ? marks.value
      : marks.value.filter(m => m.severity === severityFilter.value)
    const groups: { key: string; label: string; items: Mark[] }[] = []
    const order = ['severe', 'moderate', 'mild']
    for (const key of order) {
      const items = filtered.filter(m => m.severity === key)
      if (items.length > 0) {
        groups.push({ key, label: severityLabels[key] || key, items })
      }
    }
    return groups
  })

  function addMark() {
    if (!markForm.part) return
    marks.value.unshift({
      id: `mk${Date.now()}`,
      part: markForm.part,
      desc: markForm.desc,
      severity: markForm.severity,
      at: new Date().toISOString(),
    })
    wh.save('marks', marks.value)
    markForm.part = ''
    markForm.desc = ''
  }

  function removeMark(id: string) {
    marks.value = marks.value.filter(m => m.id !== id)
    wh.save('marks', marks.value)
  }

  // ===== 劳酬：工作价值 =====
  const values = ref<Value[]>(wh.load<Value>('values'))
  const valForm = reactive({ text: '', type: 'gain' })
  const gainCount = computed(() => values.value.filter(v => v.type === 'gain').length)
  const lossCount = computed(() => values.value.filter(v => v.type === 'loss').length)
  const netGain = computed(() => gainCount.value - lossCount.value)
  const valueTypeFilter = ref('all')

  const filteredValues = computed(() => {
    if (valueTypeFilter.value === 'all') return values.value
    return values.value.filter(v => v.type === valueTypeFilter.value)
  })

  function addValue() {
    if (!valForm.text) return
    values.value.unshift({
      id: `vl${Date.now()}`,
      text: valForm.text,
      type: valForm.type,
      at: new Date().toISOString(),
    })
    wh.save('values', values.value)
    valForm.text = ''
  }

  function removeVal(id: string) {
    values.value = values.value.filter(v => v.id !== id)
    wh.save('values', values.value)
  }

  // ===== 匠庐：工作成果 =====
  const works = ref<Work[]>(wh.load<Work>('works'))
  const workForm = reactive({ title: '', desc: '' })

  const workYearGroups = computed(() => {
    const map: Record<number, Work[]> = {}
    for (const w of works.value) {
      const y = getYear(w.at)
      if (!map[y]) map[y] = []
      map[y].push(w)
    }
    return Object.keys(map)
      .map(Number)
      .sort((a, b) => b - a)
      .map(year => ({ year, items: map[year] }))
  })

  function addWork() {
    if (!workForm.title) return
    works.value.unshift({
      id: `wk${Date.now()}`,
      title: workForm.title,
      desc: workForm.desc,
      at: new Date().toISOString(),
    })
    wh.save('works', works.value)
    workForm.title = ''
    workForm.desc = ''
  }

  function removeWork(id: string) {
    works.value = works.value.filter(w => w.id !== id)
    wh.save('works', works.value)
  }

  // ===== 业脉：职业关系 =====
  const networks = ref<Net[]>(wh.load<Net>('nets'))
  const netForm = reactive({ name: '', role: 'peer' })

  const roleGroups = computed(() => {
    const map: Record<string, Net[]> = {}
    for (const n of networks.value) {
      if (!map[n.role]) map[n.role] = []
      map[n.role].push(n)
    }
    const order = ['mentor', 'peer', 'boss', 'client']
    return order
      .filter(r => map[r] && map[r].length > 0)
      .map(role => ({ role, items: map[role] }))
  })

  function addNet() {
    if (!netForm.name) return
    networks.value.unshift({
      id: `nt${Date.now()}`,
      name: netForm.name,
      role: netForm.role,
      at: new Date().toISOString(),
    })
    wh.save('nets', networks.value)
    netForm.name = ''
  }

  function removeNet(id: string) {
    networks.value = networks.value.filter(n => n.id !== id)
    wh.save('nets', networks.value)
  }

  // ===== 行囊：技能与工具 =====
  const skills = ref<Skill[]>(wh.load<Skill>('skills'))
  const skillForm = reactive({ name: '', level: '2' })

  const levelGroups = computed(() => {
    const map: Record<number, Skill[]> = {}
    for (const s of skills.value) {
      if (!map[s.level]) map[s.level] = []
      map[s.level].push(s)
    }
    return [3, 2, 1]
      .filter(l => map[l] && map[l].length > 0)
      .map(level => ({ level, label: levelLabels[level], items: map[level] }))
  })

  function addSkill() {
    if (!skillForm.name) return
    skills.value.unshift({
      id: `sk${Date.now()}`,
      name: skillForm.name,
      level: parseInt(skillForm.level),
      at: new Date().toISOString(),
    })
    wh.save('skills', skills.value)
    skillForm.name = ''
  }

  function removeSkill(id: string) {
    skills.value = skills.value.filter(s => s.id !== id)
    wh.save('skills', skills.value)
  }

  // ===== 息壤：工作中的间歇 =====
  const breaks = ref<Break[]>(wh.load<Break>('breaks'))
  const breakForm = reactive({ text: '', type: 'other' })

  const breakTypeGroups = computed(() => {
    const map: Record<string, Break[]> = {}
    for (const b of breaks.value) {
      const t = b.type || 'other'
      if (!map[t]) map[t] = []
      map[t].push(b)
    }
    const order = ['lunch', 'tea', 'slack', 'vacation', 'other']
    return order
      .filter(t => map[t] && map[t].length > 0)
      .map(type => ({ type, items: map[type] }))
  })

  function addBreak() {
    if (!breakForm.text) return
    breaks.value.unshift({
      id: `br${Date.now()}`,
      text: breakForm.text,
      type: breakForm.type,
      at: new Date().toISOString(),
    })
    wh.save('breaks', breaks.value)
    breakForm.text = ''
  }

  function removeBreak(id: string) {
    breaks.value = breaks.value.filter(b => b.id !== id)
    wh.save('breaks', breaks.value)
  }

  return {
    fmt, getYear,
    marks, markForm, severityFilter, severityGroups, addMark, removeMark,
    values, valForm, gainCount, lossCount, netGain, valueTypeFilter, filteredValues, addValue, removeVal,
    works, workForm, workYearGroups, addWork, removeWork,
    networks, netForm, roleGroups, addNet, removeNet,
    skills, skillForm, levelGroups, addSkill, removeSkill,
    breaks, breakForm, breakTypeGroups, addBreak, removeBreak,
  }
}
