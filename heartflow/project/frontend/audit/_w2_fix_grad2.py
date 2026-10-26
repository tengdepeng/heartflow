old = """    if (!stops.length) return null
    return stops.reduce((a, b) => (lum(a) >= lum(b) ? a : b))"""
new_lines = [
    "    // v4 修正：只采信「全不透明」渐变（实底渐变页，如 Rest.vue 四季深渐变）。",
    "    // 半透明渐变（rgba 氛围微光）无法用单色标代表，跳过以保持 v3 行为，",
    "    // 避免把 rgba(255,255,255,.05) 之类的微光误当成纯白底而整页误报。",
    "    if (!stops.length || stops.some(s => s.a < 1)) return null",
    "    return stops.reduce((a, b) => (lum(a) >= lum(b) ? a : b))",
]
new = "\n".join(new_lines)
for f in ['audit/probe_light_v4.mjs', 'audit/probe_deep_v4.mjs']:
    raw = open(f, 'rb').read()
    crlf = b'\r\n' in raw
    data = raw.decode('utf-8').replace('\r\n', '\n')
    assert old in data, f + ' anchor not found'
    n = data.replace(old, new, 1)
    if crlf:
        n = n.replace('\n', '\r\n')
    open(f, 'wb').write(n.encode('utf-8'))
    print(f, 'patched, crlf =', crlf)
