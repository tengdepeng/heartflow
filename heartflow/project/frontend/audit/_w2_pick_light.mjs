// W2 第十四批 · 浅底翻深色值计算器（HSL 保色相压明度）
// 用法：node audit/_w2_pick_light.mjs
// 输入源色 + 实测底色 → 输出达标（留余量）的翻深色。
function srgb2lin(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }
function lumRGB(r, g, b) { return 0.2126 * srgb2lin(r) + 0.7152 * srgb2lin(g) + 0.0722 * srgb2lin(b) }
function ratioRGB(a, b) { const x = lumRGB(...a), y = lumRGB(...b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
function hex2rgb(h) { h = h.replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)] }
function hex2hsl(h) {
  let [r, g, b] = hex2rgb(h).map(v => v / 255)
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b)
  let H = 0, S = 0
  const L = (mx + mn) / 2
  if (mx !== mn) {
    const d = mx - mn
    S = L > 0.5 ? d / (2 - mx - mn) : d / (mx + mn)
    if (mx === r) H = ((g - b) / d + (g < b ? 6 : 0))
    else if (mx === g) H = (b - r) / d + 2
    else H = (r - g) / d + 4
    H *= 60
  }
  return [H, S * 100, L * 100]
}
function hsl2hex(H, S, L) {
  S /= 100; L /= 100
  const c = (1 - Math.abs(2 * L - 1)) * S
  const x = c * (1 - Math.abs(((H / 60) % 2) - 1))
  const m = L - c / 2
  let r, g, b
  if (H < 60) { r = c; g = x; b = 0 }
  else if (H < 120) { r = x; g = c; b = 0 }
  else if (H < 180) { r = 0; g = c; b = x }
  else if (H < 240) { r = 0; g = x; b = c }
  else if (H < 300) { r = x; g = 0; b = c }
  else { r = c; g = 0; b = x }
  const to = v => Math.round((v + m) * 255).toString(16).padStart(2, '0')
  return '#' + to(r) + to(g) + to(b)
}
// 沿明度轴下探，取首个达标者（保色相 S 不变）
function pick(srcHex, bgRGB, target) {
  const [H, S, L] = hex2hsl(srcHex)
  for (let l = L; l >= 3; l -= 0.25) {
    const cand = hsl2hex(H, Math.min(S, 100), l)
    const rr = ratioRGB(hex2rgb(cand), bgRGB)
    if (rr >= target) return { cand, rr: Math.round(rr * 100) / 100, L: Math.round(l * 10) / 10 }
  }
  return null
}
export { pick, ratioRGB, hex2rgb }

// CLI：node audit/_w2_pick_light.mjs '#27ae60,245,243,238,4.8'
if (process.argv[2]) {
  const [src, br, bg, bb, tgt] = process.argv[2].split(',')
  const res = pick(src, [Number(br), Number(bg), Number(bb)], Number(tgt))
  console.log(res ? `${src} => ${res.cand}  r=${res.rr}  L=${res.L}` : `${src} => NONE`)
}
