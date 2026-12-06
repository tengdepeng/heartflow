#!/usr/bin/env node
// ============================================================
// KV 键注册表闸门（颗粒度空档收口）
//
// 目标：把散落在 300+ 生产模块里的 hf:/ui: 字面量键纳入单一注册表。
// 规则：
//   1) 生产源码（排除 __tests__ / *.test.ts / audit）里出现的字面量键必须全部登记；
//   2) 注册表里不得保留源码已消失的陈旧键；
//   3) 动态键调用点只统计并输出，不伪造静态键（另行跟踪）。
//
// 用法：
//   node scripts/gates/check-kv-registry.mjs [--json] [--update-baseline]
//   --update-baseline 仅用于人工复核后重新生成注册表；默认 fail-closed。
// ============================================================

import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const SRC = path.join(ROOT, 'src')
const BASELINE = path.join(ROOT, 'scripts/gates/kv-registry.json')
const SCHEMA = 2
const KEY_BODY = '(?:hf|ui):[A-Za-z0-9_.-]+(?::[A-Za-z0-9_.-]+)*'
const KEY_RE = new RegExp(`'(${KEY_BODY})'|"(${KEY_BODY})"|\`(${KEY_BODY})\``, 'g')
const DYNAMIC_CALL_RE = /\b(?:storage\.)?(?:getKV|setKV|removeKV)\s*\(\s*([^'"`)][^,)]*)/g
const SOURCE_RE = /\.(?:ts|vue|js)$/

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name !== '__tests__' && entry.name !== 'audit') walk(full, out)
    } else if (SOURCE_RE.test(entry.name) && !/\.(?:test|spec)\./.test(entry.name)) {
      out.push(full)
    }
  }
  return out
}

function rel(file) {
  return path.relative(ROOT, file).split(path.sep).join('/')
}

function scan() {
  const keys = new Map()
  const dynamic = []
  for (const file of walk(SRC)) {
    const text = fs.readFileSync(file, 'utf8')
    const location = rel(file)
    for (const match of text.matchAll(KEY_RE)) {
      const key = match[1] ?? match[2] ?? match[3]
      if (!keys.has(key)) keys.set(key, new Set())
      keys.get(key).add(location)
    }
    for (const match of text.matchAll(DYNAMIC_CALL_RE)) {
      const expr = match[1].trim()
      if (!expr) continue
      dynamic.push({ file: location, expr: expr.slice(0, 80) })
    }
  }
  return {
    keys: [...keys.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, files]) => ({ key, files: [...files].sort() })),
    dynamic,
  }
}

const scanned = scan()
const built = {
  schema: SCHEMA,
  description: 'Heartflow 生产源码 hf:/ui: 字面量键与动态调用点注册表；由 check-kv-registry.mjs 生成',
  keys: scanned.keys,
  dynamic: scanned.dynamic,
}

if (process.argv.includes('--update-baseline')) {
  fs.writeFileSync(BASELINE, JSON.stringify(built, null, 2) + '\n', 'utf8')
  console.log(`registry updated: ${built.keys.length} keys / ${new Set(built.keys.flatMap(k => k.files)).size} files`)
  process.exit(0)
}

const checks = []
const check = (key, expected, measured, ok, detail = '') => {
  checks.push({ key, expected: String(expected), measured: String(measured), ok: Boolean(ok), detail })
}

let baseline = null
try {
  baseline = JSON.parse(fs.readFileSync(BASELINE, 'utf8'))
  check('registry_file', 'valid JSON', 'valid JSON', true)
} catch (err) {
  check('registry_file', 'valid JSON', 'missing/invalid', false, err instanceof Error ? err.message : String(err))
}

if (baseline) {
  check('registry_schema', SCHEMA, baseline.schema ?? null, baseline.schema === SCHEMA)
  const registered = new Set((baseline.keys ?? []).map((k) => k.key))
  const actual = new Set(scanned.keys.map((k) => k.key))
  const unregistered = [...actual].filter((k) => !registered.has(k))
  const stale = [...registered].filter((k) => !actual.has(k))
  check('unregistered_keys', 0, unregistered.length, unregistered.length === 0, unregistered.slice(0, 20).join(', '))
  check('stale_keys', 0, stale.length, stale.length === 0, stale.slice(0, 20).join(', '))
  check('key_count', registered.size, actual.size, registered.size === actual.size)

  // 动态调用点同样登记：新增或移除动态 getKV/setKV 都必须人工复核后更新基线。
  const sig = (d) => `${d.file}::${d.expr}`
  const registeredDynamic = new Set((baseline.dynamic ?? []).map(sig))
  const actualDynamic = new Set(scanned.dynamic.map(sig))
  const newDynamic = [...actualDynamic].filter((s) => !registeredDynamic.has(s))
  const staleDynamic = [...registeredDynamic].filter((s) => !actualDynamic.has(s))
  check('unregistered_dynamic', 0, newDynamic.length, newDynamic.length === 0, newDynamic.slice(0, 10).join(' | '))
  check('stale_dynamic', 0, staleDynamic.length, staleDynamic.length === 0, staleDynamic.slice(0, 10).join(' | '))
  check(
    'dynamic_call_sites',
    'tracked in registry',
    `${scanned.dynamic.length} sites`,
    true,
    scanned.dynamic.slice(0, 10).map(sig).join(' | '),
  )
}

const ok = checks.every((c) => c.ok)
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ ok, checks, summary: { keys: scanned.keys.length, dynamic: scanned.dynamic.length } }, null, 2))
} else {
  for (const c of checks) {
    console.log(`${c.ok ? 'OK  ' : 'FAIL'} ${c.key}: ${c.measured}${c.detail ? ` (${c.detail})` : ''}`)
  }
  console.log(`\n${ok ? 'PASS' : 'FAIL'} · ${scanned.keys.length} literal keys / ${new Set(scanned.keys.flatMap(k => k.files)).size} files / ${scanned.dynamic.length} dynamic call sites`)
}
process.exit(ok ? 0 : 1)
