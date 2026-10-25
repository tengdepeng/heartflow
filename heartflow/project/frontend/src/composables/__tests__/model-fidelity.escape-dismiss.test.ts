// ================================================================
// 模型忠实性验证 · useEscapeDismiss
// ------------------------------------------------------------
// 目的：证明 audit/model_check.mjs 里的 M2 模型**忠实反映**真实实现
//       src/composables/useEscapeDismiss.ts —— 否则模型检查出的结论无效。
//
// 做法：同一场景序列，分别喂给
//   ① 真实实现（通过 Vue 生命周期挂载/卸载，真实 document 事件）
//   ② 模型（EscapeStackModel）
// 比较两者在每一步的「哪些浮层被 dismiss」是否完全一致。
// ================================================================

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, ref, nextTick, type Ref } from 'vue'
import { useEscapeDismiss } from '../useEscapeDismiss'

interface ModelEntry {
  id: string
  open: boolean
}

/** 模型（与 audit/model_check.mjs 的 EscapeStack 同构） */
class EscapeStackModel {
  stack: ModelEntry[] = []
  listening = false
  fired: string[][] = []

  mount(id: string, open: boolean): void {
    this.stack.push({ id, open })
    if (!this.listening) this.listening = true
  }
  unmount(id: string): void {
    const i = this.stack.findIndex((e) => e.id === id)
    if (i >= 0) this.stack.splice(i, 1)
    if (this.stack.length === 0) this.listening = false
  }
  setOpen(id: string, open: boolean): void {
    const e = this.stack.find((x) => x.id === id)
    if (e) e.open = open
  }
  pressEscape(): string[] {
    const fired: string[] = []
    for (let i = this.stack.length - 1; i >= 0; i--) {
      if (!this.stack[i].open) continue
      fired.push(this.stack[i].id)
      // 模拟 dismiss 副作用：真实实现里 dismiss 回调会把浮层置为关闭，
      // 这正是「一次 Esc 只关一层」的机制。模型不模拟则不忠实。
      this.stack[i].open = false
      break
    }
    this.fired.push(fired)
    return fired
  }
}

/** 真实实现驱动：一个浮层组件，被 dismiss 时记录 id 并把自己置为关闭 */
function makeOverlay(id: string, openRef: Ref<boolean>, fired: string[]) {
  return defineComponent({
    name: `Overlay${id}`,
    setup() {
      useEscapeDismiss(
        () => openRef.value,
        () => {
          fired.push(id)
          openRef.value = false
        },
      )
      return () => h('div', { class: `ov-${id}` }, id)
    },
  })
}

type Step = [op: 'mount' | 'mountClosed' | 'unmount' | 'open' | 'close' | 'esc', arg?: string]

describe('模型忠实性 · useEscapeDismiss 实现 ≡ EscapeStack 模型', () => {
  let wrappers: ReturnType<typeof mount>[] = []

  beforeEach(() => {
    wrappers = []
  })

  afterEach(() => {
    for (const w of wrappers) w.unmount()
    wrappers = []
  })

  /** 跑一个场景，逐步比对「实现」与「模型」的 dismiss 结果 */
  async function runScenario(steps: Step[]): Promise<void> {
    const fired: string[] = []
    const model = new EscapeStackModel()
    const openRefs = new Map<string, Ref<boolean>>()
    const mounted = new Map<string, ReturnType<typeof mount>>()

    for (const [op, arg] of steps) {
      switch (op) {
        case 'mount':
        case 'mountClosed': {
          const id = arg as string
          const r = ref(op === 'mount')
          openRefs.set(id, r)
          const w = mount(makeOverlay(id, r, fired), { attachTo: document.body })
          wrappers.push(w)
          mounted.set(id, w)
          model.mount(id, op === 'mount')
          break
        }
        case 'unmount': {
          const id = arg as string
          mounted.get(id)?.unmount()
          wrappers = wrappers.filter((w) => w !== mounted.get(id))
          model.unmount(id)
          break
        }
        case 'open': {
          const id = arg as string
          const r = openRefs.get(id)
          if (r) r.value = true
          model.setOpen(id, true)
          break
        }
        case 'close': {
          const id = arg as string
          const r = openRefs.get(id)
          if (r) r.value = false
          model.setOpen(id, false)
          break
        }
        case 'esc': {
          const before = fired.length
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
          await nextTick()
          const realFired = fired.slice(before)
          const modelFired = model.pressEscape()
          expect(realFired).toEqual(modelFired)
          break
        }
      }
      await nextTick()
    }
  }

  const SCENARIOS: { name: string; steps: Step[] }[] = [
    { name: '单浮层开 → Esc', steps: [['mount', 'A'], ['esc']] },
    { name: '单浮层关 → Esc', steps: [['mountClosed', 'A'], ['esc']] },
    { name: '两层开 → Esc 只关顶层', steps: [['mount', 'A'], ['mount', 'B'], ['esc']] },
    { name: '顶层关 → Esc 关下层', steps: [['mount', 'A'], ['mountClosed', 'B'], ['esc']] },
    { name: '顶层开后关闭 → Esc 关下层', steps: [['mount', 'A'], ['mount', 'B'], ['close', 'B'], ['esc']] },
    { name: '卸载顶层 → Esc 关下层', steps: [['mount', 'A'], ['mount', 'B'], ['unmount', 'B'], ['esc']] },
    { name: '全部卸载 → Esc 无响应', steps: [['mount', 'A'], ['unmount', 'A'], ['esc']] },
    { name: '三层嵌套 → Esc 只关一层', steps: [['mount', 'A'], ['mount', 'B'], ['mount', 'C'], ['esc']] },
    { name: '关态不劫持 Esc', steps: [['mountClosed', 'A'], ['mount', 'B'], ['esc']] },
    { name: '重复 Esc 逐层关闭', steps: [['mount', 'A'], ['mount', 'B'], ['esc'], ['esc']] },
    { name: '重开后仍可被 Esc 关闭', steps: [['mount', 'A'], ['mount', 'B'], ['esc'], ['open', 'B'], ['esc']] },
  ]

  for (const sc of SCENARIOS) {
    it(`模型 ≡ 实现：${sc.name}`, async () => {
      await runScenario(sc.steps)
    })
  }
})
