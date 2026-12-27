/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { resolve } from "path";
import { cpus } from "os";
import { readFileSync, writeFileSync } from "node:fs";

// PWA Service Worker 缓存版本戳：构建完成后把 public/sw.js 中的占位符替换为本次构建时间，
// 保证每次发版 activate 时清理旧壳缓存。仅在真正 build 时执行；dev 下不注册 SW。
function pwaBuildStampPlugin() {
  let buildId = "";
  let swPath = resolve(__dirname, "dist/sw.js");
  return {
    name: "heartflow-pwa-build-stamp",
    apply: "build" as const,
    configResolved(config) {
      buildId = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
      swPath = resolve(config.root, config.build.outDir, "sw.js");
    },
    closeBundle() {
      try {
        const src = readFileSync(swPath, "utf8");
        const stamped = src.replace(/const BUILD_ID = ['"]__HF_BUILD_ID__['"]/, `const BUILD_ID = '${buildId || String(Date.now())}'`);
        writeFileSync(swPath, stamped, "utf8");
      } catch (err) {
        console.warn("[pwa] 写入 sw.js 构建戳失败：", err);
      }
    },
  };
}

const host = process.env.TAURI_DEV_HOST;
// ⚠️ 实测：全量 vitest 在 `maxThreads:16`（= 本机 16 逻辑核满配）下，叠加并发进程抢 CPU
// 会膨胀 5~7 倍 ⇒ 重型 view 用例偶发 timeout 假红（2026-10-14 全量 6 文件 7 条）。
// 自适应预留 2 核给 OS + 并发进程，避免与其它进程抢满 CPU 造成超订抖动。
// 若 CI/concurrent 负载更重，可改为 `Math.max(4, Math.floor(cpus().length / 2))` 用半核。
const maxThreads = Math.max(4, cpus().length - 2);

// https://vite.dev/config/
export default defineConfig(async () => ({
  plugins: [vue(), pwaBuildStampPlugin()],

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. 基础端口 1001；被占用时自动顺延（1002 → 1003 → …），不再硬失败。
  //    Tauri 链路走 scripts/tauri-dev.mjs + find-port.mjs 先行探测，再用 --port 显式传入并回写 devUrl，
  //    所以关掉 strictPort 不影响 tauri dev。需要改起点时用 VITE_DEV_PORT。
  server: {
    port: Number(process.env.VITE_DEV_PORT) || 1001,
    strictPort: false,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching the backend directory
      ignored: ["**/project/backend/**"],
    },
  },
  // 项目无 postcss.config.* / package.json#postcss；不置空会让 Vite 每次首请求
  // 走 postcss-load-config 向上扫描，实测 index.html 内联 <style> 转换卡 40+s（首页进不去）。
  css: { postcss: {} },
  resolve: {
    alias: {
      "@": resolve(__dirname, "src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          // 只拆「常驻且极少变动」的框架运行时：业务代码迭代时 vendor hash 不变 ⇒ 长期缓存命中。
          // three/pdf 已由动态 import() 自动拆为懒加载独立 chunk（index.html 无 preload），
          // 手动指定它们零收益且有破坏懒加载边界的风险，故不在此处理。
          const p = id.replace(/\\/g, "/");
          if (
            p.includes("/node_modules/vue/") ||
            p.includes("/node_modules/@vue/") ||
            p.includes("/node_modules/vue-router/") ||
            p.includes("/node_modules/pinia/")
          ) {
            return "vendor-vue";
          }
        },
      },
    },
  },
  test: {
    environment: "happy-dom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,js}"],
    // happy-dom 没 Vue Router，全局 stub RouterLink/RouterView 消除 77 个 pre-existing 失败
    // （Study.test.ts 49 + Rest.test.ts 27 + Constitution.test.ts 1）
    globals: true,
    globalStubs: { RouterLink: true, RouterView: true },
    // ⚠️ 原为 15000。实测四个重型 view 用例**单跑（无争抢）**最慢仅 2.8s
    // （HomeSpace 首条除外，已单独预热），但全量 16 线程 + 并发进程抢 CPU 时
    // 会膨胀 5~7 倍顶穿 15s ⇒ 偶发假红（2026-10-14 全量 6 文件 7 条 timeout）。
    // 抬到 30s 给负载抖动留余量；真卡死的用例仍会在 30s 内报错，不会掩盖挂死。
    testTimeout: 30000,
    // 测试文件数量多，采用 threads 持久线程池复用线程，避免 forks 池每文件孵化新进程、
    // 重导整模块图带来的累积开销，显著压缩全量墙钟时间。
    // Vitest 4 起 pool 选项提升到顶层且已移除 test.poolOptions，maxThreads/minThreads 须置于顶层。
    pool: "threads",
    maxThreads,
    minThreads: 4,
    coverage: {
      provider: "v8",
      reporter: ["text", "text-summary", "html"],
      reportsDirectory: "./coverage",
      include: ["src/**/*.{ts,vue}"],
      exclude: [
        "src/**/*.test.ts",
        "src/**/*.spec.ts",
        "src/**/__tests__/**",
        "src/types/**",
        "src/**/*.d.ts",
      ],
      thresholds: {
        statements: 50,
        branches: 40,
        functions: 45,
        lines: 50,
      },
    },
  },
}));
