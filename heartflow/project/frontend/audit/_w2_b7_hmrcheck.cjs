const fs = require('fs');
for (const f of ['_w2_b7after_deep.json', '_w2_b7after_light.json']) {
  const data = JSON.parse(fs.readFileSync(f, 'utf8'));
  console.log('=== ' + f + ' ===');
  for (const [route, items] of Object.entries(data)) {
    for (const it of items) {
      if (/hmr-/.test(it.cls) && it.wcagFail) {
        console.log(`${route} ${it.cls} ratio=${it.ratio} need=${it.need} op=${it.opTotal} color=${it.color} bg=${it.bgColor} fs=${it.fontSize} text="${(it.text||'').slice(0,14)}"`);
      }
    }
  }
}
