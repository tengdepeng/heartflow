// ============================================================
// 宪法面板门控 · 测试（L3 收口）
// 验证：① 绑定表与 EFFECT_CONSUMER_MAP / 面板源码四方一致；
//       ② 内核条款恒放行、未知面板不误伤；
//       ③ usePanelGate 经 useEffect 订阅效果引擎并返回承诺文本。
// ============================================================

import { describe, expect, it, beforeEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import {
  KERNEL_CLAUSES,
  PANEL_GATE_BINDINGS,
  isPanelGateBlocked,
  panelGateGuaranteeOf,
  panelGatesOf,
  usePanelGate,
  type IPanelGateHandle,
} from '../panel-gate'
import { EFFECT_CONSUMER_MAP } from '../effect-consumer-map'
import { storage } from '../../../engine/storage'

const SRC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

/** 剔除注释行后读面板源码（与提交期闸门口径一致） */
function panelCode(rel: string): string {
  const raw = fs.readFileSync(path.join(SRC_DIR, rel), 'utf8')
  return raw
    .split(/\r?\n/)
    .map((l) => {
      const i = l.indexOf('//')
      return i >= 0 ? l.slice(0, i) : l
    })
    .filter((l) => {
      const t = l.trim()
      return !t.startsWith('*') && !t.startsWith('/*')
    })
    .join('\n')
}

beforeEach(() => {
  const memory = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (k: string) => memory.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memory.set(k, v)
      },
      removeItem: (k: string) => {
        memory.delete(k)
      },
    },
    configurable: true,
  })
  setActivePinia(createPinia())
  storage.clear()
})

describe('PANEL_GATE_BINDINGS 绑定表合法性', () => {
  it('非空且每条绑定字段完整', () => {
    expect(PANEL_GATE_BINDINGS.length).toBeGreaterThan(0)
    for (const b of PANEL_GATE_BINDINGS) {
      expect(b.panel).toMatch(/\.vue$/)
      expect(['kernel', 'elastic']).toContain(b.mode)
      expect(b.guarantee.length).toBeGreaterThan(4)
    }
  })

  it('kernel 只允许内核条款 1/2，且不绑 EffectTarget', () => {
    for (const b of PANEL_GATE_BINDINGS.filter((x) => x.mode === 'kernel')) {
      expect(KERNEL_CLAUSES).toContain(b.clause)
      expect(b.target).toBeUndefined()
      expect(['usePanelGate', 'useExternalAIConsent']).toContain(b.runtime)
    }
  })

  it('elastic 必须绑定已在账本登记且非 declared 的 EffectTarget', () => {
    const byTarget = new Map(EFFECT_CONSUMER_MAP.map((c) => [c.target, c]))
    for (const b of PANEL_GATE_BINDINGS.filter((x) => x.mode === 'elastic')) {
      expect(b.target).toBeTruthy()
      const rec = byTarget.get(b.target as never)
      expect(rec, `target 未登记：${b.target}`).toBeTruthy()
      expect(rec?.mechanism).not.toBe('declared')
    }
  })
})

describe('面板源码实证（提交期闸门 H3 同口径）', () => {
  it('每个绑定声明的门控原语都真的出现在面板源码里', () => {
    for (const b of PANEL_GATE_BINDINGS) {
      const code = panelCode(b.panel)
      const needle =
        b.runtime === 'usePanelGate'
          ? `usePanelGate('${b.panel}')`
          : b.runtime === 'useExternalAIConsent'
            ? 'useExternalAIConsent('
            : `${b.runtime}('${b.target}')`
      expect(code.includes(needle), `${b.panel} 缺少 ${needle}`).toBe(true)
    }
  })

  it('AudioNotePanel 在录音与保存前都显式校验第 1 条门控', () => {
    const code = panelCode('components/AudioNotePanel.vue')
    expect(code).toContain("usePanelGate('components/AudioNotePanel.vue')")
    const guards = code.match(/panelGate\.blocked\(1\)/g) || []
    expect(guards.length).toBeGreaterThanOrEqual(2)
  })

  it('ShadowReadingPanel 在开录前显式校验第 1 条门控，且不落盘（无 storage 写）', () => {
    const code = panelCode('components/ShadowReadingPanel.vue')
    expect(code).toContain("usePanelGate('components/ShadowReadingPanel.vue')")
    expect(code.match(/panelGate\.blocked\(1\)/g) || []).toHaveLength(1)
    expect(code).not.toMatch(/storage\.setKV|storage\.set\(|localStorage|indexedDB/)
  })
})

describe('isPanelGateBlocked / panelGateGuaranteeOf 纯函数', () => {
  it('内核条款恒放行（AudioNotePanel 第 1 条）', () => {
    expect(isPanelGateBlocked('components/AudioNotePanel.vue', 1)).toBe(false)
    expect(panelGateGuaranteeOf('components/AudioNotePanel.vue', 1)).toContain('IndexedDB')
    expect(panelGatesOf('components/AudioNotePanel.vue')).toHaveLength(1)
  })

  it('未知面板不误伤：不拦截、无承诺文本', () => {
    expect(isPanelGateBlocked('components/NotExistPanel.vue')).toBe(false)
    expect(panelGateGuaranteeOf('components/NotExistPanel.vue')).toBe('')
    expect(panelGatesOf('components/NotExistPanel.vue')).toEqual([])
  })
})

describe('usePanelGate 运行时联动', () => {
  function probe(panel: string) {
    const hostComp = defineComponent({
      setup() {
        const handle = usePanelGate(panel)
        return { handle }
      },
      render() {
        return h('div')
      },
    })
    const wrapper = mount(hostComp)
    return { wrapper, handle: (wrapper.vm as unknown as { handle: IPanelGateHandle }).handle }
  }

  it('AudioNotePanel：内核门控恒放行，并带出宪法承诺文本', () => {
    const { handle, wrapper } = probe('components/AudioNotePanel.vue')
    expect(handle.bindings).toHaveLength(1)
    expect(handle.blocked(1)).toBe(false)
    expect(handle.guaranteeOf(1)).toContain('IndexedDB')
    wrapper.unmount()
  })

  it('elastic 面板：blocked() 由效果引擎当前状态决定（与 isPanelGateBlocked 一致）', () => {
    const panel = 'views/Study.vue'
    const { handle, wrapper } = probe(panel)
    expect(handle.blocked()).toBe(isPanelGateBlocked(panel))
    expect(handle.blocked()).toBe(false) // 默认弹性条款开启 → 不拦截
    expect(handle.guaranteeOf()).toContain('note:fragment')
    wrapper.unmount()
  })
})
