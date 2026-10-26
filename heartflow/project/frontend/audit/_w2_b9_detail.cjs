const fs = require('fs');
const TARGETS = [
  'sound-icon', 'cat-tab',
  'bop-stat-num', 'bop-rule-name', 'bop-btn',
  'weather-btn', 'activity-hint', 'plant-btn', 'lod-desc', 'lod-count',
  'plant-name', 'plant-stat',
  'pd-stat-num', 'pd-stat-label',
  'project-status',
  'dw-option-del',
  'a-affinity-tier',
  'tlp-chip-x',
  'wbp-cell-label',
  'stat-pct', 'st-btn-export',
  'lt-stat-num', 'lt-stat-label',
  'lep-milestone-name', 'lep-milestone-date', 'lep-milestone-status',
  'be-level',
  'opp-planet-chip',
  'ost-stat-num',
  'sp-corr-insufficient',
  'atl-kpi-label',
  'vhp-stat-num',
  'ahp-block-title',
  'rp-comp-detail',
];
const T = new Set(TARGETS);
for (const [f, label] of [['_w2_b8_deep_v5.json', 'DEEP'], ['_w2_b8_light_v5.json', 'LIGHT']]) {
  const D = JSON.parse(fs.readFileSync('audit/' + f, 'utf8'));
  console.log('=== ' + label + ' ===');
  const seen = new Map();
  for (const [r, items] of Object.entries(D))
    for (const it of items) {
      if (!it.wcagFail || !T.has(it.cls)) continue;
      const k = r + '|' + it.cls;
      if (!seen.has(k)) seen.set(k, []);
      seen.get(k).push(it);
    }
  for (const [k, arr] of [...seen.entries()].sort((a, b) => b[1].length - a[1].length)) {
    const it = arr[0];
    console.log(`${k}  n=${arr.length} ratio=${it.ratio} need=${it.need} op=${it.opTotal} fs=${it.fontSize} color=${it.color} bg=${it.bgColor} txt="${(it.text || '').slice(0, 10)}"`);
  }
}
