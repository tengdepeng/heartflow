#!/usr/bin/env node
/**
 * box-shadow 语义分层分析（括号感知逗号切分）
 * 分类：none / tokenized / inset-hairline / elevation(投影) / glow(光晕) / ring(焦点环) / mixed
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', 'project', 'frontend', 'src');

function walk(d, out) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(vue|css|ts)$/.test(e.name)) out.push(p);
  }
  return out;
}

// 括号感知的顶层逗号切分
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

const files = walk(ROOT, []);
const declRe = /box-shadow\s*:\s*([^;}]+)/g;
const buckets = { none: 0, tokenized: 0, insetHair: 0, elevation: 0, glow: 0, ring: 0, currentGlow: 0 };
const elevV = new Map(), glowV = new Map(), ringV = new Map(), insetV = new Map();
const unclassified = [];

for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  let m;
  declRe.lastIndex = 0;
  while ((m = declRe.exec(s))) {
    const v = m[1].trim().replace(/\s+/g, ' ');
    if (v === 'none') { buckets.none++; continue; }
    const layers = splitTop(v);
    let kinds = new Set();
    for (const layer of layers) {
      if (!layer) continue;
      if (/^var\(/.test(layer)) { kinds.add('tokenized'); continue; }
      if (layer === 'none') { kinds.add('none'); continue; }
      if (/^inset/.test(layer)) {
        buckets.insetHair++; insetV.set(layer, (insetV.get(layer) || 0) + 1);
        kinds.add('inset'); continue;
      }
      if (/^0 0 0 \d/.test(layer)) {
        buckets.ring++; ringV.set(layer, (ringV.get(layer) || 0) + 1);
        kinds.add('ring'); continue;
      }
      if (/^0 0 \d/.test(layer)) {
        if (/currentColor/.test(layer)) { buckets.currentGlow++; kinds.add('cglow'); continue; }
        buckets.glow++; glowV.set(layer, (glowV.get(layer) || 0) + 1);
        kinds.add('glow'); continue;
      }
      if (/^-?\d+px -?\d+px \d+px/.test(layer)) {
        buckets.elevation++; elevV.set(layer, (elevV.get(layer) || 0) + 1);
        kinds.add('elev'); continue;
      }
      unclassified.push([path.relative(ROOT, f).replace(/\\/g, '/'), layer]);
    }
    if (kinds.size > 1) buckets.mixed = (buckets.mixed || 0) + 1;
  }
}

console.log('layer buckets:', JSON.stringify(buckets));
console.log('--- elevation:', buckets.elevation, 'distinct:', elevV.size);
const topE = [...elevV.entries()].sort((a, b) => b[1] - a[1]);
for (const [k, v] of topE.slice(0, 25)) console.log('   ', String(v).padStart(3), k);
console.log('--- glow:', buckets.glow, 'distinct:', glowV.size);
const topG = [...glowV.entries()].sort((a, b) => b[1] - a[1]);
for (const [k, v] of topG.slice(0, 20)) console.log('   ', String(v).padStart(3), k);
console.log('--- ring:', buckets.ring, 'distinct:', ringV.size);
const topR = [...ringV.entries()].sort((a, b) => b[1] - a[1]);
for (const [k, v] of topR.slice(0, 20)) console.log('   ', String(v).padStart(3), k);
console.log('--- inset:', buckets.insetHair, 'distinct:', insetV.size);
for (const [k, v] of [...insetV.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log('   ', String(v).padStart(3), k);
if (unclassified.length) {
  console.log('--- UNCLASSIFIED', unclassified.length);
  for (const [f, l] of unclassified.slice(0, 10)) console.log('   ', f, l);
}
