// W2 第29批：弱化紫族（accent-text-rgb 低 alpha）跨文件扫荡
// 只改 `color: rgba(var(--accent-text-rgb), α)`（不动 background/border-color，避免视觉变更）
// α < 0.85 → 0.85。提 alpha 在任何底色上都是单向提高对比度，无降级风险。
// 第28批 MathHall 已验证：深底 rgb(25,25,29) 0.5→0.85 = 5.05；浅底 0.5→0.85 = 9.41。
const fs = require('fs');

const BASE = 'E:/Heartflow/heartflow/project/frontend/src/';
const TARGETS = [
  'components/CarrierAnimationPanel.vue',
  'views/AdvisorAffinity.vue',
  'components/RoomTemplatesPanel.vue',
  'components/movement/MovementAchievementsPanel.vue',
  'views/DecorationWorkshop.vue',
  'views/AppSpace.vue',
  'components/WheelOfLifePanel.vue',
  'views/Touchpoints.vue',
];

// 匹配 color: rgba(var(--accent-text-rgb), X) —— 容忍空格
const RE = /(color:\s*rgba\(\s*var\(--accent-text-rgb\)\s*,\s*)(0?\.\d+|1(?:\.0+)?)(\s*\))/g;

let totalFiles = 0, totalHits = 0;
for (const rel of TARGETS) {
  const f = BASE + rel;
  if (!fs.existsSync(f)) { console.log(`!! 不存在: ${rel}`); continue; }
  const before = fs.readFileSync(f, 'utf8');
  let n = 0;
  const after = before.replace(RE, (m, head, alpha, tail) => {
    const a = parseFloat(alpha);
    if (a >= 0.85) return m;      // 已达标/更高，不动
    n++;
    return head + '0.85' + tail;
  });
  if (n === 0) { console.log(`   ${rel}: 0 处（无需改）`); continue; }
  fs.copyFileSync(f, f + '.bak29');
  fs.writeFileSync(f, after, 'utf8');
  totalFiles++; totalHits += n;
  console.log(`   ${rel}: ${n} 处`);
}
console.log(`\n合计: ${totalFiles} 个文件 / ${totalHits} 处 alpha 提升（备份 *.bak29）`);
