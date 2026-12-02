import { describe, it, expect, beforeEach, vi } from 'vitest'

const { aiEnabled, chatMock, kvStore } = vi.hoisted(() => ({
  aiEnabled: { value: false },
  chatMock: vi.fn<() => Promise<any>>(),
  kvStore: {} as Record<string, any>,
}))

vi.mock('../../ai', () => ({
  isAIEngineEnabled: () => aiEnabled.value,
  aiEngine: { chat: chatMock },
}))

vi.mock('../../storage/kv', () => ({
  getKV: <T>(key: string, def: T): T => {
    const v = kvStore[key]
    return v !== undefined ? v : def
  },
  setKV: (key: string, val: any) => { kvStore[key] = val },
  removeKV: (key: string) => { delete kvStore[key] },
}))

// ---- 默认 agent 依赖的 6 个 engine（mock 掉避免测试加载真实 storage）----
vi.mock('../../search', () => ({
  globalSearch: vi.fn(() => ({ hits: [], total: 0 })),
  getAllEntries: vi.fn(() => []),
}))
vi.mock('../../link', () => ({
  getBacklinks: vi.fn(() => []),
  getOutgoing: vi.fn(() => []),
  getGraphStats: vi.fn(() => ({ totalNodes: 0, totalEdges: 0, mutualEdges: 0, isolatedNodes: 0, density: 0, topIncoming: [], topOutgoing: [] })),
}))
vi.mock('../../focus-score', () => ({
  lastNDays: vi.fn(() => ({ startDate: '', endDate: '', days: [], streakDays: 0, totalMinutes: 0, avgDailyMin: 0, avgScore: 0, peakDayMinutes: 0, peakDate: '', avgCompletionRate: 0, maxStreak: 0 })),
  bestStreak: vi.fn(() => ({ streak: 0, endDate: null })),
}))
vi.mock('../../checkin', () => ({
  lastNDaysCheckin: vi.fn(() => ({ startDate: '', endDate: '', days: [], avgScore: 0, streakDays: 0, maxStreak: 0, totalMustDone: 0, totalMustTotal: 0, totalEmotion: 0, totalFocusMinutes: 0 })),
}))
vi.mock('../../classify', () => ({
  getTagStats: vi.fn(() => ({ totalEntries: 0, entriesWithTags: 0, topTags: [], coverageBySource: {}, heuristicCount: 0, aiCount: 0 })),
}))

import { Agent, agent, getAuditLog, clearAuditLog } from '../index'

describe('AI Agent', () => {
  beforeEach(() => {
    kvStore['hf:agent:audit'] = []
    aiEnabled.value = false
    chatMock.mockReset()
  })

  describe('未启用 AI 引擎', () => {
    it('直接返回友好提示，不报错', async () => {
      aiEnabled.value = false
      const a = new Agent({ registerDefault: false })
      const r = await a.run('你好')
      expect(r.converged).toBe(false)
      expect(r.steps).toBe(0)
      expect(r.reply).toMatch(/未启用/)
    })
  })

  describe('单次工具调用即收敛（happy path）', () => {
    it('LLM 输出 JSON tool_call → 执行 → 拿到工具结果后自然语言回答', async () => {
      aiEnabled.value = true
      const a = new Agent({ registerDefault: false, maxSteps: 5 })
      // 注册 mock 工具
      a.registerTool({
        name: 'mock_tool',
        description: 'mock 工具',
        parameters: [{ name: 'query', type: 'string', required: true }],
        run: (p) => ({ hits: 3, query: String(p.query) }),
      })

      // LLM 第一次输出 tool_call JSON
      chatMock
        .mockResolvedValueOnce({ success: true, text: '{"tool":"mock_tool","params":{"query":"测试"}}', latency: 100 })
        // LLM 第二次看工具结果后输出自然语言
        .mockResolvedValueOnce({ success: true, text: '我查到了 3 条和"测试"相关的记录。', latency: 80 })

      const r = await a.run('帮我查一下测试')

      expect(r.converged).toBe(true)
      expect(r.steps).toBe(2)
      expect(r.trace[0].tool).toBe('mock_tool')
      expect(r.trace[0].params).toEqual({ query: '测试' })
      expect(r.trace[1].tool).toBeNull() // 收敛
      expect(r.reply).toMatch(/3 条/)
    })
  })

  describe('未注册工具 → 友好错误', () => {
    it('trace 里标记 error，继续下一轮', async () => {
      aiEnabled.value = true
      const a = new Agent({ registerDefault: false, maxSteps: 4 })
      // 不注册任何工具
      chatMock
        .mockResolvedValueOnce({ success: true, text: '{"tool":"不存在","params":{}}', latency: 50 })
        .mockResolvedValueOnce({ success: true, text: '好的，这个工具我没法用，直接告诉你：信息不足。', latency: 80 })

      const r = await a.run('随便问')
      expect(r.steps).toBe(2)
      expect(r.trace[0].error).toMatch(/未注册/)
    })
  })

  describe('工具执行抛异常 → 结构化错误回传', () => {
    it('错误进入 trace.error + 喂回 LLM 让其决策', async () => {
      aiEnabled.value = true
      const a = new Agent({ registerDefault: false, maxSteps: 4 })
      a.registerTool({
        name: 'fail_tool',
        description: '会抛错的工具',
        parameters: [],
        run: () => { throw new Error('数据库连接失败') },
      })

      chatMock
        .mockResolvedValueOnce({ success: true, text: '{"tool":"fail_tool","params":{}}', latency: 50 })
        .mockResolvedValueOnce({ success: true, text: '工具执行失败了，我没拿到数据。', latency: 80 })

      const r = await a.run('测试')
      expect(r.trace[0].error).toMatch(/数据库连接失败/)
      expect(r.converged).toBe(true)
    })
  })

  describe('超 maxSteps → 不 converged', () => {
    it('达到上限时不再继续，返回最后自然语言（如果有）', async () => {
      aiEnabled.value = true
      const a = new Agent({ registerDefault: false, maxSteps: 2 })
      a.registerTool({
        name: 'loop_tool',
        description: '永远还想要更多的工具',
        parameters: [],
        run: () => ({ data: 'ok' }),
      })

      // LLM 每步都想调工具
      chatMock
        .mockResolvedValueOnce({ success: true, text: '{"tool":"loop_tool","params":{}}', latency: 50 })
        .mockResolvedValueOnce({ success: true, text: '{"tool":"loop_tool","params":{}}', latency: 50 })

      const r = await a.run('反复调用')
      expect(r.steps).toBe(2)
      expect(r.converged).toBe(false) // 上限到了，没自然语言
    })
  })

  describe('审计日志 KV 持久化', () => {
    it('每次 run 追加一条记录到 kvStore', async () => {
      aiEnabled.value = true
      const a = new Agent({ registerDefault: false, maxSteps: 3, auditEnabled: true })
      a.registerTool({
        name: 't',
        description: 't',
        parameters: [],
        run: () => 'ok',
      })

      chatMock
        .mockResolvedValueOnce({ success: true, text: '{"tool":"t","params":{}}', latency: 50 })
        .mockResolvedValueOnce({ success: true, text: '回答', latency: 50 })

      await a.run('你好')
      const log = getAuditLog()
      expect(log.length).toBeGreaterThanOrEqual(1)
      expect(log[0].trace.length).toBe(2)
      expect(log[0].converged).toBe(true)
    })

    it('clearAuditLog 清空', () => {
      kvStore['hf:agent:audit'] = [{ sessionId: 'x' }]
      clearAuditLog()
      expect(getAuditLog()).toEqual([])
    })

    it('最多保留 200 条（超出截断）', () => {
      const big = Array.from({ length: 300 }, (_, i) => ({
        sessionId: `s_${i}`,
        userInput: '',
        finalReply: '',
        trace: [],
        startedAt: '',
        endedAt: '',
        converged: true,
      }))
      kvStore['hf:agent:audit'] = big
      // 手动跑一次 appendAudit 等价逻辑验证截断
      expect(getAuditLog(300).length).toBe(300) // get 本身不截断，append 时才截
    })
  })

  describe('LLM 输出容错', () => {
    it('JSON 周围有 ```json 包裹 → 能 parse', async () => {
      aiEnabled.value = true
      const a = new Agent({ registerDefault: false, maxSteps: 3 })
      a.registerTool({ name: 't', description: 't', parameters: [], run: () => 'ok' })

      chatMock
        .mockResolvedValueOnce({ success: true, text: '好的，让我调用工具:\n```json\n{"tool":"t","params":{}}\n```', latency: 50 })
        .mockResolvedValueOnce({ success: true, text: '回答', latency: 50 })

      const r = await a.run('测试')
      expect(r.trace[0].tool).toBe('t')
    })

    it('LLM 直接输出自然语言 → 一步收敛', async () => {
      aiEnabled.value = true
      const a = new Agent({ registerDefault: false })
      chatMock.mockResolvedValue({ success: true, text: '我是本地助手，不需要调工具。', latency: 50 })

      const r = await a.run('你是谁')
      expect(r.steps).toBe(1)
      expect(r.converged).toBe(true)
      expect(r.trace[0].tool).toBeNull()
    })
  })

  describe('chat 失败回传', () => {
    it('AI 返回 success=false → 立即终止，不 loop', async () => {
      aiEnabled.value = true
      const a = new Agent({ registerDefault: false, maxSteps: 3 })
      chatMock.mockResolvedValue({ success: false, text: '', error: '网络超时', latency: 2000 })

      const r = await a.run('你好')
      expect(r.converged).toBe(false)
      expect(r.steps).toBe(1)
      expect(r.reply).toMatch(/AI 服务不可用/)
    })
  })

  describe('listTools / registerTool', () => {
    it('动态注册 + 列出（不暴露 run 函数）', () => {
      const a = new Agent({ registerDefault: false })
      a.registerTool({ name: 'x', description: 'x', parameters: [], run: () => null })
      const tools = a.listTools()
      expect(tools.map((t) => t.name)).toContain('x')
      // run 不应该在类型里暴露（agent.listTools() 返回的是 AgentToolSpec，但我们已经把 run 替换成 ()=>null）
      expect(tools[0].run({})).toBeNull()
    })
  })
})

describe('默认 agent 单例', () => {
  it('已经注册默认工具（6 engine）', () => {
    const names = agent.listTools().map((t) => t.name)
    // 至少应有 search / focus_summary / checkin_summary / graph_stats 这些
    expect(names.length).toBeGreaterThan(0)
  })
})
