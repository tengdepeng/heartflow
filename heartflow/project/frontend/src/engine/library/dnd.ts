// ============================================================
// 书架拖拽纯逻辑（与 UI 解耦、可单测）
// 对应架构文档 C-2：dnd.ts
// ============================================================

/**
 * 把元素从 from 移动到 to（返回新数组，不修改入参）。
 * 越界（from/to 超出范围或相等）返回原数组的拷贝。
 */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from < 0 || from >= list.length || to < 0 || to >= list.length || from === to) {
    return list.slice()
  }
  const next = list.slice()
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

/** 从带 id 的对象数组抽取有序 id 列表 */
export function toOrderedIds(items: Array<{ id: string }>): string[] {
  return items.map((it) => it.id)
}

/** 是否还能上移（首元素不可上移） */
export function canMoveUp(index: number): boolean {
  return index > 0
}

/** 是否还能下移（末元素不可下移） */
export function canMoveDown(index: number, length: number): boolean {
  return index >= 0 && index < length - 1
}
