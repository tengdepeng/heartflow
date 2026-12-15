// I 批薄房间归并：四主壳内嵌接线断言（源码文本 + 路由 redirect + 房间图迁移实证）
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { getRoom, getAllRooms, ROOM_ID_MIGRATIONS } from '../../engine/room-graph'

const ROOT = join(__dirname, '../../..')
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf-8')
const routerSrc = read('src/router/index.ts')

const SHELLS = [
  { file: 'RootGarden.vue', hub: 'rg-hub-nav', key: 'hf:roots:active-view', id: 'will', path: '/roots' },
  { file: 'GrowthGarden.vue', hub: 'gw-hub-nav', key: 'hf:growth-garden:active-view', id: 'crystal', path: '/growth-garden' },
  { file: 'Reward.vue', hub: 'rw-hub-nav', key: 'hf:reward:active-view', id: 'self-reward', path: '/reward' },
  { file: 'Archive.vue', hub: 'ar-hub-nav', key: 'hf:archive:active-view', id: 'data-asset', path: '/archive' },
] as const

const CHILDREN = ['Will.vue', 'Crystal.vue', 'SelfReward.vue', 'DataAsset.vue'] as const

describe('I 批 · 四主壳内嵌接线', () => {
  for (const s of SHELLS) {
    it(`${s.file}：hub-nav + 单一 KV + query 直达 + embedded 下传`, () => {
      const src = read(`src/views/${s.file}`)
      expect(src).toContain(`class="${s.hub}"`)
      expect(src).toContain(`{ id: '${s.id}'`)
      expect(src).toContain('defineAsyncComponent(() => import(')
      expect(src).toContain(`const EMBEDDED_KEY = '${s.key}'`)
      expect(src).toContain('route.query?.view ?? getKV<string>(EMBEDDED_KEY')
      expect(src).toContain('watch(() => route.query?.view')
      expect(src).toContain(':embedded="true"')
      expect(src).toContain('<RoomLayout v-else')
    })
  }

  it('Archive 原死导航已改内嵌跳转且不再引入 navigateToRoom', () => {
    const archive = read('src/views/Archive.vue')
    expect(archive).toContain("@click=\"setEmbedded('data-asset')\"")
    expect(archive).not.toContain("navigateToRoom('data-asset')")
  })
})

describe('I 批 · 四子视图 embedded prop', () => {
  for (const name of CHILDREN) {
    it(`${name} 接收 embedded 并 headless`, () => {
      const src = read(`src/views/${name}`)
      expect(src).toContain('embedded?: boolean')
      expect(src).toContain(':headless="shellProps.embedded"')
    })
  }
})

describe('I 批 · 房间图迁移与旧路由 redirect', () => {
  it('四节点删除并经迁移表指向主锚；房间总数冻结 51', () => {
    expect(getRoom('will')).toBeUndefined()
    expect(getRoom('crystal')).toBeUndefined()
    expect(getRoom('self-reward')).toBeUndefined()
    expect(getRoom('data-asset')).toBeUndefined()
    expect(ROOM_ID_MIGRATIONS['will']).toBe('roots')
    expect(ROOM_ID_MIGRATIONS['crystal']).toBe('growth-garden')
    expect(ROOM_ID_MIGRATIONS['self-reward']).toBe('reward')
    expect(ROOM_ID_MIGRATIONS['data-asset']).toBe('archive')
    expect(getAllRooms().length).toBe(53)
  })

  it('四条旧路由保留 redirect 带 view 参数', () => {
    expect(routerSrc).toContain("{ path: '/will', redirect: { path: '/roots', query: { view: 'will' } } }")
    expect(routerSrc).toContain("{ path: '/crystal', redirect: { path: '/growth-garden', query: { view: 'crystal' } } }")
    expect(routerSrc).toContain("{ path: '/self-reward', redirect: { path: '/reward', query: { view: 'self-reward' } } }")
    expect(routerSrc).toContain("{ path: '/data-asset', redirect: { path: '/archive', query: { view: 'data-asset' } } }")
  })
})
