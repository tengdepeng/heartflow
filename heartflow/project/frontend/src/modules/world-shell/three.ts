// ============================================================
// 世界壳 · 3D 壳类导出入口（显式引入 three.js）
// ============================================================
// ★ 本入口**会**静态引入 three.js（three.module.js 1304KB raw / 258KB gzip）。
//   用途仅为「直接拿 3D 壳类」的少数场景（如测试、未来的自定义壳扩展）。
//   首屏路径**不得**经由本入口 ⇒ world-shell 桶（index.ts）不再静态 re-export 3D 壳，
//   改由 ensureShellRegistered() 按需动态 import（2026-11-25 移动端性能收口）。
//
//   单独成文件的意义：让「谁引入了 three.js」在依赖图上**显式可见**，
//   避免有人从桶文件间接把 three.js 拖回首屏。

export { Courtyard3DShell } from './courtyard-3d'
export { Stars3DShell } from './stars-3d'
