// 借鉴分析语料库加载 + 索引 + 检索
// 仅索引 E:/Heartflow/借鉴分析 下所有 .md，排除 _ 开头的审计中间产物
import fs from 'node:fs';
import path from 'node:path';

export const CORPUS_ROOT = process.env.JIEJIAN_CORPUS_ROOT || 'E:/Heartflow/借鉴分析';

const SKIP_PREFIX = '_';

function walk(dir, out = []) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (e.name.startsWith(SKIP_PREFIX)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (e.isFile() && e.name.toLowerCase().endsWith('.md')) out.push(full);
  }
  return out;
}

function parseSections(text) {
  const lines = text.split(/\r?\n/);
  const sections = [];
  let cur = { heading: '', body: '' };
  for (const line of lines) {
    const m = line.match(/^(#{1,6})\s+(.*)$/);
    if (m) {
      if (cur.heading || cur.body.trim()) sections.push(cur);
      cur = { heading: m[2].trim(), body: '' };
    } else {
      cur.body += line + '\n';
    }
  }
  if (cur.heading || cur.body.trim()) sections.push(cur);
  return sections;
}

function titleOf(rel) {
  return path.basename(rel, '.md');
}

// 轻量热重载：5s TTL 缓存，语料文档改动后在下一个请求窗口内自动生效，无需重启服务。
let _cache = null;
let _cacheAt = 0;
const RELOAD_TTL_MS = 5000;

export function loadCorpus() {
  const now = Date.now();
  if (_cache && now - _cacheAt < RELOAD_TTL_MS) return _cache;
  const files = walk(CORPUS_ROOT);
  const docs = files.map((f) => {
    const text = fs.readFileSync(f, 'utf8');
    const rel = path.relative(CORPUS_ROOT, f).split(path.sep).join('/');
    return {
      id: rel,
      rel,
      abs: f,
      title: titleOf(rel),
      text,
      sections: parseSections(text),
    };
  });
  _cache = { root: CORPUS_ROOT, docs };
  _cacheAt = now;
  return _cache;
}

/** 强制失效缓存（测试 / 手动触发用） */
export function invalidateCorpusCache() {
  _cache = null;
  _cacheAt = 0;
}

// ---------- 16 大类 → 房间 映射（源自 README 总表） ----------
export const CATEGORIES = [
  { num: '01', name: 'AI对话/幕僚/镜我', file: '第01类-AI对话与镜我.md', rooms: '模块七·镜我' },
  { num: '02', name: '笔记/写作/知识沉淀', file: '第02类-笔记写作与知识沉淀.md', rooms: '模块九·思绪书房' },
  { num: '03', name: '知识图谱/学习工具', file: '第03类-知识图谱与学习工具.md', rooms: '模块十·经略阁 / 模块三十四·知微阁' },
  { num: '04', name: '词典/汉字/古籍', file: '第04类-词典汉字与古籍.md', rooms: '模块三十六·殿堂辞典 / 模块三十四·知微阁' },
  { num: '05', name: '时间/星空/天文', file: '第05类-时间星空与天文.md', rooms: '模块三·时间长廊 / 模块三十·地图室' },
  { num: '06', name: '日记/情绪/心锚', file: '第06类-日记情绪与心锚.md', rooms: '模块四·情绪花房 / 模块五·逐日心锚' },
  { num: '07', name: '情绪/治愈/美学', file: '第07类-情绪治愈与美学.md', rooms: '模块四·情绪花房 / 模块六·守护室' },
  { num: '08', name: '健康/身体/运动', file: '第08类-健康身体与运动.md', rooms: '模块十五·身体温室' },
  { num: '09', name: '效率/习惯/任务', file: '第09类-效率习惯与任务.md', rooms: '模块十六·自律工坊 / 模块二十一·更漏 / 模块三十七·成长庭院' },
  { num: '10', name: '安全/护眼/音乐/白噪音', file: '第10类-安全护眼音乐白噪音.md', rooms: '模块六·守护室 / 感知层' },
  { num: '11', name: '感知/系统/设备', file: '第11类-感知系统与设备.md', rooms: '感知层 / 模块三十·地图室' },
  { num: '12', name: '全局UI/组件/主题', file: '第12类-全局UI组件与主题.md', rooms: '模块〇·数据可视化自定义体系' },
  { num: '13', name: '地图/地理/位置', file: '第13类-地图地理与位置.md', rooms: '模块三十·地图室' },
  { num: '14', name: '输出/导出/文件管理', file: '第14类-输出导出与文件管理.md', rooms: '模块一·输出管理' },
  { num: '15', name: '书签/扫描/入口', file: '第15类-书签扫描与入口.md', rooms: '模块三十三·书签与入口架' },
  { num: '16', name: '保险库/梦境/众生象', file: '第16类-保险库梦境与众生象.md', rooms: '模块三十二·保险库房间 / 模块三十八·梦乡小筑 / 模块三十五·众生象' },
];

export function listCategories() {
  return CATEGORIES;
}

// ---------- 检索辅助 ----------
function countOcc(hay, needle) {
  if (!needle) return 0;
  let n = 0, i = hay.indexOf(needle);
  while (i !== -1) { n++; i = hay.indexOf(needle, i + needle.length); }
  return n;
}

function clip(s, n) {
  s = (s || '').trim();
  return s.length > n ? s.slice(0, n) + '…' : s;
}

// 正则转义（查询词可能含正则特殊字符）
function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
// 中文连续字 → 二元组（提升中文短语召回/排序）
function cjkBigrams(s) {
  const cjk = (s.match(/[\u4e00-\u9fff]/g) || []).join('');
  const out = [];
  for (let i = 0; i < cjk.length - 1; i++) out.push(cjk.slice(i, i + 2));
  return out;
}
// 查询分词：空白切词，中文词额外取二元组做软召回
function tokenize(q) {
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => ({ term: t, bigrams: cjkBigrams(t) }));
}
// 单文档打分（AND：所有词必须命中）；标题/小标题加权 + CJK 二元组软召回
function scoreDoc(doc, tokens) {
  const titleL = doc.title.toLowerCase();
  const hay = doc.text.toLowerCase();
  const headingBlob = doc.sections.map((s) => s.heading).join('\n').toLowerCase();
  let score = 0;
  for (const { term, bigrams } of tokens) {
    let ts = 0;
    if (titleL.includes(term)) ts += titleL === term ? 14 : 8;
    const headHits = (headingBlob.match(new RegExp(escapeRe(term), 'g')) || []).length;
    ts += headHits * 4;
    const bodyHits = countOcc(hay, term);
    if (bodyHits > 0) {
      ts += Math.min(bodyHits, 20);
    } else if (bigrams.length) {
      const docB = cjkBigrams(hay);
      const cov = bigrams.filter((b) => docB.includes(b)).length / bigrams.length;
      ts += cov * 3; // 精确串未命中时，二元组覆盖率给软召回
    }
    if (ts <= 0) return 0; // 该词零命中 → AND 不成立
    score += ts;
  }
  return score;
}
// 最优片段：取首词命中处、局部词密度最高的窗口
function bestSnippet(doc, tokens) {
  const hay = doc.text.toLowerCase();
  const first = tokens[0].term;
  let best = { idx: hay.indexOf(first), density: -1 };
  if (best.idx === -1) return clip(doc.text, 240);
  const positions = [];
  let i = hay.indexOf(first);
  while (i !== -1) {
    positions.push(i);
    i = hay.indexOf(first, i + Math.max(first.length, 1));
  }
  for (const p of positions) {
    const win = hay.slice(Math.max(0, p - 80), p + 220);
    let d = 0;
    for (const { term } of tokens) d += countOcc(win, term);
    if (d > best.density) best = { idx: p, density: d };
  }
  const start = Math.max(0, best.idx - 80);
  const end = Math.min(doc.text.length, best.idx + first.length + 220);
  const s = doc.text.slice(start, end).replace(/\s+/g, ' ').trim();
  return (start > 0 ? '…' : '') + s + (end < doc.text.length ? '…' : '');
}

export function searchDocs(corpus, query, limit = 12) {
  const q = (query || '').trim();
  if (!q) return [];
  const tokens = tokenize(q);
  const out = [];

  // 第一遍：AND 语义（所有词都命中），标题/小标题加权
  for (const d of corpus.docs) {
    const score = scoreDoc(d, tokens);
    if (score > 0) out.push({ id: d.id, title: d.title, score, snippet: bestSnippet(d, tokens) });
  }

  // 第二遍：AND 无命中时退回 OR（任一词出现，取最高分）
  if (out.length === 0) {
    for (const d of corpus.docs) {
      let score = 0;
      for (const { term, bigrams } of tokens) {
        const n = countOcc(d.text.toLowerCase(), term);
        score += n * 2;
        if (d.title.toLowerCase().includes(term)) score += 8;
        if (!n && bigrams.length) {
          const docB = cjkBigrams(d.text.toLowerCase());
          score += (bigrams.filter((b) => docB.includes(b)).length / bigrams.length) * 3;
        }
      }
      if (score > 0) out.push({ id: d.id, title: d.title, score, snippet: bestSnippet(d, tokens) });
    }
  }

  out.sort((a, b) => b.score - a.score);
  return out.slice(0, limit);
}

export function readDoc(corpus, doc) {
  const d = (doc || '').trim().toLowerCase();
  if (!d) return null;
  const withMd = d.endsWith('.md') ? d : d + '.md';
  const find = (pred) => corpus.docs.find(pred);
  return (
    find((x) => x.rel.toLowerCase() === withMd) ||
    find((x) => x.rel.toLowerCase() === d) ||
    find((x) => x.title.toLowerCase() === d) ||
    find((x) => x.title.toLowerCase().includes(d)) ||
    find((x) => x.rel.toLowerCase().includes(d)) ||
    null
  );
}

export function lookupApp(corpus, app) {
  const a = (app || '').trim().toLowerCase();
  if (!a) return null;
  const appFile =
    corpus.docs.find((d) => /^按App\//i.test(d.rel) && d.title.toLowerCase() === a) ||
    corpus.docs.find((d) => /^按App\//i.test(d.rel) && d.title.toLowerCase().includes(a));

  const mentions = corpus.docs
    .filter((d) => !/^按App\//i.test(d.rel))
    .map((d) => {
      const secs = d.sections.filter(
        (s) => s.body.toLowerCase().includes(a) || s.heading.toLowerCase().includes(a)
      );
      if (!secs.length) return null;
      return {
        id: d.id,
        title: d.title,
        sections: secs.map((s) => ({ heading: s.heading, body: clip(s.body, 600) })),
      };
    })
    .filter(Boolean);

  if (!appFile && !mentions.length) return null;
  return {
    appFile: appFile ? { id: appFile.id, title: appFile.title, text: appFile.text } : null,
    mentions,
  };
}

export function lookupRoom(corpus, room) {
  const r = (room || '').trim().toLowerCase();
  const readme = corpus.docs.find((d) => d.rel === 'README.md');
  if (!readme || !r) return null;
  const lines = readme.text.split(/\r?\n/);
  let capture = false;
  const buf = [];
  for (const line of lines) {
    if (/^###\s/.test(line)) {
      if (capture) break; // 遇到下一个房间标题即停止
      if (line.toLowerCase().includes(r)) capture = true;
    } else if (capture) {
      buf.push(line);
    }
  }
  const text = buf.join('\n').trim();
  return text || null;
}

export function getGapsDoc(corpus) {
  return corpus.docs.find((d) => d.rel === '当前缺口复核-2026-10-03.md') || null;
}

// 解析缺口复核报告的「D 类真缺口逐项清单」章节为结构化条目。
// 关键：报告里多项已带「✅ 已处理/已删除/已上盘」标记 —— 不标状态会让调用方把已闭环的项当活派。
export function parseGaps(corpus) {
  const doc = getGapsDoc(corpus);
  if (!doc) return null;
  const text = doc.text;

  // 统计头（从「二、分类汇总」抽取，避免硬编码随文档更新脱节）
  const um = /按唯一符号计（(\d+)\s*个）/.exec(text);
  const dm = /\*\*D\s*(\d+)\*\*/.exec(text);
  const stats = {
    uniqueSymbols: um ? Number(um[1]) : null,
    trueGaps: dm ? Number(dm[1]) : null,
  };

  // 定位第三章（D 类清单），到第四章为止
  const start = text.indexOf('## 三、');
  if (start === -1) return null;
  const end = text.indexOf('## 四、', start);
  const seg = text.slice(start, end === -1 ? undefined : end);

  const items = [];
  let prio = '';
  let cur = null;
  const flush = () => {
    if (cur) items.push(cur);
    cur = null;
  };

  for (const line of seg.split(/\r?\n/)) {
    if (/^###\s/.test(line)) {
      flush();
      prio = line.replace(/^###\s*/, '').trim();
      continue;
    }
    const m = /^####\s+(\d+)\.\s+`([^`]+)`\s*—?\s*(.*)$/.exec(line);
    if (m) {
      flush();
      let rest = m[3] || '';
      const tick = rest.indexOf('✅'); // 标题行尾部的 ✅ 状态标注不算房间名
      const rooms = (tick === -1 ? rest : rest.slice(0, tick)).trim();
      // head 保留**原始标题行**：多数条目的 ✅ 状态只写在标题（如「… ✅ 已处理(2026-10-04, INCR-467)」），
      // 而 rooms 已裁掉 ✅ 之后的内容 —— 状态检测必须用 head，否则会把已闭环项误判为待处理。
      cur = { no: Number(m[1]), symbol: m[2], rooms, prio, def: '', action: '', raw: [], head: line };
      continue;
    }
    if (!cur) continue;
    cur.raw.push(line);
    if (!cur.def) {
      const dm2 = /-\s*\*\*定义\*\*[：:]\s*`([^`]+)`/.exec(line);
      if (dm2) cur.def = dm2[1];
    }
  }
  flush();

  // 定义回填：原文中 #2/#3、#4/#5 各自共享同一条「定义」行（写在后一条的块内），
  // 前者单独看是空的定义 —— 按 no 相邻借位补全，避免输出缺位置信息。
  for (let i = 0; i < items.length; i++) {
    if (!items[i].def && items[i + 1] && items[i + 1].no === items[i].no + 1 && items[i + 1].def) {
      items[i].def = items[i + 1].def;
    }
  }

  for (const it of items) {
    const body = it.raw.join('\n');
    const blob = [it.head, it.rooms, body].join('\n');
    it.status = /✅\s*已(处理|删除|上盘|接线)/.test(blob) ? 'done' : 'pending';
    const judge = /-\s*\*\*判定\*\*[：:]\s*(.+)$/m.exec(body);
    const state = /-\s*\*\*状态\*\*[：:]\s*(.+)$/m.exec(body);
    const suggest = /-\s*\*\*建议面板形态\*\*[：:]\s*(.+)$/m.exec(body);
    let act = judge ? judge[1] : state ? state[1] : suggest ? suggest[1] : '';
    act = act.replace(/`/g, '').trim();
    it.action = act.length > 180 ? act.slice(0, 180) + '…' : act;
    delete it.raw;
    delete it.head;
  }

  return {
    source: doc.title,
    stats,
    total: items.length,
    items,
    pending: items.filter((i) => i.status === 'pending'),
    done: items.filter((i) => i.status === 'done'),
  };
}

// ---------- 借鉴落地台账（已落地 → 勿重提） ----------
export function getLedgerDoc(corpus) {
  return corpus.docs.find((d) => d.rel === '借鉴落地台账.md') || null;
}

// 解析借鉴落地台账的多张表为结构化条目（外部 App 借鉴 kind=external / 内部规格 kind=internal）
export function parseLedger(corpus) {
  const doc = getLedgerDoc(corpus);
  if (!doc) return null;
  const items = [];
  let cluster = '';
  for (const line of doc.text.split(/\r?\n/)) {
    const h = /^##\s+(.*)$/.exec(line);
    if (h) { cluster = h[1].trim(); continue; }
    if (!/^\s*\|/.test(line)) continue;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (cells.length < 3) continue;
    if (cells.every((c) => /^:?-+:?$/.test(c))) continue; // 分隔行
    if (cells[0] === '#' || cells[0] === '引擎') continue; // 表头
    const clean = (s) => (s || '').replace(/`/g, '').replace(/\*\*/g, '').trim();
    if (cells.length >= 6) {
      items.push({
        cluster, kind: 'external',
        id: clean(cells[0]), feature: clean(cells[1]), engine: clean(cells[2]),
        source: clean(cells[3]), view: clean(cells[4]), status: clean(cells[5]),
      });
    } else if (cells.length === 3) {
      items.push({
        cluster, kind: 'internal',
        feature: clean(cells[0]), engine: clean(cells[0]),
        source: clean(cells[1]), view: clean(cells[2]), status: '内部规格',
      });
    }
  }
  return { source: doc.title, items };
}

// 为房间/功能找可借鉴 App：①已落地（勿重提，来自台账）②README 反向索引候选 ③全文检索命中
export function roomBenchmark(corpus, room) {
  const r = (room || '').trim();
  if (!r) return null;
  const rl = r.toLowerCase();
  const ledger = parseLedger(corpus);
  const landed = ledger
    ? ledger.items.filter((it) =>
        [it.cluster, it.feature, it.engine, it.source, it.view].join(' ').toLowerCase().includes(rl)
      )
    : [];
  const candidates = lookupRoom(corpus, r); // 已知房间的 README 反向索引
  const hits = searchDocs(corpus, r, 8);     // 新房间也能全文捞
  return { room: r, landed, candidates, hits: hits.map((h) => ({ id: h.id, title: h.title })) };
}
