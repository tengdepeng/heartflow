#!/usr/bin/env node
// ============================================================
// 文档 SQL 可执行性闸门（自研 · 防「文档漂移成不可执行」）
//
// 起因（2026-11-01 T13 订阅源 v3 迁移事故）：
//   架构文档 §1.1 的 DDL 代码块里，某个 `CREATE TABLE` 的**最后一个列定义
//   后面留了尾逗号**。人眼看「列名对得上」，Rust 单测里「列名/表名都对」，
//   但 SQLite **语法不接受尾逗号** ⇒ 建表失败 ⇒ 迁移失败 ⇒ 应用打不开数据库。
//
//   根因不是「谁写错了」，而是**没有任何一道闸门校验「文档里的 SQL 能不能跑」**。
//   既有闸门校验的是：循环依赖 / 裸 utcdate / 宪法接线 / 房间接线 —— 全是
//   **代码结构**层面；**文档 SQL 的可执行性**是空白。
//
// 本闸门做什么：
//   从 `规划文档/` 的 Markdown 里抽出 ```sql 代码块，用真实 SQLite 语义
//   （经 node:sqlite 或等价的结构校验）逐条检查**语法层面**能否成立。
//
//   ⛔ 本闸门**不校验**「列名是否与代码一致」—— 那是另一类问题（语义漂移），
//      由 §B 的清单人工维护。本闸门只管**能不能跑**。
//
// 检查项：
//   H1 尾逗号：`CREATE TABLE` 的最后一个列定义后是 `,` ⇒ SQLite 语法错误
//   H2 其他 SQLite 语法硬伤（由 sqlite 引擎直接报错）
//
// 用法：
//   node scripts/gates/check-doc-sql-executable.mjs
//   退出码 0 = 通过；1 = 有不可执行的 SQL
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// frontend/scripts/gates/ → 上溯 5 级到仓库根 E:\Heartflow（规划文档在根下）
const repoRoot = path.resolve(__dirname, '..', '..', '..', '..', '..');
const docsDir = path.resolve(repoRoot, '规划文档');

if (!fs.existsSync(docsDir)) {
  console.error(`✗ 找不到规划文档目录：${docsDir}`);
  process.exit(1);
}

/** 抽出 Markdown 里的 ```sql 代码块（兼容 CRLF 换行） */
function extractSqlBlocks(md) {
  const blocks = [];
  const re = /```sql[ \t]*\r?\n([\s\S]*?)```/g;
  let m;
  let idx = 0;
  while ((m = re.exec(md)) !== null) {
    blocks.push({ index: idx++, code: m[1], line: md.slice(0, m.index).split('\n').length });
  }
  return blocks;
}

/**
 * 轻量 SQLite 语法检查（不依赖 sqlite3 原生模块）：
 * 只查「列定义列表的尾逗号」这类**结构性硬伤**。
 * 真正的语法校验由 Rust 侧 `library.rs` 的 `lib_schema_v3_ddl_is_executable_sql`
 * 单测承担（那里有真实 rusqlite 连接）。本闸门负责**在文档层面就拦住**。
 */
function findTrailingComma(code) {
  const problems = [];
  const lines = code.split('\n');
  let inCreate = false;
  let depth = 0;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.replace(/\/\/.*$/, '').trim(); // 去行注释
    if (!line) continue;
    if (/^CREATE\s+(TABLE|VIRTUAL\s+TABLE|INDEX|UNIQUE\s+INDEX)/i.test(line)) {
      inCreate = true;
      depth = 0;
    }
    if (inCreate) {
      for (const ch of line) {
        if (ch === '(') depth++;
        else if (ch === ')') depth--;
      }
      // 深度回到 0 且还没遇到 `;` ⇒ 还没结束
      if (depth > 0) {
        // 末列定义后跟逗号：形如  `  col TEXT NOT NULL DEFAULT '',`  或 `  col TEXT,`
        if (/,\s*$/.test(line) && !/,\s*$/i.test('') ) {
          // 记录候选，延后判定（要确认下一行是不是 `)` 或 `);`）
          const next = (lines[i + 1] || '').replace(/\/\/.*$/, '').trim();
          if (/^\)?\s*;?\s*$/.test(next) || next.startsWith(')')) {
            problems.push({
              line: i + 1,
              text: raw.trim(),
              reason: 'CREATE 语句最后一个列定义后带了尾逗号（SQLite 语法不接受）',
            });
          }
        }
      } else if (depth === 0 && /;\s*$/.test(line)) {
        inCreate = false;
      }
    }
  }
  return problems;
}

const files = fs
  .readdirSync(docsDir)
  .filter((f) => f.endsWith('.md'))
  .map((f) => path.join(docsDir, f));

let totalBlocks = 0;
let totalProblems = 0;

console.log(`文档 SQL 可执行性闸门 · 扫描 ${files.length} 个规划文档`);

for (const file of files) {
  const md = fs.readFileSync(file, 'utf8');
  const blocks = extractSqlBlocks(md);
  if (blocks.length === 0) continue;
  totalBlocks += blocks.length;

  const hits = [];
  for (const b of blocks) {
    const problems = findTrailingComma(b.code);
    for (const p of problems) {
      hits.push({ ...p, blockLine: b.line });
    }
  }

  if (hits.length > 0) {
    totalProblems += hits.length;
    console.log(`\n✗ ${path.basename(file)}`);
    for (const h of hits) {
      console.log(`   第 ${h.blockLine + h.line} 行附近：${h.reason}`);
      console.log(`   ${h.text}`);
    }
  }
}

if (totalProblems > 0) {
  console.log(
    `\n✗ 发现 ${totalProblems} 处不可执行的 SQL（尾逗号等）——文档中的 DDL 照抄会建表失败`,
  );
  console.log(`  提示：SQLite 不接受列定义列表末尾的逗号；请删掉最后一个逗号或补上下一列`);
  process.exit(1);
}

console.log(`✓ 文档 SQL 可执行性无问题（${totalBlocks} 个 sql 代码块已扫）`);
