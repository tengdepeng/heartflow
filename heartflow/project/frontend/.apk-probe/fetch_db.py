# -*- coding: utf-8 -*-
"""从 MT MCP 拉取 万年日历 的 assets/CalendarDB.db 到本地（分页 hex）。"""
import json, io, urllib.request

U = 'http://192.168.0.128:8787/mcp'


def call(name, args):
    payload = {
        'jsonrpc': '2.0',
        'id': 1,
        'method': 'tools/call',
        'params': {'name': name, 'arguments': args},
    }
    req = urllib.request.Request(
        U,
        data=json.dumps(payload).encode('utf-8'),
        headers={'Content-Type': 'application/json',
                 'Accept': 'application/json, text/event-stream'},
    )
    with urllib.request.urlopen(req, timeout=180) as r:
        return json.loads(json.loads(r.read().decode('utf-8'))['result']['content'][0]['text'])


def fetch_entry(apk, entry, out):
    off, buf, total = 0, bytearray(), None
    while True:
        inner = call('mt_zip_read_bytes', {
            'path': apk, 'password': '', 'entryPath': entry,
            'byteOffset': off, 'maxBytes': 65536,
        })
        if not inner.get('ok'):
            print('ERR', json.dumps(inner.get('error'), ensure_ascii=False)[:200])
            return False
        data = inner['data']
        total = data.get('totalBytes', total)
        buf.extend(bytes.fromhex(data['hex']))
        if not data.get('hasMore'):
            break
        off = data['nextByteOffset']
        print('  %d / %d' % (len(buf), total))
    with io.open(out, 'wb') as f:
        f.write(bytes(buf))
    print('saved %s: %d bytes (expected %s)' % (out, len(buf), total))
    return True


if __name__ == '__main__':
    fetch_entry('万年日历_2.0.00.apk', 'assets/CalendarDB.db',
                'E:/Heartflow/heartflow/project/frontend/.apk-probe/CalendarDB.db')