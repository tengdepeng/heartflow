// ============================================================
// 羁绊之厅 · 羁绊档案编辑弹窗（RelationHall.vue 逻辑簇）
// 新建/编辑/保存 + 圈子增删，逐字迁自视图。
// ============================================================

import { reactive, ref } from 'vue'
import type { Ref } from 'vue'
import type { Person, PersonProfile } from './types'
import { normalizeProfile } from './relation-profile'
import { normalizeCircles } from './relation-circles'

export interface ProfileFormDeps {
  persons: Ref<Person[]>
  create: (name: string, relation: Person['relation']) => void
  update: (id: string, data: Partial<Person>) => void
}

/** 空白档案（表单用；保存时经 normalizeProfile 丢弃空值） */
function emptyProfile(): PersonProfile {
  return { title: '', company: '', location: '', birthday: '', metVia: '', contact: '', social: '' }
}

export function useRelationHallProfileForm(deps: ProfileFormDeps) {
  const showModal = ref(false)
  const editing = ref(false)
  const editingId = ref<string | null>(null)

  const form = reactive({
    name: '',
    relation: 'friend' as Person['relation'],
    notes: '',
    closeness: 0.3,
    contactCadenceDays: 0,
    profile: emptyProfile(),
    circles: [] as string[],
  })

  /** 圈子编辑：自定义输入缓冲 */
  const newCircle = ref('')

  function toggleCircle(name: string) {
    const idx = form.circles.indexOf(name)
    if (idx >= 0) form.circles.splice(idx, 1)
    else form.circles.push(name)
  }

  function addCircle() {
    const name = newCircle.value.trim()
    if (!name) return
    if (!form.circles.includes(name)) form.circles.push(name)
    newCircle.value = ''
  }

  function removeCircle(name: string) {
    const idx = form.circles.indexOf(name)
    if (idx >= 0) form.circles.splice(idx, 1)
  }

  function openCreate() {
    editing.value = false; editingId.value = null
    form.name = ''; form.relation = 'friend'; form.notes = ''; form.closeness = 0.3; form.contactCadenceDays = 0
    form.profile = emptyProfile()
    form.circles = []
    newCircle.value = ''
    showModal.value = true
  }

  function editPerson(p: Person) {
    editing.value = true; editingId.value = p.id
    form.name = p.name; form.relation = p.relation; form.notes = p.notes; form.closeness = p.closeness
    form.contactCadenceDays = p.contactCadenceDays ?? 0
    form.profile = { ...emptyProfile(), ...(p.profile ?? {}) }
    form.circles = normalizeCircles(p.circles)
    newCircle.value = ''
    showModal.value = true
  }

  function savePerson() {
    if (!form.name.trim()) return
    const cadence = form.contactCadenceDays > 0 ? form.contactCadenceDays : undefined
    const profile = normalizeProfile(form.profile)
    const circles = normalizeCircles(form.circles)
    if (editing.value && editingId.value) {
      deps.update(editingId.value, { name: form.name, relation: form.relation, notes: form.notes, closeness: form.closeness, contactCadenceDays: cadence, profile, circles })
    } else {
      deps.create(form.name, form.relation)
      const p = deps.persons.value[deps.persons.value.length - 1]
      if (p) deps.update(p.id, { notes: form.notes, closeness: form.closeness, contactCadenceDays: cadence, profile, circles })
    }
    showModal.value = false
  }

  return {
    showModal,
    editing,
    editingId,
    form,
    newCircle,
    toggleCircle,
    addCircle,
    removeCircle,
    openCreate,
    editPerson,
    savePerson,
  }
}
