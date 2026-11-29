#!/usr/bin/env python3
# Android/WebView tile-memory-overflow regression gate.
#
# Background: Chromium compositor drops tiles when per-renderer tile memory
# exceeds its budget ("cc/tiles/tile_manager.cc:998 WARNING: tile memory limits
# exceeded, some content may not draw"). On Heartflow this shows up as content
# blanking after swipe, caused by a high density of compositor layers
# (backdrop-filter / blur / infinite animations).
#
# This gate reproduces the symptom on a real device and reports:
#   - idle alerts  : tile warnings emitted while the app sits still (infinite
#                    animations alone can saturate the budget)
#   - swipe alerts : incremental warnings caused by N swipe gestures
#   - verdict      : FAIL if either exceeds the configured budget
#
# NOTE: this is a device probe, not a CI gate. Requires adb + a running app.
#
# Usage:
#   python scripts/android/check_tile_overflow.py            # default: 6s idle, 8 swipes
#   python scripts/android/check_tile_overflow.py --idle 3 --swipes 4
#   python scripts/android/check_tile_overflow.py --max-idle 200 --max-swipe 300

import argparse
import re
import subprocess
import sys
import time

ADB = r"C:\Users\tengxiaosu\AppData\Local\Android\Sdk\platform-tools\adb.exe"
PKG = "com.heartflow.app"
TOKEN = "tile memory limits exceeded"


def adb(*args, capture=True):
    cmd = [ADB] + list(args)
    if capture:
        return subprocess.run(cmd, capture_output=True, text=True,
                              encoding="utf-8", errors="replace")
    return subprocess.run(cmd)


def device_ready():
    r = adb("devices")
    lines = [l for l in (r.stdout or "").splitlines() if "\tdevice" in l]
    return len(lines) > 0


def foreground_is_app():
    r = adb("shell", "dumpsys window")
    m = re.search(r"mCurrentFocus=Window\{[^}]*\s+([^\s}]+)/", r.stdout or "")
    return bool(m and PKG in m.group(0))


def clear_logcat():
    adb("logcat", "-c")


def count_alerts():
    r = adb("logcat", "-d")
    return (r.stdout or "").count(TOKEN)


def swipe(n):
    # Alternate up/down to keep content moving without leaving the room.
    for i in range(n):
        if i % 2 == 0:
            adb("shell", "input swipe 720 500 720 1600 200")
        else:
            adb("shell", "input swipe 720 1600 720 500 200")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--idle", type=int, default=6, help="seconds to sit still")
    ap.add_argument("--swipes", type=int, default=8, help="number of swipes")
    ap.add_argument("--max-idle", type=int, default=200,
                    help="max tolerable idle alerts (default 200)")
    ap.add_argument("--max-swipe", type=int, default=300,
                    help="max tolerable swipe-net alerts (default 300)")
    args = ap.parse_args()

    if not device_ready():
        print("FAIL no adb device connected")
        return 2
    if not foreground_is_app():
        print("FAIL %s is not foreground; launch it first" % PKG)
        return 2

    clear_logcat()
    time.sleep(args.idle)
    idle = count_alerts()
    clear_logcat()
    swipe(args.swipes)
    time.sleep(2)
    swipe_net = count_alerts()

    idle_ok = idle <= args.max_idle
    swipe_ok = swipe_net <= args.max_swipe
    ok = idle_ok and swipe_ok
    print("tile-overflow gate: idle=%d (max %d) swipe_net=%d (max %d) -> %s" %
          (idle, args.max_idle, swipe_net, args.max_swipe,
           "PASS" if ok else "FAIL"))
    if not idle_ok:
        print("  idle saturation: infinite animations alone exceed tile budget")
    if not swipe_ok:
        print("  swipe saturation: compositor drops tiles on scroll -> blank content")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
