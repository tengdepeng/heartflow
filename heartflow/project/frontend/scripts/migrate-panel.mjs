#!/usr/bin/env node
/**
 * migrate-panel.mjs — 旧面板渐进迁移：头部/按钮/状态 → .hf-btn / .hf-panel-head 共享 class
 *
 * 用法: node scripts/migrate-panel.mjs [--target pattern] [--dry-run] [--max N]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

// === CLI ===
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const maxFile = parseInt(args.find(a => a.startsWith('--max='))?.slice(6) || '50', 10);
const target = args.find(a => a.startsWith('--target='))?.slice(9);

// === 排除 ===
const SKIP_PREFIXES = new Set(['hf', 'fg', 'pup', 'bp', 'sb', 'accent', 'text', 'bg', 'border', 'w', 'h', 'm', 'p', 'gap', 'flex', 'items', 'justify', 'col', 'row', 'rounded', 'shadow', 'hover', 'active', 'focus', 'disabled', 'block', 'inline', 'hidden', 'show', 'cursor', 'opacity', 'overflow', 'relative', 'absolute', 'fixed', 'sticky', 'top', 'bottom', 'left', 'right', 'z']);
const SKIP_FILES = new Set(['BaseButton.vue', 'PanelShell.vue', 'App.vue', 'main.ts']);

// === 收集 .vue ===
function collectVueFiles(dir) {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  for (const f of fs.readdirSync(dir)) {
    const fp = path.join(dir, f);
    const st = fs.statSync(fp);
    if (st.isDirectory()) files.push(...collectVueFiles(fp));
    else if (f.endsWith('.vue') && !SKIP_FILES.has(f)) files.push(fp);
  }
  return files;
}

const vueFiles = [
  ...collectVueFiles(path.join(PROJECT_ROOT, 'src/components')),
  ...collectVueFiles(path.join(PROJECT_ROOT, 'src/views')),
];
const filtered = target ? vueFiles.filter(f => f.includes(target)) : vueFiles;

// === 识别面板前缀 ===
function detectPrefixes(template) {
  const prefixMap = new Map(); // prefix → { heads: Set, btns: Set }

  // 先收集所有 class="..." 属性值
  const classAttrs = [...template.matchAll(/class="([^"]*)"/g)].map(m => m[1]);

  // 头部类: 遍历所有 class 属性值里的每个 token
  // 匹配 X-head / X-title / X-sub 或 X-*-head / X-*-title（复合类名）
  const HEAD_TOKEN_RE = /^([a-z][a-z0-9]*)-(?:[a-z0-9]+-)?(panel-head|panel-title|panel-sub|panel-status|panel-badge|head|title|subtitle|status|badge|sub)$/i;
  for (const classVal of classAttrs) {
    for (const token of classVal.split(/\s+/).filter(Boolean)) {
      const m = token.match(HEAD_TOKEN_RE);
      if (!m) continue;
      const prefix = m[1].toLowerCase();
      if (SKIP_PREFIXES.has(prefix)) continue;
      if (!prefixMap.has(prefix)) prefixMap.set(prefix, { heads: new Set(), btns: new Set() });
      prefixMap.get(prefix).heads.add(token);
    }
  }

  // 按钮类: 同样遍历 token
  const BTN_TOKEN_RE = /^([a-z][a-z0-9]*)-(btn|button)(?:-|$)/i;
  for (const classVal of classAttrs) {
    for (const token of classVal.split(/\s+/).filter(Boolean)) {
      const m = token.match(BTN_TOKEN_RE);
      if (!m) continue;
      const prefix = m[1].toLowerCase();
      if (SKIP_PREFIXES.has(prefix)) continue;
      if (!prefixMap.has(prefix)) prefixMap.set(prefix, { heads: new Set(), btns: new Set() });
      prefixMap.get(prefix).btns.add(`${prefix}-btn`);
    }
  }

  // 过滤：必须同时有头部（≥1）+ 按钮（≥1）→ 才是真正的面板前缀
  return [...prefixMap.entries()]
    .filter(([, info]) => info.heads.size >= 1 && info.btns.size >= 1)
    .map(([prefix, info]) => ({ prefix, ...info }));
}

// === 统一迁移 ===
function migrateTemplate(template, prefixInfo) {
  let changed = 0;

  // 统一遍历所有 class="..." 属性
  const classAttrRe = /class="([^"]*)"/g;
  const newTpl = template.replace(classAttrRe, (fullMatch) => {
    const openQ = fullMatch.indexOf('"');
    const closeQ = fullMatch.lastIndexOf('"');
    const classAttrVal = fullMatch.slice(openQ + 1, closeQ);
    const classes = classAttrVal.trim().split(/\s+/).filter(Boolean);
    if (classes.length === 0) return fullMatch;

    let mutated = false;
    let newClasses = [...classes];

    for (const { prefix, heads, btns } of prefixInfo) {

      // ====== 头部类：加全局前缀 ======
      const HEAD_MAP = {
        [`${prefix}-panel-head`]: 'hf-panel-head',
        [`${prefix}-panel-header`]: 'hf-panel-head',
        [`${prefix}-head`]: 'hf-panel-head',
        [`${prefix}-header`]: 'hf-panel-head',
        [`${prefix}-panel-title`]: 'hf-panel-title',
        [`${prefix}-title`]: 'hf-panel-title',
        [`${prefix}-panel-sub`]: 'hf-panel-sub',
        [`${prefix}-subtitle`]: 'hf-panel-sub',
        [`${prefix}-sub`]: 'hf-panel-sub',
        [`${prefix}-panel-status`]: 'hf-panel-status',
        [`${prefix}-status`]: 'hf-panel-status',
        [`${prefix}-panel-badge`]: 'hf-panel-status',
        [`${prefix}-badge`]: 'hf-panel-status',
      };

      for (const [local, global] of Object.entries(HEAD_MAP)) {
        if (classes.includes(local) && !newClasses.includes(global)) {
          newClasses.unshift(global); // 全局类插最前
          changed++;
          mutated = true;
        }
      }

      // ====== 按钮类：X-btn → hf-btn ======
      const hasBtn = classes.some(c => c === `${prefix}-btn` || c === `${prefix}-button`)
        || classes.some(c => c.startsWith(`${prefix}-btn-`) || c.startsWith(`${prefix}-button-`));

      if (hasBtn) {
        const HF_BTN_VARIANT_MAP = {
          primary: 'primary', secondary: 'secondary', ghost: 'ghost',
          danger: 'danger', sm: 'sm', small: 'sm', block: 'block',
          lg: 'block', large: 'block', default: '',
        };

        // 变体识别：标准 → hf-btn--X；非标准 → 保留原类（aq-btn--add / aq-btn--feed 等）
        let stdVariant = '';
        let nonStdVariants = new Set();
        const btnMainRemoved = new Set();
        for (const c of classes) {
          const mainM = c.match(/^([a-z]+)-(btn|button)$/i);
          if (mainM && mainM[1].toLowerCase() === prefix) {
            btnMainRemoved.add(c);  // 主 btn 类标记移除
            continue;
          }
          const varM = c.match(new RegExp(`^${prefix}-(?:btn|button)-+(.+)$`, 'i'));
          if (varM) {
            const rawVar = varM[1].replace(/^-+/, '').toLowerCase();
            if (rawVar in HF_BTN_VARIANT_MAP) {
              // 标准变体
              const mapped = HF_BTN_VARIANT_MAP[rawVar];
              stdVariant = mapped ? `hf-btn--${mapped}` : '';
            } else {
              // 非标准变体：保留原类
              nonStdVariants.add(c);
            }
          }
        }

        // 过滤：移除主 btn 类，移除已映射的标准变体，保留非标准变体 + 其他类
        const stdVariantsToRemove = new Set();
        for (const c of classes) {
          const varM = c.match(new RegExp(`^${prefix}-(?:btn|button)-+(.+)$`, 'i'));
          if (varM) {
            const rawVar = varM[1].replace(/^-+/, '').toLowerCase();
            if (rawVar in HF_BTN_VARIANT_MAP) stdVariantsToRemove.add(c);
          }
        }

        const kept = newClasses.filter(c => {
          if (btnMainRemoved.has(c)) return false;
          if (stdVariantsToRemove.has(c)) return false;
          if (c.startsWith(`${prefix}-btn-`) || c.startsWith(`${prefix}-button-`)) {
            // 非标准变体 → 保留
            return c in nonStdVariants;
          }
          return true;
        });

        // 重建
        const rebuilt = ['hf-btn'];
        if (stdVariant) rebuilt.push(stdVariant);
        rebuilt.push(...nonStdVariants);  // Set 展开
        rebuilt.push(...kept);
        newClasses.splice(0, newClasses.length, ...rebuilt);
        changed++;
        mutated = true;
      }

      if (mutated) break; // 已改，跳出前缀循环
    }

    if (!mutated) return fullMatch;
    return `class="${newClasses.join(' ')}"`;
  });

  return { template: newTpl, changed };
}

// === 主流程 ===
const report = { files: 0, changes: 0, prefixes: new Map() };

for (const fp of filtered) {
  if (report.files >= maxFile) break;
  let content;
  try { content = fs.readFileSync(fp, 'utf-8'); } catch { continue; }

  const tStart = content.indexOf('<template');
  const tEnd = content.lastIndexOf('</template>');
  if (tStart < 0 || tEnd < 0) continue;

  const before = content.slice(tStart, tEnd + 11);
  const afterBody = content.slice(tEnd + 11);

  const prefixes = detectPrefixes(before);
  if (prefixes.length === 0) continue;

  const { template: newTpl, changed } = migrateTemplate(before, prefixes);
  if (changed === 0) continue;

  const rel = path.relative(PROJECT_ROOT, fp);
  const filePrefixes = prefixes.map(p => p.prefix);
  console.log(`  ✓ ${rel} (${changed} 处, 前缀: ${filePrefixes.join(',')})`);

  report.files++;
  report.changes += changed;
  for (const p of filePrefixes) report.prefixes.set(p, (report.prefixes.get(p) || 0) + 1);

  if (!dryRun) {
    const newContent = content.slice(0, tStart) + newTpl + afterBody;
    fs.writeFileSync(fp, newContent, 'utf-8');
  }
}

console.log(`\n=== 迁移报告 ===`);
console.log(`文件: ${report.files} | 总替换: ${report.changes}`);
console.log(dryRun ? '\n(dry-run 模式，未写文件)' : '\n已写回文件。记得跑 vitest 抽样验证。');

// 输出前缀清单给测试修复脚本用
if (!dryRun) {
  const prefixList = [...report.prefixes.keys()].sort();
  fs.writeFileSync(
    path.join(PROJECT_ROOT, '.migrate-prefixes.json'),
    JSON.stringify({ prefixes: prefixList, timestamp: Date.now() }, null, 2)
  );
  console.log(`\n前缀清单已写入 .migrate-prefixes.json (${prefixList.length} 个面板前缀)`);
}
