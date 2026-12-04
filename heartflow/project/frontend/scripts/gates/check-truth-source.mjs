#!/usr/bin/env node
// ============================================================
// 单一真源一致性闸门（v23 · 真码冻结版）
//
// 起因（2026-12-04 真源收口）：
//   房间/路由/宪法/借鉴/对外房数等可数事实散落在多份历史报告里，
//   各报告自带「最新口径见 X / 本节口径为准」的竞争性声明，同一指标出现
//   多个"权威"数字。v23 冻结唯一权威表（§二），本闸门把声明值与真码实测
//   对冲，任何漂移 fail closed（exit 1）。
//
// 检查项（硬失败，exit 1）：
//   S1 v23 缺失 / §二解析失败 / 机器键不全（绝不默认值兜底）
//   S2 任一实测 ≠ v23 声明
//   S3 派生不一致（visible ≠ nodes − dedup；台账上盘+就绪 ≠ 43）
//   S4 对外口径仍 80（README/BOOTSTRAP 全文「N 间可自定 / N 个房间 / N 间房」任一 ≠ room_nodes；0 命中也 FAIL）
//   S5 6 份报告缺 v23 指向或仍残留竞争性声明
//   S6 台账仍「草案/待审」
//   S7 宪法内核 ID 集合被改（≠ {core-local-private, core-super-custom}）
//
// 刻意不提供 --update-baseline：冻结值必须人工改、人工复核。
// 数字只在 v23 存一份——本脚本从 §二表格解析 expected，绝不写死 81/56/43。
//
// 用法：node scripts/gates/check-truth-source.mjs [--json]
// 退出码：0 = 通过；1 = 任一硬失败
// ============================================================

import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const SRC = path.join(ROOT, 'src')
const TRUTH = path.join(ROOT, '../../../各类文件/蓝图/蓝图23-真码冻结版.md')
const LEDGER = path.join(ROOT, '../../../借鉴分析/借鉴落地台账.md')
const README = path.join(ROOT, '../../README.md')
const BOOTSTRAP = path.join(ROOT, '../../docs/BOOTSTRAP.md')
const DOCS = path.join(ROOT, '../../docs')

const KEYS = [
  'room_nodes', 'room_paths', 'dedup', 'visible', 'routes',
  'constitution_core', 'constitution_elastic', 'four_diagnosis_enabled',
  'reference_items', 'external_claim',
]
const REPORTS = [
  '蓝图v22-真码同步.md',
  '房间完整度分析-2026-11-30.md',
  '心流工坊-产品深度解读与行动方案-2026-11-25.md',
  '项目架构与蓝图分析-2026-10-24.md',
  '全面复查架构评审-2026-12-01.md',
  '全面审查-产品完整度-2026-12-02.md',
]
const CORE_IDS = ['core-local-private', 'core-super-custom']
const COMPETING = [
  /本节口径为准/,
  /最新口径见/,
  /以本文件为准/,
  /以本节为准/,
  /最新口径以本节为准/,
  /当前口径见\s*`docs\//,
  /以本次校正为准/,
  /需同步为\s*64\s*\/\s*16/,
  /已变更未更新/,
  /可择机改/,
]

const readIf = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null)

const checks = []
const check = (key, expected, measured, ok, detail = '') => {
  checks.push({ key, expected: String(expected), measured: String(measured), ok: Boolean(ok), detail })
}

if (process.argv.includes('--update-baseline')) {
  console.error('本闸门不支持 --update-baseline：冻结值必须人工修改 v23 §二并人工复核。')
  process.exit(1)
}

// ---------- S1: 解析 v23 §二（唯一 expected 来源） ----------
const truthText = readIf(TRUTH)
const expected = {}
if (truthText === null) {
  check('v23_file', 'exists', 'missing', false, TRUTH)
} else {
  check('v23_file', 'exists', 'readable', true, path.relative(ROOT, TRUTH))
  const rowRe = /^\|\s*(room_nodes|room_paths|dedup|visible|routes|constitution_core|constitution_elastic|four_diagnosis_enabled|reference_items|external_claim)\s*\|\s*[^|]+\|\s*(\d+|false)\s*\|/gm
  for (const m of truthText.matchAll(rowRe)) expected[m[1]] = m[2]
  const scopeLine = '本文是 Heartflow 可数工程事实的唯一权威来源'
  const hasScope = truthText.includes(scopeLine)
  check('v23_scope', 'single-source declaration', hasScope ? 'present' : 'missing', hasScope)
}
const keysComplete = KEYS.every((k) => Object.prototype.hasOwnProperty.call(expected, k))
check('v23_keys', `${KEYS.length} keys`, `${Object.keys(expected).length} keys`, keysComplete, '机器键不全则 fail closed')

// ---------- 真码实测（纯 JS 正则，跨平台，不依赖 shell） ----------
const rgText = readIf(path.join(SRC, 'engine/room-graph.ts')) || ''
const ctText = readIf(path.join(SRC, 'stores/constitution.ts')) || ''
const rtText = readIf(path.join(SRC, 'router/index.ts')) || ''

// 动态定位块：从含 marker 的行到首个满足 closeRe 的顶格闭合行
function sliceBlock(text, marker, closeRe) {
  const lines = text.split(/\r?\n/)
  const start = lines.findIndex((line) => line.includes(marker))
  if (start < 0) return null
  for (let i = start + 1; i < lines.length; i++) {
    if (closeRe.test(lines[i])) return lines.slice(start + 1, i).join('\n')
  }
  return null
}

const rgBlock = sliceBlock(rgText, 'const ROOM_GRAPH', /^\}$/)
const dedupBlock = sliceBlock(rgText, 'const DEDUPED_ROOM_IDS', /^\]\)$/)

const measured = {
  room_nodes: rgBlock ? (rgBlock.match(/^[\t ]+id: '/gm) || []).length : null,
  room_paths: rgBlock ? (rgBlock.match(/path: '/g) || []).length : null,
  dedup: dedupBlock ? (dedupBlock.match(/'[a-z-]+'/g) || []).length : null,
  routes: rtText.split(/\r?\n/).filter((line) => /path: '\//.test(line)).length,
  constitution_core: (ctText.match(/id: 'core-/g) || []).length,
  constitution_elastic: (ctText.match(/id: 'elastic-/g) || []).length,
  visible: null,
  four_diagnosis_enabled: null,
  reference_items: null,
  external_claim: null,
}
measured.visible = measured.room_nodes !== null && measured.dedup !== null
  ? measured.room_nodes - measured.dedup
  : null

// 四诊第 58 条：条文块内必须 enabled: false
const fdIdx = ctText.indexOf("id: 'elastic-four-diagnosis-hint'")
const fdEnd = fdIdx >= 0 ? ctText.indexOf('\n  },', fdIdx) : -1
const fdBlock = fdIdx >= 0 ? ctText.slice(fdIdx, fdEnd > fdIdx ? fdEnd : fdIdx + 1200) : ''
measured.four_diagnosis_enabled = fdBlock && /enabled:\s*false/.test(fdBlock) ? 'false' : 'true'

// 内核 ID 集合（语义不变量，非可数冻结值）
const coreIds = [...ctText.matchAll(/id: '(core-[^']+)'/g)].map((m) => m[1]).sort()

// 借鉴台账：42 已上盘 + 1 引擎就绪 = 43；声明值必须与实测一致
const ledgerText = readIf(LEDGER)
let up = -1
let ready = -1
let declaredUp = -1
let declaredReady = -1
if (ledgerText !== null) {
  up = (ledgerText.match(/\| 已上盘 \|/g) || []).length
  ready = (ledgerText.match(/\| 引擎就绪 \|/g) || []).length
  measured.reference_items = up + ready
  const decl = /已上盘\s*(\d+)\s*\/\s*引擎就绪\s*(\d+)/.exec(ledgerText)
  if (decl) {
    declaredUp = Number(decl[1])
    declaredReady = Number(decl[2])
  }
}

// 对外房数：README / BOOTSTRAP 的「安放在 (\d+) 间」
const readClaim = (p) => {
  const text = readIf(p)
  if (text === null) return null
  const m = /安放在\s*(\d+)\s*间/.exec(text)
  return m ? Number(m[1]) : null
}
const claimReadme = readClaim(README)
const claimBootstrap = readClaim(BOOTSTRAP)
measured.external_claim = claimReadme

// 全量房数表述：README/BOOTSTRAP 是门面文档，不该有历史快照，
// 全文所有「N 间可自定 / N 个房间 / N 间房」都必须等于 v23 room_nodes；0 命中也 FAIL。
const claimAllRe = /(\d+)\s*(?:间可自定|个房间|间房)/g
const allClaims = []
for (const [label, p] of [['README', README], ['BOOTSTRAP', BOOTSTRAP]]) {
  const text = readIf(p)
  if (text === null) continue
  for (const m of text.matchAll(claimAllRe)) {
    allClaims.push({ file: label, raw: m[0], value: Number(m[1]) })
  }
}

// ---------- S2: 逐键比对 ----------
for (const key of KEYS) {
  const exp = expected[key]
  const got = measured[key]
  check(key, exp === undefined ? '<v23>' : exp, got === null ? 'unavailable' : got,
    exp !== undefined && got !== null && String(got) === String(exp))
}

// ---------- S3: 派生一致性 ----------
const n = Number(measured.room_nodes)
const d = Number(measured.dedup)
const derivedVisible = Number.isFinite(n) && Number.isFinite(d) ? n - d : null
check('derived_visible', expected.visible === undefined ? '<v23>' : expected.visible,
  derivedVisible === null ? 'unavailable' : derivedVisible,
  derivedVisible !== null && String(derivedVisible) === String(expected.visible))
check('v23_visible_arithmetic', `${expected.room_nodes} - ${expected.dedup}`,
  expected.visible === undefined ? '<v23>' : expected.visible,
  Number(expected.room_nodes) - Number(expected.dedup) === Number(expected.visible))
check('ledger_sum', `${up}+${ready}`, expected.reference_items === undefined ? '<v23>' : expected.reference_items,
  up > 0 && ready > 0 && up + ready === Number(expected.reference_items))
check('ledger_declared', `${declaredUp}/${declaredReady}`, `${up}/${ready}`,
  declaredUp === up && declaredReady === ready)
const ledgerClean = ledgerText !== null && !/草案|待审|待滕审核|待滕拍板/.test(ledgerText)
check('ledger_status', 'no 草案/待审', ledgerClean ? 'clean' : 'stale', ledgerClean)

// ---------- S4/S7: 对外口径与内核 ID ----------
const badClaims = allClaims.filter((c) => c.value !== Number(expected.room_nodes))
const claimsOk = allClaims.length > 0 && badClaims.length === 0 && expected.room_nodes !== undefined
check('external_all_claims', `all = ${expected.room_nodes === undefined ? '<v23>' : expected.room_nodes} (>0 hits)`,
  `${allClaims.length} hits${badClaims.length ? ', bad: ' + badClaims.map((c) => `${c.file}:${c.raw}`).join(',') : ''}`,
  claimsOk)
check('external_readme', expected.room_nodes === undefined ? '<v23>' : expected.room_nodes,
  claimReadme === null ? 'unreadable' : claimReadme,
  claimReadme !== null && String(claimReadme) === String(expected.room_nodes))
check('external_bootstrap', expected.room_nodes === undefined ? '<v23>' : expected.room_nodes,
  claimBootstrap === null ? 'unreadable' : claimBootstrap,
  claimBootstrap !== null && String(claimBootstrap) === String(expected.room_nodes))
check('external_vs_v23', expected.external_claim === undefined ? '<v23>' : expected.external_claim,
  claimReadme === null ? 'unreadable' : claimReadme,
  claimReadme !== null && String(claimReadme) === String(expected.external_claim))
const coreOk = coreIds.length === 2 && coreIds.every((id, i) => id === CORE_IDS[i])
check('core_ids', CORE_IDS.join(','), coreIds.length ? coreIds.join(',') : 'unavailable', coreOk)

// ---------- S5: 6 份报告指向与竞争性声明 ----------
for (const name of REPORTS) {
  const text = readIf(path.join(DOCS, name))
  if (text === null) {
    check(`pointer:${name}`, 'v23 + 口径声明', 'missing', false)
    check(`competing:${name}`, 'none', 'unreadable', false)
    continue
  }
  const hasPointer = text.includes('蓝图23-真码冻结版.md')
  const hasTemplate = text.includes('口径声明（2026-12-04）')
  check(`pointer:${name}`, 'v23 + 口径声明',
    `${hasPointer ? 'v23' : 'none'}/${hasTemplate ? 'template' : 'none'}`, hasPointer && hasTemplate)
  const hits = COMPETING.filter((re) => re.test(text)).map((re) => re.source)
  check(`competing:${name}`, 'none', hits.length ? hits.join(' | ') : 'none', hits.length === 0)
}

// ---------- 输出 ----------
const json = process.argv.includes('--json')
const ok = checks.every((c) => c.ok)
if (json) {
  console.log(JSON.stringify({ ok, expected, measured, checks }, null, 2))
} else {
  console.log('单一真源一致性闸门 · v23（expected 仅来自 v23 §二）')
  console.log('key | expected | measured | OK/FAIL')
  console.log('--- | --- | --- | ---')
  for (const c of checks) {
    console.log(`${c.key} | ${c.expected} | ${c.measured} | ${c.ok ? 'OK' : 'FAIL'}${c.detail ? ' — ' + c.detail : ''}`)
  }
  const failed = checks.filter((c) => !c.ok).length
  console.log(failed === 0 ? '✓ 全部与 v23 一致' : `✗ ${failed} 项不一致`)
}
process.exit(ok ? 0 : 1)
