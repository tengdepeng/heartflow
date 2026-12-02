// 劳酬表单：新增/编辑/取消/删除与滚动定位，依赖记录集合与写入 callback 注入
import { computed, ref, type Ref } from 'vue'
import { getLocalDateKey } from '../../utils/time'
import type { RewardRecord } from '../../modules/reward/reward-list'

export interface IRewardFormDeps {
  records: () => RewardRecord[]
  saveRecords: (list: RewardRecord[]) => void
  entranceRef: Ref<HTMLElement | null>
}

export function useRewardForm(deps: IRewardFormDeps) {
  const formType = ref<'income' | 'expense'>('income')
  const formCategory = ref('')
  const formAmount = ref(0)
  const formDesc = ref('')
  const formDate = ref('')
  const editingRecord = ref<RewardRecord | null>(null)
  // 日期输入提示的「今天」按本地日历日
  const todayForHint = getLocalDateKey()

  const formValid = computed(() => formCategory.value && formAmount.value > 0)

  function saveRecord() {
    const base = formDate.value ? new Date(`${formDate.value}T12:00:00`) : new Date()
    const now = base.toISOString()
    if (editingRecord.value) {
      const list = deps.records().map(r =>
        r.id === editingRecord.value!.id
          ? { ...r, type: formType.value, category: formCategory.value, amount: formAmount.value, description: formDesc.value.trim(), at: now }
          : r,
      )
      deps.saveRecords(list)
      cancelEdit()
    } else {
      const newRecord: RewardRecord = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        type: formType.value,
        category: formCategory.value,
        amount: formAmount.value,
        description: formDesc.value.trim(),
        at: now,
      }
      deps.saveRecords([...deps.records(), newRecord])
      formCategory.value = ''
      formAmount.value = 0
      formDesc.value = ''
      formDate.value = ''
    }
  }

  function editRecord(r: RewardRecord) {
    editingRecord.value = r
    formType.value = r.type
    formCategory.value = r.category
    formAmount.value = r.amount
    formDesc.value = r.description
    // 编辑回填的日期标签按本地日历日（r.at 是 UTC ISO 串）
    formDate.value = r.at ? getLocalDateKey(new Date(r.at)) : ''
  }

  // 记账提醒面板「现在记一笔」滚动到新增记录表单
  function focusRecordForm() {
    deps.entranceRef.value?.querySelector('.rw-form-section')?.scrollIntoView({ behavior: 'smooth' })
  }

  function cancelEdit() {
    editingRecord.value = null
    formType.value = 'income'
    formCategory.value = ''
    formAmount.value = 0
    formDesc.value = ''
    formDate.value = ''
  }

  function deleteRecord(id: string) {
    deps.saveRecords(deps.records().filter(r => r.id !== id))
  }

  return {
    formType, formCategory, formAmount, formDesc, formDate, editingRecord,
    todayForHint, formValid, saveRecord, editRecord, focusRecordForm, cancelEdit, deleteRecord,
  }
}
