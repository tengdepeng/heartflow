import json, urllib.request, re

URL = "http://192.168.0.128:8787/mcp"
HDR = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}
ID = [2]

def call(method, params, rid=None, note=""):
    if rid is None:
        ID[0] += 1
        rid = ID[0]
    body = json.dumps({"jsonrpc": "2.0", "id": rid, "method": method, "params": params}).encode("utf-8")
    req = urllib.request.Request(URL, data=body, headers=HDR, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            raw = r.read().decode("utf-8", "replace")
    except Exception as e:
        raw = "ERR:" + str(e)
    print(f"\n--- {note} ({method}) raw ---")
    print(raw[:600])
    try:
        return json.loads(raw)
    except Exception:
        return {"_raw": raw}

def text_of(resp):
    if not resp:
        return ""
    if "_raw" in resp:
        return resp["_raw"]
    c = (resp.get("result") or {}).get("content", [])
    return "".join(x.get("text", "") for x in c if x.get("type") == "text")

call("initialize", {"protocolVersion": "2024-11-05", "capabilities": {}, "clientInfo": {"name": "d", "version": "1"}})
call("notifications/initialized", {}, rid=1)
op = call("tools/call", {"name": "mt_apk_workspace_open", "arguments": {"path": "AR星座_3.5.2.apk", "temporary": True}}, note="open")
wid = re.search(r'"workspaceId"\s*:\s*"([^"]+)"', text_of(op)).group(1)
print("WID=", wid)

for loc in ["zip_entry:assets/Xingguan_Line/1.csv", "zip_entry:assets/Data_Xingguan.csv", "zip_entry:assets/Data_Constellation_Content.csv"]:
    r1 = call("tools/call", {"name": "mt_apk_read_text", "arguments": {"locator": loc}}, note="read NO-wid " + loc)
    r2 = call("tools/call", {"name": "mt_apk_read_text", "arguments": {"locator": loc, "workspaceId": wid}}, note="read WID " + loc)
    print(f"  >> {loc}: NO-wid len={len(text_of(r1))}, WITH-wid len={len(text_of(r2))}")
