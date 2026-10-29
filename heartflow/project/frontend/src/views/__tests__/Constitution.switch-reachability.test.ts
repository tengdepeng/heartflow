// ============================================================
// 宪法页 · 合规开关「可达性」契约测试
// ------------------------------------------------------------
// 为什么必须有本文件：ComplianceOverride 里新增开关时，若只在
// types/core.ts 里加了字段、忘了在宪法页加 UI 入口，则该开关
// **用户永远无法操作**——「可关」的承诺在产品层落空。
// 本文件做通用扫描：ComplianceOverride 的每个开关字段，
// 都必须在 src/views/Constitution.vue 里出现对应的绑定与事件。
// ============================================================
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'

const TYPES = readFileSync('src/types/index.ts', 'utf-8')
const CONSTITUTION = readFileSync('src/views/Constitution.vue', 'utf-8')

/** 从 ComplianceOverride 接口块里抽出全部 `xxx: boolean` 开关字段名 */
function overrideSwitchNames(): string[] {
  const start = TYPES.indexOf('export interface AppConfig')
  if (start < 0) throw new Error('未找到 AppConfig 接口')
  const block = TYPES.slice(start)
  const coStart = block.indexOf('complianceOverride')
  if (coStart < 0) throw new Error('未找到 complianceOverride 块')
  // 取到 complianceOverride 块的结束（下一个同缩进的大括号闭合）
  const body = block.slice(coStart)
  const end = body.indexOf('\n  }')
  const names = new Set<string>()
  const re = /^\s{4}(\w+): boolean$/gm
  let m: RegExpExecArray | null
  while ((m = re.exec(body.slice(0, end > 0 ? end : body.length))) !== null) {
    names.add(m[1])
  }
  return [...names]
}

describe('宪法页 · 合规开关可达性契约', () => {
  const switches = overrideSwitchNames()

  /**
   * 引擎派生、刻意不提供用户入口的字段（白名单 + 理由）。
   * 判据来自 src/engine/constitution-effect.ts 的派生规则表。
   */
  const ENGINE_MANAGED_NO_UI = new Set([
    // notificationBlocked：宪法规则直接决定「通知默认静默」，由 constitution-effect 派生，
    // 不作为用户开关暴露（用户要放开通知走其它路径）。
    'notificationBlocked',
  ])

  it('能从 ComplianceOverride 解析出开关字段（扫描器本身有效）', () => {
    expect(switches.length).toBeGreaterThan(5)
    expect(switches).toContain('allowExternalAI')
  })

  it('每个合规开关在宪法页都有 UI 绑定与变更事件（用户可操作）', () => {
    // ⚠️ 判据必须用**词边界正则**，不能用 includes 子串匹配：
    //    `complianceOverride.allowXxx` 会被 `complianceOverride.allowXxxMUT` 之类的
    //    更长标识符命中 → 假绿（实测突变校验抓出过一次）。
    const missing = switches
      .filter((name) => !ENGINE_MANAGED_NO_UI.has(name))
      .filter(
        (name) =>
          !new RegExp(`complianceOverride\\.${name}\\b`).test(CONSTITUTION) ||
          !CONSTITUTION.includes(`updateComplianceOverride('${name}'`),
      )
    expect(
      missing,
      `以下合规开关在宪法页没有 UI 入口（用户无法操作）：${missing.join(', ')}\n` +
        `修法：在 src/views/Constitution.vue 的 override-card--gate 区块加对应 checkbox；` +
        `若该字段确为引擎派生且不应暴露用户入口，需加入 ENGINE_MANAGED_NO_UI 白名单并注明理由。`,
    ).toEqual([])
  })

  it('白名单里的字段确实没有 UI 入口（白名单不得陈旧）', () => {
    for (const name of ENGINE_MANAGED_NO_UI) {
      expect(
        new RegExp(`complianceOverride\\.${name}\\b`).test(CONSTITUTION),
        `白名单字段 ${name} 已出现 UI 入口，请从 ENGINE_MANAGED_NO_UI 移除。`,
      ).toBe(false)
    }
  })

  it('四个外发类开关全部在宪法页可达', () => {
    for (const name of ['allowExternalAI', 'allowRemoteFonts', 'allowExternalLinks', 'allowExternalClipFetch']) {
      expect(new RegExp(`complianceOverride\\.${name}\\b`).test(CONSTITUTION)).toBe(true)
      expect(CONSTITUTION).toContain(`updateComplianceOverride('${name}'`)
    }
  })
})
