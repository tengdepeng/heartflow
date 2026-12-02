import type { Note } from '../../types'

/** 标签树节点（就地结构） */
export interface ITagNode {
  /** 完整路径，如 'a/b/c' */
  path: string
  /** 末级名，如 'c' */
  name: string
  /** 子树覆盖的去重笔记数 */
  count: number
  children: ITagNode[]
}

/** 由一组笔记构建标签层级树（/ 分隔层级）。
 *  每个前缀路径都成为节点；count = 子树下覆盖的去重笔记数。 */
export function buildTagTree(notes: Note[]): ITagNode[] {
  const idSets = new Map<string, Set<string>>()
  for (const n of notes) {
    for (const tag of n.tags) {
      if (!tag) continue
      const parts = tag.split('/')
      let acc = ''
      for (let i = 0; i < parts.length; i++) {
        acc = i === 0 ? parts[0] : acc + '/' + parts[i]
        if (!idSets.has(acc)) idSets.set(acc, new Set())
        idSets.get(acc)!.add(n.id)
      }
    }
  }
  const nodes = new Map<string, ITagNode>()
  const get = (path: string): ITagNode => {
    let node = nodes.get(path)
    if (!node) {
      const idx = path.lastIndexOf('/')
      node = {
        path,
        name: idx === -1 ? path : path.slice(idx + 1),
        count: idSets.get(path)?.size ?? 0,
        children: [],
      }
      nodes.set(path, node)
    }
    return node
  }
  const roots: ITagNode[] = []
  for (const path of idSets.keys()) {
    const node = get(path)
    const idx = path.lastIndexOf('/')
    if (idx === -1) roots.push(node)
    else get(path.slice(0, idx)).children.push(node)
  }
  const sortRec = (arr: ITagNode[]) => {
    arr.sort((a, b) => (b.count - a.count) || a.path.localeCompare(b.path))
    arr.forEach(c => sortRec(c.children))
  }
  sortRec(roots)
  return roots
}

/** 扁平化标签树 */
export function flattenTagTree(nodes: ITagNode[]): ITagNode[] {
  return nodes.flatMap(n => [n, ...flattenTagTree(n.children)])
}

/** 判断某路径是否存在子级（用于展开指示） */
export function tagHasChildren(roots: ITagNode[], path: string): boolean {
  return flattenTagTree(roots).some(n => n.path.startsWith(path + '/'))
}

/** 笔记是否命中某标签子树（点 a 聚合命中 a、a/b、a/c） */
export function tagInSubtree(note: Note, path: string): boolean {
  return note.tags.some(t => t === path || t.startsWith(path + '/'))
}

export interface IVisibleTagNode {
  node: ITagNode
  depth: number
  hasChildren: boolean
}

/** 扁平化可见标签节点（遵循折叠态） */
export function visibleTagNodesOf(
  roots: ITagNode[],
  isExpanded: (path: string) => boolean,
): IVisibleTagNode[] {
  const out: IVisibleTagNode[] = []
  const walk = (nodes: ITagNode[], depth: number) => {
    for (const n of nodes) {
      const hasChildren = n.children.length > 0
      out.push({ node: n, depth, hasChildren })
      if (isExpanded(n.path) && hasChildren) walk(n.children, depth + 1)
    }
  }
  walk(roots, 0)
  return out
}
