#!/usr/bin/env python3
# Heartflow on-device control helper: one dump + batch tap.
# Why: uiautomator dump costs 3+ seconds (full WebView accessibility tree).
# Strategy: dump ONCE into a snapshot, then tap by index/label/coord from the
# snapshot with NO further dumps. Only re-dump when you explicitly verify.
#
# Usage:
#   python audit/hf_device.py scan                # dump once + list clickable nodes
#   python audit/hf_device.py tap 3               # tap node index 3 (no dump)
#   python audit/hf_device.py tap "开始流动"       # tap by label (no dump)
#   python audit/hf_device.py tap 713,985         # tap raw coords (no dump)
#   python audit/hf_device.py tap 3 5 7           # batch tap, sequential (no dump)
#   python audit/hf_device.py texts               # re-dump + list text nodes
#   python audit/hf_device.py verify              # re-dump + diff texts vs snapshot
#   python audit/hf_device.py flow scan "空间导航" verify   # one-dump flow
#   python audit/hf_device.py back                # keyevent BACK (no dump)
#   python audit/hf_device.py home                # relaunch app (no dump)

import json
import os
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

ADB = r"C:\Users\tengxiaosu\AppData\Local\Android\Sdk\platform-tools\adb.exe"
PKG = "com.heartflow.app"
HERE = os.path.dirname(os.path.abspath(__file__))
SNAP = os.path.join(HERE, "_hf_device_snapshot.json")
DUMP_REMOTE = "/sdcard/hf_snap.xml"


def adb(*args, capture=True):
    cmd = [ADB, "shell"] + list(args)
    if capture:
        return subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    return subprocess.run(cmd)


def dump_ui():
    # Single shell call: dump then cat, avoids per-call overhead.
    r = adb("uiautomator dump %s >/dev/null 2>&1; cat %s" % (DUMP_REMOTE, DUMP_REMOTE))
    xml = r.stdout or ""
    if "<hierarchy" not in xml:
        raise RuntimeError("dump failed, stdout head=%r" % xml[:120])
    return xml


def parse_nodes(xml):
    root = ET.fromstring(xml)
    nodes = []
    for node in root.iter("node"):
        text = node.get("text") or ""
        desc = node.get("content-desc") or ""
        label = text or desc
        clickable = node.get("clickable") == "true"
        bounds = node.get("bounds") or ""
        m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", bounds)
        cx = cy = None
        real = False
        if m:
            x1, y1, x2, y2 = map(int, m.groups())
            cx, cy = (x1 + x2) // 2, (y1 + y2) // 2
            real = (x2 - x1) > 0 and (y2 - y1) > 0
        nodes.append({
            "label": label, "text": text, "desc": desc,
            "clickable": clickable, "real": real,
            "cx": cx, "cy": cy, "bounds": bounds,
            "cls": (node.get("class") or "").split(".")[-1],
        })
    return nodes


def save_snapshot(xml, nodes):
    texts = sorted({n["label"] for n in nodes if n["label"] and n["real"]})
    clickables = [n for n in nodes if n["clickable"] and n["real"] and n["label"]]
    snap = {"ts": time.time(), "texts": texts, "clickables": clickables, "xml_bytes": len(xml)}
    with open(SNAP, "w", encoding="utf-8") as f:
        json.dump(snap, f, ensure_ascii=False, indent=2)
    return snap


def load_snapshot():
    if not os.path.exists(SNAP):
        raise RuntimeError("no snapshot, run scan first")
    with open(SNAP, encoding="utf-8") as f:
        return json.load(f)


def cmd_scan():
    t0 = time.time()
    xml = dump_ui()
    nodes = parse_nodes(xml)
    snap = save_snapshot(xml, nodes)
    print("dump %.1fs, xml=%dB, texts=%d, clickables=%d" %
          (time.time() - t0, snap["xml_bytes"], len(snap["texts"]), len(snap["clickables"])))
    for i, n in enumerate(snap["clickables"]):
        print("[%d] %s  (%d,%d)  %s" % (i, n["label"], n["cx"], n["cy"], n["cls"]))


def resolve(target, clickables):
    target = target.strip()
    if re.fullmatch(r"\d+", target):
        i = int(target)
        if 0 <= i < len(clickables):
            return clickables[i]
        raise RuntimeError("index %d out of range (0..%d)" % (i, len(clickables) - 1))
    if re.fullmatch(r"-?\d+\s*,\s*-?\d+", target):
        x, y = [int(v) for v in target.split(",")]
        return {"label": "(%d,%d)" % (x, y), "cx": x, "cy": y}
    matches = [n for n in clickables if target in (n["label"] or "")]
    if not matches:
        raise RuntimeError("label %r not found in snapshot" % target)
    if len(matches) > 1:
        print("label %r matched %d nodes, using first: %s" % (target, len(matches), matches[0]["label"]))
    return matches[0]


def cmd_tap(targets, gap=0.35):
    snap = load_snapshot()
    clickables = snap["clickables"]
    for t in targets:
        n = resolve(t, clickables)
        print("tap %s -> (%d,%d)" % (n["label"], n["cx"], n["cy"]))
        adb("input tap %d %d" % (n["cx"], n["cy"]))
        if gap > 0:
            time.sleep(gap)
    print("done, %d taps, 0 dumps" % len(targets))


def cmd_texts():
    xml = dump_ui()
    nodes = parse_nodes(xml)
    texts = sorted({n["label"] for n in nodes if n["label"] and n["real"]})
    print("count=%d" % len(texts))
    for t in texts:
        print(t)


def cmd_verify():
    snap = load_snapshot()
    xml = dump_ui()
    nodes = parse_nodes(xml)
    now = {n["label"] for n in nodes if n["label"] and n["real"]}
    before = set(snap["texts"])
    added = sorted(now - before)
    removed = sorted(before - now)
    print("before=%d after=%d" % (len(before), len(now)))
    print("--- added (%d) ---" % len(added))
    for t in added[:60]:
        print("+ " + t)
    print("--- removed (%d) ---" % len(removed))
    for t in removed[:60]:
        print("- " + t)


def cmd_back():
    adb("input keyevent 4")
    print("BACK sent, 0 dumps")


def cmd_home():
    # monkey only brings an existing activity to foreground; it does NOT reset
    # WebView state (e.g. an open nav drawer). force-stop kills the process so
    # the next launch loads a clean Home. Wait 3s for WebView to be ready.
    subprocess.run([ADB, "shell", "am force-stop %s" % PKG], capture_output=True)
    time.sleep(0.6)
    subprocess.run([ADB, "shell", "monkey -p %s -c android.intent.category.LAUNCHER 1" % PKG],
                   capture_output=True)
    # Poll until WebView accessibility tree is non-empty instead of a fixed
    # sleep: cold start varies 3~6s and a premature dump returns count=0.
    deadline = time.time() + 15
    while time.time() < deadline:
        try:
            nodes = parse_nodes(dump_ui())
            if any(n["label"] for n in nodes if n["real"]):
                print("force-stopped + relaunched %s, WebView ready" % PKG)
                return
        except RuntimeError:
            pass
        time.sleep(1)
    print("relaunched %s but WebView not ready after 15s" % PKG)


def cmd_flow(steps):
    # One dump, then any sequence of tap/back/home/verify using the snapshot.
    for s in steps:
        if s == "scan":
            cmd_scan()
        elif s == "texts":
            cmd_texts()
        elif s == "verify":
            cmd_verify()
        elif s == "back":
            cmd_back()
        elif s == "home":
            cmd_home()
        elif s.startswith("tap:"):
            cmd_tap(s[4:].split("|"))
        else:
            print("unknown step %r" % s)


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return
    cmd = sys.argv[1]
    if cmd == "scan":
        cmd_scan()
    elif cmd == "tap":
        cmd_tap(sys.argv[2:])
    elif cmd == "texts":
        cmd_texts()
    elif cmd == "verify":
        cmd_verify()
    elif cmd == "back":
        cmd_back()
    elif cmd == "home":
        cmd_home()
    elif cmd == "flow":
        cmd_flow(sys.argv[2:])
    else:
        print("unknown cmd %r" % cmd)
        print(__doc__)


if __name__ == "__main__":
    main()
