#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
T13 文档 SQL 块可执行性检查器
================================
为什么需要这个：
    《增量架构设计》§1.1 的 feed_items 建表 DDL 曾有一处尾逗号 bug
    （`content_source TEXT NOT NULL DEFAULT 'feed',` 后面紧跟 CHECK(...)），
    SQLite 会把 CHECK 当成下一列的起点 ⇒ near "fetch_state": syntax error
    ⇒ 整段 v3 DDL 执行失败 ⇒ 迁移失败 ⇒ **应用打不开自己的库（所有用户）**。

    那个 bug 溜过了「列名逐列比对」的检查 —— 因为
    **列名对得上 != SQL 可执行**。本脚本补上这一层。

用法：
    python 规划文档/check-doc-sql.py [文件路径 ...]

    不传参数 ⇒ 检查「订阅源」相关的全部规划文档。
    退出码：0 = 全部可执行；1 = 有失败块。

依赖：仅 Python 标准库（sqlite3）。无需联网、无需 cargo。
"""

import os
import re
import sqlite3
import sys

# ---------------------------------------------------------------- 基表
# 先建好基表，否则块里的 `ALTER TABLE articles` / `FOREIGN KEY REFERENCES articles`
# 会报 `no such table: articles` —— 那是**假阳性**，不是文档的错。
BASE_SCHEMA = """
CREATE TABLE IF NOT EXISTS articles (
  id            TEXT PRIMARY KEY,
  url_canonical TEXT NOT NULL DEFAULT '',
  content_hash  TEXT NOT NULL DEFAULT '',
  read_status   TEXT NOT NULL DEFAULT 'unread'
                CHECK (read_status IN ('unread','reading','read')),
  source_kind   TEXT NOT NULL DEFAULT 'web'
                CHECK (source_kind IN ('wechat','web','note')),
  created_at    INTEGER NOT NULL DEFAULT 0,
  updated_at    INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS collections (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL DEFAULT 'collection'
);
CREATE TABLE IF NOT EXISTS article_collections (
  article_id TEXT NOT NULL, collection_id TEXT NOT NULL,
  PRIMARY KEY (article_id, collection_id)
);
CREATE TABLE IF NOT EXISTS article_index (
  term TEXT NOT NULL, article_id TEXT NOT NULL,
  field TEXT NOT NULL DEFAULT 'body', positions TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY (term, article_id, field)
);
CREATE TABLE IF NOT EXISTS article_annotations (
  id TEXT PRIMARY KEY, article_id TEXT NOT NULL,
  start_offset INTEGER NOT NULL, end_offset INTEGER NOT NULL,
  quoted_text TEXT NOT NULL, color TEXT NOT NULL DEFAULT 'mark',
  note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
"""

# ---------------------------------------------------------------- 抽块
FENCE_RE = re.compile(r"^```sql\s*$")
CODE_RE = re.compile(r"^```\s*$")


def extract_sql_blocks(text):
    """产出 (起始行号(1-based), 块内容) —— 只取含 CREATE TABLE 的块。"""
    blocks = []
    in_block = False
    buf = []
    start = 0
    for i, line in enumerate(text.split("\n"), start=1):
        if not in_block and FENCE_RE.match(line.strip()):
            in_block = True
            buf = []
            start = i + 1
            continue
        if in_block and CODE_RE.match(line.strip()):
            in_block = False
            body = "\n".join(buf)
            if "CREATE TABLE" in body:
                blocks.append((start, body))
            continue
        if in_block:
            buf.append(line)
    return blocks


def check_block(body):
    """执行一个 SQL 块。返回 (ok, err_msg, 可疑行列表)。"""
    conn = sqlite3.connect(":memory:")
    try:
        conn.executescript(BASE_SCHEMA)
        conn.execute("PRAGMA foreign_keys=OFF")
        conn.executescript(body)
        return True, None, []
    except sqlite3.Error as e:
        suspects = []
        for line in body.split("\n"):
            s = line.strip()
            if s and s.endswith(",") and "DEFAULT '" in s:
                suspects.append(s)
        return False, str(e), suspects
    finally:
        conn.close()


def main(argv):
    here = os.path.dirname(os.path.abspath(__file__))
    if len(argv) > 1:
        files = [os.path.abspath(p) for p in argv[1:]]
    else:
        files = sorted(
            os.path.join(here, f)
            for f in os.listdir(here)
            if f.startswith("书架式文章收藏-订阅源") and f.endswith(".md")
        )

    if not files:
        print("未找到待检查的文档")
        return 1

    total_bad = 0
    total_blocks = 0
    for path in files:
        name = os.path.basename(path)
        with open(path, encoding="utf-8") as f:
            text = f.read()
        blocks = extract_sql_blocks(text)
        if not blocks:
            continue
        print(f"\n========== {name} ==========")
        for start, body in blocks:
            total_blocks += 1
            ok, err, suspects = check_block(body)
            if ok:
                print(f"  [块 @L{start}] ✅ 可执行")
            else:
                total_bad += 1
                print(f"  [块 @L{start}] ❌ 失败: {err}")
                for s in suspects:
                    print(f"        ↳ 行尾是逗号（疑似）: {s}")
                print("        ↳ 排查提示：")
                print("           · 「列定义 , 换行 CHECK(...)」是**非法** SQLite —— 逗号会让")
                print("             解析器把 CHECK 当成下一列定义的起点。")
                print("           · 「列定义 , -- 行内注释」后跟下一列是**合法**的 —— 逗号必须")
                print("             写在注释【之前】（-- 会吞掉行尾）。")

    print(f"\n==> 共检查 {total_blocks} 个 SQL 块，失败 {total_bad} 个")
    if total_bad == 0:
        print("==> ✅ 全部可执行")
        return 0
    print("==> ❌ 有不可执行的块 —— 照抄会建表失败 ⇒ 迁移失败 ⇒ 应用打不开库")
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
