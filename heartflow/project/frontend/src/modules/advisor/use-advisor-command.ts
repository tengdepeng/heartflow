import { computed, ref, type ComputedRef } from 'vue'
import { useRouter } from 'vue-router'
import type { AdvisorProfile } from '../../types'
import { detectStrategy, type DispatchStrategy } from '../dispatch'
import { useCommandExecutor } from './commandExecutor'
import { useAdvisor } from '../../resonance/bridges/advisor'
import { STRATEGY_NAME } from './advisor-meta'

export interface TAdvisorCommandDeps {
  advisor: ReturnType<typeof useAdvisor>
  advisors: ComputedRef<AdvisorProfile[]>
}

/** 调令下达 → 派单 → 真办事 + 执行策略判定 */
export function useAdvisorCommand(deps: TAdvisorCommandDeps) {
  const { advisor, advisors } = deps
  const $router = useRouter()
  const executor = useCommandExecutor()
  const commandText = ref('')
  const commandTasksReversed = computed(() => [...(advisor.commandTasks ?? [])].reverse())

  function sendCommand() {
    const text = commandText.value.trim()
    if (!text) return
    const task = advisor.issueCommand(text)
    commandText.value = ''
    if (!task) return
    if (task.targetRoute) { void $router.push(task.targetRoute); return }
    void executor.runAction(task)
  }

  const activeAdvisorIds = computed(() =>
    advisors.value.filter(a => a.state !== 'slumber').map(a => a.id),
  )
  const strategyPreview = computed<DispatchStrategy>(() =>
    detectStrategy(commandText.value, activeAdvisorIds.value),
  )
  function strategyName(s: DispatchStrategy): string {
    return STRATEGY_NAME[s] ?? s
  }
  const strategyReason = computed(() => {
    const s = strategyPreview.value
    const count = activeAdvisorIds.value.length
    if (s === 'serial') return '检测到先后依赖词（先/再/然后/随后/接着），按序推进'
    if (s === 'single') return count <= 1 ? '单幕僚直接执行' : '调令整体交予单一幕僚'
    return `多幕僚并行，${count} 位在位幕僚协同收集`
  })

  return {
    commandText, commandTasksReversed, sendCommand,
    activeAdvisorIds, strategyPreview, strategyName, strategyReason,
  }
}
