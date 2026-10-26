const fs = require('fs');
for (const f of ['_w2_b7after_deep.json', '_w2_b7after_light.json']) {
  const data = JSON.parse(fs.readFileSync(f, 'utf8'));
  console.log('=== ' + f + ' ===');
  for (const route of ['career', 'career-sim']) {
    const items = data[route] || [];
    console.log(`-- ${route}: ${items.length} entries`);
    for (const it of items.slice(0, 14)) {
      console.log(`  ${it.cls} ratio=${it.ratio} need=${it.need} wcag=${it.wcagFail} color=${it.color} bg=${it.bgColor} text="${(it.text||'').slice(0,10)}"`);
    }
  }
}
