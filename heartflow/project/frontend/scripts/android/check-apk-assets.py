#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""APK 前端资源一致性门禁：防止 tauri android build 增量缓存打进旧包。

背景（2026-11-30 实测）：
  tauri android build 复用 gen/android/app/src/main/assets/ 下的旧前端资源，
  即使 frontend/dist 已重新构建，APK 仍可能引用旧的 index-*.css / index-*.js，
  表现为「代码改了、真机没变化」。必须校验三处哈希一致：
    frontend/dist/index.html
    gen/android/app/src/main/assets/index.html
    APK 内 assets/index.html（--apk 时）

用法：
  python scripts/android/check-apk-assets.py
  python scripts/android/check-apk-assets.py --apk ../src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
  python scripts/android/check-apk-assets.py --fix

注意：--fix 只重建 gitignore 的 gen/android 构建产物，不碰源码。
"""
import argparse
import re
import shutil
import sys
import zipfile
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
FRONTEND = SCRIPT_DIR.parent.parent
PROJECT = FRONTEND.parent
DIST = FRONTEND / "dist"
GEN_ASSETS = PROJECT / "src-tauri" / "gen" / "android" / "app" / "src" / "main" / "assets"

HASH_RE = re.compile(r"index-[A-Za-z0-9_-]+\.(?:js|css)")


def refs_from(html: str) -> list:
    return sorted(set(HASH_RE.findall(html)))


def read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8", errors="replace")


def apk_refs(apk: Path) -> list:
    with zipfile.ZipFile(apk) as z:
        html = z.read("assets/index.html").decode("utf-8", errors="replace")
    return refs_from(html)


def stale_backups() -> list:
    """assets_bak_* dirs left by --fix; tauri bundles them verbatim into the APK."""
    if not GEN_ASSETS.is_dir():
        return []
    return sorted(p.name for p in GEN_ASSETS.iterdir()
                  if p.is_dir() and p.name.startswith("assets_bak_"))


def apk_backup_dirs(apk: Path) -> list:
    with zipfile.ZipFile(apk) as z:
        names = z.namelist()
    prefix = "assets/assets_bak_"
    return sorted({n[len("assets/"):].split("/")[0]
                   for n in names if n.startswith(prefix)})


def fail(msg: str) -> None:
    print(f"FAIL: {msg}")
    sys.exit(1)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--apk", help="APK path to verify in addition to dist/gen assets")
    ap.add_argument("--fix", action="store_true", help="sync dist -> gen/android assets and purge stale backups")
    args = ap.parse_args()

    if not (DIST / "index.html").is_file():
        fail(f"dist not built: {DIST / 'index.html'} (run: npx vite build)")

    dist_refs = refs_from(read_text(DIST / "index.html"))
    if not dist_refs:
        fail("no index-*.js/css refs found in dist/index.html")

    baks = stale_backups()

    if args.fix:
        if "gen/android/app/src/main/assets" not in GEN_ASSETS.as_posix():
            fail("refusing --fix outside gen/android assets")
        if not GEN_ASSETS.is_dir():
            fail(f"gen assets dir missing: {GEN_ASSETS}")

        # Purge ALL stale backups first; keeping any copy inside GEN_ASSETS
        # silently inflates the APK (observed 2026-12-01: 665 MB).
        for name in baks:
            shutil.rmtree(GEN_ASSETS / name)
        if (GEN_ASSETS / "assets").exists():
            shutil.rmtree(GEN_ASSETS / "assets")
        shutil.copytree(DIST / "assets", GEN_ASSETS / "assets")
        shutil.copy2(DIST / "index.html", GEN_ASSETS / "index.html")
        gen_refs = refs_from(read_text(GEN_ASSETS / "index.html"))
        if gen_refs != dist_refs:
            fail("post-fix hash mismatch")
        left = stale_backups()
        if left:
            fail(f"post-fix backup dirs still present: {left}")
        print(f"OK: synced dist -> gen assets ({len(dist_refs)} refs), purged {len(baks)} stale backup dir(s)")
        return

    if baks:
        fail(f"stale backup dirs in gen/android assets (bundled into APK): {baks}\n  fix: python scripts/android/check-apk-assets.py --fix")

    gen_html = GEN_ASSETS / "index.html"
    if not gen_html.is_file():
        fail(f"gen assets not synced: {gen_html} (run with --fix)")
    gen_refs = refs_from(read_text(gen_html))
    if gen_refs != dist_refs:
        fail(f"gen/android assets STALE\n  dist refs: {dist_refs}\n  gen  refs: {gen_refs}\n  fix: python scripts/android/check-apk-assets.py --fix")

    missing = [r for r in dist_refs if not (GEN_ASSETS / "assets" / r).is_file()]
    if missing:
        fail(f"gen/android assets missing files: {missing}")

    if args.apk:
        apk = Path(args.apk)
        if not apk.is_file():
            fail(f"APK not found: {apk}")
        apk_baks = apk_backup_dirs(apk)
        if apk_baks:
            fail(f"APK contains stale backup dirs: {apk_baks}\n  rebuild after --fix")
        refs = apk_refs(apk)
        if refs != dist_refs:
            fail(f"APK assets STALE\n  dist refs: {dist_refs}\n  apk  refs: {refs}\n  rebuild after --fix")

    print(f"PASS: dist/gen assets consistent ({len(dist_refs)} refs)")
    if args.apk:
        print(f"PASS: APK assets consistent ({len(dist_refs)} refs)")


if __name__ == "__main__":
    main()
