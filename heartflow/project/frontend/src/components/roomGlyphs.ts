// ============================================================
// 房间图标层 · 单点解析（超级自定义 · 图标可定制）
// ------------------------------------------------------------
// 设计意图（对应宪法第 2 条「超级自定义」· G2 缺口）：
//   原房间图标是散落在 30+ 视图里的硬编码 emoji（🏠📖👥…），
//   不同 OS 渲染不一致、且用户无法替换 → 不可定制。
//   本模块把「room id / icon → 视觉字形」收拢为唯一解析点：
//     1. 内置 ROOM_GLYPHS：核心房间 id → 内联 SVG 线描 path（矢量、随主题色 currentColor）；
//     2. 运行时覆盖层 overrides：个性化图标（含用户上传）可在此注册，即时生效；
//     3. 未命中内置表的房间 → 退化到传入的 emoji 兜底，零破坏。
//
// 图形语言沿用品牌既有几何符号（⊙ ◈ ☆ ☯ ∑ ◆ 等），不引入新风格。
// 所有 path 采用 24×24 视图框、stroke 线描、fill:none，颜色吃 currentColor，
// 因此自动继承文字色 / --text-primary / accent，深底浅底都可读。
// ============================================================

/** 内置房间字形表：room id → SVG path 的 d 属性（24×24，线描） */
export const ROOM_GLYPHS: Record<string, string> = {
  // ---- 核心 / 主链路 ----
  home: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
  'home-space': 'M4 11 12 4l8 7M6 10v9h12v-9M10 19v-5h4v5',
  timeline: 'M12 3l2.6 6.4L21 12l-6.4 2.6L12 21l-2.6-6.4L3 12l6.4-2.6Z',
  anchor: 'M12 21V8M8 10h8M5 11c0 4.4 3.1 8 7 8s7-3.6 7-8M9 4.5h6',
  garden: 'M12 4l8 8-8 8-8-8Z',
  sanctuary: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z',
  goals: 'M12 3l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.8 6.7 19.1l1-5.8L3.5 9.2l5.9-.9Z',

  // ---- 世界房间（几何符号 / 线描化 emoji）----
  reading: 'M12 5C10 3.5 7 3.5 5 5v12c2-1.5 5-1.5 7 0 2-1.5 5-1.5 7 0V5c-2-1.5-5-1.5-7 0ZM12 5v12',
  dictionary: 'M12 5C10 3.5 7 3.5 5 5v12c2-1.5 5-1.5 7 0 2-1.5 5-1.5 7 0V5c-2-1.5-5-1.5-7 0ZM12 5v12',
  relations: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6ZM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM21 20c0-2.6-1.8-4.5-4-4.5S13 17.4 13 20',
  body: 'M5 19c0-8 5-14 14-14 0 8-5 14-14 14ZM5 19c3.5-3 6.5-5 9.5-7',
  map: 'M3 6l5-2 6 2 5-2v12l-5 2-6-2-5 2ZM8 4v12M14 6v12',
  bookmarks: 'M7 3h10a1 1 0 0 1 1 1v17l-6-4-6 4V4a1 1 0 0 1 1-1Z',
  vault: 'M7 10V8a5 5 0 0 1 10 0v2M6 10h12v10H6ZM12 14v3',
  guard: 'M12 3l8 3v6c0 4.5-3.5 7.5-8 9-4.5-1.5-8-4.5-8-9V6Z',
  'word-mirror': 'M12 3l7 7-7 11-7-11ZM12 3v18',
  'all-selves': 'M12 3l7 7-7 11-7-11ZM12 3v18',
  play: 'M7 8h10a3 3 0 0 1 3 3v2a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-2a3 3 0 0 1 3-3ZM8 11v3M16 11.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2ZM18.5 13.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z',
  unfinished: 'M12 21V9M12 9c-3 0-5-2-5-5M12 9c3 0 5-2 5-5M12 13c-2.5 0-4-1.5-4-3.5M12 16c2.5 0 4-1.5 4-3.5',
  movement: 'M5 19l3-5 3 2 4-6 2 4M9 8a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z',
  roots: 'M12 21v-6M12 15c-3 0-5-2-5-5a5 5 0 0 1 10 0c0 3-2 5-5 5ZM12 9V4',
  wisdom: 'M12 3a9 9 0 0 1 0 18 9 9 0 0 1 0-18ZM12 21l-2-4h4Z',
  'math-hall': 'M5 6h14M5 6l7 6-7 6M19 6v12',
  cognition: 'M9 3h6v5l2 3v2H7l2-2V8ZM10 15v4M14 15v4M8 21h8',
  'body-wisdom': 'M12 3a9 9 0 0 0 0 18 4.5 4.5 0 0 0 0-9 4.5 4.5 0 0 1 0-9ZM12 6.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3ZM12 14.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z',
  'discipline-workshop': 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM12 3v3M12 18v3M3 12h3M18 12h3M5.5 5.5l2 2M16.5 16.5l2 2M18.5 5.5l-2 2M7.5 16.5l-2 2',
  archive: 'M4 4h16v16H4ZM4 9h16M4 14h16M10 4v16M14 4v16',
  'data-asset': 'M5 20V11M10 20V5M15 20v-7M20 20V9M3 20h18',
  visitor: 'M5 21V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v17M16 21h2M13 12a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z',
  parallel: 'M12 4v6M12 10c-3 0-5 2-5 5M12 10c3 0 5 2 5 5M7 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM17 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
  'workhub': 'M4 8h16v11H4ZM4 8l2-3h12l2 3M9 12h6',
  advisors: 'M3 21h18M5 21V8M10 21V8M14 21V8M19 21V8M3 8h18M3 12h18',
  'style-market': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 9-9c0-3-2-5-5-5h-1a2 2 0 0 1 0-4c0-1-1-2-2-2M8 11a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3ZM12 8a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3ZM16 11a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z',
  'template-market': 'M6 4h12v16H6ZM9 4a2 2 0 0 1 4 0M9 9h6M9 13h6M9 17h4',
  'advisor-affinity': 'M12 20s-7-4.5-7-9a4 4 0 0 1 7-2.5A4 4 0 0 1 19 11c0 4.5-7 9-7 9Z',
  scar: 'M14 4l6 6-3 3-6-6ZM11 13l-4 4-2-2 4-4',
  reward: 'M12 4v16M5 8h14M12 8 5 8M5 8l-3 5a3 3 0 0 0 6 0ZM19 8l-3 5a3 3 0 0 0 6 0Z',
  'self-reward': 'M4 10h16v10H4ZM4 10l8-5 8 5M12 10v10M12 10C9 10 7 7 9 5c1.5-1.5 3-1 3 0M12 10c3 0 5-3 3-5-1.5-1.5-3-1-3 0',
  craft: 'M14 6a4 4 0 0 0-5 5l-5 5 3 3 5-5a4 4 0 0 0 5-5l-3 3-2-2Z',
  career: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  bag: 'M8 8h8v11H8ZM9 8V6a3 3 0 0 1 6 0v2M7 11h10',
  rest: 'M12 21V9M12 9c-3 0-5-2-5-5M12 9c3 0 5-2 5-5',
  'growth-garden': 'M12 21V9M12 9c-3 0-5-2-5-5M12 9c3 0 5-2 5-5',
  study: 'M5 4h11l4 4v12H5ZM9 4v4h4M8 12h8M8 16h6',
  'dream-nook': 'M15 4a8 8 0 1 0 0 16 8 8 0 0 1 0-16Z',
  output: 'M12 3v9M8 8l4-4 4 4M4 14h16v5H4Z',
  seasonal: 'M5 5h14v14H5ZM5 9h14M9 3v4M15 3v4M8 13h.5M12 13h.5M16 13h.5M8 17h.5M12 17h.5',
  will: 'M12 3v2M12 5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3ZM9 9h6v11H9Z',
  'world-life': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  'mirror-self': 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z',
  'visualization-studio': 'M5 20V11M10 20V5M15 20v-7M20 20V9M3 20h18',
  'knowledge-graph': 'M5 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM17 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM11 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM6.5 9l4 5M15.5 9l-4 5M7 7l8 0',
  traditions: 'M5 19c0-8 6-14 14-14 0 8-6 14-14 14ZM5 19c3-3 6-5 9-7M9 15c2-2 5-3 7-3',
  launcher: 'M12 20V8M12 8l-4 4M12 8l4 4M5 20h14',
  'advisor-archive': 'M3 7h18v12H3ZM3 7l2-3h14l2 3M9 11h6',
  'star-map': 'M12 4v16M4 12h16M7 7l10 10M17 7 7 17',
  external: 'M4 9h12l-3-3M20 15H8l3 3',
  'time-corridor': 'M4 20 10 6h4l6 14M10 6l2 5 2-5M7 13h10',
  'material-workshop': 'M12 3l2.6 6.4L21 12l-6.4 2.6L12 21l-2.6-6.4L3 12l6.4-2.6Z',
  'plugin-market': 'M4 4h16v16H4ZM4 9h16M4 14h16M9 4v16M14 4v16',
  'component-market': 'M5 5h14v14H5ZM5 5l14 14M19 5 5 19',
  constitution: 'M12 3c2 3 1 5-1 6 2 1 4 0 4-2M12 3c-2 3-1 5 1 6-2 1-4 0-4-2M12 9v12M9 12c0-2 2-3 3-3s3 1 3 3M8 15c1 3 3 4 4 4s3-1 4-4',
  'carrier-editor': 'M12 3l9 9-9 9-9-9Z',
  crystal: 'M6 4h12l3 5-9 11-9-11ZM6 4l3 5h6l3-5M9 9 6 14l6 11 6-11-3-5',
  automation: 'M8 8a4 4 0 1 0 0 8M16 8a4 4 0 1 1 0 8M8 16c0-4 8-4 8-8',
  'transform-gallery': 'M12 12c-4-4-9-3-9 1 0 3 4 4 6 2M12 12c4-4 9-3 9 1 0 3-4 4-6 2M12 12v6',
  'home-replica': 'M4 11 12 4l8 7M6 10v9h12v-9M10 19v-5h4v5',
  'data-outflow': 'M5 21V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v17M16 21h2M13 12a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z',
  knowledge: 'M5 6h10l3 3v9H5ZM5 6l2-2h10l2 2M9 10v8M14 10v8',
}

// ---- 运行时覆盖层（超级自定义：个性化图标）----
// 用户可在「殿堂装修 / 风格包」里替换任一房间的字形。
// value 若为某个内置/自定义 svg path → 直接渲染；若为 emoji 字符串 → 当文本渲染。
// 覆盖层优先于内置表，卸载即失效（不落盘自动）。
const OVERRIDES = new Map<string, string>()

/** 注册房间字形覆盖（个性化图标）。override 可为 SVG path 或 emoji。 */
export function setRoomGlyphOverride(roomId: string, override: string): void {
  OVERRIDES.set(roomId, override)
}

/** 清除房间字形覆盖，恢复内置 / emoji 兜底。 */
export function clearRoomGlyphOverride(roomId: string): void {
  OVERRIDES.delete(roomId)
}

/**
 * 解析房间字形。
 * @returns 命中时返回 { d, isSvg:true }；否则 null（调用方应退化到 emoji）。
 */
export function getRoomGlyph(roomId: string): string | undefined {
  return OVERRIDES.get(roomId) ?? ROOM_GLYPHS[roomId]
}

/** 判断字符串是否为「SVG path 字形」（而非 emoji / 图片 URL）。 */
export function isSvgGlyph(value: string): boolean {
  // SVG path 通常以 M 指令开头，且不含常见 emoji 代理对 / 协议前缀。
  return /^[\sMm][\s\S]*$/.test(value) && !/^(https?:|data:)/.test(value)
}
