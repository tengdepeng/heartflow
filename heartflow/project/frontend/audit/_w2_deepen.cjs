// 为浅底对比度批量计算「保色相加深」变体：固定 H/S，二分 L 直到 ratio >= target。
// 输出可直接写进 [data-bg="light"] 覆写块的 hex。
const hex2rgb = (h) => { const s = h.replace('#',''); return { r: parseInt(s.slice(0,2),16), g: parseInt(s.slice(2,4),16), b: parseInt(s.slice(4,6),16) } }
const rgb2hex = (c) => '#' + [c.r,c.g,c.b].map(v => Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,'0')).join('')
const f = (x) => { x/=255; return x <= 0.03928 ? x/12.92 : Math.pow((x+0.055)/1.055, 2.4) }
const lum = (c) => 0.2126*f(c.r) + 0.7152*f(c.g) + 0.0722*f(c.b)
const ratio = (a,b) => { const x=lum(a), y=lum(b); return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05) }
const rgb2hsl = (c) => {
  const r=c.r/255, g=c.g/255, b=c.b/255
  const mx=Math.max(r,g,b), mn=Math.min(r,g,b), d=mx-mn
  let h=0
  if (d) {
    if (mx===r) h=((g-b)/d)%6
    else if (mx===g) h=(b-r)/d+2
    else h=(r-g)/d+4
    h*=60; if (h<0) h+=360
  }
  const l=(mx+mn)/2
  const s = d===0 ? 0 : d/(1-Math.abs(2*l-1))
  return { h, s, l }
}
const hsl2rgb = ({h,s,l}) => {
  const c=(1-Math.abs(2*l-1))*s, x=c*(1-Math.abs(((h/60)%2)-1)), m=l-c/2
  let r,g,b
  if (h<60)[r,g,b]=[c,x,0]; else if (h<120)[r,g,b]=[x,c,0]; else if (h<180)[r,g,b]=[0,c,x]
  else if (h<240)[r,g,b]=[0,x,c]; else if (h<300)[r,g,b]=[x,0,c]; else [r,g,b]=[c,0,x]
  return { r:(r+m)*255, g:(g+m)*255, b:(b+m)*255 }
}
// 目标：在保持 H/S 的前提下，尽量少降亮度地达到 ratio >= target
const deepen = (hex, bgHex, target) => {
  const base = hex2rgb(hex), bg = hex2rgb(bgHex)
  const { h, s } = rgb2hsl(base)
  const hsl = rgb2hsl(base)
  let lo = 0, hi = hsl.l, best = null
  for (let i=0; i<40; i++) {
    const mid = (lo+hi)/2
    const cand = hsl2rgb({ h, s, l: mid })
    if (ratio(cand, bg) >= target) { best = cand; lo = mid }  // 通过 → 尝试更亮的 L
    else hi = mid                                             // 不通过 → 更暗
  }
  if (!best) best = hsl2rgb({ h, s, l: 0 })
  return { hex: rgb2hex(best), ratio: +ratio(best, bg).toFixed(2) }
}

// (类名, 基色, 实测底色, 目标)
const cases = [
  ['dsp-badge / tdp-badge / cdp-badge / trp-run', '#8a9a7a', '#ddddcf', 4.6],
  ['bln-hint / bf-hint / fast-hint (琥珀)', '#c8a24a', '#eceae5', 4.6],
  ['ce-panel-sub / ce-block-label (slate)', '#8a97ad', '#f5f3ee', 4.6],
  ['ds-new-plus / ds-new-text (slate2)', '#8a94ad', '#f5f3ee', 4.6],
  ['tlp-chip-x / tlp-ghost (violet 0.55)', '#9d91f4', '#fcfbf9', 4.6],
  ['ggap-badge (灰)', '#a09b91', '#e9e7e2', 4.6],
  ['pd-ritual-text (暖灰)', '#9a958e', '#faf9f7', 4.6],
  ['ahp-sub (灰褐)', '#a89e90', '#f5f3ee', 4.6],
  ['spp-title (奶油)', '#e6d8c4', '#f5f3ee', 4.6],
  ['spp-badge (灰绿)', '#a8b0a0', '#e9e9e8', 4.6],
  ['atl-tag (薰衣草)', '#b9b0e8', '#e1dfea', 4.6],
  ['shp-tag (蜜桃)', '#e0b88a', '#e1dfea', 4.6],
  ['zim-element (薄荷)', '#a7e3c9', '#eceae5', 4.6],
  ['sp-sev (青绿)', '#5ab8a0', '#e9e8e5', 4.6],
  ['arp-status-text / arp-action-state (绿)', '#34d399', '#e6f0e7', 4.6],
  ['mna-chip (浅蓝)', '#8ab4ff', '#e8ebf0', 4.6],
  ['be-level (金)  views/Bag', '#e8c060', '#f3eddd', 4.6],
  ['project-status (绿) views/Career', '#8ab87a', '#ebf1e7', 4.6],
  ['sg-meta / sgs-count (天蓝)', '#8ab4ff', '#f5f3ee', 4.6],
]
console.log('类别'.padEnd(36), '基色'.padEnd(9), '底色'.padEnd(9), '→ 深色'.padEnd(9), 'ratio')
for (const [name, base, bg, target] of cases) {
  const r = deepen(base, bg, target)
  console.log(name.padEnd(36), base.padEnd(9), bg.padEnd(9), '→ ' + r.hex.padEnd(9), r.ratio)
}
