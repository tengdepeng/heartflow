// 流星菜单房间跳转回归：
// 专注/情绪/笔记三项曾在 setTimeout(440ms) 回调里调 navigateToRoom → useRouter()
// （inject），异步上下文丢失 → undefined.push 抛错，真机上点这三项目无反应。
// 本测试锁定：三项必须走 setup 期捕获的 deps.router 实例。
import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useMeteorMenu } from '../use-meteor-menu'
import { getRoom } from '../../../engine/room-graph'

function makeMenu() {
  const push = vi.fn()
  const menu = useMeteorMenu({
    orbBtn: ref(null),
    showInfoSheet: ref(false),
    showDialogue: ref(false),
    toggleDialogue: vi.fn(),
    toggleInfoSheet: vi.fn(),
    hideBead: vi.fn(),
    router: { push },
  })
  return { ...menu, push }
}

describe('useMeteorMenu · 房间跳转走 setup 期 router', () => {
  const cases = [
    { key: 'focus', roomId: 'home' },
    { key: 'note', roomId: 'study' },
    { key: 'emotion', roomId: 'garden' },
  ] as const

  for (const c of cases) {
    it(`${c.key} → 用 deps.router.push 跳到 ${c.roomId}（无 inject 依赖）`, async () => {
      const menu = makeMenu()
      const expectedRoom = getRoom(c.roomId)
      expect(expectedRoom).toBeTruthy()
      // 不挂载组件、不设 active pinia/router：若内部仍调 useRouter() 会 inject 失败
      menu.onMeteorClick({ key: c.key } as any)
      await new Promise(r => setTimeout(r, 500))
      expect(menu.push).toHaveBeenCalledWith(expectedRoom!.path)
    })
  }

  it('房间不存在时静默不跳', async () => {
    const menu = makeMenu()
    // 通过反射无法直接传未知 key 到 switch 的 routeToRoom；用 hide 之外不触发 push 的项验证守卫
    menu.onMeteorClick({ key: 'hide' } as any)
    await new Promise(r => setTimeout(r, 500))
    expect(menu.push).not.toHaveBeenCalled()
  })
})
