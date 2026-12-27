// ============================================================
// 一本日记 · 伪装模式 / 诱饵界面（本地私有，默认关）
// ------------------------------------------------------------
// 触发：紧急避让（按钮 / Alt+Shift+D）或连续错误主密码达阈值；
// 表现：全屏切到可自定义的无害视图（空白日历 / 普通计算器），不弹提示、
//       不显示任何真实条目文本与计数，App 主壳在伪装态整棵不渲染；
// 退出：必须输入正确主密码（复用 usePrivacyLock 指纹校验）；
// 数据：只读写自身配置 KV，真实数据一字不改；全程零网络。
// 诚实边界：本地 UI 层遮蔽，不是系统级加密或反取证能力。
// ============================================================

import { ref } from 'vue'
import { storage } from '../../engine/storage'
import { usePrivacyLock } from './privacy-lock'

export type TDecoyView = 'calendar' | 'calculator'

export interface IDecoyConfig {
  enabled: boolean
  view: TDecoyView
  /** 自定义无害标题（最多 16 字，空串用默认标题） */
  title: string
  /** 连续错误密码达此次数触发伪装，默认 3（限 2–9） */
  maxFailures: number
}

export const DECOY_MODE_KEY = 'hf:reward:decoy_mode'

export const DEFAULT_DECOY_CONFIG: IDecoyConfig = {
  enabled: false,
  view: 'calendar',
  title: '',
  maxFailures: 3,
}

export const DECOY_VIEW_LABELS: Record<TDecoyView, string> = {
  calendar: '空白日历',
  calculator: '普通计算器',
}

/** 伪装态会话标志（内存态，刷新后自动回到真实界面并由隐私锁接管） */
export const decoyActive = ref<boolean>(false)

/** 连续错误密码计数（模块级单例，跨组件一致） */
let consecutiveFailures = 0

export function isDecoyActive(): boolean {
  return decoyActive.value
}

/** 进入伪装态（仅当开关已启用且主密码已配置，避免误触锁死） */
export function enterDecoy(config?: IDecoyConfig): boolean {
  const c = config ?? normalizeDecoyConfig(storage.getKV<unknown>(DECOY_MODE_KEY, null))
  if (!c.enabled || !usePrivacyLock().isConfigured()) return false
  decoyActive.value = true
  return true
}

/** 退出伪装：须正确主密码；失败保持伪装态 */
export function exitDecoy(password: string): boolean {
  const lock = usePrivacyLock()
  if (!lock.verify(password)) return false
  decoyActive.value = false
  consecutiveFailures = 0
  // 退出后重新上锁，避免直接暴露明文视图
  lock.lock(true)
  return true
}

/** fail-soft 归一化：只接受白名单视图与限幅阈值，不读任何真实数据 */
export function normalizeDecoyConfig(raw: unknown): IDecoyConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_DECOY_CONFIG }
  const d = raw as Partial<IDecoyConfig>
  const view: TDecoyView = d.view === 'calculator' ? 'calculator' : 'calendar'
  const maxFailures = Number.isFinite(Number(d.maxFailures))
    ? Math.min(9, Math.max(2, Math.round(Number(d.maxFailures))))
    : DEFAULT_DECOY_CONFIG.maxFailures
  const title = typeof d.title === 'string' ? d.title.trim().slice(0, 16) : ''
  return { enabled: d.enabled === true, view, title, maxFailures }
}

/** 无害视图标题（用户自定义优先，回退到视图默认名） */
export function decoyTitle(config: IDecoyConfig): string {
  const c = normalizeDecoyConfig(config)
  return c.title || DECOY_VIEW_LABELS[c.view]
}

/** 判定是否应切入伪装态：开关开 +（紧急触发 或 连续错误达阈值） */
export function shouldEnterDecoy(config: IDecoyConfig, failures: number, emergency = false): boolean {
  const c = normalizeDecoyConfig(config)
  if (!c.enabled) return false
  return emergency === true || failures >= c.maxFailures
}

/** 生成纯空白月历格（仅年月日几何，零真实条目 / 零计数 / 零标记） */
export function buildBlankMonth(year: number, month: number): Array<number | null> {
  const y = Number.isFinite(year) ? Math.trunc(year) : 2026
  const m = Number.isFinite(month) ? Math.min(12, Math.max(1, Math.trunc(month))) : 1
  const firstWeekday = new Date(y, m - 1, 1).getDay()
  const days = new Date(y, m, 0).getDate()
  const cells: Array<number | null> = []
  for (let i = 0; i < firstWeekday; i++) cells.push(null)
  for (let d = 1; d <= days; d++) cells.push(d)
  while (cells.length % 7 !== 0) cells.push(null)
  return cells
}

/**
 * 极简四则运算（仅数字、小数点、+ - * / 与空白；禁用 eval/Function，零注入面）。
 * 非法表达式返回 null，UI 保持原显示。
 */
export function evaluateDecoyExpression(expr: string): string | null {
  const s = String(expr ?? '').trim()
  if (!s || !/^[0-9.+\-*/ ]+$/.test(s) || /(\d\.\d*\.|\.\.)/.test(s)) return null
  const tokens = s.match(/(\d+(?:\.\d+)?|[+\-*/])/g)
  if (!tokens || tokens.length < 3 || tokens.length % 2 !== 1) return null
  // 先乘除后加减
  const terms: number[] = []
  const ops: string[] = []
  let num = Number(tokens[0])
  if (!Number.isFinite(num)) return null
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i]
    const rhs = Number(tokens[i + 1])
    if (!Number.isFinite(rhs)) return null
    if (op === '*' || op === '/') {
      if (op === '/' && rhs === 0) return null
      num = op === '*' ? num * rhs : num / rhs
      if (!Number.isFinite(num)) return null
    } else {
      terms.push(num)
      ops.push(op)
      num = rhs
    }
  }
  terms.push(num)
  let result = terms.shift() ?? 0
  for (let i = 0; i < ops.length; i++) result = ops[i] === '+' ? result + num : result - num
  if (!Number.isFinite(result)) return null
  return String(Math.round(result * 1e6) / 1e6)
}

export function useDecoyMode() {
  const config = ref<IDecoyConfig>(
    normalizeDecoyConfig(storage.getKV<unknown>(DECOY_MODE_KEY, null)),
  )
  const active = decoyActive

  function persist(): void {
    config.value = normalizeDecoyConfig(config.value)
    storage.setKV(DECOY_MODE_KEY, config.value)
  }

  /** 开关：启用前要求主密码已配置，否则无法退出伪装，拒绝启用 */
  function setEnabled(enabled: boolean): boolean {
    if (enabled && !usePrivacyLock().isConfigured()) return false
    config.value = { ...config.value, enabled: enabled === true }
    if (!config.value.enabled) consecutiveFailures = 0
    persist()
    return true
  }

  function setView(view: TDecoyView): void {
    config.value = { ...config.value, view: view === 'calculator' ? 'calculator' : 'calendar' }
    persist()
  }

  function setTitle(title: string): void {
    config.value = { ...config.value, title: String(title ?? '').trim().slice(0, 16) }
    persist()
  }

  function resetFailures(): void {
    consecutiveFailures = 0
  }

  /** 记录一次解锁失败；返回是否应切入伪装态 */
  function recordFailure(): boolean {
    if (!config.value.enabled || !usePrivacyLock().isConfigured()) return false
    consecutiveFailures += 1
    return shouldEnterDecoy(config.value, consecutiveFailures)
  }

  /** 紧急避让：一键切到无害界面 */
  function emergencyExit(): boolean {
    return enterDecoy(config.value)
  }

  function exit(password: string): boolean {
    return exitDecoy(password)
  }

  function load(): void {
    config.value = normalizeDecoyConfig(storage.getKV<unknown>(DECOY_MODE_KEY, null))
  }

  return {
    config,
    active,
    setEnabled,
    setView,
    setTitle,
    resetFailures,
    recordFailure,
    emergencyExit,
    exit,
    load,
  }
}
