// 大纲 ⇄ 思维导图互转 · 第02类反哺要点3（幕布/XMind「一键互转」）
// 判别力锚点：往返一致 + 层级正确 + 缩进解析 + 边界（空行/越级/空文本）
import { describe, it, expect, vi } from 'vitest'
import {
  parseOutline,
  mapToOutline,
  outlineToNodes,
  outlineTextToNodes,
  type MindNode,
} from '../mind-map'

/** 造一棵树：root(0) → A(1) → A1(2)，root → B(1) */
function tree(): MindNode {
  return {
    id: 'r', label: '根', color: '#000', children: [
      {
        id: 'a', label: 'A', color: '#000', expanded: true, level: 1, tags: [], isRoot: false, weight: 1,
        createdAt: '', updatedAt: '',
        children: [
          { id: 'a1', label: 'A1', color: '#000', children: [], expanded: true, level: 2, tags: [], isRoot: false, weight: 1, createdAt: '', updatedAt: '' },
        ],
      },
      { id: 'b', label: 'B', color: '#000', children: [], expanded: true, level: 1, tags: [], isRoot: false, weight: 1, createdAt: '', updatedAt: '' },
    ],
    expanded: true, level: 0, tags: [], isRoot: true, weight: 1, createdAt: '', updatedAt: '',
  } as MindNode
}

describe('parseOutline（大纲文本 → 条目）', () => {
  it('2 空格 = 1 级', () => {
    expect(parseOutline('根\n  A\n    A1')).toEqual([
      { level: 0, text: '根' },
      { level: 1, text: 'A' },
      { level: 2, text: 'A1' },
    ])
  })

  it('Tab 记 1 级', () => {
    expect(parseOutline('根\n\tA')).toEqual([
      { level: 0, text: '根' },
      { level: 1, text: 'A' },
    ])
  })

  it('忽略空行', () => {
    expect(parseOutline('根\n\n  A\n\n')).toHaveLength(2)
  })

  it('空文本返回空数组', () => {
    expect(parseOutline('')).toEqual([])
    expect(parseOutline('   \n\n  ')).toEqual([])
  })
})

describe('mapToOutline（导图 → 大纲文本）', () => {
  it('按 level 缩进 2 空格，深度优先', () => {
    expect(mapToOutline(tree())).toBe('根\n  A\n    A1\n  B')
  })

  it('判别力：若漏掉缩进（level 未用），结果会是「根/A/A1/B」无缩进', () => {
    const out = mapToOutline(tree())
    expect(out.split('\n')[1].startsWith('  ')).toBe(true) // A 有缩进
    expect(out.split('\n')[2].startsWith('    ')).toBe(true) // A1 缩进更深
  })
})

describe('outlineToNodes（条目 → MindNode 树）', () => {
  it('栈式建树：层级归位到父', () => {
    const roots = outlineToNodes(parseOutline('根\n  A\n    A1\n  B'))
    expect(roots).toHaveLength(1)
    expect(roots[0].children.map((c) => c.label)).toEqual(['A', 'B'])
    expect(roots[0].children[0].children.map((c) => c.label)).toEqual(['A1'])
  })

  it('isRoot 与 level 正确（level 0 为根）', () => {
    const roots = outlineToNodes(parseOutline('根\n  A'))
    expect(roots[0].isRoot).toBe(true)
    expect(roots[0].level).toBe(0)
    expect(roots[0].children[0].isRoot).toBe(false)
    expect(roots[0].children[0].level).toBe(1)
  })

  it('越级缩进（0 → 2）按字面层级挂载，不崩溃', () => {
    const roots = outlineToNodes(parseOutline('根\n    A1'))
    expect(roots).toHaveLength(1)
    expect(roots[0].children).toHaveLength(1)
    expect(roots[0].children[0].label).toBe('A1')
  })

  it('自定义 genId 注入（可测）', () => {
    let i = 0
    const roots = outlineToNodes(parseOutline('根\n  A'), () => `id${i++}`)
    expect(roots[0].id).toBe('id0')
    expect(roots[0].children[0].id).toBe('id1')
  })
})

describe('outlineTextToNodes（一步：文本 → 树）', () => {
  it('与 parseOutline + outlineToNodes 等价', () => {
    const text = '根\n  A\n    A1\n  B'
    const a = outlineTextToNodes(text)
    const b = outlineToNodes(parseOutline(text))
    expect(a.map((r) => r.label)).toEqual(b.map((r) => r.label))
    expect(a[0].children.map((c) => c.label)).toEqual(['A', 'B'])
  })
})

describe('往返一致性（互转的判别力核心）', () => {
  it('导图 → 大纲 → 导图：结构与标签不变', () => {
    const t = tree()
    const text = mapToOutline(t)
    const back = outlineTextToNodes(text)
    // 结构一致
    expect(mapToOutline(back[0])).toBe(text)
    // 标签集合一致
    const labels = (n: MindNode): string[] => [n.label, ...n.children.flatMap(labels)]
    expect(labels(back[0]).sort()).toEqual(labels(t).sort())
  })

  it('大纲 → 导图 → 大纲：文本不变（含缩进）', () => {
    const text = '根\n  A\n    A1\n  B'
    const roots = outlineTextToNodes(text)
    expect(mapToOutline(roots[0])).toBe(text)
  })
})

describe('updateMapRoot（大纲回写入口 · UI 依赖）', () => {
  async function mount() {
    const { createMockStorage } = await import('../../../engine/storage/__tests__/test-utils')
    const { invalidateCache } = await import('../../../engine/storage/core')
    ;(globalThis as any).localStorage = createMockStorage()
    invalidateCache()
    vi.resetModules()
    const mod = await import('../mind-map')
    const m = mod.useMindMap()
    m.loadMaps(); m.loadConnections()
    return { mod, m }
  }

  it('替换根后整棵树换为新结构（判别力：旧树不残留）', async () => {
    const { mod, m } = await mount()
    const map = m.createMap('测试', '旧根')
    m.addChildNode(map.id, map.rootNode.id, '旧子')
    // 纯函数无需同实例，但统一从 mod 取便于阅读
    const newRoot = mod.outlineTextToNodes('新根\n  新A\n    新A1')[0]
    expect(m.updateMapRoot(map.id, newRoot)).toBe(true)
    const after = m.maps.value.find((x) => x.id === map.id)!
    expect(mod.mapToOutline(after.rootNode)).toBe('新根\n  新A\n    新A1')
    expect(m.flattenNodes(map.id).some((n) => n.label === '旧根')).toBe(false)
  })

  it('判别力：旧节点连接被清掉（addChildNode 自动建 1 条 parent 连接）', async () => {
    const { mod, m } = await mount()
    const map = m.createMap('测试', '根')
    m.addChildNode(map.id, map.rootNode.id, '子') // 自动建 1 条 parent→child 连接
    expect(m.connections.value.length).toBe(1)
    m.updateMapRoot(map.id, mod.outlineTextToNodes('新根\n  新子')[0])
    expect(m.connections.value.length).toBe(0) // 旧 id 全部失效 → 连接归零
  })

  it('不存在的 mapId 返回 false', async () => {
    const { mod, m } = await mount()
    expect(m.updateMapRoot('nope', mod.outlineTextToNodes('x')[0])).toBe(false)
  })
})
