// 重验探针：并发重写 AlmanacCalendar.vue 后，确认重叠修复仍生效（零新增、修复有效）
import { chromium } from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.mjs';

const EXE = 'C:/Users/tengxiaosu/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const URL = 'http://localhost:1010/#/seasonal';

function intersect(a, b) {
  const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return ox > 0 && oy > 0 ? ox * oy : 0;
}

async function collectCellRects(page) {
  return await page.evaluate(() => {
    const cells = [...document.querySelectorAll('.ac-cell')];
    const out = [];
    for (const cell of cells) {
      // 格子内所有承载文字的元素
      const els = [...cell.querySelectorAll('*')].filter(e => e.textContent && e.textContent.trim().length);
      const rects = els.map(e => {
        const r = e.getBoundingClientRect();
        return { t: (e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className) || e.tagName, x: r.left, y: r.top, w: r.width, h: r.height, right: r.right, bottom: r.bottom };
      }).filter(r => r.w > 0 && r.h > 0);
      out.push(rects);
    }
    return out;
  });
}

async function collectCompassRects(page) {
  return await page.evaluate(() => {
    const svg = document.querySelector('[data-test="ac-compass"] svg, .ac-compass svg');
    if (!svg) return null;
    const texts = [...svg.querySelectorAll('text')];
    return texts.map(e => {
      const r = e.getBoundingClientRect();
      return { t: e.textContent, x: r.left, y: r.top, w: r.width, h: r.height, right: r.right, bottom: r.bottom };
    }).filter(r => r.w > 0 && r.h > 0);
  });
}

function countOverlaps(groups) {
  let pairs = 0;
  const hits = [];
  for (const rects of groups) {
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const area = intersect(rects[i], rects[j]);
        if (area > 0) {
          pairs++;
          hits.push(`${rects[i].t} × ${rects[j].t} (@${Math.round(rects[i].y)}×${Math.round(rects[i].x)} area=${Math.round(area)})`);
        }
      }
    }
  }
  return { pairs, hits };
}

function countSvgOverlaps(rects) {
  let pairs = 0;
  const hits = [];
  if (!rects) return { pairs: -1, hits: ['(罗盘未渲染/未开启)'] };
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const area = intersect(rects[i], rects[j]);
      if (area > 0) {
        pairs++;
        hits.push(`${rects[i].t} × ${rects[j].t} (area=${Math.round(area)})`);
      }
    }
  }
  return { pairs, hits };
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));

  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('.ac-cell', { timeout: 15000 });
  await page.waitForTimeout(800);

  // 默认态（中式氛围默认开 → 四态 D 全开）
  const cellsD = await collectCellRects(page);
  const cellsDres = countOverlaps(cellsD);
  const compassD = await collectCompassRects(page);
  const compassDres = countSvgOverlaps(compassD);

  // 中性态：关中式氛围
  let cellsAres = { pairs: -2, hits: ['(未切中性)'] };
  let compassAres = { pairs: -2, hits: [] };
  const toggle = await page.$('[data-test="ac-opt-traditional"]');
  if (toggle) {
    const checked = await toggle.isChecked();
    if (checked) await toggle.uncheck();
    await page.waitForTimeout(600);
    const cellsA = await collectCellRects(page);
    cellsAres = countOverlaps(cellsA);
    const compassA = await collectCompassRects(page);
    compassAres = countSvgOverlaps(compassA);
  }

  console.log('=== 重验结果（并发重写 AlmanacCalendar 后）===');
  console.log(`日历格子 默认全开态：相交 ${cellsDres.pairs} 对` + (cellsDres.hits.length ? ' → ' + JSON.stringify(cellsDres.hits.slice(0,12)) : '（零，符合预期）'));
  console.log(`日历格子 中性态：    相交 ${cellsAres.pairs} 对` + (cellsAres.hits.length && cellsAres.pairs > 0 ? ' → ' + JSON.stringify(cellsAres.hits.slice(0,12)) : (cellsAres.pairs < 0 ? '' : '（零，符合预期）')));
  console.log(`罗盘 SVG  默认全开态：相交 ${compassDres.pairs} 对` + (compassDres.hits.length && compassDres.pairs > 0 ? ' → ' + JSON.stringify(compassDres.hits.slice(0,12)) : (compassDres.pairs < 0 ? ' ' + compassDres.hits[0] : '（零，符合预期）')));
  console.log(`罗盘 SVG  中性态：    相交 ${compassAres.pairs} 对` + (compassAres.hits.length && compassAres.pairs > 0 ? ' → ' + JSON.stringify(compassAres.hits.slice(0,12)) : (compassAres.pairs < 0 ? ' ' + compassAres.hits[0] : '（零，符合预期）')));
  console.log(`console 错误：${errors.length} 条` + (errors.length ? ' → ' + JSON.stringify(errors.slice(0,8)) : ''));

  await browser.close();
  const ok = cellsDres.pairs === 0 && cellsAres.pairs === 0 && (compassDres.pairs === 0 || compassDres.pairs === -1) && (compassAres.pairs === 0 || compassAres.pairs === -1) && errors.length === 0;
  console.log(ok ? 'VERDICT: PASS（修复在重格式化后仍然有效，零重叠）' : 'VERDICT: CHECK（见上方非零项）');
})().catch(e => { console.error('PROBE_FAIL:', e.message); process.exit(2); });
