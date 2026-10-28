// W2 第28批：MathHall.vue 对比度收口
// ① 弱化紫文字 rgba(var(--accent-text-rgb), 0.5/0.55/0.62) → 0.85
//    深底 bg rgb(25,25,29) 实测 0.5→2.59 不达标；0.85 算得 ~5.05 达标
//    浅底 bg rgb(252,251,249) 实测 0.5→3.19 不达标；0.85 算得 ~9.42 达标
//    0.55/0.62 同源同底，虽当前未渲染但数学上必不达标，一并提（不留尾巴）
// ② .mh-badge--ok 实色绿 #2f9d77 浅底压浅绿卡 rgb(218,231,226) 仅 2.66
//    深底达标 ⇒ base 值守恒，仅 [data-bg="light"] 加深 #2f6b4a（算得 ~4.97）
const fs = require('fs');

const FILE = 'E:/Heartflow/heartflow/project/frontend/src/views/MathHall.vue';
let txt = fs.readFileSync(FILE, 'utf8');
const before = txt;

// ── ① 提 alpha ──────────────────────────────────────────────
let n = 0;
txt = txt.replace(
  /(color:\s*rgba\(var\(--accent-text-rgb\),\s*)0\.(5|55|62)(\))/g,
  (m, head, _a, tail) => { n++; return head + '0.85' + tail; }
);
console.log(`① alpha 提升: ${n} 处`);

// ── ② 浅底块（插在最后一个 </style> 之前）──────────────────────
const BLOCK = [
  '',
  '/* W2 第28批：实色绿徽章在浅底压浅绿卡仅 2.66:1 ⇒ 浅底加深（深底已达标，base 值守恒） */',
  '[data-bg="light"] .mh-badge--ok {',
  '  color: #2f6b4a;',
  '}',
].join('\n');

const idx = txt.lastIndexOf('</style>');
if (idx < 0) { console.error('未找到 </style>'); process.exit(1); }
if (txt.includes('[data-bg="light"] .mh-badge--ok')) {
  console.log('② 浅底块已存在，跳过');
} else {
  txt = txt.slice(0, idx) + BLOCK + '\n' + txt.slice(idx);
  console.log('② 浅底块已插入（在 </style> 之前）');
}

if (txt === before) { console.log('无改动'); process.exit(0); }
fs.writeFileSync(FILE, txt, 'utf8');
console.log('已写入:', FILE);
