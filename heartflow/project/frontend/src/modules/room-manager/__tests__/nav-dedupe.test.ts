// ============================================================
// 侧边栏去重 · defaultNavVisible 标记测试
// 功能已被其他房间收编的房间默认不进侧边栏（路由保留、父房间内链可达）
// ============================================================

import { describe, expect, it } from 'vitest'
import { getRoom, getAllRooms } from '../../../engine/room-graph'

/** 被收编、默认不进侧边栏的房间及收编它的父房间 */
const DEDUPED: Record<string, string> = {
  // B~F 批合并后仅存三个真实的收编房间；已合并节点不再登记（否则测试断言不存在房间）
  'creation': '造物工坊',
  'automation': '自律工坊 · 自动化入口',
  'data-outflow': '守护室',
}

describe('侧边栏去重 · defaultNavVisible', () => {
  it('被收编房间标记 defaultNavVisible: false', () => {
    for (const id of Object.keys(DEDUPED)) {
      const room = getRoom(id)
      expect(room, `${id} 应存在于房间图`).toBeTruthy()
      expect(room!.defaultNavVisible, `${id} 应默认不进侧边栏（收编于${DEDUPED[id]}）`).toBe(false)
    }
  })

  it('被收编房间路由保留（path 不变，父房间内链可达）', () => {
    for (const id of Object.keys(DEDUPED)) {
      expect(getRoom(id)!.path).toMatch(/^\//)
    }
  })

  it('其余房间默认仍进侧边栏（缺省 true）', () => {
    const others = getAllRooms().filter(r => !(r.id in DEDUPED))
    expect(others.length).toBeGreaterThan(0)
    for (const r of others) {
      expect(r.defaultNavVisible ?? true, `${r.id} 不应被误伤`).toBe(true)
    }
  })
})
