// ============================================================
// 侧栏导航树 · 真实 4 层嵌套回归（navTree 重构）
// ----------------------------------------------------------
// 背景（架构分析报告项）：房间图谱分支链最深 4 层，但侧栏 navTree 只画 3 层——
//   ① 家子树恒空：homeKids 过滤器 effSlot==='screen' 恒假（全站仅 7 房有显式
//      slot：前院3/正堂3/后院1，零个 'screen'）⇒ 29 个家延伸全被压平进 domain 桶；
//   ② worklog 七子双重显示：挂父下一份 + 桶里 flat 一份；
//   ③ 收编契约违约：DEDUPED_ROOM_IDS（20 间）标记 defaultNavVisible:false，
//      但 room-manager defaultConfig 恒写 visible:true ⇒ App.vue isNavVisible
//      形同虚设，20 间全部泄漏进侧栏。
// 本文件复刻 App.vue navTree 新管线（递归家子树 + 桶内分支通用挂载 + 收编接线），
// 用真实 room-graph / room-manager / room-taxonomy 断言上述三项修复。
// ============================================================
import { beforeEach, describe, expect, it } from 'vitest'
import { getAllRooms, registerRoom, unregisterRoom, type RoomNode, type RoomSlot, type RoomDomain } from '../engine/room-graph'
import { resetRoomManager, useRoomManager } from '../modules/room-manager'
import { useRoomTaxonomy, collectTaxonomyKeys, type NavTaxonomy } from '../modules/room-taxonomy'

interface NavNode {
  id: string; name: string; path: string; slot?: string; domain?: string; children: NavNode[]
}

// ---- 以下与 App.vue navTree 新实现一一对应（改 App.vue 须同步此处）----
function childRoomsOf(parentId: string): RoomNode[] {
  return getAllRooms().filter((r) => r.branchFrom === parentId)
}
function effSlot(rm: ReturnType<typeof useRoomManager>, r: RoomNode): RoomSlot {
  return (rm.getRoomConfig(r.id)?.pinnedSlot as RoomSlot) ?? r.slot
}
function effDomain(rm: ReturnType<typeof useRoomManager>, r: RoomNode): RoomDomain {
  return (rm.getRoomConfig(r.id)?.pinnedDomain as RoomDomain) ?? r.domain
}
function isNavVisible(rm: ReturnType<typeof useRoomManager>, r: RoomNode): boolean {
  if (r.id === 'home' || r.id === 'home-space') return true
  return rm.getRoomConfig(r.id)?.visible !== false
}
function roomToNode(rm: ReturnType<typeof useRoomManager>, r: RoomNode): NavNode {
  return { id: r.id, name: r.name, path: r.path, slot: effSlot(rm, r), domain: effDomain(rm, r), children: [] }
}
function roomOrder(rm: ReturnType<typeof useRoomManager>, id: string): number {
  return rm.getRoomConfig(id)?.order ?? 0
}

function buildNavTree(t: NavTaxonomy = 'domain'): NavNode[] {
  const rm = useRoomManager()
  const tax = useRoomTaxonomy()
  tax.selectedTaxonomy.value = t
  const all = getAllRooms()
  const tree: NavNode[] = []
  const displayed = new Set<string>()

  const home = all.find((r) => r.id === 'home-space')!
  const buildHomeKids = (parentId: string, seen: Set<string>): NavNode[] =>
    childRoomsOf(parentId)
      .filter((r) => effSlot(rm, r) === undefined && isNavVisible(rm, r) && !seen.has(r.id))
      .sort((a, b) => roomOrder(rm, a.id) - roomOrder(rm, b.id))
      .map((r) => {
        seen.add(r.id); displayed.add(r.id)
        return { ...roomToNode(rm, r), children: buildHomeKids(r.id, seen) }
      })
  tree.push({ ...roomToNode(rm, home), children: buildHomeKids('home-space', new Set()) })
  const heart = all.find((r) => r.id === 'home')!
  tree.push(roomToNode(rm, heart))

  const rest = all.filter((r) => r.id !== 'home-space' && r.id !== 'home' && isNavVisible(rm, r) && !displayed.has(r.id))
  const restSet = new Set(rest.map((r) => r.id))
  const kidsOf = new Map<string, RoomNode[]>()
  const roots: RoomNode[] = []
  for (const r of rest) {
    const p = r.branchFrom
    if (p && restSet.has(p)) kidsOf.set(p, [...(kidsOf.get(p) ?? []), r])
    else roots.push(r)
  }
  const buildNode = (r: RoomNode): NavNode => {
    displayed.add(r.id)
    const kids = (kidsOf.get(r.id) ?? [])
      .sort((a, b) => roomOrder(rm, a.id) - roomOrder(rm, b.id))
      .map(buildNode)
    return { ...roomToNode(rm, r), children: kids }
  }
  const buckets = new Map<string, RoomNode[]>()
  for (const r of roots) {
    const key = t === 'domain' ? (effDomain(rm, r) ?? (r.isMainPath ? 'time' : 'system'))
      : t === 'group' ? r.group
        : t === 'slot' ? (effSlot(rm, r) ?? 'screen')
          : (tax.groupIdOf(r.id) ?? 'ungrouped')
    buckets.set(key, [...(buckets.get(key) ?? []), r])
  }
  const keys = collectTaxonomyKeys(t, buckets.keys(), [])
  for (const key of keys) {
    const rooms = (buckets.get(key) ?? []).sort((a, b) => roomOrder(rm, a.id) - roomOrder(rm, b.id))
    tree.push({ id: `tax-${t}-${key}`, name: key, path: '', children: rooms.map(buildNode) })
  }
  return tree
}

function findNode(nodes: NavNode[], id: string): NavNode | undefined {
  for (const n of nodes) {
    if (n.id === id) return n
    const hit = findNode(n.children, id)
    if (hit) return hit
  }
  return undefined
}
function flatten(nodes: NavNode[]): NavNode[] {
  return nodes.flatMap((n) => [n, ...flatten(n.children)])
}
function depthOf(nodes: NavNode[], id: string, d = 1): number {
  for (const n of nodes) {
    if (n.id === id) return d
    const sub = depthOf(n.children, id, d + 1)
    if (sub > 0) return sub
  }
  return 0
}

describe('侧栏导航树 · 4 层嵌套还原', () => {
  beforeEach(() => {
    localStorage.clear()
    resetRoomManager()
    useRoomTaxonomy().customGroups.value = []
  })

  it('① 家子树非空且递归挂载（家延伸压平修复）', () => {
    const tree = buildNavTree('domain')
    const home = findNode(tree, 'home-space')!
    expect(home.children.length).toBeGreaterThan(10) // 29 家延伸去收编后约 18
    // 家延伸从 domain 桶消失，只出现在家子树（不再双重显示）
    expect(findNode(tree, 'tax-domain-knowledge')!.children.map((c) => c.id)).not.toContain('reading')
    // 子树递归：阅览殿 → 殿堂辞典/思绪书房
    const reading = findNode(home.children, 'reading')!
    expect(reading.children.map((c) => c.id).sort()).toEqual(['dictionary', 'study'])
  })

  it('② 还原图谱真实 4 层深度', () => {
    const tree = buildNavTree('domain')
    // F 批合并后荣休录节点已删；幕僚大厅仍在羁绊之厅下（家子树 3 层）
    expect(depthOf(tree, 'advisors')).toBe(3)
    // I 批整合：自奖已并入劳酬，独立节点从导航树消失
    expect(depthOf(tree, 'self-reward')).toBe(0)
    expect(findNode(tree, 'reward')).toBeDefined()
    expect(depthOf(tree, 'craft')).toBe(4) // H 批材质工坊并入匠庐后少一层
    // 经略阁被用户钉到正堂（hall）⇒ 离开家子树归 knowledge 桶，其子仍挂父下
    const knowledge = findNode(tree, 'knowledge')!
    // D 批 knowledge-graph 已并入经略阁（仅保留迁移与内嵌视图），只剩数学殿堂子节点
    expect(knowledge.children.map((c) => c.id).sort()).toEqual(['math-hall'])
    expect(depthOf(tree, 'math-hall')).toBe(3) // knowledge 桶头 → 经略阁 → 数学殿堂
  })

  it('③ 全树无重复显示（worklog 七子双重显示修复）', () => {
    for (const t of ['domain', 'group', 'slot'] as NavTaxonomy[]) {
      const ids = flatten(buildNavTree(t)).map((n) => n.id)
      expect(new Set(ids).size, `${t} 体系存在重复节点`).toBe(ids.length)
    }
    // worklog 七子只出现在更漏下，不在任何桶 flat 出现
    const tree = buildNavTree('domain')
    const worklog = findNode(tree, 'worklog')!
    expect(worklog.children.length).toBe(7)
    for (const head of tree.filter((n) => n.id.startsWith('tax-'))) {
      expect(head.children.map((c) => c.id)).not.toContain('scar')
      expect(head.children.map((c) => c.id)).not.toContain('craft')
    }
  })

  it('④ 收编契约接线：收编房默认不进侧栏', () => {
    const tree = buildNavTree('domain')
    const ids = new Set(flatten(tree).map((n) => n.id))
    // 2026-12-02 曝光治理（870c0470，滕拍板）：mirror-self / home-replica /
    // visualization-studio / plugins 四房有独立产品价值，已从 DEDUPED_ROOM_IDS
    // 移出、默认进侧栏；以下仍收编的房间继续断言隐藏。
    for (const deduped of ['style-market', 'component-market', 'transform-gallery', 'body-wisdom', 'star-map']) {
      expect(ids.has(deduped), `${deduped} 应被收编隐藏`).toBe(false)
    }
    // 四房默认不再收编（曝光治理决策，防未来回归）：真源 defaultNavVisible 不为 false。
    // 与 nav-dedupe.test.ts 同一口径（不依赖某一 taxonomy 树是否恰好渲染该房）。
    for (const exposed of ['mirror-self', 'home-replica', 'visualization-studio', 'settings']) {
      expect(getAllRooms().find(r => r.id === exposed)?.defaultNavVisible,
        `${exposed} 应默认进侧栏（曝光治理）`).not.toBe(false)
    }
    // 用户显式开回 ⇒ 重现（超级自定义优先）
    const rm = useRoomManager()
    // star-map 已在 D 批并入 knowledge，改验仍存在的收编房 creation（唯一保留 DEDUPED 节点）
    rm.updateRoomConfig('creation', { visible: true })
    expect(new Set(flatten(buildNavTree('domain')).map((n) => n.id)).has('creation')).toBe(true)
  })

  it('⑤ 父被隐藏时子级回落桶内 flat（不丢入口）', () => {
    const rm = useRoomManager()
    rm.updateRoomConfig('relations', { visible: false }) // 父房隐藏
    const tree = buildNavTree('domain')
    // I 批后遗志堂已并入根脉之庭；改验幕僚大厅（branchFrom=relations）父不可见 ⇒ 回落 outward 桶 flat
    const outward = findNode(tree, 'tax-domain-outward')!
    expect(outward.children.map((c) => c.id)).toContain('advisors')
  })

  it('⑥ 分支环防御（插件房理论可能）：不无限递归', () => {
    registerRoom({ id: 'ring-a', path: '/ring-a', name: '环A', icon: '○', color: '#fff', group: 'world', description: '', adjacentTo: [], isMainPath: false, mainPathOrder: -1, branchFrom: 'ring-b' })
    registerRoom({ id: 'ring-b', path: '/ring-b', name: '环B', icon: '○', color: '#fff', group: 'world', description: '', adjacentTo: [], isMainPath: false, mainPathOrder: -1, branchFrom: 'ring-a' })
    const tree = buildNavTree('domain') // 不抛栈溢出即通过
    unregisterRoom('ring-a'); unregisterRoom('ring-b')
    expect(flatten(tree).length).toBeGreaterThan(0)
  })

  it('⑦ slot 体系：钉到其他 zone 的房间离家子树归其桶', () => {
    const tree = buildNavTree('slot')
    const home = findNode(tree, 'home-space')!
    const homeIds = new Set(flatten([home]).map((n) => n.id))
    expect(homeIds.has('knowledge')).toBe(false) // knowledge 钉在正堂
    const hall = tree.find((n) => n.id === 'tax-slot-hall')!
    expect(flatten([hall]).map((n) => n.id)).toContain('knowledge')
  })
})
