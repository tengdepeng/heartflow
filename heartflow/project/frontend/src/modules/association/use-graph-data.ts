import { computed, ref } from 'vue'
import { computeAssociationGraph, fetchRecord, type CrossDomainLink, type DomainKey } from './index'
import { computeLayout, type GraphLayout } from './layout'

export interface GraphNodeLite { domain: DomainKey; id: string; label: string; ts: number }
export interface VisibleEdge { id: string; source: string; target: string; linkType: string; strength: number }

export interface TGraphDataDeps {
  dragPos: Record<string, { x: number; y: number }>
}

/** 跨域关联图数据：布局 / 筛选 / 聚类 / 选中下钻（纯本地零外网） */
export function useGraphData(deps: TGraphDataDeps) {
  const { dragPos } = deps
  const rawGraph = ref(computeAssociationGraph())
  const graph = computed(() => rawGraph.value)
  const layout = computed<GraphLayout>(() => computeLayout(rawGraph.value, { width: 820, height: 600, iterations: 220 }))
  const BASE_W = 820
  const BASE_H = 600

  const timeWindowDays = ref(0)
  const strengthMin = ref(0)
  const timeBound = computed(() => timeWindowDays.value ? Date.now() - timeWindowDays.value * 24 * 3600 * 1000 : 0)
  const filteredNodes = computed<GraphNodeLite[]>(() =>
    timeBound.value ? graph.value.nodes.filter(n => n.ts >= timeBound.value) : graph.value.nodes,
  )
  const filteredNodeKeys = computed(() => new Set(filteredNodes.value.map(n => `${n.domain}:${n.id}`)))
  const filteredLinks = computed<CrossDomainLink[]>(() => graph.value.links.filter(l => l.strength >= strengthMin.value))
  const visibleEdges = computed<VisibleEdge[]>(() =>
    filteredLinks.value
      .filter(l =>
        filteredNodeKeys.value.has(`${l.sourceDomain}:${l.sourceId}`) &&
        filteredNodeKeys.value.has(`${l.targetDomain}:${l.targetId}`),
      )
      .map(l => ({
        id: l.id, source: `${l.sourceDomain}:${l.sourceId}`, target: `${l.targetDomain}:${l.targetId}`,
        linkType: l.linkType, strength: l.strength,
      })),
  )
  const visibleNodeKeys = computed(() => new Set(filteredNodes.value.map(n => `${n.domain}:${n.id}`)))
  const visibleNodes = computed(() => layout.value.nodes.filter(n => visibleNodeKeys.value.has(n.key)))
  const domainSet = computed(() => new Set(filteredNodes.value.map(n => n.domain)))
  const filteredDomainCount = computed(() => domainSet.value.size)

  const clusters = computed<Record<string, number>>(() => {
    const parent: Record<string, string> = {}
    const find = (x: string): string => {
      while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x] }
      return x
    }
    const union = (a: string, b: string) => { parent[find(a)] = find(b) }
    for (const n of graph.value.nodes) parent[`${n.domain}:${n.id}`] = `${n.domain}:${n.id}`
    for (const e of visibleEdges.value) union(e.source, e.target)
    const comp: Record<string, number> = {}
    let idx = 0
    const seen = new Map<string, number>()
    for (const n of graph.value.nodes) {
      const k = `${n.domain}:${n.id}`
      const root = find(k)
      if (!seen.has(root)) seen.set(root, idx++)
      comp[k] = seen.get(root)!
    }
    return comp
  })
  const clusterCount = computed(() => new Set(Object.values(clusters.value)).size)

  const selectedKey = ref('')
  const incidentLinks = computed<CrossDomainLink[]>(() =>
    graph.value.links.filter(l =>
      `${l.sourceDomain}:${l.sourceId}` === selectedKey.value ||
      `${l.targetDomain}:${l.targetId}` === selectedKey.value,
    ),
  )
  const nodeMap = computed(() => {
    const m = new Map<string, { x: number; y: number }>()
    for (const n of layout.value.nodes) m.set(n.key, { x: n.x, y: n.y })
    return m
  })
  const selected = computed(() => {
    if (!selectedKey.value) return null
    const n = layout.value.nodes.find(x => x.key === selectedKey.value)
    if (!n) return null
    const domain = n.domain as DomainKey
    const record = fetchRecord(domain, n.id)
    const fields = record ? extractFields(domain, record) : []
    return { label: n.label, domain, record, fields }
  })

  function extractFields(domain: DomainKey, r: any): { k: string; v: string }[] {
    const out: { k: string; v: string }[] = []
    const push = (k: string, v: unknown) => {
      if (v === undefined || v === null || v === '') return
      out.push({ k, v: String(v) })
    }
    switch (domain) {
      case 'note': push('标题', r.title); push('内容', r.content); push('标签', (r.tags || []).join('、')); break
      case 'emotion': push('类型', r.type); push('记录', r.note); break
      case 'crystal': push('洞见', r.insight); break
      case 'anchor': push('心锚', r.text); break
      case 'session': push('标题', r.title); push('时长(分)', r.duration); break
      case 'goal': push('目标', r.title); push('层级', r.tier); break
      case 'relation': push('关系', r.name); push('类型', r.relation); break
      case 'ledger': push('分类', r.category); push('备注', r.note); break
      case 'carrier': push('名称', r.name); push('类型', r.type); break
      case 'advisor': push('名称', r.name); push('性格', r.personality); break
    }
    if (r.createdAt) push('创建于', new Date(r.createdAt).toLocaleDateString())
    return out.slice(0, 6)
  }
  function isIncident(e: { source: string; target: string }): boolean {
    return e.source === selectedKey.value || e.target === selectedKey.value
  }
  function isNeighbor(key: string): boolean {
    if (key === selectedKey.value) return true
    return graph.value.links.some(l =>
      (l.sourceDomain + ':' + l.sourceId === selectedKey.value && l.targetDomain + ':' + l.targetId === key) ||
      (l.targetDomain + ':' + l.targetId === selectedKey.value && l.sourceDomain + ':' + l.sourceId === key),
    )
  }
  function nodePos(key: string): { x: number; y: number } {
    return dragPos[key] ?? nodeMap.value.get(key) ?? { x: 0, y: 0 }
  }
  function nodeRadius(n: { degree: number }): number { return 6 + Math.min(n.degree, 8) * 1.6 }
  function truncate(s: string): string { return s.length > 8 ? s.slice(0, 7) + '…' : s }

  return {
    rawGraph, graph, layout, BASE_W, BASE_H, timeWindowDays, strengthMin,
    filteredNodes, filteredNodeKeys, filteredLinks, visibleEdges, visibleNodeKeys,
    visibleNodes, domainSet, filteredDomainCount, clusters, clusterCount,
    selectedKey, incidentLinks, nodeMap, selected, extractFields,
    isIncident, isNeighbor, nodePos, nodeRadius, truncate,
  }
}
