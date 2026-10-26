import json, urllib.request, os, re

URL = "http://192.168.0.128:8787/mcp"
HDR = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}
OUT = os.path.dirname(os.path.abspath(__file__))
ID = [2]

def call(method, params, rid=None):
    if rid is None:
        ID[0] += 1
        rid = ID[0]
    b = json.dumps({"jsonrpc": "2.0", "id": rid, "method": method, "params": params}).encode()
    req = urllib.request.Request(URL, data=b, headers=HDR, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            raw = r.read().decode("utf-8", "replace")
    except Exception as e:
        return {"_raw": "ERR:" + str(e)}
    try:
        return json.loads(raw)
    except Exception:
        return {"_raw": raw}

def tx(r):
    if not r: return ""
    if "_raw" in r: return r["_raw"]
    c = (r.get("result") or {}).get("content", [])
    return "".join(x.get("text", "") for x in c if x.get("type") == "text")

call("initialize", {"protocolVersion": "2024-11-05", "capabilities": {}, "clientInfo": {"name": "fb", "version": "1"}})
call("notifications/initialized", {}, rid=1)
op = call("tools/call", {"name": "mt_apk_workspace_open", "arguments": {"path": "AR星座_3.5.2.apk", "temporary": True}})
wid = re.search(r'"workspaceId"\s*:\s*"([^"]+)"', tx(op)).group(1)
print("workspaceId =", wid)

def read_paged(loc):
    buf = []
    start = 0
    for _ in range(300):
        args = {"workspaceId": wid, "editSessionId": "", "locator": loc,
                "limit": 2000, "maxChars": 131072, "startLine": start, "startColumn": 0}
        r = call("tools/call", {"name": "mt_apk_read_text", "arguments": args})
        inner = json.loads(tx(r)) if tx(r).strip().startswith("{") else {}
        if not inner.get("ok"):
            return "".join(buf), inner.get("error")
        d = inner.get("data", {})
        tw = d.get("textWindow") or {}
        text = tw.get("text", "") if isinstance(tw, dict) else ""
        buf.append(text)
        pag = d.get("pagination") or {}
        if (not d.get("truncated")) or (not pag.get("hasMore")):
            break
        nlines = text.count("\n")
        start += max(nlines, 1)
    return "".join(buf), None

for name in ["Data_XxStar.csv", "Data_XxStarDescription.csv"]:
    loc = "zip_entry:assets/" + name
    text, err = read_paged(loc)
    if err:
        print(f"FAIL {name}: {err}")
        continue
    safe = name  # 顶层文件直接用原名
    with open(os.path.join(OUT, safe), "w", encoding="utf-8") as f:
        f.write(text)
    print(f"OK {name}: {len(text)} chars, {text.count(chr(10))} lines")
