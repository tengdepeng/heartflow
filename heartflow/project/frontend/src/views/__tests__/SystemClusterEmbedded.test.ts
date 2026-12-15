// G 批系统/设置簇：殿堂设置与守护室内嵌接线断言。
// 两主壳合计 40+ 业务依赖，mount 成本过高；本测试以源码接线文本 + 路由/房间图实证覆盖全部落地点。
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { getRoom, ROOM_ID_MIGRATIONS } from '../../engine/room-graph'

const ROOT = join(__dirname, '../../..')
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf-8')
const settings = read('src/views/Settings.vue')
const guard = read('src/views/GuardRoom.vue')
const routerSrc = read('src/router/index.ts')

describe('G 批 · 殿堂设置内嵌接线', () => {
  it('hub-nav 五个入口齐全（房间管理入口保留）', () => {
    expect(settings).toContain('class="st-hub-nav"')
    for (const id of ['interaction-config', 'room-manager', 'scene-editor', 'environment-editor', 'widgets']) {
      expect(settings, `缺少内嵌入口 ${id}`).toContain(`id: '${id}'`)
    }
    // 风险条款：room-manager 是侧栏可见性恢复入口，必须保留
    expect(settings).toContain("id: 'room-manager', label: '房间管理'")
  })

  it('单一 KV + query 直达 + embedded 下传', () => {
    expect(settings).toContain("const EMBEDDED_KEY = 'hf:settings:active-view'")
    expect(settings).toContain('route.query?.view ?? getKV<string>(EMBEDDED_KEY')
    expect(settings).toContain(':embedded="true"')
    expect(settings).toContain('data-test="embedded-panel"')
    expect(settings).toContain('v-if="!activeEmbedded"')
  })
})

describe('G 批 · 守护室内嵌接线', () => {
  it('hub-nav 三入口齐全，旧房头内链改内嵌跳转', () => {
    expect(guard).toContain('class="gr-hub-nav"')
    for (const id of ['data-outflow', 'vault', 'plugins']) {
      expect(guard, `缺少内嵌入口 ${id}`).toContain(`id: '${id}'`)
    }
    expect(guard).toContain("@click=\"setEmbedded('data-outflow')\"")
    expect(guard).toContain("@click=\"setEmbedded('vault')\"")
    expect(guard).not.toContain("navigateToRoom('vault')")
  })

  it('单一 KV + query 直达 + embedded 下传', () => {
    expect(guard).toContain("const EMBEDDED_KEY = 'hf:guard:active-view'")
    expect(guard).toContain('route.query?.view ?? getKV<string>(EMBEDDED_KEY')
    expect(guard).toContain(':embedded="true"')
    // 真 bug 修复（66ded74b）：原 v-else 与上面的 guard-atmos 互斥，默认态整个主界面不渲染；
    // 已改为独立的 v-if，这里跟着钉住「仍在 embedded 下才让位给子面板」的语义。
    expect(guard).toContain('<RoomLayout v-if="!activeEmbedded"')
    expect(guard).not.toContain('<RoomLayout v-else')
  })
})

describe('G 批 · 八子视图 embedded prop', () => {
  const withLayout = ['Vault', 'Plugins', 'DataOutflowView', 'RoomManager', 'SceneEditor', 'EnvironmentEditor']
  const all = [...withLayout, 'InteractionConfig', 'WidgetsManage']
  for (const name of all) {
    it(`${name} 接收 embedded`, () => {
      expect(read(`src/views/${name}.vue`)).toContain('embedded?: boolean')
    })
  }
  for (const name of withLayout) {
    it(`${name} RoomLayout headless`, () => {
      expect(read(`src/views/${name}.vue`)).toContain(':headless="shellProps.embedded"')
    })
  }
})

describe('G 批 · 房间图迁移与旧路由 redirect', () => {
  it('四节点删除并经迁移表指向主锚', () => {
    for (const id of ['interaction-config', 'vault', 'plugins', 'data-outflow']) {
      expect(getRoom(id), `${id} 应已删除`).toBeUndefined()
    }
    expect(ROOM_ID_MIGRATIONS['interaction-config']).toBe('settings')
    for (const id of ['vault', 'plugins', 'data-outflow']) {
      expect(ROOM_ID_MIGRATIONS[id]).toBe('guard')
    }
  })

  it('八条旧路由保留 redirect 带 view 参数', () => {
    const redirects: Record<string, string> = {
      'interaction-config': 'settings', widgets: 'settings', 'room-manager': 'settings',
      'scene-editor': 'settings', 'environment-editor': 'settings',
      vault: 'guard', 'data-outflow': 'guard', plugins: 'guard',
    }
    for (const [from, to] of Object.entries(redirects)) {
      expect(routerSrc, `/${from} 应 redirect 到 /${to}`).toContain(
        `{ path: '/${from}', redirect: { path: '/${to}', query: { view: '${from}' } } }`)
    }
  })
})
