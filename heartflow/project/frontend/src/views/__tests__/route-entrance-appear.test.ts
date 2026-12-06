// 冷启动房间空白回归守卫：
// <Transition> 默认不在首次渲染触发 after-enter，若只监听 after-enter，
// useViewEntrance 会永久停在 enter-from（[data-enter] opacity:0）⇒ 桌面主内容空白。
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const appSource = readFileSync('src/App.vue', 'utf8')

describe('冷启动路由入场信号接线', () => {
  it('router-view 的 transition 必须声明 appear 并监听 after-appear', () => {
    const transition = appSource.match(/<transition[^>]*>/)?.[0] ?? ''
    expect(transition).toContain('appear')
    expect(transition).toContain('@after-appear="onAfterRouteEnter"')
    expect(transition).toContain('@after-enter="onAfterRouteEnter"')
  })

  it('after-appear 与 after-enter 共用把 routeTransitionDone 置真的回调', () => {
    expect(appSource).toMatch(/function onAfterRouteEnter\(\)\s*\{[\s\S]{0,160}routeTransitionDone\.value = true/)
  })
})
