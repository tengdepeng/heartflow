// 从 v4 探针提取 gradLightest 做单测
const fs = await import('node:fs')
const src = fs.readFileSync('audit/probe_deep_v4.mjs', 'utf8')
const start = src.indexOf('const gradLightest')
const end = src.indexOf('const lum =')
const fnSrc = src.slice(start, end)
const lumSrc = 'const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4) }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b) }\n'
eval(lumSrc + fnSrc)
const cases = [
  'linear-gradient(170deg, #080a08 0%, #0a0e0a 35%, #090b09 65%, #060806 100%)',
  'linear-gradient(178deg, rgba(255, 255, 255, 0.153) 0%, rgba(255, 255, 255, 0.035) 22%, rgba(0, 0, 0, 0) 46%)',
  'linear-gradient(rgba(26, 42, 78, 0.14), rgba(18, 30, 60, 0.2))',
  'linear-gradient(180deg, #2a2a2e 0%, #1a1a1e 100%)',
  'linear-gradient(178deg, rgba(255,255,255,0.153) 0%, rgba(0,0,0,0) 46%), linear-gradient(180deg, #2a2a2e 0%, #1a1a1e 100%)',
  'none',
]
for (const c of cases) console.log(JSON.stringify(gradLightest(c)), '<-', c.slice(0, 80))
