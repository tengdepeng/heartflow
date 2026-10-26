#!/usr/bin/env node
/**
 * 投影刻度改写（box-shadow → --hf-shadow-* 令牌）
 * ------------------------------------------------------------
 * 策略：**精确守恒**——只把「原值与档位值完全相等」的层改写为令牌引用，
 * 不做近似归位（近似会改视觉，留给后续波次 + 面板可调后处理）。
 *
 * 实现要点：
 *  - 跨行声明按「起始行 + 续行至终止符(;/})」收集为整块处理；
 *  - 层内用括号感知切分；命中层在原文上做**子串原位替换**，
 *    保留全部原始格式（缩进 / 换行 / CRLF / !important）；
 *  - 比较用归一化去掉所有空白（rgba(0,0,0,.3) 与 rgba(0, 0, 0, 0.3) 等价）。
 *
 * 用法：
 *   node rewrite-shadow-tokens.cjs --dry      # 干跑，只报不动
 *   node rewrite-shadow-tokens.cjs            # 实改
 *   node rewrite-shadow-tokens.cjs --file=xxx # 只改指定文件（试跑）
 */
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const ONLY_FILE = (args.find((a) => a.startsWith('--file=')) || '').slice('--file='.length);

const ROOT = path.resolve(__dirname, '..', 'project', 'frontend', 'src');

/** 精确映射表：归一化层文本 → 令牌变量（档位值 = 最高频原值，零视觉变更） */
const LAYER_MAP = new Map([
  ['0 2px 8px rgba(0, 0, 0, 0.12)', '--hf-shadow-xs'],
  ['0 4px 16px rgba(0, 0, 0, 0.3)', '--hf-shadow-sm'],
  ['0 6px 24px rgba(0, 0, 0, 0.2)', '--hf-shadow-md'],
  ['0 8px 32px rgba(0, 0, 0, 0.3)', '--hf-shadow-lg'],
  ['0 12px 48px rgba(0, 0, 0, 0.5)', '--hf-shadow-xl'],
  ['0 20px 60px rgba(0, 0, 0, 0.5)', '--hf-shadow-2xl'],
  ['-4px 0 28px rgba(0, 0, 0, 0.38)', '--hf-shadow-drawer'],
]);
/** 整值映射（多层层整体替换） */
const VALUE_MAP = new Map([
  ['0 0 0 2px var(--bg-primary), 0 0 0 4px rgba(var(--accent-rgb), 0.6)', '--hf-ring-focus'],
]);

/** 比较用归一化：去掉所有空白 */
function norm(s) {
  return s.replace(/\s+/g, '');
}
const LAYER_MAP_N = new Map([...LAYER_MAP].map(([k, v]) => [norm(k), v]));
const VALUE_MAP_N = new Map([...VALUE_MAP].map(([k, v]) => [norm(k), v]));

/** 括号感知的顶层逗号切分 */
function splitTop(s) {
  const out = [];
  let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function walk(d, out) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(vue|css|ts)$/.test(e.name)) out.push(p);
  }
  return out;
}

let files = walk(ROOT, []);
if (ONLY_FILE) {
  const target = path.resolve(ONLY_FILE);
  files = files.filter((f) => f === target);
  if (!files.length) { console.error('未找到文件:', ONLY_FILE); process.exit(1); }
}

let totalLayers = 0, totalValues = 0, changedFiles = 0;
const details = [];
const changedFileList = [];

for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  const lines = src.split('\n');
  const out = [];
  let fileChanged = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // 只认「box-shadow:」声明起始（CRLF 行尾 \r 由 [^;] / trim 天然兼容）
    if (!/box-shadow\s*:/.test(line)) { out.push(line); continue; }

    // 收集完整声明块（续行至首个 ; 或以 } 收尾的行）
    let block = line;
    let j = i;
    while (!block.includes(';') && !block.trimEnd().endsWith('}') && j + 1 < lines.length) {
      j++;
      block += '\n' + lines[j];
    }

    // 定位 box-shadow 后的冒号（同行可能前置其他属性，不能取首个冒号）
    const bsIdx = block.search(/box-shadow\s*:/);
    if (bsIdx < 0) { out.push(line); continue; }
    const colonIdx = block.indexOf(':', bsIdx);
    if (colonIdx < 0) { out.push(line); continue; }
    const before = block.slice(0, colonIdx + 1);
    let after = block.slice(colonIdx + 1);

    // 终止符切分
    let valueText, tailText;
    const semi = after.indexOf(';');
    if (semi >= 0) {
      valueText = after.slice(0, semi);
      tailText = after.slice(semi);
    } else {
      const brace = after.lastIndexOf('}');
      if (brace >= 0) {
        valueText = after.slice(0, brace);
        tailText = after.slice(brace);
      } else {
        valueText = after;
        tailText = '';
      }
    }

    const bare = valueText.trim();
    const important = /\s!important$/.test(bare) ? ' !important' : '';
    const bareNoImp = bare.replace(/\s!important$/, '');

    let newValueText = valueText;
    let hits = 0, fullHit = false;

    if (VALUE_MAP_N.has(norm(bareNoImp))) {
      // 整值替换（焦点环）
      const idx = newValueText.indexOf(bare);
      if (idx >= 0) {
        newValueText = newValueText.slice(0, idx) + `var(${VALUE_MAP_N.get(norm(bareNoImp))})${important}` + newValueText.slice(idx + bare.length);
        hits = 1; fullHit = true;
      }
    } else {
      // 层内精确替换（原位子串手术，保留格式）
      for (const layer of splitTop(bareNoImp)) {
        const v = LAYER_MAP_N.get(norm(layer));
        if (!v) continue;
        const idx = newValueText.indexOf(layer);
        if (idx < 0) continue;
        newValueText = newValueText.slice(0, idx) + `var(${v})` + newValueText.slice(idx + layer.length);
        hits++;
      }
    }

    if (hits > 0) {
      fileChanged = true;
      if (fullHit) totalValues++;
      totalLayers += hits;
      const rel = path.relative(ROOT, f).split(path.sep).join('/');
      details.push(`${rel}:${i + 1}  ${bareNoImp.replace(/\s+/g, ' ').slice(0, 80)}  =>  ${newValueText.trim().replace(/\s+/g, ' ').slice(0, 80)}`);
      out.push(...(before + newValueText + tailText).split('\n'));
    } else {
      out.push(line);
      for (let k = i + 1; k <= j; k++) out.push(lines[k]);
    }
    i = j;
  }

  if (fileChanged) {
    changedFiles++;
    changedFileList.push(path.relative(ROOT, f).split(path.sep).join('/'));
    if (!DRY) fs.writeFileSync(f, out.join('\n'), 'utf8');
  }
}

console.log(DRY ? '== DRY RUN（不落盘）==' : '== 已写入 ==');
console.log(`改动文件: ${changedFiles} | 层改写: ${totalLayers} | 整值改写: ${totalValues}`);
console.log('--- 文件清单 ---');
for (const f of changedFileList.sort()) console.log(' ', f);
if (process.env.VERBOSE && details.length) {
  console.log('--- 明细 ---');
  for (const d of details) console.log(' ', d);
}
