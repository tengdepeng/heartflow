// ============================================================
// QA 专用 vitest 配置：在标准配置基础上多挂一个「时钟前移」setup。
// 与 vite.config.ts 的 test 段保持逐项一致（除 setupFiles），
// 保证两次运行的差异**只能**归因于时钟偏移。
// ============================================================
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'
import { cpus } from 'os'

const maxThreads = Math.max(4, cpus().length - 2)

export default defineConfig({
  plugins: [vue()],
  resolve: { alias: { '@': resolve(process.cwd(), 'src') } },
  test: {
    environment: 'happy-dom',
    setupFiles: ['./src/test/setup.ts', './scripts/qa-probes/qa-date-shift.ts'],
    include: ['src/**/*.{test,spec}.{ts,js}'],
    globals: true,
    globalStubs: { RouterLink: true, RouterView: true },
    testTimeout: 30000,
    pool: 'threads',
    maxThreads,
    minThreads: 4,
  },
})
