// TimeBlockPanel: save the current day as a reusable template and apply templates.
import { computed, ref, type Ref } from 'vue'

export function useTbpTemplates(tb: any, activeDate: Ref<string>) {
  const tplName = ref('')
  const lastTemplateMsg = ref('')
  const canSaveTemplate = computed(() => {
    const d = activeDate.value
    return tplName.value.trim().length > 0 && (tb.tasksForDate(d).length > 0 || tb.blocksForDate(d).length > 0)
  })

  function saveCurrentAsTemplate(): void {
    const n = tb.saveTemplateFromDate(tplName.value.trim(), activeDate.value)
    if (n < 0) {
      lastTemplateMsg.value = '当前日无内容可存为模板'
      return
    }
    lastTemplateMsg.value = `已存为「${tplName.value.trim()}」模板`
    tplName.value = ''
  }
  function applyTpl(id: string): void {
    const r = tb.applyTemplate(id, activeDate.value)
    lastTemplateMsg.value = `已套用：${r.tasks} 任务 + ${r.blocks} 块`
  }

  return { tplName, lastTemplateMsg, canSaveTemplate, saveCurrentAsTemplate, applyTpl }
}
