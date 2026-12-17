#!/usr/bin/env node
// ============================================================
// 搜索回归闸门（2026-11-28 入库）
// ------------------------------------------------------------
// 起因：B2 加密搜索接线过程中出现过四个真实回归，全部是「改搜索时最容易
// 悄悄复发」的类型，因此把已验证的检查固化成一键门禁：
//   1) 前端接错文件（改到已删的 components/Astrolabe.vue，真机零效果）
//   2) getInvoke() 只缓存标志不缓存 Promise ⇒ 并发输入命中恒空
//   3) Rust snippet 直接吐顶层数组的原始 JSON ⇒ UI 显示不可读
//   4) 通用 SQL 可读 __hf_storage_envelope ⇒ 密文泄露
//
// 检查项：
//   W1 静态接线：真机组件 / 幕僚消费点 / 桥接并发修复 / 三条 B2 命令 /
//                snippet 提取分支 / SQL 信封闸门 / 死代码不复活
//   W2 前端回归：5 个测试文件 92 条（含 search-closed-loop 闭环产品检验）
//   W3 跨端等价（--wire）：Rust wire vectors + 前端真实实现双向验证 D1–D6
//
// 用法（在 frontend/ 或仓库任意目录）：
//   node scripts/gates/check-search-regression.mjs
//   node scripts/gates/check-search-regression.mjs --wire
//   npm run check:search            # 默认
//   npm run check:search:wire       # 含跨端 wire
//
// 退出码：0 = 全部通过；1 = 有硬失败
// ============================================================

import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

let ROOT = process.cwd()
if (!fs.existsSync(path.join(ROOT, 'package.json'))) {
  const fallback = path.resolve(ROOT, '../frontend/package.json')
  if (fs.existsSync(fallback)) {
    ROOT = path.dirname(fallback)
    process.chdir(ROOT)
  }
}

const TAURI = path.resolve(ROOT, '../src-tauri')
const readIf = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '')

const results = []
function check(code, label, ok, detail = '') {
  results.push({ code, label, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${code}] ${label}${detail ? ' — ' + detail : ''}`)
}

// ---------- W1 静态接线 ----------
console.log('\n== W1 静态接线 ==')

const astrolabeReal = path.join(ROOT, 'src/modules/astrolabe/Astrolabe.vue')
const astrolabeDead = path.join(ROOT, 'src/components/Astrolabe.vue')
const astrolabeText = readIf(astrolabeReal)
check('W1.1', '真机星盘组件接线 queryEncryptedHits', /await\s+queryEncryptedHits\(/.test(astrolabeText))
check('W1.2', '真机星盘组件渲染 encryptedHits 分组', /v-for="hit in encryptedHits"/.test(astrolabeText))
check('W1.3', '死代码 components/Astrolabe.vue 未复活', !fs.existsSync(astrolabeDead))

const advisorText = readIf(path.join(ROOT, 'src/stores/advisor.ts'))
check('W1.4', '幕僚 AI 分支消费 collectEncryptedKnowledge',
  /await\s+collectEncryptedKnowledge\(/.test(advisorText))

// getInvoke 已抽离到 engine/tauri-invoke.ts 以避免 storage 循环依赖；检查真实实现文件。
const invokeText = readIf(path.join(ROOT, 'src/engine/tauri-invoke.ts'))
const cachedPromise = /let\s+invokePromise\s*:\s*Promise<[^>]+>\s*\|\s*null\s*=\s*null/.test(invokeText)
  && /if\s*\(!invokePromise\)/.test(invokeText)
  && /invokePromise\s*=\s*import\(/.test(invokeText)
  && /return\s+invokePromise\b/.test(invokeText)
check('W1.5', 'getInvoke 缓存 Promise（并发输入竞态修复）', cachedPromise)

const libText = readIf(path.join(TAURI, 'src/lib.rs'))
for (const [code, cmd] of [
  ['W1.6', 'cmd_encrypted_index_search'],
  ['W1.7', 'cmd_encrypted_index_stats'],
  ['W1.8', 'cmd_encrypted_graph_metrics'],
]) {
  check(code, `Rust 命令已注册：${cmd}`, libText.includes(cmd))
}

const indexText = readIf(path.join(TAURI, 'src/index.rs'))
check('W1.9', 'snippet 顶层数组提取分支存在',
  /else if let Some\(arr\) = val\.as_array\(\)/.test(indexText) &&
  /extract_searchable_text\(&raw\)/.test(indexText))
check('W1.10', 'snippet 数组分支有回归测试锁定',
  /extract_searchable_text\(raw\)/.test(indexText) && /产品检验发现/.test(indexText))

const guardText = readIf(path.join(TAURI, 'src/sql_guard.rs'))
const storageText = readIf(path.join(TAURI, 'src/storage.rs'))
check('W1.11', 'SQL 信封闸门 fail-closed 且被调用',
  /pub fn gate_no_envelope_read/.test(guardText) &&
  /gate_no_envelope_read\(&query\)/.test(storageText))

// ---------- W2 前端回归 ----------
console.log('\n== W2 前端回归（vitest） ==')

const TEST_FILES = [
  'src/modules/encrypted-search/__tests__/encrypted-search.test.ts',
  'src/modules/encrypted-search/__tests__/search-closed-loop.test.ts',
  'src/modules/astrolabe/__tests__/Astrolabe.test.ts',
  'src/engine/__tests__/tauri-bridge.test.ts',
  'src/stores/advisor.test.ts',
]
const missing = TEST_FILES.filter((f) => !fs.existsSync(path.join(ROOT, f)))
check('W2.0', '5 个回归测试文件齐备', missing.length === 0, missing.join(', '))

const vitestEntry = path.join(ROOT, 'node_modules/vitest/vitest.mjs')
if (fs.existsSync(vitestEntry)) {
  // Windows 的 node_modules/.bin/* 是 shim，直接 spawn 在部分环境拿不到退出码；
  // 统一用当前 Node 解释器跑 mjs 入口，跨平台稳定。
  const run = spawnSync(process.execPath, [vitestEntry, 'run', ...TEST_FILES, '--no-file-parallelism'], {
    cwd: ROOT,
    stdio: 'inherit',
  })
  check('W2.1', '前端搜索回归测试全部通过', run.status === 0,
    run.status === 0 ? '92 tests' : `vitest exit ${run.status}${run.error ? ' ' + run.error.message : ''}`)
} else {
  check('W2.1', 'vitest 可用', false, '未找到 node_modules/vitest/vitest.mjs，请先 npm install')
}

// ---------- W3 跨端等价（可选） ----------
const wantWire = process.argv.includes('--wire')
if (wantWire) {
  console.log('\n== W3 跨端 wire 等价 ==')
  const esbuild = path.join(ROOT, 'node_modules/esbuild/bin/esbuild')
  const auditDir = path.join(ROOT, 'audit')
  const vectors = path.join(auditDir, '_gate_wire_vectors.json')
  const probes = [
    ['src/modules/safety/vault-cipher.ts', 'vault_cipher_probe.mjs'],
    ['src/modules/safety/storage-encryption.ts', 'storage_envelope_probe.mjs'],
  ]

  let ok = fs.existsSync(esbuild)
  if (ok) {
    for (const [src, out] of probes) {
      const r = spawnSync(process.execPath, [esbuild, src, '--bundle', '--format=esm', '--platform=node',
        '--outfile=' + path.join(auditDir, out)], { cwd: ROOT, stdio: 'inherit' })
      if (r.status !== 0) ok = false
    }
  }
  check('W3.0', '前端真实实现探针生成', ok)

  if (ok) {
    const out = fs.openSync(vectors, 'w')
    const r = spawnSync('cargo', ['run', '--offline', '--bin', 'wire_vectors'], {
      cwd: TAURI,
      stdio: ['ignore', out, 'inherit'],
      encoding: 'utf8',
    })
    fs.closeSync(out)
    check('W3.1', 'Rust wire 向量生成', r.status === 0, `exit ${r.status}`)
    if (r.status === 0) {
      const v = spawnSync(process.execPath,
        [path.join(auditDir, 'verify_wire_vectors.mjs'), vectors],
        { cwd: ROOT, stdio: 'inherit' })
      check('W3.2', '跨端 wire D1–D6 双向验证', v.status === 0, `exit ${v.status}`)
    }
  }
} else {
  console.log('\n== W3 跨端 wire 等价：跳过（加 --wire 或 npm run check:search:wire 开启）==')
}

// ---------- 汇总 ----------
const failed = results.filter((r) => !r.ok)
console.log(`\n搜索回归闸门：${results.length - failed.length}/${results.length} 通过`)
if (failed.length) {
  console.log('失败项：' + failed.map((r) => `${r.code} ${r.label}`).join('；'))
  process.exit(1)
}
console.log('搜索回归闸门通过。')
