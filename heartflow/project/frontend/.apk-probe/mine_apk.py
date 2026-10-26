import json, urllib.request, os, re, sys

URL = "http://192.168.0.128:8787/mcp"
HDR = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}
OUT = os.path.dirname(os.path.abspath(__file__))
ID = [2]

def call(method, params, rid=None):
    if rid is None:
        ID[0] += 1
        rid = ID[0]
    body = json.dumps({"jsonrpc": "2.0", "id": rid, "method": method, "params": params}).encode("utf-8")
    req = urllib.request.Request(URL, data=body, headers=HDR, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            raw = r.read().decode("utf-8", "replace")
    except Exception as e:
        return {"_raw": "ERR:" + str(e)}
    try:
        return json.loads(raw)
    except Exception:
        return {"_raw": raw}

def tx(resp):
    if not resp:
        return ""
    if "_raw" in resp:
        return resp["_raw"]
    c = (resp.get("result") or {}).get("content", [])
    return "".join(x.get("text", "") for x in c if x.get("type") == "text")

def read_text(wid, loc):
    """返回 (text, error_or_None)。处理分页。"""
    parts, cur = [], None
    for _ in range(20):
        args = {"locator": loc, "workspaceId": wid, "editSessionId": ""}
        if cur:
            args["pagination"] = {"cursor": cur}
        r = call("tools/call", {"name": "mt_apk_read_text", "arguments": args})
        inner = json.loads(tx(r)) if tx(r).strip().startswith("{") else {}
        if not inner.get("ok"):
            return ("".join(parts), inner.get("error"))
        d = inner.get("data", {})
        tw = d.get("textWindow") or {}
        text = tw.get("text", "") if isinstance(tw, dict) else ""
        parts.append(text)
        pag = d.get("pagination") or {}
        if not d.get("truncated") or not pag.get("hasMore"):
            cur = pag.get("nextCursor")
            if not cur:
                break
            continue
        cur = pag.get("nextCursor")
        if not cur:
            break
    return ("".join(parts), None)

# 1) init
call("initialize", {"protocolVersion": "2024-11-05", "capabilities": {}, "clientInfo": {"name": "mine", "version": "1"}})
call("notifications/initialized", {}, rid=1)

# 2) open
op = call("tools/call", {"name": "mt_apk_workspace_open", "arguments": {"path": "AR星座_3.5.2.apk", "temporary": True}})
wid = re.search(r'"workspaceId"\s*:\s*"([^"]+)"', tx(op)).group(1)
print("workspaceId =", wid)

# 3) list assets csv
ls = call("tools/call", {"name": "mt_apk_list", "arguments": {"view": "zip_entries", "workspaceId": wid, "editSessionId": "", "prefix": "assets/", "limit": 1000}})
ls_text = tx(ls)
with open(os.path.join(OUT, "_zip_entries.json"), "w", encoding="utf-8") as f:
    f.write(ls_text)
csv_paths = sorted(set(re.findall(r'assets/[^\"\s\\]+\.csv', ls_text)))
print("CSV 条目数:", len(csv_paths))

# 4) 逐个读回
ok, fail, trunc = [], [], []
for p in csv_paths:
    loc = "zip_entry:" + p
    text, err = read_text(wid, loc)
    if err or not text.strip():
        fail.append((p, str(err)[:80]))
        continue
    safe = p.replace("assets/", "").replace("/", "__")
    with open(os.path.join(OUT, safe), "w", encoding="utf-8") as f:
        f.write(text)
    ok.append((p, len(text)))

print(f"\n读取成功 {len(ok)} / 失败 {len(fail)}")
for p, n in ok:
    print(f"  OK   {p}  ({n} chars)")
for p, e in fail:
    print(f"  FAIL {p}  {e}")
