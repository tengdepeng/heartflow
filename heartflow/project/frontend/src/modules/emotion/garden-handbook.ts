// ============================================================
// 情绪花房 · 手帐画布（本地）
// ------------------------------------------------------------
// 借鉴「爱鸭手帐」：画布式自由排版 + 本地素材（水墨/自然/手工意象）
// + 元素独立图层。全部本地存储，守宪法第1条本地私有，无云端依赖。
// 仅作花园叙事面板的「手帐」子模式，不新建房间/页面。
// ============================================================

import { ref } from 'vue'
import { storage } from '../../engine/storage'

/** 手帐画布元素：文字或贴纸，坐标用百分比(0-100)以适配自适应画布 */
export interface HandbookElement {
  id: string
  type: 'text' | 'sticker'
  /** 文字内容（仅 text 类型） */
  text?: string
  /** 贴纸字符（仅 sticker 类型，emoji 意象：水墨/自然/手工） */
  sticker?: string
  /** 左上角 X 百分比 */
  x: number
  /** 左上角 Y 百分比 */
  y: number
  /** 图层（越大越靠上） */
  z: number
  /** 文字颜色（仅 text 类型） */
  color?: string
  /** 文字大小 px（仅 text 类型） */
  fontSize?: number
}

/** 内置贴纸意象（本地，无外部素材依赖） */
export const HANDBOOK_STICKERS = [
  '🌸', '🍃', '🌿', '☁️', '🌙', '🪷', '🫧', '🍂', '🖌️', '📜',
]

const HANDBOOK_KEY = 'hf:garden_handbook'

function uid(): string {
  return `hb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
}

function nextZ(list: HandbookElement[]): number {
  return list.reduce((m, e) => Math.max(m, e.z), 0) + 1
}

export function useGardenHandbook() {
  const elements = ref<HandbookElement[]>([])

  function load(): void {
    try {
      const data = storage.getKV<unknown>(HANDBOOK_KEY, [])
      elements.value = Array.isArray(data) ? (data as HandbookElement[]) : []
    } catch {
      elements.value = []
    }
  }

  function save(): void {
    storage.setKV(HANDBOOK_KEY, elements.value)
  }

  /** 添加文字元素（默认落点居中偏上，等待用户编辑） */
  function addText(x = 50, y = 18): HandbookElement {
    const el: HandbookElement = {
      id: uid(),
      type: 'text',
      text: '轻触编辑…',
      x,
      y,
      z: nextZ(elements.value),
      color: '#e8e0d8',
      fontSize: 15,
    }
    elements.value.push(el)
    save()
    return el
  }

  /** 添加贴纸元素 */
  function addSticker(sticker: string, x = 50, y = 32): HandbookElement {
    const el: HandbookElement = {
      id: uid(),
      type: 'sticker',
      sticker,
      x,
      y,
      z: nextZ(elements.value),
    }
    elements.value.push(el)
    save()
    return el
  }

  /** 局部更新元素并持久化 */
  function update(id: string, patch: Partial<HandbookElement>): void {
    const el = elements.value.find(e => e.id === id)
    if (!el) return
    Object.assign(el, patch)
    save()
  }

  /** 删除元素 */
  function remove(id: string): void {
    elements.value = elements.value.filter(e => e.id !== id)
    save()
  }

  /** 清空画布 */
  function clearAll(): void {
    elements.value = []
    save()
  }

  return {
    elements,
    load,
    save,
    addText,
    addSticker,
    update,
    remove,
    clearAll,
    HANDBOOK_STICKERS,
  }
}
