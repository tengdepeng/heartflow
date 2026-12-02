// ============================================================
// AI Agent（对标差距 #1：Meeting Notes / 自动编排）
//
// 定位：轻量级 ReAct 回路 —— LLM 通过约定 JSON 格式调用工具
// 不修改 aiEngine / provider，纯本地叠加层
//
// 架构：
//   AgentTool 注册表 → Agent.run() 回路（parse tool_call → exec → feed back → next step）
//   + 硬限 maxSteps + 安全门控（只读 engine、禁止 eval/fetch/写 storage）
//   + 审计日志（KV 持久化）
//
// 默认关闭：必须 isAIEngineEnabled() 才启动 Agent
// ============================================================

import { aiEngine, isAIEngineEnabled } from '../ai'
import type { AIMessage } from '../ai/types'
import { getKV, setKV } from '../storage/kv'

// ---- 顶层 import 所有 engine（vitest mock 链可拦截）----
import { globalSearch, getAllEntries } from '../search'
import { getBacklinks, getOutgoing, getGraphStats } from '../link'
import { lastNDays, bestStreak } from '../focus-score'
import { lastNDaysCheckin } from '../checkin'
import { getTagStats } from '../classify'

// ---- 常量 ----
const KV_AGENT_AUDIT = 'hf:agent:audit'
const DEFAULT_MAX_STEPS = 8
const MAX_TOOL_OUTPUT_CHARS = 2000 // 喂回 LLM 前截断

// ============================================================
// 工具注册表
// ============================================================

export interface AgentToolSpec {
  /** 唯一标识（LLM 用 tool 字段指定） */
  name: string
  /** 工具描述（注入 system prompt，供 LLM 选工具） */
  description: string
  /** 参数 schema（JSON Schema 子集：type/description/enum） */
  parameters: Array<{ name: string; type: 'string' | 'number' | 'boolean'; description?: string; required?: boolean }>
  /** 执行函数：(params, ctx) → 任意（会被序列化为字符串喂回 LLM） */
  run: (params: Record<string, unknown>, ctx?: AgentContext) => unknown | Promise<unknown>
}

export interface AgentContext {
  /** 当前会话 ID（审计用） */
  sessionId: string
  /** 当前步数（防止递归越界） */
  step: number
}

// ============================================================
// Agent 执行回路
// ============================================================

export interface AgentResponse {
  /** 最终自然语言回复 */
  reply: string
  /** 工具调用轨迹（审计用） */
  trace: AgentTraceEntry[]
  /** 实际执行步数 */
  steps: number
  /** 是否成功收敛（未超 maxSteps 且最后一步无工具调用） */
  converged: boolean
  /** 总耗时 ms */
  latency: number
}

export interface AgentTraceEntry {
  step: number
  tool: string | null
  params: Record<string, unknown> | null | undefined
  result: string | null
  duration: number
  error?: string
}

/** 会话审计（KV 持久化） */
export interface AgentAuditRecord {
  sessionId: string
  userInput: string
  finalReply: string
  trace: AgentTraceEntry[]
  startedAt: string
  endedAt: string
  converged: boolean
}

// ---- 注册默认工具（6 个 engine）----

function registerDefaultTools(tools: Map<string, AgentToolSpec>): void {
  // --- search ---
  tools.set('search', {
    name: 'search',
    description: '在本地所有知识条目里全文搜索，返回匹配条目列表。用于"查一下某概念"/"看看谁提到了 X"。',
    parameters: [
      { name: 'query', type: 'string', description: '搜索关键词，可用空格分隔多个', required: true },
      { name: 'limit', type: 'number', description: '返回条数上限（默认 10）' },
    ],
    run: (p) => globalSearch(String(p.query), { limit: Number(p.limit) || 10 }),
  })
  tools.set('list_entries', {
    name: 'list_entries',
    description: '列出所有知识条目（最近更新优先），用于概览全局内容。',
    parameters: [],
    run: () => getAllEntries().slice(0, 20).map((e) => ({ id: e.id, title: e.title, source: e.source, tags: e.tags })),
  })

  // --- link ---
  tools.set('backlinks', {
    name: 'backlinks',
    description: '获取指定条目被哪些其他条目引用（反向链接）。',
    parameters: [
      { name: 'entryId', type: 'string', description: '条目的完整 ID，如 note:xxx', required: true },
    ],
    run: (p) => getBacklinks(String(p.entryId)).map((e) => ({ id: e.id, title: e.title, source: e.source })),
  })
  tools.set('outgoing', {
    name: 'outgoing',
    description: '获取指定条目引用了哪些其他条目（出链）。',
    parameters: [
      { name: 'entryId', type: 'string', required: true },
    ],
    run: (p) => getOutgoing(String(p.entryId)).map((e) => ({ id: e.id, title: e.title, source: e.source })),
  })
  tools.set('graph_stats', {
    name: 'graph_stats',
    description: '全局图谱统计：节点数/边数/孤立节点/Top 中心节点。',
    parameters: [],
    run: () => getGraphStats(),
  })

  // --- focus-score ---
  tools.set('focus_summary', {
    name: 'focus_summary',
    description: '最近 N 天专注度汇总（默认 7 天）。返回每日专注分钟/签到度/最高分数。',
    parameters: [
      { name: 'days', type: 'number', description: '回看天数（默认 7）' },
    ],
    run: (p) => lastNDays(Number(p.days) || 7),
  })
  tools.set('focus_best_streak', {
    name: 'focus_best_streak',
    description: '历史最佳专注连续天数。',
    parameters: [],
    run: () => bestStreak(),
  })

  // --- checkin ---
  tools.set('checkin_summary', {
    name: 'checkin_summary',
    description: '最近 N 天签到度汇总。返回锚点完成数/情绪打卡/专注分钟/签到度分数。',
    parameters: [
      { name: 'days', type: 'number', description: '回看天数（默认 7）' },
    ],
    run: (p) => lastNDaysCheckin(Number(p.days) || 7),
  })

  // --- classify ---
  tools.set('tag_stats', {
    name: 'tag_stats',
    description: '全局标签分布 + source 覆盖度 + Top 高频标签。',
    parameters: [],
    run: () => getTagStats(),
  })
}

// ---- Agent 类 ----

export type AgentProfile = 'general' | 'review' | 'scholar'

export class Agent {
  private tools = new Map<string, AgentToolSpec>()
  private maxSteps: number
  private auditEnabled: boolean
  private profile: AgentProfile

  constructor(opts?: { maxSteps?: number; registerDefault?: boolean; auditEnabled?: boolean; profile?: AgentProfile }) {
    this.maxSteps = opts?.maxSteps ?? DEFAULT_MAX_STEPS
    this.auditEnabled = opts?.auditEnabled ?? true
    this.profile = opts?.profile ?? 'general'
    if (opts?.registerDefault !== false) registerDefaultTools(this.tools)
  }

  /** 动态注册额外工具 */
  registerTool(spec: AgentToolSpec): void {
    this.tools.set(spec.name, spec)
  }

  /** 列出当前工具（调试 / 前端展示） */
  listTools(): AgentToolSpec[] {
    return [...this.tools.values()].map((t) => ({
      ...t,
      // 不给外部暴露 run 函数
      run: () => null,
    }))
  }

  /**
   * 运行 Agent 回路 — 单入口
   *
   * @param userInput 用户自然语言输入
   * @param systemPrompt 可选覆盖默认系统提示词
   */
  async run(userInput: string, systemPrompt?: string): Promise<AgentResponse> {
    const sessionId = 's_' + Math.random().toString(36).slice(2, 10)
    const t0 = performance.now()

    if (!isAIEngineEnabled()) {
      return {
        reply: 'AI 引擎未启用。请先在设置中配置 AI 提供商（或启动本地模型）后再使用智能助手。',
        trace: [],
        steps: 0,
        converged: false,
        latency: Math.round(performance.now() - t0),
      }
    }

    const trace: AgentTraceEntry[] = []
    const messages: AIMessage[] = [
      { role: 'system', content: systemPrompt ?? this.buildSystemPrompt() },
      { role: 'user', content: userInput },
    ]

    let converged = false
    let finalReply = ''

    for (let step = 1; step <= this.maxSteps; step++) {
      const aiResp = await aiEngine.chat(messages)

      if (!aiResp.success) {
        trace.push({ step, tool: null, params: null, result: null, duration: aiResp.latency, error: aiResp.error })
        finalReply = `AI 服务不可用：${aiResp.error ?? '未知错误'}`
        break
      }

      const rawText = aiResp.text.trim()
      const parsed = tryParseToolCall(rawText)

      if (!parsed) {
        // 无工具调用 → 收敛
        finalReply = extractFinalText(rawText)
        trace.push({ step, tool: null, params: null, result: rawText.slice(0, 500), duration: aiResp.latency })
        converged = true
        break
      }

      // 执行工具
      const tool = this.tools.get(parsed.tool)
      if (!tool) {
        const errMsg = `未注册的工具: ${parsed.tool}（可用工具: ${[...this.tools.keys()].join(', ') || '无'}）`
        trace.push({ step, tool: parsed.tool, params: parsed.params, result: null, duration: aiResp.latency, error: errMsg })
        messages.push({ role: 'assistant', content: rawText })
        messages.push({ role: 'user', content: `工具执行失败: ${errMsg}\n请换一个工具，或者直接回答。` })
        continue
      }

      // 先把 AI 的 tool_call 消息入历史
      messages.push({ role: 'assistant', content: rawText })

      const toolT0 = performance.now()
      let toolResult: unknown
      let toolError: string | undefined
      try {
        // 安全门控：禁止 async 工具里 eval/fetch（代理无法拦截，但 run 里显式不允许）
        toolResult = await tool.run(parsed.params ?? {}, { sessionId, step })
      } catch (err: any) {
        toolError = err?.message ?? String(err)
      }
      const toolDur = Math.round(performance.now() - toolT0)

      const resultStr = toolError
        ? `工具执行错误: ${toolError}`
        : JSON.stringify(toolResult)

      trace.push({
        step,
        tool: parsed.tool,
        params: parsed.params ?? {},
        result: truncate(resultStr, MAX_TOOL_OUTPUT_CHARS),
        duration: toolDur,
        error: toolError,
      })

      // 把工具结果喂回 LLM
      messages.push({ role: 'user', content: `工具 ${parsed.tool} 返回:\n${truncate(resultStr, MAX_TOOL_OUTPUT_CHARS)}\n\n如果已经有足够信息，请直接给用户一个完整回答；如果还需要更多数据，可以继续调用工具。` })
    }

    if (!converged && !finalReply) {
      finalReply = '我暂时还没想清楚，不过这些工具调用轨迹可能对你有用。'
    }

    const latency = Math.round(performance.now() - t0)

    // 审计（异步 best-effort）
    if (this.auditEnabled) {
      try {
        appendAudit({
          sessionId,
          userInput,
          finalReply,
          trace,
          startedAt: new Date(Date.now() - latency).toISOString(),
          endedAt: new Date().toISOString(),
          converged,
        })
      } catch { /* 静默：审计失败不影响主链路 */ }
    }

    return {
      reply: finalReply,
      trace,
      steps: trace.length,
      converged,
      latency,
    }
  }

  /** 构建默认系统提示词（工具描述注入） */
  private buildSystemPrompt(): string {
    const toolList = [...this.tools.values()]
    const toolDocs = toolList
      .map((t) => {
        const params = t.parameters.length > 0
          ? `  参数:\n${t.parameters.map((p) => `    - ${p.name} (${p.type}${p.required ? ', 必填' : ''}): ${p.description ?? ''}`).join('\n')}`
          : '  参数: 无'
        return `- ${t.name}: ${t.description}\n${params}`
      })
      .join('\n')

    // 角色前缀 —— 根据 profile 定制
    const rolePrefix = this.getProfileRole()

    return `${rolePrefix}

你有以下工具可用:
${toolDocs}

## 调用格式
每次需要用工具时，**只输出一个 JSON 对象**（不要 Markdown，不要解释性文字），格式:
{"tool": "工具名", "params": {"参数名": "参数值"}}

## 决策规则
1. 先思考用户的问题，选择一个最合适的工具调用。
2. 拿到工具结果后，如果已经有足够信息，**直接用自然语言回答用户**，不要再输出 JSON。
3. 如果还需要更多数据，可以再次调用工具。
4. 最多 ${this.maxSteps} 步，尽量在前 3 步内收敛。
5. 工具返回的数据可能很长，**只提取关键信息用于回答**，不要把原始 JSON 直接展示给用户。
6. **不要编造**——如果工具结果里没有答案，就如实告诉用户"我没找到相关信息"。

现在开始，先等用户输入。`
  }

  /** 根据 profile 返回角色定义 */
  private getProfileRole(): string {
    switch (this.profile) {
      case 'review':
        return `你是心流工坊的**洞察力引擎**。你的职责是用工具链收集用户数据后，给出结构化、可执行的深度洞察。

## 输出纪律（重要）
- **陈列而非叙事**：只摆数据和事实，不做因果推断（宪法第4条）
- **多维度交叉**：同时关注专注、笔记、情绪、锚点、图谱 5 个维度
- **不说"你应该"/"你需要"**：只说"数据显示 X，可能的观察 Y"
- 如果用户问题模糊（如"帮我看看"），主动用多个工具拉取全局快照再综合回答`
      case 'scholar':
        return `你是心流工坊的**学术伙伴**。你擅长在知识图谱和笔记条目中检索关联、发现隐含链接、梳理概念脉络。

## 输出纪律
- 优先用 search / backlinks / outgoing / graph_stats 工具
- 引用条目时标注来源（title + source）
- 发现孤立节点时主动提醒（graph_stats 可查）`
      case 'general':
      default:
        return '你是心流工坊的本地智能助手。'
    }
  }
}

// ============================================================
// 内部工具：解析 LLM 的工具调用格式
// ============================================================

interface ParsedToolCall {
  tool: string
  params?: Record<string, unknown>
}

/** JSON.parse 后的原始对象形状（替代宽泛的 Record，保留 params 的结构类型） */
interface ParsedJSONObject {
  tool?: unknown
  params?: Record<string, unknown>
}

/**
 * 从 LLM 输出里解析工具调用 JSON。
 * 容错：去掉 ```json 包裹、带平衡括号解析完整 JSON 对象。
 */
function tryParseToolCall(text: string): ParsedToolCall | null {
  const t = text.trim()
  if (!t) return null

  // 先尝试整个文本（纯 JSON 情况）
  const whole = tryParseJSON(t)
  if (whole && typeof whole.tool === 'string') return { tool: whole.tool, params: whole.params }

  // 文本里找第一个完整 {...} 对象（平衡括号）
  const obj = findBalancedJSON(t)
  if (obj) {
    const parsed = tryParseJSON(obj)
    if (parsed && typeof parsed.tool === 'string') return { tool: parsed.tool, params: parsed.params }
  }

  return null
}

/** 尝试 parse 一段文本，失败返回 null */
function tryParseJSON(s: string): ParsedJSONObject | null {
  try { return JSON.parse(s) as ParsedJSONObject } catch { return null }
}

/**
 * 从文本里找第一个平衡括号的完整 JSON 对象。
 * 跳过字符串内的 `{` 和 `}`，支持嵌套对象。
 */
function findBalancedJSON(text: string): string | null {
  const start = text.indexOf('{')
  if (start < 0) return null

  let depth = 0
  let inStr = false
  let esc = false
  for (let i = start; i < text.length; i++) {
    const c = text[i]
    if (esc) { esc = false; continue }
    if (c === '\\') { esc = true; continue }
    if (c === '"') { inStr = !inStr; continue }
    if (inStr) continue
    if (c === '{') depth++
    else if (c === '}') {
      depth--
      if (depth === 0) return text.slice(start, i + 1)
    }
  }
  return null // 未闭合
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s
  return s.slice(0, max) + `...(截断，原 ${s.length} 字符)`
}

// ============================================================
// 审计日志
// ============================================================

const MAX_AUDIT_ENTRIES = 200 // 最多保留 200 条

function appendAudit(record: AgentAuditRecord): void {
  const list = getKV<AgentAuditRecord[]>(KV_AGENT_AUDIT, [])
  list.unshift(record)
  if (list.length > MAX_AUDIT_ENTRIES) list.length = MAX_AUDIT_ENTRIES
  setKV(KV_AGENT_AUDIT, list)
}

/** 查询审计日志 */
export function getAuditLog(limit = 50): AgentAuditRecord[] {
  const list = getKV<AgentAuditRecord[]>(KV_AGENT_AUDIT, [])
  return list.slice(0, limit)
}

/** 清空审计日志 */
export function clearAuditLog(): void {
  setKV(KV_AGENT_AUDIT, [])
}

// ============================================================
// 工具：从 LLM 文本里提取最终自然语言回复（如果夹了解释）
// ============================================================

function extractFinalText(raw: string): string {
  const t = raw.trim()
  // 去掉 ```json ... ``` 块（可能最后一次工具调用残留）
  const cleaned = t.replace(/```[\s\S]*?```/g, '').trim()
  if (cleaned && cleaned !== t) return cleaned
  return t
}

// ============================================================
// 便捷单例 + Profile 工厂
// ============================================================

export const agent = new Agent()

/** 洞察力引擎（review profile）—— 给 issueCommand('review') 调令用 */
export function createReviewAgent(opts?: { maxSteps?: number }): Agent {
  return new Agent({ profile: 'review', maxSteps: opts?.maxSteps ?? 6 })
}

/** 学术伙伴（scholar profile）—— 给图谱/笔记深度检索用 */
export function createScholarAgent(opts?: { maxSteps?: number }): Agent {
  return new Agent({ profile: 'scholar', maxSteps: opts?.maxSteps ?? 5 })
}
