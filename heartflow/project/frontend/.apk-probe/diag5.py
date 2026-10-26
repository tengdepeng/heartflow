import json, urllib.request, re
URL="http://192.168.0.128:8787/mcp"; HDR={"Content-Type":"application/json","Accept":"application/json, text/event-stream"}; ID=[2]
def call(m,p,rid=None):
    if rid is None: ID[0]+=1; rid=ID[0]
    b=json.dumps({"jsonrpc":"2.0","id":rid,"method":m,"params":p}).encode()
    req=urllib.request.Request(URL,data=b,headers=HDR,method="POST")
    try:
        with urllib.request.urlopen(req,timeout=90) as r: raw=r.read().decode("utf-8","replace")
    except Exception as e: raw="ERR:"+str(e)
    try: return json.loads(raw)
    except: return {"_raw":raw}
def tx(r):
    if not r: return ""
    if "_raw" in r: return r["_raw"]
    c=(r.get("result") or {}).get("content",[]); return "".join(x.get("text","") for x in c if x.get("type")=="text")
call("initialize",{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"d","version":"1"}})
call("notifications/initialized",{},rid=1)
op=call("tools/call",{"name":"mt_apk_workspace_open","arguments":{"path":"AR星座_3.5.2.apk","temporary":True}})
wid=re.search(r'"workspaceId"\s*:\s*"([^"]+)"',tx(op)).group(1)
r=call("tools/call",{"name":"mt_apk_read_text","arguments":{"locator":"zip_entry:assets/Data_Xingguan.csv","workspaceId":wid,"editSessionId":""}})
full=tx(r)
print("FULL len:",len(full))
print("contains 'key_xg':", "key_xg" in full)
print("contains 'xg_星官介绍':", "xg_星官介绍" in full)
inner=json.loads(full); d=inner["data"]
for k in d:
    v=d[k]
    if isinstance(v,str):
        print(f"  {k}: str len={len(v)} head={v[:60]!r}")
    else:
        print(f"  {k}: {type(v).__name__} = {v!r}"[:120])
