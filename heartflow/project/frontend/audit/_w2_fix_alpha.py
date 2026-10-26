old = """      stops.push({ r: q[0], g: q[1], b: q[2] })"""
new = """      stops.push({ r: q[0], g: q[1], b: q[2], a: q.length > 3 ? q[3] : 1 })"""
for f in ['audit/probe_light_v4.mjs', 'audit/probe_deep_v4.mjs']:
    raw = open(f, 'rb').read()
    crlf = b'\r\n' in raw
    data = raw.decode('utf-8').replace('\r\n', '\n')
    assert old in data, f + ' anchor not found'
    n = data.replace(old, new, 1)
    if crlf:
        n = n.replace('\n', '\r\n')
    open(f, 'wb').write(n.encode('utf-8'))
    print(f, 'alpha patched, crlf =', crlf)
