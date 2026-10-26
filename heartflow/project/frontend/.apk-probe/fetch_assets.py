# -*- coding: utf-8 -*-
"""从 MT MCP 拉取万年日历 / AR星座 的文本资源到本地。"""
import json, io, urllib.request

U = 'http://192.168.0.128:8787/mcp'


def call(name, args):
    payload = {'jsonrpc': '2.0', 'id': 1, 'method': 'tools/call',
               'params': {'name': name, 'arguments': args}}
    req = urllib.request.Request(
        U, data=json.dumps(payload).encode('utf-8'),
        headers={'Content-Type': 'application/json',
                 'Accept': 'application/json, text/event-stream'})
    with urllib.request.urlopen(req, timeout=240) as r:
        return json.loads(json.loads(r.read().decode('utf-8'))['result']['content'][0]['text'])


def read_text(ws, locator, limit=2000, maxchars=131072):
    inner = call('mt_apk_read_text', {
        'workspaceId': ws, 'editSessionId': '', 'locator': locator,
        'limit': limit, 'maxChars': maxchars})
    if not inner.get('ok'):
        print('  ERR', locator, json.dumps(inner.get('error'), ensure_ascii=False)[:150])
        return None
    tw = (inner['data'])['textWindow']
    return tw['text']


TARGETS = [
    # AR星座：星官释义 + 神话
    ('5fmts0q0', 'zip_entry:assets/Data_XingguanDescription.csv', 'ar_XingguanDescription.csv'),
    ('5fmts0q0', 'zip_entry:assets/Data_XingguanMyth.csv', 'ar_XingguanMyth.csv'),
    ('5fmts0q0', 'zip_entry:assets/Data_Xingxiu.csv', 'ar_Xingxiu.csv'),
    # 万年日历：朝代 + 历史事件 + 时辰养生
    ('suhaabn7', 'zip_entry:assets/chinaHistoryEvent.json', 'wnl_chinaHistoryEvent.json'),
    ('suhaabn7', 'zip_entry:assets/shiChenHealth.json', 'wnl_shiChenHealth.json'),
    ('suhaabn7', 'zip_entry:assets/data.json', 'wnl_data.json'),
]

for ws, locator, out in TARGETS:
    t = read_text(ws, locator)
    if t is None:
        continue
    p = '.apk-probe/' + out
    io.open(p, 'w', encoding='utf-8', newline='').write(t)
    print('%-34s %7d 字符  %d 行' % (out, len(t), t.count('\n') + 1))