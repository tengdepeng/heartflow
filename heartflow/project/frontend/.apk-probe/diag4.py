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
r=call("tools/call",{"name":"mt_apk_read_text","arguments":{"locator":"zip_entry:assets/Data_Constellation_Content.csv","workspaceId":wid,"editSessionId":""}})
inner=json.loads(tx(r)); d=inner["data"]
print("truncated:",d.get("truncated"),"truncatedReason:",d.get("truncatedReason"))
print("textWindow len:",len(d.get("textWindow","")))
print("pagination:",json.dumps(d.get("pagination"),ensure_ascii=False)[:400])
print("textWindow head:\n",d.get("textWindow","")[:200])
