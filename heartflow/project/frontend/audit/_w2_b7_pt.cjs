const fs = require('fs');
for (const f of ['_w2_b7after_deep.json', '_w2_b7after_light.json']) {
  const data = JSON.parse(fs.readFileSync(f, 'utf8'));
  console.log('=== ' + f + ' ===');
  for (const [route, items] of Object.entries(data)) {
    for (const it of items) {
      if (it.cls === 'panel-title') {
        console.log(`${route} "${it.text}" ratio=${it.ratio} bg=${it.bgColor} chain=${it.bgChain} scope=${it.scope}`);
      }
    }
  }
}
