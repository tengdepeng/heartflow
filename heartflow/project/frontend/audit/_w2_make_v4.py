import re, io

def make(src, dst, outname):
    data = open(src, 'rb').read().decode('utf-8')
    # 保持 CRLF：读入后按 \r\n 处理；replacement 用 \r\n
    crlf = '\r\n' in data
    norm = data.replace('\r\n', '\n')

    # 1) 头部注释
    norm = norm.replace('// W2 深色回归探针（v3 口径）', '// W2 深色回归探针（v4 口径 · gradient 感知）')
    norm = norm.replace('// W2 浅底回归探针（v3 口径）', '// W2 浅底回归探针（v4 口径 · gradient 感知）')

    # 2) 注入 gradLightest 函数（放在 parse 定义之后）
    anchor = "  const lum = (c) => {"
    grad_fn = """  // v4 新增：解析 background-image 中的渐变色标，取最浅者（luminance 最大）。
  // 动机：v3 只读 background-color，整页 linear-gradient 容器（如 Rest.vue 四季深渐变）
  // 对探针透明，bg 一路误取 body 浅底 → 浅底主题下整页误报。取最浅色标 = 对浅字最严苛。
  const gradLightest = (img) => {
    if (!img || img === 'none' || !/gradient/i.test(img)) return null
    const stops = []
    let m
    const hexRe = /#([0-9a-fA-F]{3,8})\b/g
    while ((m = hexRe.exec(img))) {
      let h = m[1]
      if (h.length === 3) h = h.split('').map(c => c + c).join('')
      if (h.length >= 8) h = h.slice(0, 6)
      if (h.length !== 6) continue
      stops.push({ r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) })
    }
    const rgbRe = /rgba?\(([^)]+)\)/g
    while ((m = rgbRe.exec(img))) {
      const q = m[1].split(/[,\s/]+/).filter(Boolean).map(Number)
      if (q.length < 3 || q.some(Number.isNaN)) continue
      stops.push({ r: q[0], g: q[1], b: q[2] })
    }
    if (!stops.length) return null
    return stops.reduce((a, b) => (lum(a) >= lum(b) ? a : b))
  }
"""
    assert anchor in norm, 'lum anchor not found'
    norm = norm.replace(anchor, grad_fn + anchor, 1)

    # 3) 改 bgOf：gradient 优先于 background-color
    old_bg = """    for (const n of anc) {
      const st = getComputedStyle(n)
      const q = parse(st.backgroundColor)
      opAcc *= Number(st.opacity)
      if (q && q.a > 0) layers.push({ q: { ...q, a: q.a * opAcc }, cls: (n.className || '').toString().split(' ')[0] || n.tagName.toLowerCase() })
    }"""
    new_bg = """    for (const n of anc) {
      const st = getComputedStyle(n)
      const q = parse(st.backgroundColor)
      opAcc *= Number(st.opacity)
      const cls = (n.className || '').toString().split(' ')[0] || n.tagName.toLowerCase()
      // v4：渐变在上、纯色在下，故先查 gradient（含 rgba 半透明色叠渐变时渐变胜出）
      const g = gradLightest(st.backgroundImage)
      if (g) layers.push({ q: { ...g, a: opAcc }, cls })
      else if (q && q.a > 0) layers.push({ q: { ...q, a: q.a * opAcc }, cls })
    }"""
    assert old_bg in norm, 'bgOf block not found'
    norm = norm.replace(old_bg, new_bg, 1)

    # 4) 输出文件名
    norm = norm.replace("fs.writeFileSync('audit/ui_probe_deep_v3.json'", "fs.writeFileSync('audit/%s'" % outname)
    norm = norm.replace("fs.writeFileSync('audit/ui_probe_deep_v3_scope.json'", "fs.writeFileSync('audit/ui_probe_deep_v4_scope.json'")
    norm = norm.replace("fs.writeFileSync('audit/' + (process.env.OUT || 'ui_probe_light_v3.json')", "fs.writeFileSync('audit/' + (process.env.OUT || 'ui_probe_light_v4.json')")
    norm = norm.replace("'→ audit/ui_probe_deep_v3.json'", "'→ audit/%s'" % outname)

    if crlf:
        norm = norm.replace('\n', '\r\n')
    open(dst, 'wb').write(norm.encode('utf-8'))
    print(dst, 'written, crlf=', crlf)

make('audit/probe_deep_v3.mjs', 'audit/probe_deep_v4.mjs', 'ui_probe_deep_v4.json')
make('audit/probe_light_v3.mjs', 'audit/probe_light_v4.mjs', 'ui_probe_light_v4.json')
