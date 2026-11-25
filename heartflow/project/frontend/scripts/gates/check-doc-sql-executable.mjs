#!/usr/bin/env node
// ============================================================
// 文档 SQL 可执行性闸门 · npm guard 接入层（薄封装）
//
// 起因（2026-11-01 T13 订阅源 v3 迁移事故）：
//   架构文档 §1.1 的 DDL 代码块里，`CREATE TABLE` 的最后一个列定义后
//   留了**尾逗号**。人眼看「列名对得上」，Rust 单测里「列名/表名都对」，
//   但 SQLite **语法不接受尾逗号** ⇒ 建表失败 ⇒ 迁移失败 ⇒ 应用打不开库。
//
//   根因不是「谁写错了」，而是**没有任何一道闸门校验「文档里的 SQL 能不能跑」**。
//   既有闸门（循环依赖 / 裸 utcdate / 宪法接线 / 房间接线）全是**代码结构**层面，
//   **文档 SQL 的可执行性**是空白。
//
// 本文件是**薄封装**：真正的检查逻辑在 `scripts/gates/check-doc-sql.py`
// （架构师实现，用**真实 sqlite3 逐块真跑**，能报出 sqlite 原生错误）。
// 检查器与本文档闸门同目录、均已纳入 git 跟踪，CI checkout 后必然存在；
// 被扫描的规划文档同样在受跟踪的 `规划文档/` 下。
// 这里只负责：
//   ① 定位 py 脚本与目标文档
//   ② 调用它并传递退出码
//   ③ 任一依赖缺失（脚本 / python / 文档）→ **fail-closed，闸门红灯**
//
// 单一真相源：检查逻辑只在 py 版里，改规则只改那一处，避免两套实现漂移。
//
// 用法：node scripts/gates/check-doc-sql-executable.mjs
// 退出码：0 = 检查器真跑过且全部 SQL 可执行；1 = 依赖缺失或有不可执行的 SQL
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// 检查器与闸门同目录（受跟踪）；文档在仓库根 规划文档/（同样受跟踪）。
const pyScript = path.resolve(__dirname, 'check-doc-sql.py');
const repoRoot = path.resolve(__dirname, '..', '..', '..', '..', '..');
const docDir = path.resolve(repoRoot, '规划文档');

// ★ fail-closed #3：目标文档目录必须存在且至少含 1 个待扫描文档。
// 否则 CI 会「扫到 0 个文档」而假通过 —— 闸门等于没跑。
// 匹配模式与 py 脚本默认分支保持一致（书架式文章收藏-订阅源*.md）。
const docFiles = fs.existsSync(docDir)
  ? fs.readdirSync(docDir)
      .filter(f => f.startsWith('书架式文章收藏-订阅源') && f.endsWith('.md'))
      .map(f => path.join(docDir, f))
      .sort()
  : [];
if (docFiles.length === 0) {
  console.error(`✖ 文档 SQL 闸门失败：${docDir} 下找不到任何待扫描的「书架式文章收藏-订阅源*.md」文档（拒绝以 0 文档假通过）`);
  process.exit(1);
}

// ★ fail-closed #1：检查器脚本必须存在。
if (!fs.existsSync(pyScript)) {
  console.error(`✖ 文档 SQL 闸门失败：找不到检查器 ${pyScript}（拒绝静默跳过）`);
  process.exit(1);
}

// Windows 上叫 `python`，POSIX 上可能是 `python3`
const candidates = process.platform === 'win32' ? ['python', 'python3'] : ['python3', 'python'];

let ran = false;
for (const cmd of candidates) {
  const probe = spawnSync(cmd, ['--version'], { encoding: 'utf8' });
  if (probe.status !== 0 && probe.error) continue;
  ran = true;
  // 显式传入文档绝对路径：py 的 argv 分支以 cwd 解析相对路径，
  // 传绝对路径可消除 cwd 依赖，并保证扫的就是受跟踪的那一批文档。
  const res = spawnSync(cmd, [pyScript, ...docFiles], { stdio: 'inherit', cwd: repoRoot });
  process.exit(res.status === null ? 1 : res.status);
}

// ★ fail-closed #2：本机没 python 也要红灯，不能跳过。
if (!ran) {
  console.error('✖ 文档 SQL 闸门失败：未找到 python（该闸门需 python3 + 标准库 sqlite3），拒绝静默跳过');
  process.exit(1);
}
