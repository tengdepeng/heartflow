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
// 本文件是**薄封装**：真正的检查逻辑在 `规划文档/check-doc-sql.py`
// （架构师实现，用**真实 sqlite3 逐块真跑**，能报出 sqlite 原生错误）。
// 这里只负责：
//   ① 定位那个 py 脚本
//   ② 调用它并传递退出码
//   ③ python 不可用时**告警但不失败**（不因缺 python 阻塞开发）
//
// 单一真相源：检查逻辑只在 py 版里，改规则只改那一处，避免两套实现漂移。
//
// 用法：node scripts/gates/check-doc-sql-executable.mjs
// 退出码：0 = 通过（或 python 缺失被跳过）；1 = 有不可执行的 SQL
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// frontend/scripts/gates/ → 上溯 5 级到仓库根 E:\Heartflow（规划文档在根下）
const repoRoot = path.resolve(__dirname, '..', '..', '..', '..', '..');
const pyScript = path.resolve(repoRoot, '规划文档', 'check-doc-sql.py');

if (!fs.existsSync(pyScript)) {
  console.warn(`⚠ 跳过文档 SQL 闸门：找不到检查器 ${pyScript}`);
  process.exit(0);
}

// Windows 上叫 `python`，POSIX 上可能是 `python3`
const candidates = process.platform === 'win32' ? ['python', 'python3'] : ['python3', 'python'];

let ran = false;
for (const cmd of candidates) {
  const probe = spawnSync(cmd, ['--version'], { encoding: 'utf8' });
  if (probe.status !== 0 && probe.error) continue;
  ran = true;
  const res = spawnSync(cmd, [pyScript], { stdio: 'inherit', cwd: repoRoot });
  process.exit(res.status === null ? 1 : res.status);
}

if (!ran) {
  console.warn('⚠ 跳过文档 SQL 闸门：本机未找到 python（该闸门需 python3 + 标准库 sqlite3）');
  process.exit(0);
}
