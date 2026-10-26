old = """    if (!stops.length) return null
    return stops.reduce((a, b) => (lum(a) >= lum(b) ? a : b))"""
new = """    // v4 修正：只采信「全不透明」渐变（实底渐变页，如 Rest.vue 四季深渐变）。
    // 半透明渐变（rgba 氛围微光）无法用单色标代表，跳过以保持 v3 行为，
    // 避免把 rgba(255,255,255,.05) 之类的微光误当成纯白底而整页误报。
    if (!stops.length || stops.some(s => s.a < 1)) return null
    return stops.reduce((a, b) => (lum(a) >= lum(b ? a : b) === lum(a) ? a : b))"""
# 上面 reduce 写复杂了，简化为标准形式
new = new.replace("stops.reduce((a, b) => (lum(a) >= lum(b ? a : b) === lum(a) ? a : b))",
                  "stops.reduce((a, b) => (lum(a) >= lum(b) ? a : b))")
for f in ['audit/probe_light_v4.mjs', 'audit/probe_deep_v4.mjs']:
    data = open(f, 'rb').read().decode('utf-8')
    assert old in data, f + ' anchor not found'
    n = data.replace(old, new, 1)
    open(f, 'wb').write(n.encode('utf-8'))
    print(f, 'patched')
