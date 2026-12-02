// 自定义分类：动态选项随类型切换实时刷新，增删改转发 store
import { computed } from 'vue'
import {
  categoryOptionsFor,
  useCustomCategories,
  type CategoryKind,
  type CustomCategory,
} from '../../modules/reward/custom-category'

export interface IRewardCategoriesDeps {
  formType: () => 'income' | 'expense'
  store?: ReturnType<typeof useCustomCategories>
}

export function useRewardCategories(deps: IRewardCategoriesDeps) {
  const customCats = deps.store ?? useCustomCategories()
  const customCategories = customCats.categories
  const formCategories = computed(() => categoryOptionsFor(deps.formType()))
  const filterIncomeOptions = computed(() => categoryOptionsFor('income'))
  const filterExpenseOptions = computed(() => categoryOptionsFor('expense'))

  function onCreateCategory(data: { name: string; kind: CategoryKind; icon: string; color: string; parentId?: string | null }): void {
    customCats.create(data)
  }
  function onUpdateCategory(payload: { id: string; patch: Partial<CustomCategory> }): void {
    customCats.update(payload.id, payload.patch)
  }
  function onRemoveCategory(id: string): void {
    customCats.remove(id)
  }

  return {
    customCats, customCategories, formCategories, filterIncomeOptions, filterExpenseOptions,
    onCreateCategory, onUpdateCategory, onRemoveCategory,
  }
}
