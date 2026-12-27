// 6 间 4D 房入口层级 · 纯逻辑回归（2026-12-22）
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  FOUR_D_ROOM_LEGACY_PATHS,
  FOUR_D_ROUTE_ROOMS,
  buildFourDRouteTarget,
  buildLegacyWorkbenchHref,
  resolveFourDRouteRoom,
  shouldRedirectFourDRoute,
} from '../four-d-route-entry'

const BASE = 'http://localhost:5173/#/reading'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('four-d-route-entry', () => {
  it('4D 房主路由映射到对应 4D room id（六间样板 + 扩房时间线 / 书签 / 更漏 / 工作中心）', () => {
    expect(FOUR_D_ROUTE_ROOMS).toEqual({
      '/': 'home',
      '/reading': 'reading',
      '/garden': 'garden',
      '/anchor': 'anchor',
      '/study': 'study',
      '/rest': 'rest',
      '/advisors': 'advisor',
      '/timeline': 'timeline',
      '/bookmarks': 'bookmarks',
      '/worklog': 'worklog',
      '/workhub': 'workhub',
      '/goals': 'goals',
      '/relations': 'relations',
      '/word-mirror': 'word-mirror',
      '/dream-nook': 'dream-nook',
      '/mirror-self': 'mirror-self',
      '/visualization-studio': 'visualization-studio',
      '/introspection': 'introspection',
      '/traditions': 'traditions',
      '/roots': 'roots',
      '/seasonal': 'seasonal',
      '/unfinished': 'unfinished',
      '/discipline-workshop': 'discipline-workshop',
      '/craft': 'craft',
      '/career': 'career',
      '/bag': 'bag',
      '/body': 'body',
      '/cognition': 'cognition',
      '/play': 'play',
      '/constitution': 'constitution',
      '/guard': 'guard',
      '/streak-grace': 'streak-grace',
      '/world-life': 'world-life',
      '/sanctuary': 'sanctuary',
      '/dictionary': 'dictionary',
      '/output': 'output',
      '/map': 'map',
      '/home-space': 'home-space',
      '/motivation': 'motivation',
      '/touchpoints': 'touchpoints',
      '/knowledge': 'knowledge',
      '/math-hall': 'math-hall',
      '/archive': 'archive',
      '/exchange': 'exchange',
      '/all-selves': 'all-selves',
      '/parallel': 'parallel',
      '/creation': 'creation',
      '/scar': 'scar',
      '/reward': 'reward',
      '/settings': 'settings',
      '/growth-garden': 'growth-garden',
      '/home-replica': 'home-replica',
      '/launcher': 'launcher',
    })
    expect(resolveFourDRouteRoom('/')).toBe('home')
    expect(resolveFourDRouteRoom('/reading')).toBe('reading')
    expect(resolveFourDRouteRoom('/advisors/')).toBe('advisor')
    expect(resolveFourDRouteRoom('/timeline')).toBe('timeline')
    expect(resolveFourDRouteRoom('/bookmarks')).toBe('bookmarks')
    expect(resolveFourDRouteRoom('/bookmarks/')).toBe('bookmarks')
    expect(resolveFourDRouteRoom('/worklog')).toBe('worklog')
    expect(resolveFourDRouteRoom('/worklog/')).toBe('worklog')
    expect(resolveFourDRouteRoom('/workhub')).toBe('workhub')
    expect(resolveFourDRouteRoom('/workhub/')).toBe('workhub')
    expect(resolveFourDRouteRoom('/goals')).toBe('goals')
    expect(resolveFourDRouteRoom('/goals/')).toBe('goals')
    expect(resolveFourDRouteRoom('/relations')).toBe('relations')
    expect(resolveFourDRouteRoom('/relations/')).toBe('relations')
    expect(resolveFourDRouteRoom('/word-mirror')).toBe('word-mirror')
    expect(resolveFourDRouteRoom('/word-mirror/')).toBe('word-mirror')
    expect(resolveFourDRouteRoom('/dream-nook')).toBe('dream-nook')
    expect(resolveFourDRouteRoom('/dream-nook/')).toBe('dream-nook')
    expect(resolveFourDRouteRoom('/mirror-self')).toBe('mirror-self')
    expect(resolveFourDRouteRoom('/mirror-self/')).toBe('mirror-self')
    expect(resolveFourDRouteRoom('/visualization-studio')).toBe('visualization-studio')
    expect(resolveFourDRouteRoom('/visualization-studio/')).toBe('visualization-studio')
    expect(resolveFourDRouteRoom('/introspection')).toBe('introspection')
    expect(resolveFourDRouteRoom('/introspection/')).toBe('introspection')
    expect(resolveFourDRouteRoom('/traditions')).toBe('traditions')
    expect(resolveFourDRouteRoom('/traditions/')).toBe('traditions')
    expect(resolveFourDRouteRoom('/roots')).toBe('roots')
    expect(resolveFourDRouteRoom('/roots/')).toBe('roots')
    expect(resolveFourDRouteRoom('/seasonal')).toBe('seasonal')
    expect(resolveFourDRouteRoom('/seasonal/')).toBe('seasonal')
    expect(resolveFourDRouteRoom('/unfinished')).toBe('unfinished')
    expect(resolveFourDRouteRoom('/unfinished/')).toBe('unfinished')
    expect(resolveFourDRouteRoom('/discipline-workshop')).toBe('discipline-workshop')
    expect(resolveFourDRouteRoom('/discipline-workshop/')).toBe('discipline-workshop')
    expect(resolveFourDRouteRoom('/craft')).toBe('craft')
    expect(resolveFourDRouteRoom('/craft/')).toBe('craft')
    expect(resolveFourDRouteRoom('/career')).toBe('career')
    expect(resolveFourDRouteRoom('/career/')).toBe('career')
    expect(resolveFourDRouteRoom('/bag')).toBe('bag')
    expect(resolveFourDRouteRoom('/bag/')).toBe('bag')
    expect(resolveFourDRouteRoom('/body')).toBe('body')
    expect(resolveFourDRouteRoom('/body/')).toBe('body')
    expect(resolveFourDRouteRoom('/cognition')).toBe('cognition')
    expect(resolveFourDRouteRoom('/cognition/')).toBe('cognition')
    expect(resolveFourDRouteRoom('/play')).toBe('play')
    expect(resolveFourDRouteRoom('/play/')).toBe('play')
    expect(resolveFourDRouteRoom('/constitution')).toBe('constitution')
    expect(resolveFourDRouteRoom('/constitution/')).toBe('constitution')
    expect(resolveFourDRouteRoom('/guard')).toBe('guard')
    expect(resolveFourDRouteRoom('/guard/')).toBe('guard')
    expect(resolveFourDRouteRoom('/streak-grace')).toBe('streak-grace')
    expect(resolveFourDRouteRoom('/streak-grace/')).toBe('streak-grace')
    expect(resolveFourDRouteRoom('/world-life')).toBe('world-life')
    expect(resolveFourDRouteRoom('/world-life/')).toBe('world-life')
    expect(resolveFourDRouteRoom('/sanctuary')).toBe('sanctuary')
    expect(resolveFourDRouteRoom('/sanctuary/')).toBe('sanctuary')
    expect(resolveFourDRouteRoom('/dictionary')).toBe('dictionary')
    expect(resolveFourDRouteRoom('/dictionary/')).toBe('dictionary')
    expect(resolveFourDRouteRoom('/output')).toBe('output')
    expect(resolveFourDRouteRoom('/output/')).toBe('output')
    expect(resolveFourDRouteRoom('/map')).toBe('map')
    expect(resolveFourDRouteRoom('/map/')).toBe('map')
    expect(resolveFourDRouteRoom('/home-space')).toBe('home-space')
    expect(resolveFourDRouteRoom('/home-space/')).toBe('home-space')
    expect(resolveFourDRouteRoom('/motivation')).toBe('motivation')
    expect(resolveFourDRouteRoom('/motivation/')).toBe('motivation')
    expect(resolveFourDRouteRoom('/touchpoints')).toBe('touchpoints')
    expect(resolveFourDRouteRoom('/touchpoints/')).toBe('touchpoints')
    expect(resolveFourDRouteRoom('/knowledge')).toBe('knowledge')
    expect(resolveFourDRouteRoom('/knowledge/')).toBe('knowledge')
    expect(resolveFourDRouteRoom('/math-hall')).toBe('math-hall')
    expect(resolveFourDRouteRoom('/math-hall/')).toBe('math-hall')
    expect(resolveFourDRouteRoom('/archive')).toBe('archive')
    expect(resolveFourDRouteRoom('/archive/')).toBe('archive')
    expect(resolveFourDRouteRoom('/exchange')).toBe('exchange')
    expect(resolveFourDRouteRoom('/exchange/')).toBe('exchange')
    expect(resolveFourDRouteRoom('/all-selves')).toBe('all-selves')
    expect(resolveFourDRouteRoom('/all-selves/')).toBe('all-selves')
    expect(resolveFourDRouteRoom('/parallel')).toBe('parallel')
    expect(resolveFourDRouteRoom('/parallel/')).toBe('parallel')
    expect(resolveFourDRouteRoom('/creation')).toBe('creation')
    expect(resolveFourDRouteRoom('/creation/')).toBe('creation')
    expect(resolveFourDRouteRoom('/scar')).toBe('scar')
    expect(resolveFourDRouteRoom('/scar/')).toBe('scar')
    expect(resolveFourDRouteRoom('/reward')).toBe('reward')
    expect(resolveFourDRouteRoom('/reward/')).toBe('reward')
    expect(resolveFourDRouteRoom('/settings')).toBe('settings')
    expect(resolveFourDRouteRoom('/settings/')).toBe('settings')
    expect(resolveFourDRouteRoom('/growth-garden')).toBe('growth-garden')
    expect(resolveFourDRouteRoom('/growth-garden/')).toBe('growth-garden')
    expect(resolveFourDRouteRoom('/home-replica')).toBe('home-replica')
    expect(resolveFourDRouteRoom('/home-replica/')).toBe('home-replica')
    expect(resolveFourDRouteRoom('/launcher')).toBe('launcher')
    expect(resolveFourDRouteRoom('/launcher/')).toBe('launcher')
    expect(resolveFourDRouteRoom('/advisors/chat/1')).toBeNull()
  })

  it('无 query 的 4D 房默认重定向到 4D 房间启动', () => {
    vi.stubGlobal('localStorage', { getItem: () => null })
    for (const [path, room] of Object.entries(FOUR_D_ROUTE_ROOMS)) {
      expect(shouldRedirectFourDRoute(path, {})).toBe(true)
      expect(buildFourDRouteTarget(path, {}, BASE))
        .toBe(`http://localhost:5173/reading-3d.html?start=room&room=${room}&from=shell`)
    }
  })

  it('带 legacy=1 或任意功能性 query 时留在旧版完整工作台', () => {
    expect(shouldRedirectFourDRoute('/reading', { legacy: '1' })).toBe(false)
    expect(buildFourDRouteTarget('/anchor', { intent: 'record' }, BASE)).toBeNull()
    expect(buildFourDRouteTarget('/advisors', { view: 'advisor-affinity' }, BASE)).toBeNull()
    expect(buildFourDRouteTarget('/study', { share: '一段文字' }, BASE)).toBeNull()
    expect(buildFourDRouteTarget('/garden', { journal: 'abc' }, BASE)).toBeNull()
    expect(buildFourDRouteTarget('/rest', { legacy: '1' }, BASE)).toBeNull()
  })

  it('非 4D 房主路由与非主路径不误跳转', () => {
    expect(buildFourDRouteTarget('/', {}, BASE)).toBe('http://localhost:5173/reading-3d.html?start=room&room=home&from=shell')
    expect(buildFourDRouteTarget('/', { legacy: '1' }, BASE)).toBeNull()
    expect(buildFourDRouteTarget('/settings/extra', {}, BASE)).toBeNull()
    expect(buildFourDRouteTarget('/advisors/chat/1', {}, BASE)).toBeNull()
    expect(buildFourDRouteTarget('/reading/extra', {}, BASE)).toBeNull()
  })

  it('子路径部署时解析到同目录 reading-3d.html，不丢部署前缀', () => {
    vi.stubGlobal('localStorage', { getItem: () => null })
    expect(buildFourDRouteTarget('/reading', {}, 'https://example.test/heartflow/app/#/reading'))
      .toBe('https://example.test/heartflow/app/reading-3d.html?start=room&room=reading&from=shell')
  })

  it('用户保存的素页偏好仍被尊重', () => {
    vi.stubGlobal('localStorage', { getItem: () => '1' })
    expect(buildFourDRouteTarget('/garden', {}, BASE))
      .toBe('http://localhost:5173/reading-3d.html?start=room&room=garden&from=shell&plain=1')
  })

  it('旧版完整工作台出口对应每条 4D 路由并带 legacy=1', () => {
    for (const [room, path] of Object.entries(FOUR_D_ROOM_LEGACY_PATHS)) {
      expect(buildLegacyWorkbenchHref(room)).toBe(`./#${path}?legacy=1`)
    }
    expect(buildLegacyWorkbenchHref('unknown')).toBeNull()
  })
})