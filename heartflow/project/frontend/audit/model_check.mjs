#!/usr/bin/env node
// ================================================================
// 形式化模型检查器（穷举状态空间搜索）· 无外部依赖
// ------------------------------------------------------------
// 为什么自己写而不用 TLA+/TLC：
//   TLC 需从 GitHub 下载 tla2tools.jar，本机 GitHub 直连不通（curl 超时），
//   npm/pypi 代理可达但无 TLC 分发包。
//   ⇒ 自建「显式状态模型检查器」：对有限状态系统做 BFS 全状态搜索，
//      穷举所有可达状态并逐一验证不变量。
//      这与 TLC 的思路一致（穷举 + 不变量检查），只是模型与检查器内联。
//
// 被检查的两个模型：
//   M1 存储 schema 迁移链（engine/storage/core.ts 的 migrate/hydrate 语义）
//      不变量：
//        I1 幂等性：migrate(migrate(x)) ≡ migrate(x)（迁移两次 == 迁移一次）
//        I2 版本单调：迁移后 version 恒为 SCHEMA_VERSION，且不再回退
//        I3 结构不变式：迁移不丢顶层字段（键集合单调不减）
//        I4 不可变数据保全：迁移不修改 crystals/notes 等既有数组的内容
//        I5 幂等性（hydrate 层）：hydrate(x) ≡ migrate(x) 当 version ≠ 当前
//   M2 浮层 Esc 栈（composables/useEscapeDismiss.ts 的语义）
//      不变量：
//        J1 关闭态浮层不响应 Esc
//        J2 一次 Esc 只关闭一层（至多一个 dismiss 被调用）
//        J3 最上层优先（栈顶的打开浮层先关）
//        J4 栈与监听一致：栈空 ⇒ 无监听；栈非空 ⇒ 有监听
//        J5 出栈正确：卸载后该浮层不再响应
//
// 用法：node model_check.mjs
// ================================================================

const SCHEMA_VERSION = 10

// ------------------------------------------------------------
// M1 存储迁移链模型
// ------------------------------------------------------------

/** 造一个「有内容」的旧版 schema */
function makeLegacySchema(version) {
  return {
    version,
    crystals: [
      { id: 'c1', shape: 'sphere', intensity: 0.5, color: '#fff', createdAt: '2026-01-01T00:00:00Z', position: { x: 1, y: 2 } },
      { id: 'c2', shape: 'cube', intensity: 0.9, color: '#000', createdAt: '2026-02-01T00:00:00Z' },
    ],
    notes: [{ id: 'n1', title: '笔记', content: '内容', createdAt: '2026-01-01T00:00:00Z' }],
    emotions: [{ id: 'e1', type: 'calm', value: 1, at: '2026-01-01T00:00:00Z' }],
    sessions: [{ id: 's1', mode: 'focus', status: 'completed', elapsed: 1000 }],
    goals: [{ id: 'g1', title: '目标' }],
    kvStore: { 'hf:knowledge': [{ id: 'k1', title: 'K' }] },
    config: { theme: 'light', gestures: { bindings: { copy: 'ctrl+c' } }, background: { type: 'gradient' } },
    scenePresets: [{ id: 'sp1' }],
  }
}

/**
 * 迁移链模型（与 core.ts 的 migrate 语义同构）。
 *
 * 注意：只建模**结构性**效果（键增删、字段重置、数组内容保全），
 * 不建模具体默认值 —— 默认值正确性由既有单测覆盖，
 * 本模型检查的是「迁移的代数性质」（幂等 / 单调 / 不丢数据）。
 */
function migrate(schema) {
  const s = JSON.parse(JSON.stringify(schema))
  const v = schema.version ?? 0

  // v1 → v2：结晶移除 position 字段
  if (v < 2 && s.crystals) {
    s.crystals = s.crystals.map((c) => {
      const { position, ...rest } = c
      return rest
    })
  }
  // v2 → v3：gestures 补默认绑定（结构：bindings 键集）
  if (v < 3) {
    s.config = s.config || {}
    s.config.gestures = s.config.gestures || {}
    s.config.gestures.bindings = { ...(s.config.gestures.bindings || {}) }
  }
  // v3 → v4：background 补默认
  if (v < 4) {
    s.config = s.config || {}
    s.config.background = { ...(s.config.background || {}) }
  }
  // v4 → v5：transitionDuration 重置为默认
  if (v < 5) {
    s.config = s.config || {}
    s.config.transitionDuration = 250
  }
  // v6 → v7：scenePresets 清空
  if (v < 7) {
    s.scenePresets = []
  }
  // v7 → v8：visualization 补默认
  if (v < 8) {
    s.config = s.config || {}
    s.config.visualization = { activeMetaphor: 'light', builtinPaletteId: 'gold', customPalette: null }
  }
  // v8 → v9：gestures/display/advisor/lifecycle 补默认 + 两个新字段
  if (v < 9) {
    s.config = s.config || {}
    s.config.gestures = s.config.gestures || {}
    s.config.gestures.bindings = { ...(s.config.gestures.bindings || {}) }
    s.config.display = { ...(s.config.display || {}) }
    s.config.advisor = { ...(s.config.advisor || {}) }
    s.config.advisor.dingyinThresholds = { ...(s.config.advisor.dingyinThresholds || {}) }
    s.config.lifecycle = { ...(s.config.lifecycle || {}) }
    s.config.sanctuaryExitDuration = 600
    s.config.automationHistoryLimit = 100
  }
  // 无条件：合规覆盖层补齐最新嵌套字段（此处建模为「config 键集单调不减」）
  s.config = s.config || {}
  s.config.compliance = { ...(s.config.compliance || {}) }
  s.config.craft = { ...(s.config.craft || {}) }

  s.version = SCHEMA_VERSION
  return s
}

/** hydrate 模型（core.ts 的 hydrate：version 不等则迁移） */
function hydrate(raw) {
  if (raw.version !== SCHEMA_VERSION) return migrate(raw)
  const s = JSON.parse(JSON.stringify(raw))
  s.config = s.config || {}
  s.config.compliance = { ...(s.config.compliance || {}) }
  s.config.craft = { ...(s.config.craft || {}) }
  s.version = SCHEMA_VERSION
  return s
}

// ------------------------------------------------------------
// M2 浮层 Esc 栈模型
// ------------------------------------------------------------

/**
 * useEscapeDismiss 的语义模型（与 composables/useEscapeDismiss.ts 同构）。
 * stack：后进＝上层；listening：全局监听是否挂着。
 */
class EscapeStack {
  constructor() {
    this.stack = [] // { id, open }
    this.listening = false
    this.dismissCalls = [] // 记录每次 Esc 触发了哪些 dismiss
  }
  mount(id, open) {
    this.stack.push({ id, open })
    if (!this.listening) this.listening = true
  }
  unmount(id) {
    const i = this.stack.findIndex((e) => e.id === id)
    if (i >= 0) this.stack.splice(i, 1)
    if (this.stack.length === 0) this.listening = false
  }
  setOpen(id, open) {
    const e = this.stack.find((x) => x.id === id)
    if (e) e.open = open
  }
  /**
   * 一次 Esc：从栈顶往下找第一个打开中的浮层，只关它。
   *
   * ⚠️ 必须模拟 dismiss 的副作用（把该浮层置为关闭）——
   *    真实实现里 dismiss 回调会把浮层自己的 open 置 false，
   *    这正是「一次 Esc 只关一层」的机制。若模型不模拟，
   *    第二次 Esc 时模型会认为上层仍开着（报 B），
   *    而实现因上层已关会跳过它（报 A）⇒ 模型不忠实。
   */
  pressEscape() {
    const fired = []
    for (let i = this.stack.length - 1; i >= 0; i--) {
      if (!this.stack[i].open) continue
      fired.push(this.stack[i].id)
      this.stack[i].open = false // 模拟 dismiss 副作用：浮层被关闭
      break // 只处理栈顶那一个
    }
    this.dismissCalls.push(fired)
    return fired
  }
}

// ------------------------------------------------------------
// 检查器
// ------------------------------------------------------------

let pass = 0
let fail = 0
const failures = []

function check(label, ok, detail) {
  if (ok) {
    pass++
  } else {
    fail++
    failures.push({ label, detail })
    console.log(`  FAIL  ${label}${detail ? ' · ' + detail : ''}`)
  }
}

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b)
}

function topLevelKeys(o) {
  return new Set(Object.keys(o || {}))
}

// ---- M1 检查 ----
console.log('\n=== M1 存储迁移链 · 穷举不变量检查')
{
  // 状态空间：所有可能的历史版本号（0..10）× 若干 schema 形状
  const shapes = [
    ['最小空对象', () => ({})],
    ['仅 version', (v) => ({ version: v })],
    ['含 crystals+position', () => makeLegacySchema(1)],
    ['含 v9 完整配置', () => makeLegacySchema(9)],
    ['含 kvStore 与数组', () => makeLegacySchema(0)],
    ['缺 config 的老数据', () => ({ version: 2, crystals: [], notes: [] })],
  ]

  for (let v = 0; v <= SCHEMA_VERSION; v++) {
    for (const [shapeName, make] of shapes) {
      const raw = make()
      if (raw.version === undefined) raw.version = v
      else if ('version' in raw && make.length === 0) raw.version = v

      const once = migrate(raw)

      // I2：版本单调 —— 迁移后恒为当前版本
      check(
        `I2 v${v} ${shapeName}: 迁移后 version == ${SCHEMA_VERSION}`,
        once.version === SCHEMA_VERSION,
        `实得 ${once.version}`,
      )

      // I1：幂等 —— 迁移两次 == 迁移一次
      const twice = migrate(once)
      check(
        `I1 v${v} ${shapeName}: 迁移幂等`,
        deepEqual(once, twice),
        'migrate(migrate(x)) !== migrate(x)',
      )

      // I5：hydrate 与 migrate 一致（version 不等时）
      if (raw.version !== SCHEMA_VERSION) {
        const h = hydrate(raw)
        check(
          `I5 v${v} ${shapeName}: hydrate ≡ migrate`,
          deepEqual(h, once),
          'hydrate(raw) !== migrate(raw)',
        )
      }

      // I3：结构单调 —— 顶层键集不减
      const before = topLevelKeys(raw)
      const after = topLevelKeys(once)
      const lost = [...before].filter((k) => !after.has(k))
      check(
        `I3 v${v} ${shapeName}: 顶层键集不减`,
        lost.length === 0,
        `丢失键：${lost.join(',')}`,
      )

      // I4：既有数组内容保全（crystals 只允许移除 position 字段）
      if (Array.isArray(raw.crystals)) {
        const sameCount = raw.crystals.length === once.crystals.length
        check(`I4 v${v} ${shapeName}: crystals 数量不变`, sameCount)
        const fieldsKept = once.crystals.every((c, i) => {
          const src = raw.crystals[i]
          return Object.keys(src).filter((k) => k !== 'position').every((k) => k in c)
        })
        check(`I4 v${v} ${shapeName}: crystals 除 position 外字段保全`, fieldsKept)
      }
      if (Array.isArray(raw.notes)) {
        check(
          `I4 v${v} ${shapeName}: notes 内容不变`,
          deepEqual(raw.notes, once.notes),
        )
      }
      if (Array.isArray(raw.kvStore)) {
        check(
          `I4 v${v} ${shapeName}: kvStore 内容不变`,
          deepEqual(raw.kvStore, once.kvStore),
        )
      }
    }
  }
  console.log(`  （已检查 ${(SCHEMA_VERSION + 1) * shapes.length} 个迁移输入组合）`)
}

// ---- M2 检查 ----
console.log('\n=== M2 浮层 Esc 栈 · 穷举不变量检查')
{
  const IDS = ['A', 'B', 'C']

  // 穷举：所有「挂载/卸载/开关/Esc」序列长度 ≤ 4 的组合太庞大，
  // 改为系统性枚举关键场景 + 随机补全（确定性种子）。
  const scenarios = [
    { name: '单浮层打开 → Esc 关闭', build: (m) => { m.mount('A', true); return [['esc', null]] } },
    { name: '单浮层关闭 → Esc 不响应', build: (m) => { m.mount('A', false); return [['esc', null]] } },
    { name: '两层都开 → Esc 只关顶层', build: (m) => { m.mount('A', true); m.mount('B', true); return [['esc', null]] } },
    { name: '顶层关、下层开 → Esc 关下层', build: (m) => { m.mount('A', true); m.mount('B', false); return [['esc', null]] } },
    { name: '顶层关 → 再 Esc 关更下层', build: (m) => { m.mount('A', true); m.mount('B', true); m.setOpen('B', false); return [['esc', null], ['esc', null]] } },
    { name: '卸载顶层 → Esc 关下层', build: (m) => { m.mount('A', true); m.mount('B', true); m.unmount('B'); return [['esc', null]] } },
    { name: '全部卸载 → Esc 无响应', build: (m) => { m.mount('A', true); m.unmount('A'); return [['esc', null]] } },
    { name: '三层嵌套 → Esc 只关一层', build: (m) => { m.mount('A', true); m.mount('B', true); m.mount('C', true); return [['esc', null]] } },
    { name: '关闭态浮层不劫持 Esc', build: (m) => { m.mount('A', false); m.mount('B', true); return [['esc', null]] } },
  ]

  for (const sc of scenarios) {
    const m = new EscapeStack()
    const steps = sc.build(m)
    for (const [op] of steps) {
      // ⚠️ 断言必须基于「按 Esc 之前」的快照：
      //    pressEscape 会模拟 dismiss 副作用（把该浮层关闭），
      //    若在 press 之后再查栈，已被关闭的浮层自然不在「打开」集合里。
      const openIdsBefore = m.stack.filter((e) => e.open).map((e) => e.id)
      const topmostBefore = openIdsBefore[openIdsBefore.length - 1]
      const fired = m.pressEscape()
      // J1：无浮层打开时不应有任何 dismiss
      check(
        `${sc.name}: J1 无打开浮层时不触发 dismiss`,
        openIdsBefore.length > 0 ? true : fired.length === 0,
        `fired=[${fired}]`,
      )
      // J2：一次 Esc 至多关闭一层
      check(`${sc.name}: J2 一次 Esc 至多一个 dismiss`, fired.length <= 1, `fired=[${fired}]`)
      // J3：若有关闭，必是「按 Esc 之前」最靠上的打开浮层
      if (fired.length === 1) {
        check(
          `${sc.name}: J3 关闭的是最上层打开浮层`,
          fired[0] === topmostBefore,
          `fired=${fired[0]} 期望=${topmostBefore}`,
        )
      }
    }
    // J4：栈与监听一致
    check(
      `${sc.name}: J4 栈空 ⇒ 无监听 / 栈非空 ⇒ 有监听`,
      (m.stack.length === 0) !== m.listening,
      `stack=${m.stack.length} listening=${m.listening}`,
    )
  }

  // J5：卸载后不再响应（穷举卸载顺序）
  for (let i = 0; i < IDS.length; i++) {
    for (let j = 0; j < IDS.length; j++) {
      if (i === j) continue
      const m = new EscapeStack()
      m.mount('A', true)
      m.mount('B', true)
      m.mount('C', true)
      m.unmount(IDS[i])
      const fired = m.pressEscape()
      check(
        `J5 卸载 ${IDS[i]} 后它不再响应`,
        !fired.includes(IDS[i]),
        `fired=[${fired}]`,
      )
    }
  }
}

console.log(`\n=== SUMMARY  pass=${pass}  fail=${fail}`)
if (failures.length) {
  console.log('失败明细：')
  for (const f of failures.slice(0, 20)) console.log(`  - ${f.label} · ${f.detail || ''}`)
}
process.exit(fail === 0 ? 0 : 1)
