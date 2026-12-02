// ============================================================
// room-template 引擎 · 基础测试
// ============================================================
import { describe, expect, it } from 'vitest'
import {
  getRoomTemplate,
  getAllRoomTemplates,
  getTemplatesByFlavor,
  getTemplatesByDomain,
  getTemplateSource,
  getHandwrittenRoomIds,
  getTemplateStats,
} from '../index'

describe('room-template 房间模板市场引擎', () => {
  it('getRoomTemplate 对手写房间返回完整模板', () => {
    const t = getRoomTemplate('home')
    expect(t).not.toBeNull()
    expect(t!.roomId).toBe('home')
    expect(t!.presetNotes.length).toBeGreaterThan(0)
    expect(t!.roomRitual.greeting.length).toBeGreaterThan(0)
    expect(t!.suggestedEngines).toContain('checkin')
  })

  it('getRoomTemplate 对未知房间返回 null', () => {
    expect(getRoomTemplate('nonexistent-room-xyz')).toBeNull()
  })

  it('getAllRoomTemplates 覆盖全部房间', () => {
    const all = getAllRoomTemplates()
    expect(all.length).toBeGreaterThanOrEqual(40) // room-graph 有 80 个，至少有骨架
    // 每个模板都有必要字段
    for (const t of all) {
      expect(t.roomId).toBeTruthy()
      expect(t.domain).toBeTruthy()
      expect(t.group).toBeTruthy()
      expect(t.presetNotes.length).toBeGreaterThan(0)
      expect(t.checkinQuestions.length).toBeGreaterThan(0)
      expect(t.moodKeywords.length).toBeGreaterThan(0)
      expect(t.roomRitual.greeting).toBeTruthy()
    }
  })

  it('手写模板覆盖主链路核心房间', () => {
    const ids = getHandwrittenRoomIds()
    // 主链路 6 个必须手写
    expect(ids).toContain('home')
    expect(ids).toContain('timeline')
    expect(ids).toContain('anchor')
    expect(ids).toContain('garden')
    expect(ids).toContain('sanctuary')
    expect(ids).toContain('goals')
    expect(ids.length).toBeGreaterThanOrEqual(20)
  })

  it('getTemplateSource 正确区分手写/骨架', () => {
    expect(getTemplateSource('home')).toBe('handwritten')
    expect(getTemplateSource('dictionary')).toBe('skeleton') // room-graph 有但未手写
    expect(getTemplateSource('no-such')).toBe('none')
  })

  it('flavor 筛选返回子集', () => {
    const reflection = getTemplatesByFlavor('reflection')
    expect(reflection.length).toBeGreaterThan(0)
    for (const t of reflection) expect(t.flavor).toBe('reflection')
  })

  it('domain 筛选返回子集', () => {
    const inward = getTemplatesByDomain('inward')
    expect(inward.length).toBeGreaterThan(0)
    for (const t of inward) expect(t.domain).toBe('inward')
  })

  it('getTemplateStats 统计正确', () => {
    const stats = getTemplateStats()
    expect(stats.totalRooms).toBeGreaterThanOrEqual(40)
    expect(stats.handwritten).toBeGreaterThanOrEqual(20)
    expect(stats.skeleton).toBeGreaterThanOrEqual(0)
    expect(stats.coverage).toBeGreaterThan(0)
    expect(stats.handwritten + stats.skeleton).toBe(stats.totalRooms)
  })

  it('骨架模板的 presetNotes 正确替换 {room} 占位符', () => {
    const dict = getRoomTemplate('dictionary')
    expect(dict).not.toBeNull()
    for (const note of dict!.presetNotes) {
      expect(note.skeleton).not.toContain('{room}')
    }
  })

  it('手写模板之间没有重复 roomId', () => {
    const ids = getHandwrittenRoomIds()
    const unique = new Set(ids)
    expect(unique.size).toBe(ids.length)
  })

  it('骨架模板的 adjacentHints 由 room.adjacentTo.slice(0,4) 生成', () => {
    const dict = getRoomTemplate('dictionary')
    expect(dict).not.toBeNull()
    // 骨架模板用 slice(0,4)，保证 <= 4
    expect(dict!.adjacentHints.length).toBeLessThanOrEqual(4)
  })
})
