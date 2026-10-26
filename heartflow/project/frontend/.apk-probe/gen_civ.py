# -*- coding: utf-8 -*-
"""从已拉取的 APK 资源生成四个静态数据模块。"""
import io, json, csv, re

BASE = '.apk-probe/'
OUT = 'src/modules/'


def rd(p):
    return io.open(BASE + p, encoding='utf-8').read()


def ts(v):
    s = (v or '').replace('\r', ' ').replace('\n', ' ').strip()
    return s.replace('\\', '\\\\').replace("'", "\\'").replace('\r', ' ')


def w(path, text):
    io.open(OUT + path, 'w', encoding='utf-8', newline='').write(text)
    print('%-34s %7d 字符' % (path, len(text)))


# ============ 1. 星官对照表（文明根系）============
rows = list(csv.reader(io.StringIO(rd('Xingguan.csv'))))
desc = {}
for r in csv.reader(io.StringIO(rd('ar_XingguanDescription.csv'))):
    if len(r) >= 2:
        desc[r[0].strip()] = r[1]

items = []
for r in rows[1:]:
    if len(r) < 3 or not r[1].strip():
        continue
    key, name, mansion = r[0].strip(), r[1].strip(), r[2].strip()
    ra = r[3].strip() if len(r) > 3 else ''
    dec = r[4].strip() if len(r) > 4 else ''
    items.append((key, name, mansion, ra, dec))

xingguan = ['// ============================================================',
            '// 星官对照表（本地静态数据 · 零联网）',
            '//',
            '// 来源：第三方 App「AR星座」(com.fancyar.star 3.5.2) 的',
            '//   assets/Data_Xingguan.csv（星官名 / 所属星宿 / 赤经赤纬）',
            '//   assets/Data_XingguanDescription.csv（星官释义，315 条）',
            '// 说明：星官是中国古代把天球分区的方式（283 官说），',
            '//   此处为其一子集（%d 条）。释义属**现代科普转述**，各家说法或有出入，' % len(items),
            '//   仅作知识呈现，不作判断依据（宪法第 3 条）。',
            '// ============================================================',
            '',
            '/** 一个星官 */',
            'export interface XingguanItem {',
            '  /** 星官名（如「库楼」） */',
            '  name: string',
            '  /** 所属二十八宿（如「角宿」） */',
            '  mansion: string',
            '  /** 赤经（度） */',
            '  ra: string',
            '  /** 赤纬（度） */',
            '  dec: string',
            '  /** 释义（来自该 App 的科普数据，可为空） */',
            '  desc: string',
            '}',
            '',
            '/** 三垣（与二十八宿合称三垣二十八宿） */',
            "export const THREE_ENCLOSURES: readonly string[] = ['紫微垣', '太微垣', '天市垣']\n",
            '/** 星官表 */',
            'export const XINGGUAN: readonly XingguanItem[] = [']
for key, name, mansion, ra, dec in items:
    xingguan.append("  { name: '%s', mansion: '%s', ra: '%s', dec: '%s', desc: '%s' },"
                    % (ts(name), ts(mansion), ts(ra), ts(dec), ts(desc.get(key, ''))[:400]))
xingguan.append(']')
w('civilization/xingguan-data.ts', '\n'.join(xingguan))

# ============ 2. 中国历史（朝代 + 事件）============
hist = json.loads(rd('wnl_chinaHistoryEvent.json'))
dyn_rows = []
for d in hist:
    dyn = d.get('dynasty', '')
    period = d.get('period', '')
    evs = []
    for e in d.get('event', []) or []:
        date = e.get('date', '')
        items_ = e.get('event', [])
        evs.append((date, '、'.join(items_) if isinstance(items_, list) else str(items_)))
    dyn_rows.append((dyn, period, evs))

hc = ['// ============================================================',
      '// 中国历史年表（朝代 + 重大事件，本地静态数据 · 零联网）',
      '//',
      '// 来源：第三方 App「万年日历」(wnl.cn.chuantong) 的',
      '//   assets/chinaHistoryEvent.json（20 个朝代 / %d 条事件）' % sum(len(e) for _, _, e in dyn_rows),
      '// ⚠️ 其中「约公元前21世纪」等为**约数**，用于历史年表定位与择日参考，不作精确纪年。',
      '// ============================================================',
      '',
      '/** 一个朝代下的事件 */',
      'export interface HistoryEvent {',
      '  /** 时间描述（如「约公元前21世纪」「618年」） */',
      '  date: string',
      '  /** 事件 */',
      '  text: string',
      '}',
      '',
      '/** 一个朝代 */',
      'export interface Dynasty {',
      '  /** 朝代名 */',
      '  name: string',
      '  /** 起止（如「约公元前21世纪～约公元前16世纪」） */',
      '  period: string',
      '  /** 重大事件 */',
      '  events: readonly HistoryEvent[]',
      '}',
      '',
      '/** 历朝年表（自上古至今） */',
      'export const DYNASTIES: readonly Dynasty[] = [']
for name, period, evs in dyn_rows:
    hc.append("  { name: '%s', period: '%s', events: [" % (ts(name), ts(period)))
    for date, text in evs:
        hc.append("    { date: '%s', text: '%s' }," % (ts(date), ts(text)[:200]))
    hc.append('  ] },')
hc.append(']')
w('civilization/history-data.ts', '\n'.join(hc))

# ============ 3. 时辰养生（十二经对应）============
sc = json.loads(rd('wnl_shiChenHealth.json'))
sc_rows = []
for item in sc:
    nm = item.get('name') or item.get('jingMai') or ''
    if not nm:
        # 取内部第一处中文名
        nm = (list(item.keys())[0] if item else '')
    zhu = []
    for k, v in item.items():
        if isinstance(v, dict):
            det = v.get('detail')
            if isinstance(det, list):
                for e in det:
                    if isinstance(e, dict) and e.get('title'):
                        zhu.append((e['title'], e.get('detail', '')))
            elif isinstance(det, str):
                zhu.append((k, det))
    sc_rows.append((nm, zhu[:6]))

sy = ['// ============================================================',
      '// 时辰养生（十二经脉 · 本地静态数据 · 零联网）',
      '//',
      '// 来源：第三方 App「万年日历」的 assets/shiChenHealth.json（12 经脉 / %d 条）'
      % sum(len(z) for _, z in sc_rows),
      '// ⚠️ 属传统养生说法，**非医学建议**；仅作文化呈现，不作健康指导。',
      '// ============================================================',
      '',
      '/** 一条养生条目 */',
      'export interface HealthNote {',
      '  /** 小标题（如「胆经主治」） */',
      '  title: string',
      '  /** 内容 */',
      '  detail: string',
      '}',
      '',
      '/** 一条经脉的养生条目 */',
      'export interface MeridianHealth {',
      '  /** 经脉名 */',
      '  name: string',
      '  /** 条目 */',
      '  notes: readonly HealthNote[]',
      '}',
      '',
      '/** 十二经养生 */',
      'export const MERIDIAN_HEALTH: readonly MeridianHealth[] = [']
for nm, zhu in sc_rows:
    sy.append("  { name: '%s', notes: [" % ts(nm))
    for title, detail in zhu:
        sy.append("    { title: '%s', detail: '%s' }," % (ts(title)[:40], ts(detail)[:300]))
    sy.append('  ] },')
sy.append(']')
w('civilization/health-data.ts', '\n'.join(sy))

print()
print('星官 %d · 朝代 %d · 历史事件 %d · 经脉 %d'
      % (len(items), len(dyn_rows), sum(len(e) for _, _, e in dyn_rows), len(sc_rows)))