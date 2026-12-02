// 隐藏房曝光治理（2026-12-02 滕拍板「全面放开 4 房可见」）：4 房默认进侧栏 + 父房原生内链
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { getRoom } from '../../../engine/room-graph'

const ROOT = join(__dirname, '../../../..')

/** 4 房：id -> 父房视图（应含 navigateToRoom/router.push 直达） */
const EXPOSED: Record<string, { parent: string; token: string }> = {
  'mirror-self': { parent: 'views/AdvisorHub.vue', token: "$router.push('/mirror-self')" },
  'visualization-studio': { parent: 'views/Timeline.vue', token: "router.push('/visualization-studio')" },
  'home-replica': { parent: 'views/HomeSpace.vue', token: "handleNavigate('home-replica')" },
  'plugins': { parent: 'views/AppSpace.vue', token: "router.push('/plugins')" },
}

describe('隐藏房曝光治理 · 4 房默认可见', () => {
  it('4 房 defaultNavVisible 不为 false（默认进侧栏）', () => {
    for (const id of Object.keys(EXPOSED)) {
      const room = getRoom(id)
      expect(room, `${id} 应存在`).toBeTruthy()
      expect(room!.defaultNavVisible, `${id} 应默认可见`).not.toBe(false)
    }
  })

  it('4 房路由仍保留', () => {
    for (const id of Object.keys(EXPOSED)) {
      expect(getRoom(id)!.path).toMatch(/^\//)
    }
  })

  it('4 房均在父房视图有原生直达入口', () => {
    for (const [id, { parent, token }] of Object.entries(EXPOSED)) {
      const src = readFileSync(join(ROOT, 'src', parent), 'utf-8')
      expect(src, `${id} 应在 ${parent} 有入口 ${token}`).toContain(token)
    }
  })
})
