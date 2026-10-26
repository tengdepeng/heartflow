import json, urllib.request, os, re

URL = "http://192.168.0.128:8787/mcp"
HDR = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}
APK = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(APK, "..", "src", "modules", "civilization"))
ID = [2]

def call(method, params, rid=None):
    if rid is None:
        ID[0] += 1
        rid = ID[0]
    b = json.dumps({"jsonrpc": "2.0", "id": rid, "method": method, "params": params}).encode()
    req = urllib.request.Request(URL, data=b, headers=HDR, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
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

print("open workspace...")
call("initialize", {"protocolVersion": "2024-11-05", "capabilities": {}, "clientInfo": {"name": "b", "version": "1"}})
call("notifications/initialized", {}, rid=1)
op = call("tools/call", {"name": "mt_apk_workspace_open", "arguments": {"path": "AR星座_3.5.2.apk", "temporary": True}})
wid = re.search(r'"workspaceId"\s*:\s*"([^"]+)"', tx(op)).group(1)

# ---- 1) 翻页拉 HYG 主表 ----
print("fetching Data_hygdata_v37.csv (paged)...")
hyg_lines = []
start = 0
pages = 0
while True:
    args = {"workspaceId": wid, "editSessionId": "", "locator": "zip_entry:assets/Data_hygdata_v37.csv",
            "limit": 2000, "maxChars": 131072, "startLine": start, "startColumn": 0}
    r = call("tools/call", {"name": "mt_apk_read_text", "arguments": args})
    inner = json.loads(tx(r)) if tx(r).strip().startswith("{") else {}
    if not inner.get("ok"):
        print("  HYG read error:", inner.get("error")); break
    d = inner.get("data", {})
    tw = d.get("textWindow") or {}
    text = tw.get("text", "") if isinstance(tw, dict) else ""
    for ln in text.split("\n"):
        if not ln.strip(): continue
        if ln.startswith("id,hip,hd,"): continue  # 表头
        hyg_lines.append(ln)
    pages += 1
    pag = d.get("pagination") or {}
    if (not d.get("truncated")) or (not pag.get("hasMore")):
        break
    start += text.count("\n")
    if pages > 200:
        print("  safety break"); break
print(f"  HYG 数据行: {len(hyg_lines)} (pages={pages})")

# 建索引：by id, by hip
hyg_by_id = {}
hyg_by_hip = {}
for ln in hyg_lines:
    p = ln.split(",")
    if len(p) < 15: continue
    hid, hip, hd = p[0].strip(), p[1].strip(), p[2].strip()
    ra, dec = p[5].strip(), p[6].strip()
    mag, bayer, proper, con = p[8].strip(), p[11].strip(), p[4].strip(), p[13].strip()
    rec = (ra, dec, mag, bayer, proper, con)
    if hid: hyg_by_id[hid] = rec
    if hip: hyg_by_hip[hip] = rec
print(f"  HYG indexed: id={len(hyg_by_id)} hip={len(hyg_by_hip)}")

# ---- 2) Data_XxStar 本地 join ----
def csv_local(name):
    with open(os.path.join(APK, name), encoding="utf-8") as f:
        return [l for l in f.read().splitlines() if l.strip()]

xx = csv_local("Data_XxStar.csv")
stars = []  # name|mansion|ra|dec|mag|proper|bayer|con
miss = 0
for ln in xx[1:]:
    p = ln.split(",")
    if len(p) < 8: continue
    key_xx, hip, hd, hr, nebula, key_hyg, name, xg = [c.strip() for c in p[:8]]
    rec = hyg_by_id.get(key_hyg) or hyg_by_hip.get(hip) or hyg_by_hip.get(hd)
    if not rec:
        miss += 1
        continue
    ra, dec, mag, bayer, proper, con = rec
    try:
        ra_f, dec_f, mag_f = float(ra), float(dec), float(mag)
    except Exception:
        continue
    stars.append(f"{name}|{xg}|{ra_f:.4f}|{dec_f:.4f}|{mag_f:.2f}|{proper}|{bayer}|{con}")
print(f"  逐星 join 成功: {len(stars)}, 未匹配: {miss}")

# ---- 3) Xingguan_Line 连线 (按 星官 顺序 key_xg) ----
xg_names = [ln.split(",")[1].strip() for ln in csv_local("Data_Xingguan.csv")[1:]]
edges = []  # 星官名|星A,星B;星C,星D
line_files = sorted([f for f in os.listdir(APK) if f.startswith("Xingguan_Line__") and f.endswith(".csv")],
                    key=lambda f: int(re.search(r'(\d+)\.csv$', f).group(1)))
for lf in line_files:
    idx = int(re.search(r'(\d+)\.csv$', lf).group(1)) - 1
    if idx < 0 or idx >= len(xg_names): continue
    gname = xg_names[idx]
    pairs = []
    with open(os.path.join(APK, lf), encoding="utf-8") as f:
        for row in f.read().splitlines():
            row = row.strip()
            if not row: continue
            a, _, b = row.partition(",")
            if a and b:
                pairs.append(f"{a.strip()},{b.strip()}")
    if pairs:
        edges.append(f"{gname}|" + ";".join(pairs))
print(f"  连线 星官数: {len(edges)}")

# ---- 4) 写 TS 模块 ----
ts_path = os.path.join(OUT, "xingguan-stars.ts")
header = '''// ============================================================
// 二十八宿逐星数据（自动生成 · 本地静态 · 零联网）
//
// 来源：APK assets/Data_XxStar.csv（中文星名 + xg 宿号 + hip/hd/key_hyg）
//       与 assets/Data_hygdata_v37.csv（HYG 主表 ra/dec/mag/bayer/proper/con）
//       按 key_hyg / hip 关联得出逐星精位与西名。
//       连线来自 assets/Xingguan_Line/<key_xg>.csv。
//
// 字段分隔符 "|"，行分隔 "\\n"；proper=西文专名(如 Spica)，bayer=拜耳缩写(如 alf)，
// con=星座缩写(如 Vir)。ra/dec 为 J2000 近似（度）。
// ⚠️ 仅作天文知识呈现，不作任何评判（宪法：只呈现不评判）。
// ============================================================

export interface XingguanStar {
  /** 中文星名，如 角宿一 */
  name: string
  /** 二十八宿编号 1-28 */
  mansion: number
  /** 赤经（度，J2000） */
  ra: number
  /** 赤纬（度，J2000） */
  dec: number
  /** 视星等 */
  mag: number
  /** 西文专名（可能为空） */
  proper: string
  /** 拜耳缩写（可能为空） */
  bayer: string
  /** 星座缩写（可能为空） */
  con: string
}

export interface StarLine { /** 星官名 */ group: string; /** [星A,星B] 连线对 */ edges: [string, string][] }

export const XINGGUAN_STARS_RAW = `''' + "name|mansion|ra|dec|mag|proper|bayer|con\n" + "\n".join(stars) + '''`;

export const STAR_LINES_RAW = `''' + "\n".join(edges) + '''`;

export function parseXingguanStars(): XingguanStar[] {
  return XINGGUAN_STARS_RAW.split("\\n").filter(Boolean).map((l) => {
    const [name, mansion, ra, dec, mag, proper, bayer, con] = l.split("|")
    return { name, mansion: Number(mansion), ra: Number(ra), dec: Number(dec), mag: Number(mag), proper: proper || "", bayer: bayer || "", con: con || "" }
  })
}

export function parseStarLines(): StarLine[] {
  return STAR_LINES_RAW.split("\\n").filter(Boolean).map((l) => {
    const [group, rest] = l.split("|")
    const edges = (rest || "").split(";").filter(Boolean).map((p) => {
      const [a, b] = p.split(",")
      return [a, b] as [string, string]
    })
    return { group, edges }
  })
}
'''
with open(ts_path, "w", encoding="utf-8") as f:
    f.write(header)
print(f"\n写出 {ts_path}")
print(f"  逐星 {len(stars)} 条, 连线星官 {len(edges)} 个")
print(f"  文件大小 {os.path.getsize(ts_path)//1024} KB")
