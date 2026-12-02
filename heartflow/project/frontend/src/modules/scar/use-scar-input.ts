import { computed, ref, type Ref } from 'vue'
import { BODY_PARTS, PART_DESCRIPTIONS, SEVERITY_ADVERBS, type ScarType } from './scar-meta'
import type { ScarMark } from './marks'

export interface TScarInputDeps {
  marks: Ref<ScarMark[]>
  saveMarks: (list: ScarMark[]) => void
}

/** 工痕表单（新增/编辑/删除）+ 砧板随机锻打 */
export function useScarInput(deps: TScarInputDeps) {
  const { marks, saveMarks } = deps
  const formPart = ref('')
  const formSeverity = ref(3)
  const formDesc = ref('')
  const formScarType = ref<ScarType>('impact')
  const editingMark = ref<ScarMark | null>(null)
  const isStriking = ref(false)
  const showSpark = ref(false)

  const formValid = computed(() => formPart.value && formDesc.value.trim())

  function cancelEdit() {
    editingMark.value = null
    formPart.value = ''
    formSeverity.value = 3
    formScarType.value = 'impact'
    formDesc.value = ''
  }
  function saveMark() {
    const now = new Date().toISOString()
    if (editingMark.value) {
      const list = marks.value.map(m =>
        m.id === editingMark.value!.id
          ? { ...m, bodyPart: formPart.value, severity: formSeverity.value, scarType: formScarType.value, description: formDesc.value.trim(), at: now }
          : m
      )
      saveMarks(list)
      cancelEdit()
    } else {
      const newMark: ScarMark = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        bodyPart: formPart.value, severity: formSeverity.value, scarType: formScarType.value,
        description: formDesc.value.trim(), at: now,
      }
      saveMarks([...marks.value, newMark])
      formPart.value = ''
      formSeverity.value = 3
      formScarType.value = 'impact'
      formDesc.value = ''
    }
  }
  function editMark(m: ScarMark) {
    editingMark.value = m
    formPart.value = m.bodyPart
    formSeverity.value = m.severity
    formScarType.value = m.scarType
    formDesc.value = m.description
  }
  function deleteMark(id: string) {
    saveMarks(marks.value.filter(m => m.id !== id))
  }

  function strikeAnvil() {
    if (isStriking.value) return
    isStriking.value = true
    showSpark.value = true
    const part = BODY_PARTS[Math.floor(Math.random() * BODY_PARTS.length)]
    const weights = [0.3, 0.25, 0.2, 0.15, 0.1]
    const rand = Math.random()
    let cum = 0
    let severity = 1
    for (let i = 0; i < weights.length; i++) {
      cum += weights[i]
      if (rand <= cum) { severity = i + 1; break }
    }
    const types: ScarType[] = ['impact', 'cut', 'burn', 'wear']
    const scarType = types[Math.floor(Math.random() * types.length)]
    const descs = PART_DESCRIPTIONS[part] || ['工作留下的印记']
    const advs = SEVERITY_ADVERBS[scarType] || ['留下']
    const prefix = severity >= 4 ? '严重' : severity >= 3 ? '明显' : '轻微'
    const description = `${prefix}${advs[Math.floor(Math.random() * advs.length)]}：${descs[Math.floor(Math.random() * descs.length)]}`
    setTimeout(() => {
      const newMark: ScarMark = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        bodyPart: part, severity, scarType, description, at: new Date().toISOString(),
      }
      saveMarks([...marks.value, newMark])
      setTimeout(() => { showSpark.value = false; isStriking.value = false }, 400)
    }, 300)
  }

  return {
    formPart, formSeverity, formDesc, formScarType, editingMark,
    isStriking, showSpark, formValid, saveMark, editMark, cancelEdit, deleteMark, strikeAnvil,
  }
}
