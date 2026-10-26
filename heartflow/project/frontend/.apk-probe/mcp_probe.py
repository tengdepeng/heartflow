import json, urllib.request, re

URLS = ["http://10.55.133.70:8787/mcp", "http://10.20.54.85:8787/mcp"]
APK = "AR星座_3.5.2.apk"


def call(url, method, params, rid=2):
    b = json.dumps({"jsonrpc": "2.0", "id": rid, "method": method, "params": params}).encode()
    req = urllib.request.Request(
        url, data=b,
        headers={"Content-Type": "application/json", "Accept": "application/json, text/event-stream"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            raw = r.read().decode("utf-8", "replace")
    except Exception as e:
        return None, f"ERR:{e}"
    try:
        return json.loads(raw), None
    except Exception:
        return {"_raw": raw[:500]}, None


for url in URLS:
    print("=== trying", url, "===")
    r, e = call(url, "initialize", {"protocolVersion": "2024-11-05", "capabilities": {}, "clientInfo": {"name": "p", "version": "1"}})
    if e:
        print("  initialize failed:", e)
        continue
    print("  initialize ok")
    call(url, "notifications/initialized", {}, rid=1)
    op, e = call(url, "tools/call", {"name": "mt_apk_workspace_open", "arguments": {"path": APK, "temporary": True}})
    if e:
        print("  workspace_open failed:", e)
        continue
    txt = ""
    if op:
        c = (op.get("result") or {}).get("content", [])
        txt = "".join(x.get("text", "") for x in c if x.get("type") == "text")
    print("  workspace_open resp:", txt[:400])
    m = re.search(r'"workspaceId"\s*:\s*"([^"]+)"', txt)
    if not m:
        print("  no workspaceId; full:", txt[:800])
        continue
    wid = m.group(1)
    print("  workspaceId:", wid)
    r2, e = call(url, "tools/call", {"name": "mt_apk_read_text", "arguments": {"workspaceId": wid, "editSessionId": "", "locator": "zip_entry:assets/Data_hygdata_v37.csv", "limit": 3, "maxChars": 4096, "startLine": 0, "startColumn": 0}})
    if e:
        print("  read failed:", e)
        continue
    t2 = ""
    if r2:
        c = (r2.get("result") or {}).get("content", [])
        t2 = "".join(x.get("text", "") for x in c if x.get("type") == "text")
    inner = json.loads(t2) if t2.strip().startswith("{") else {}
    print("  HYG first page:", json.dumps(inner, ensure_ascii=False)[:600])
    print("  >>> URL", url, "WORKS")
    break
else:
    print("=== NO URL WORKED ===")
