// H 批工作簇：工作中心/匠庐内嵌接线断言（源码文本 + 路由 redirect + 房间图迁移实证）
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { getRoom, ROOM_ID_MIGRATIONS } from '../../engine/room-graph'

const ROOT = join(__dirname, '../../..')
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf-8')
const workhub = read('src/views/WorkHub.vue')
const craft = read('src/views/Craft.vue')
const routerSrc = read('src/router/index.ts')

describe('H 批 · 工作中心内嵌接线', () => {
  it('自动化工坊入口保留在 hub-nav 首位（独立产品价值风险条款）', () => {
    expect(workhub).toContain('class="wh-hub-nav"')
    const firstView = workhub.indexOf("{ id: 'automation'")
    expect(firstView).toBeGreaterThan(-1)
    expect(workhub.slice(firstView, firstView + 60)).toContain("id: 'automation'")
    expect(workhub).toContain('@click="setEmbedded(\'automation\')"')
    expect(workhub).not.toContain("navigateToRoom('automation')")
  })

  it('单一 KV + query 直达 + embedded 下传', () => {
    expect(workhub).toContain("const EMBEDDED_KEY = 'hf:workhub:active-view'")
    expect(workhub).toContain('route.query?.view ?? getKV<string>(EMBEDDED_KEY')
    expect(workhub).toContain(':embedded="true"')
    expect(workhub).toContain('<RoomLayout v-else')
  })
})

describe('H 批 · 匠庐内嵌接线', () => {
  it('材质工坊入口齐全', () => {
    expect(craft).toContain('class="cf-hub-nav"')
    expect(craft).toContain("id: 'material-workshop'")
    expect(craft).toContain('<RoomLayout v-else')
  })

  it('单一 KV + query 直达 + embedded 下传', () => {
    expect(craft).toContain("const EMBEDDED_KEY = 'hf:craft:active-view'")
    expect(craft).toContain('route.query?.view ?? getKV<string>(EMBEDDED_KEY')
    expect(craft).toContain(':embedded="true"')
  })
})

describe('H 批 · 两子视图 embedded prop', () => {
  for (const name of ['AutomationWorkshop', 'MaterialWorkshop']) {
    it(`${name} 接收 embedded 并 headless`, () => {
      const src = read(`src/views/${name}.vue`)
      expect(src).toContain('embedded?: boolean')
      expect(src).toContain(':headless="shellProps.embedded"')
    })
  }
})

describe('H 批 · 房间图迁移与旧路由 redirect', () => {
  it('两节点删除并经迁移表指向主锚（automation 唯一键不得重复）', () => {
    expect(getRoom('automation')).toBeUndefined()
    expect(getRoom('material-workshop')).toBeUndefined()
    expect(ROOM_ID_MIGRATIONS['automation']).toBe('workhub')
    expect(ROOM_ID_MIGRATIONS['material-workshop']).toBe('craft')
  })

  it('两条旧路由保留 redirect 带 view 参数', () => {
    expect(routerSrc).toContain("{ path: '/automation', redirect: { path: '/workhub', query: { view: 'automation' } } }")
    expect(routerSrc).toContain("{ path: '/material-workshop', redirect: { path: '/craft', query: { view: 'material-workshop' } } }")
  })
})
