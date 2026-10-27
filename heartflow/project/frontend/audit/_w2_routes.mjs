// W2 探针共享路由表（唯一真源）
//
// 背景：探针原只覆盖 20 条路由，而应用实有 89 条 ⇒ 覆盖盲区 69 条。
// 第十四批已实证盲区代价：/cognition 不在表内 ⇒ CognitionHealthPanel 的
// 5 档等级色缺陷（徽章 2.09~3.00 / 分数 2.08~3.00）长期隐形，
// 直到第 14 批补专项探针才被发现。
//
// 设计要点：
//  ① CORE（20 条）= 历史基线路由集。批次前后对比必须在同一口径内做，
//     否则跨批次数字不可混用（记忆铁律）。故保留 CORE 不动。
//  ② FULL（87 条）= 全部可静态访问路由（89 条减去 2 条参数化路由
//     /advisors/witness/:id 与 /advisors/chat/:id，后者需具体 id 才能渲染）。
//     用于消除覆盖盲区。
//  ③ 两套路由共用同一份 PROBE 测量实现（口径不分叉），只切换遍历集合。
//
// 用法（由调用方设环境变量）：
//   ROUTE_SET=core  → 20 条（默认，批次前后对比用）
//   ROUTE_SET=full  → 87 条（覆盖盲区体检用）
//
// 路由清单来源：src/router/index.ts 的 89 条 path + name，2026-10-27 提取。
// 新增路由时请同步本文件，否则仍属盲区。

// 核心集：与 probe_deep_v5.mjs / probe_light_v5.mjs 的历史基线路由一致。
// 注意深底探针历史上多一条 career-sim（与 career 同路由 /career），
// 那是同名重复测量，会让深底总数天然偏高约 1~2 倍 ⇒ 已在此统一去重，
// 修复后深底基线须重新采集（跨批次数字不可混用）。
export const CORE = [
  ['home', '/'],
  ['garden', '/garden'],
  ['career', '/career'],
  ['seasonal', '/seasonal'],
  ['rest', '/rest'],
  ['time-corridor', '/time-corridor'],
  ['advisors', '/advisors'],
  ['goals', '/goals'],
  ['plugin-market', '/plugin-market'],
  ['discipline-workshop', '/discipline-workshop'],
  ['body', '/body'],
  ['worklog', '/worklog'],
  ['reading', '/reading'],
  ['study', '/study'],
  ['bag', '/bag'],
  ['settings', '/settings'],
  ['relations', '/relations'],
  ['anchor', '/anchor'],
  ['output', '/output'],
  // 第十四批补入：/cognition 曾长期缺失 ⇒ chp 缺陷隐形。
  // 纳入 CORE 是因为该路由已有专项探针背书（_probe_chp_levels.mjs）。
  ['cognition', '/cognition'],
]

// 全量集：应用实有可静态访问路由（name 与 path 一一对应）。
// 排除 2 条参数化路由（需具体 id 才能渲染，静态访问必然空壳）。
export const FULL = [
  ['home', '/'],
  ['home-space', '/home-space'],
  ['home-replica', '/home-replica'],
  ['timeline', '/timeline'],
  ['timeline-index', '/timeline-index'],
  ['time-corridor', '/time-corridor'],
  ['crystal', '/crystal'],
  ['will', '/will'],
  ['world-life', '/world-life'],
  ['visitor', '/visitor'],
  ['anchor', '/anchor'],
  ['garden', '/garden'],
  ['sanctuary', '/sanctuary'],
  ['goals', '/goals'],
  ['reading', '/reading'],
  ['relations', '/relations'],
  ['body', '/body'],
  ['worklog', '/worklog'],
  ['play', '/play'],
  ['map', '/map'],
  ['bookmarks', '/bookmarks'],
  ['touchpoints', '/touchpoints'],
  ['vault', '/vault'],
  ['guard', '/guard'],
  ['word-mirror', '/word-mirror'],
  ['seasonal', '/seasonal'],
  ['unfinished', '/unfinished'],
  ['movement', '/movement'],
  ['roots', '/roots'],
  ['wisdom', '/wisdom'],
  ['dictionary', '/dictionary'],
  ['knowledge', '/knowledge'],
  ['knowledge-graph', '/knowledge-graph'],
  ['math-hall', '/math-hall'],
  ['carrier-editor', '/carrier-editor'],
  ['cognition', '/cognition'],
  ['body-wisdom', '/body-wisdom'],
  ['discipline-workshop', '/discipline-workshop'],
  ['archive', '/archive'],
  ['data-asset', '/data-asset'],
  ['all-selves', '/all-selves'],
  ['parallel', '/parallel'],
  ['plugin-market', '/plugin-market'],
  ['workhub', '/workhub'],
  ['advisors', '/advisors'],
  ['advisor-affinity', '/advisors/affinity'],
  ['advisor-archive', '/advisors/archive'],
  ['style-market', '/style-market'],
  ['template-market', '/template-market'],
  ['scar', '/scar'],
  ['reward', '/reward'],
  ['self-reward', '/self-reward'],
  ['craft', '/craft'],
  ['material-workshop', '/material-workshop'],
  ['component-market', '/component-market'],
  ['career', '/career'],
  ['bag', '/bag'],
  ['rest', '/rest'],
  ['settings', '/settings'],
  ['study', '/study'],
  ['output', '/output'],
  ['constitution', '/constitution'],
  ['constitution-editor', '/constitution/editor'],
  ['DingyinFourActs', '/dingyin-four-acts'],
  ['all-selves', '/all-selves'],
  ['app-space', '/app-space'],
  ['association-graph', '/association-graph'],
  ['automation', '/automation'],
  ['capsule', '/capsule'],
  ['data-outflow', '/data-outflow'],
  ['decoration-workshop', '/decoration-workshop'],
  ['dream-nook', '/dream-nook'],
  ['environment-editor', '/environment-editor'],
  ['external', '/external'],
  ['growth-garden', '/growth-garden'],
  ['interaction-config', '/interaction-config'],
  ['launcher', '/launcher'],
  ['mirror-self', '/mirror-self'],
  ['morphology', '/morphology'],
  ['plugins', '/plugins'],
  ['room-manager', '/room-manager'],
  ['scene-editor', '/scene-editor'],
  ['space-customizer', '/space-customizer'],
  ['star-map', '/star-map'],
  ['traditions', '/traditions'],
  ['transform-gallery', '/transform-gallery'],
  ['visualization-studio', '/visualization-studio'],
  ['widgets', '/widgets'],
]

export function pickRoutes() {
  const set = (process.env.ROUTE_SET || 'core').toLowerCase()
  const src = set === 'full' ? FULL : CORE
  // 去重：同一 path 只测一次（深底探针历史上 career-sim 与 career 同路由重复测量，
  // 导致深底总数虚高约一倍 —— 这是跨批次数字不可混用的根因之一）。
  const seen = new Set()
  const out = []
  for (const [name, route] of src) {
    if (seen.has(route)) continue
    seen.add(route)
    out.push([name, route])
  }
  return out
}
