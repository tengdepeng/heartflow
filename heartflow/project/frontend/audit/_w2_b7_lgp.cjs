const fs = require('fs');
const want = /^(gs-|ring-|stage-|ladder-|canopy-|panel-title|panel-subtitle|garden-)/;
for (const f of ['_w2_b7after_deep.json', '_w2_b7after_light.json']) {
  const data = JSON.parse(fs.readFileSync(f, 'utf8'));
  console.log('=== ' + f + ' ===');
  for (const [route, items] of Object.entries(data)) {
    for (const it of items) {
      if (want.test(it.cls) && it.wcagFail) {
        console.log(`${route} ${it.cls} ratio=${it.ratio} need=${it.need} op=${it.opTotal} color=${it.color} bg=${it.bgColor} scope=${it.scope}`);
      }
    }
  }
}
