#!/usr/bin/env node
/**
 * 跨域回响 · P2 证伪实验 · 符号检验判定脚本（零依赖，离线可跑）
 *
 * 用法：node p2-sign-test.mjs [record.csv]
 *       默认读取与本脚本同目录的 p2-experiment-record.csv
 *
 * 输入列：id,form,enabled,s1,s2,s3,s3_empty,q1_guessed,q2_spotted,note
 *   form 取值：A=标准版（S1/S3 关联在左、S2 关联在右）
 *              B=镜像版（S1/S3 关联在右、S2 关联在左）
 *              （空=兼容旧数据，按 A 处理）
 *   s1/s2/s3 取值：A=选甲组(左), B=选乙组(右), T=说不准（空=未作答）
 *   s3_empty=1：受试者在 S3 切到空态档，该场景无配对结果 → 判为未作答，忽略 s3 值
 *   enabled=1 才计入；q1_guessed/q2_spotted=1 标记为"疑似猜中假设"（敏感性分析用）
 *
 * ─────────────────────────────────────────────────────────────────────
 * 为什么需要 form 列（受试者间平衡 / between-subject counterbalancing）：
 * 标准版关联组在 3 场景里出现"左2右1"。若受试者有左起首因效应（总选左边甲组），
 * 旧脚本会把它净成 +1 → 误判"关联有用"（假阳性→错误立项）。
 * 镜像版把左右全翻转，"总选甲"者净成 -1。两组各半 → 位置偏好在群体层面抵消；
 * 而真正读内容、每次都选关联组的人，两版均净 +1，不受影响。
 * 这是实验设计修正，不是判定口径的事后放宽；见协议 §4.1 与变更记录。
 * ─────────────────────────────────────────────────────────────────────
 *
 * 甲乙→机制映射（按 form 翻转；不可数"甲赢次数"！）：
 *   标准版 A: S1 甲=关联 / S2 甲=基线 / S3 甲=关联
 *   镜像版 B: S1 甲=基线 / S2 甲=关联 / S3 甲=基线
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const CSV = process.argv[2] || join(HERE, 'p2-experiment-record.csv')

// ---------- CSV 解析（处理 BOM / 空格 / 空字段） ----------
function parseCSV(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim())
  const head = lines.shift().split(',').map(s => s.trim())
  return lines.map(l => {
    const cells = l.split(',').map(s => s.trim())
    const o = {}
    head.forEach((k, i) => { o[k] = cells[i] ?? '' })
    return o
  })
}

// ---------- 精确二项分布：P(X>=k | X~Bin(n,0.5)) ----------
function binTailGE(n, k) {
  if (k <= 0) return 1
  if (k > n) return 0
  let sum = 0
  for (let i = k; i <= n; i++) sum += comb(n, i)
  return sum / Math.pow(2, n)
}
function comb(n, k) {
  if (k < 0 || k > n) return 0
  k = Math.min(k, n - k)
  let r = 1
  for (let i = 1; i <= k; i++) r = r * (n - k + i) / i
  return Math.round(r) // n≤12，浮点误差可忽略
}
// 双尾符号检验：p = 2 * P(X >= max(n+,n-))，封顶 1
function signTest(nPos, nNeg) {
  const n = nPos + nNeg
  if (n === 0) return { n: 0, p: null, note: '无有效符号样本' }
  const k = Math.max(nPos, nNeg)
  const p = Math.min(1, 2 * binTailGE(n, k))
  return { n, k, p: +p.toFixed(4) }
}

// ---------- 按 form 的 A/B → 机制映射 ----------
const MAPS = {
  A: { // 标准版：S1/S3 甲=关联，S2 甲=基线
    s1: { A: +1, B: -1, T: 0 },
    s2: { A: -1, B: +1, T: 0 },
    s3: { A: +1, B: -1, T: 0 }
  },
  B: { // 镜像版：S1/S3 甲=基线，S2 甲=关联（标准版左右全翻转）
    s1: { A: -1, B: +1, T: 0 },
    s2: { A: +1, B: -1, T: 0 },
    s3: { A: -1, B: +1, T: 0 }
  }
}

// ---------- 逐人映射 ----------
function scorePerson(row) {
  const form = row.form || 'A'
  const map = MAPS[form]
  if (!map) return null // 未知 form → 上层判为无效
  const scenes = ['s1', 's2', 's3'].filter(s =>
    !(s === 's3' && row.s3_empty === '1') // 空态场景无配对结果 → 未作答
  )
  const signs = scenes.map(scene => {
    const v = map[scene][row[scene]]
    return v === undefined ? null : v // null=未作答
  }).filter(v => v !== null)
  const rel = signs.filter(v => v === +1).length
  const base = signs.filter(v => v === -1).length
  const tie = signs.filter(v => v === 0).length
  // 位置偏好诊断：只看"选了哪一侧"，不看机制
  const answered = scenes.map(scene => row[scene]).filter(v => v === 'A' || v === 'B' || v === 'T')
  const nJia = answered.filter(v => v === 'A').length
  const nYi = answered.filter(v => v === 'B').length
  const nTie = answered.filter(v => v === 'T').length
  const unilateral = answered.length >= 2 && (nJia === answered.length || nYi === answered.length)
  return {
    form, rel, base, tie, net: rel - base, scenes: signs.length,
    nJia, nYi, nTie, unilateral, side: nJia > nYi ? '甲' : nYi > nJia ? '乙' : '—'
  }
}

// ---------- 主流程 ----------
const rows = parseCSV(readFileSync(CSV, 'utf8'))
const withId = rows.filter(r => r.id)
const invalid = withId.filter(r => {
  if (r.enabled !== '1') return true
  const f = r.form || 'A'
  return !MAPS[f]
})
const valid = withId.filter(r => r.enabled === '1' && MAPS[r.form || 'A'])

function tally(pool) {
  let pos = 0, neg = 0, flat = 0, ties = 0, totalScenes = 0
  let uni = 0, nJia = 0, nYi = 0
  const formCount = { A: 0, B: 0 }
  const per = []
  for (const r of pool) {
    const s = scorePerson(r)
    totalScenes += s.scenes
    ties += s.tie
    nJia += s.nJia; nYi += s.nYi
    if (s.unilateral) uni++
    formCount[s.form]++
    if (s.net > 0) { pos++; per.push({ id: r.id, form: s.form, net: s.net, dir: '关联胜' }) }
    else if (s.net < 0) { neg++; per.push({ id: r.id, form: s.form, net: s.net, dir: '基线胜' }) }
    else flat++
  }
  const sig = signTest(pos, neg)
  const tieRate = totalScenes ? ties / totalScenes : null
  return {
    nPersons: pool.length, nPos: pos, nNeg: neg, nFlat: flat,
    tieRate: tieRate == null ? null : +tieRate.toFixed(3),
    ...sig, per,
    positionBias: {
      formCount,
      unilateralCount: uni,
      unilateralRate: pool.length ? +(uni / pool.length).toFixed(3) : null,
      jiaRate: (nJia + nYi) ? +(nJia / (nJia + nYi)).toFixed(3) : null,
      note: '单边受试者（连续选同一侧）在标准版/镜像版中符号相反，分组平衡后互相抵消；此处仅供诊断，不作事后剔除。'
    }
  }
}

const full = tally(valid)
// 敏感性分析：排除疑似猜中假设的样本（q1_guessed=1 或 q2_spotted=1）
const clean = valid.filter(r => r.q1_guessed !== '1' && r.q2_spotted !== '1')
const excluded = valid.filter(r => r.q1_guessed === '1' || r.q2_spotted === '1').map(r => r.id)
const sens = tally(clean)

// ---------- 平衡诊断：两版是否都用了 ----------
function balanceWarn(t) {
  const { A, B } = t.positionBias.formCount
  if (A === 0 || B === 0) {
    return 'WARN: 只使用了单一版本（' + (A ? '标准版' : '镜像版') + '），受试者间平衡未生效，位置偏好无法抵消——结果不可用于立项。'
  }
  const ratio = Math.min(A, B) / Math.max(A, B)
  if (ratio < 0.5) return 'WARN: 两版人数失衡（' + A + ':' + B + '），平衡效力下降，建议补足至接近 1:1。'
  return 'OK: 两版人数接近平衡，位置偏好在群体层面可抵消。'
}

// ---------- 裁决（对齐协议 §7，规则实验前锁定） ----------
// 版本平衡是【前置硬门槛】，对所有结论一视同仁（不只在 PASS_GATE1 时兜底）：
// 单版数据无论算出 PASS_GATE1 / STRONG_REFUTE / NOT_PROVEN，都不得据以做产品裁决。
// 原因：单版无法排除位置偏好假阳性——左偏好在标准版被误读成"关联有用"（错误立项），
// 在镜像版被误读成"基线有用"（错误砍掉方向）。两个方向都是错误决策，必须同等拦截。
function balanceGuard(t) {
  const { A, B } = t.positionBias.formCount
  if (A === 0 || B === 0) {
    return {
      code: 'INVALID',
      text: '仅使用单一版本（' + (A ? '标准版' : '镜像版') + '），受试者间平衡未生效，无法排除位置偏好假阳性——无论结论方向，结果一律无效。请按协议 §4.1 两版各半重跑。'
    }
  }
  const ratio = Math.min(A, B) / Math.max(A, B)
  if (ratio < 0.5) {
    return {
      code: 'INVALID',
      text: '两版人数严重失衡（' + A + ':' + B + '，超过 2:1），位置偏好无法充分抵消，结果无效：补足至接近 1:1 再重跑。'
    }
  }
  return null
}

function verdict(t) {
  // 顺序：先诊断"受试者能否区分"（区分度），再诊断"人够不够"（效力）。
  if (t.tieRate != null && t.tieRate > 0.30) return { code: 'INVALID', text: '说不准比例>30%，区分度不足，实验无效：需重设计而非下结论（不是招募人数问题）。' }
  if (t.p === null) return { code: 'INVALID', text: '无有效符号样本，无法判定。' }
  if (t.n < 8) return { code: 'INVALID', text: '有效符号样本<8，统计效力不足，结果无效：不裁决，补足样本后重跑。' }
  if (t.p < 0.05 && t.nPos > t.nNeg) return { code: 'PASS_GATE1', text: '关联显著净胜（p<0.05，方向为关联）：进入第 4 周撤离实验（P5 留存因果）这道门，仍过关才立项。' }
  if (t.p < 0.05 && t.nNeg > t.nPos) return { code: 'STRONG_REFUTE', text: '基线显著净胜（p<0.05，方向相反）：关联配对有负价值，强证伪，砍掉跨域方向。' }
  return { code: 'NOT_PROVEN', text: 'p≥0.05，关联未显著优于基线：不立项内核，降级为"可发现性收尾"（统一已有零件入口，不做跨域新算法）。' }
}

// 数据质量前置门槛：重复编号 = 同一受试者被计入两次（或两人共号），身份不可靠。
// 无论结论方向一律判无效——它会虚增有效符号样本、人为抬高 p 值显著性。
const seenIds = new Set()
const duplicateIds = []
for (const r of withId) {
  if (seenIds.has(r.id)) duplicateIds.push(r.id)
  seenIds.add(r.id)
}
const dupGuard = duplicateIds.length
  ? { code: 'INVALID', text: '检测到重复受试者编号 [' + [...new Set(duplicateIds)].join(', ') + ']：同一编号不得代表两人，样本身份不可靠，结果无效。请核对记录表后重跑（若确为逐场景记录，须先汇总为一人一行）。' }
  : null

// 版本平衡是前置硬门槛，对 full 与 sens 一视同仁（不再只兜底 PASS_GATE1）
const balMsg = balanceWarn(full)
const guardFull = balanceGuard(full)
const guardSens = balanceGuard(sens)
const vFull = dupGuard || guardFull || verdict(full)
const vSens = dupGuard || guardSens || verdict(sens)
const flipped = vFull.code !== vSens.code

console.log(JSON.stringify({
  csv: CSV,
  validPersons: valid.length,
  invalidPersons: invalid.map(r => ({ id: r.id, reason: r.enabled !== '1' ? '未开启/作废' : '未知 form' })),
  duplicateIds: [...new Set(duplicateIds)],
  balanceCheck: balMsg,
  balanceGuardSens: guardSens ? guardSens.text : 'OK',
  full: { ...full, verdict: vFull },
  sensitivity: { excluded, ...sens, verdict: vSens },
  conclusionStable: !flipped,
  warning: flipped
    ? '敏感性分析翻转：含/排除疑似样本结论不一致 → 结果不稳，不可下强结论，需扩大样本。'
    : '含/排除疑似样本结论一致。'
}, null, 2))
