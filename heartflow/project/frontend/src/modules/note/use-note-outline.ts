// 笔记编辑器 · G3 文档大纲导航（默认关，本地持久化 hf:note:outline）
// 从 NoteEditor.vue 抽出；正文/编辑态/contentRef/行高/打字机开关全部注入。
import { ref, computed, watch, nextTick, type Ref } from 'vue'
import { storage } from '../../engine/storage'

const OUTLINE_KEY = 'hf:note:outline'

/** 大纲节点（就地结构，不进入全局类型） */
export interface IOutlineNode {
  level: number
  text: string
  /** 0 起行号（用于跳锚） */
  line: number
  /** 该行在正文中的字符偏移（用于 setSelectionRange） */
  charStart: number
  children: IOutlineNode[]
}

/** 从 Markdown 正文提取标题层级树。忽略围栏代码块内的 #；支持 # ~ ######。 */
export function extractOutline(md: string): IOutlineNode[] {
  const lines = md.split('\n')
  const roots: IOutlineNode[] = []
  const stack: IOutlineNode[] = []
  let inFence = false
  lines.forEach((raw, idx) => {
    const trimmed = raw.trim()
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      inFence = !inFence
      return
    }
    if (inFence) return
    const m = raw.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/)
    if (!m) return
    const level = m[1].length
    const text = m[2].trim()
    const charStart = lines.slice(0, idx).reduce((acc, l) => acc + l.length + 1, 0)
    const node: IOutlineNode = { level, text, line: idx, charStart, children: [] }
    while (stack.length > 0 && stack[stack.length - 1].level >= level) stack.pop()
    if (stack.length === 0) roots.push(node)
    else stack[stack.length - 1].children.push(node)
    stack.push(node)
  })
  return roots
}

export interface INoteOutlineCtx {
  getContent: () => string
  editMode: Ref<'edit' | 'preview' | 'wysiwyg'>
  contentRef: Ref<HTMLTextAreaElement | null>
  getLineHeightPx: (el: HTMLTextAreaElement) => number
  typewriter: Ref<boolean>
}

export function useNoteOutline(ctx: INoteOutlineCtx) {
  const { getContent, editMode, contentRef, getLineHeightPx, typewriter } = ctx
  const outlineOn = ref<boolean>(storage.getKV(OUTLINE_KEY, false))
  watch(outlineOn, (v) => storage.setKV(OUTLINE_KEY, v))

  const outlineTree = computed<IOutlineNode[]>(() => extractOutline(getContent()))

  /** 折叠态仅会话内记忆（不持久化，避免与内容漂移） */
  const outlineCollapsed = ref<Record<string, boolean>>({})
  function outlineNodeKey(node: IOutlineNode): string {
    return `${node.level}:${node.text}:${node.line}`
  }
  function isOutlineCollapsed(node: IOutlineNode): boolean {
    return !!outlineCollapsed.value[outlineNodeKey(node)]
  }
  function toggleOutlineCollapse(node: IOutlineNode): void {
    const k = outlineNodeKey(node)
    outlineCollapsed.value = { ...outlineCollapsed.value, [k]: !outlineCollapsed.value[k] }
  }

  /** 扁平化可见大纲（遵循折叠态） */
  const visibleOutline = computed<Array<{ node: IOutlineNode; depth: number }>>(() => {
    const out: Array<{ node: IOutlineNode; depth: number }> = []
    const walk = (nodes: IOutlineNode[], depth: number) => {
      for (const n of nodes) {
        out.push({ node: n, depth })
        if (!isOutlineCollapsed(n) && n.children.length) walk(n.children, depth + 1)
      }
    }
    walk(outlineTree.value, 0)
    return out
  })

  /** 点击大纲节点：编辑态定位光标并滚动；预览态切回编辑后定位 */
  async function jumpToHeading(node: IOutlineNode): Promise<void> {
    if (editMode.value !== 'edit') {
      editMode.value = 'edit'
      await nextTick()
    }
    const ta = contentRef.value
    if (!ta) return
    ta.focus()
    ta.setSelectionRange(node.charStart, node.charStart)
    const lineHeight = getLineHeightPx(ta)
    const y = node.line * lineHeight - ta.clientHeight * (typewriter.value ? 1 / 3 : 0.12)
    ta.scrollTop = Math.max(0, y)
  }

  return {
    outlineOn, outlineTree, visibleOutline,
    outlineNodeKey, isOutlineCollapsed, toggleOutlineCollapse, jumpToHeading,
  }
}
