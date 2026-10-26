"""重连新 MCP(10.55.133.70) 后：补抓此前失败的 CSV。
⚠️ 新版 API 不再接受 pagination 对象，改用 startLine / limit / maxChars 分页。
"""
import json, urllib.request, os, re, sys

URL = "http://10.55.133.70:8787/mcp"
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
        with urllib.request.urlopen(req, timeout=240) as r:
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


def call_read(wid, loc, start_line=None, max_chars=131072):
    args = {"locator": loc, "workspaceId": wid, "editSessionId": "", "maxChars": max_chars}
    if start_line is not None:
        args["startLine"] = start_line
    r = call("tools/call", {"name": "mt_apk_read_text", "arguments": args})
    t = tx(r)
    inner = json.loads(t) if t.strip().startswith("{") else {}
    if not inner.get("ok"):
        return None, inner.get("error")
    d = inner.get("data", {})
    tw = d.get("textWindow") or {}
    text = tw.get("text", "") if isinstance(tw, dict) else ""
    meta = {k: v for k, v in d.items() if k != "textWindow"}
    return (text, meta), None


call("initialize", {"protocolVersion": "2024-11-05", "capabilities": {}, "clientInfo": {"name": "mine2", "version": "1"}})
call("notifications/initialized", {}, rid=1)

op = call("tools/call", {"name": "mt_apk_workspace_open", "arguments": {"path": "AR星座_3.5.2.apk", "temporary": True}})
m = re.search(r'"workspaceId"\s*:\s*"([^"]+)"', tx(op))
if not m:
    print("OPEN FAIL:", tx(op)[:500]); raise SystemExit(1)
wid = m.group(1)
print("workspaceId =", wid, flush=True)

targets = sys.argv[1:] or ["assets/Data_Asteroid.csv", "assets/Data_HygStarDescription.csv"]
for p in targets:
    all_text, start, pages = "", 1, 0
    while pages < 400:
        res, err = call_read(wid, "zip_entry:" + p, start_line=start)
        if err:
            print("ERR", p, json.dumps(err, ensure_ascii=False)[:300]); break
        text, meta = res
        if not text:
            break
        all_text += text
        pages += 1
        nlines = text.count("\n")
        # 下一页起点
        nxt = meta.get("nextStartLine") or meta.get("nextLine") or meta.get("endLine")
        if isinstance(nxt, int):
            new_start = nxt if nxt > start else start + max(nlines, 1)
        else:
            new_start = start + max(nlines, 1)
        if not meta.get("truncated", True):
            break
        if new_start <= start:
            break
        start = new_start
    safe = p.replace("assets/", "").replace("/", "__")
    if all_text.strip():
        with open(os.path.join(OUT, safe), "w", encoding="utf-8") as f:
            f.write(all_text)
        print("OK", p, len(all_text), "chars /", all_text.count("\n"), "lines / pages", pages, flush=True)
    else:
        print("EMPTY", p, flush=True)
