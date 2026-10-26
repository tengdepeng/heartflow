// 真机探针：线程2 第2批四视图统一房间头验证（KnowledgeGraph / AdvisorWitnessLog / AdvisorArchive / AdvisorChat）
import pkg from 'file:///C:/Users/tengxiaosu/.workbuddy/binaries/node/workspace/node_modules/playwright-core/index.js'
const { chromium } = pkg
const exe = 'C:/Users/tengxiaosu/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe'

const now = new Date().toISOString()
const seed = {
  version: 10,
  notes: [],
  advisors: [
    {
      id: 'a1', name: '青衡', role: 'hermit', personality: 'calm', state: 'active',
      affinity: 45, level: 2, totalInteractions: 30,
      createdAt: '2026-01-01T00:00:00Z', lastActiveAt: null, unlocked: true,
      witnessLog: [
        { at: now, eventType: 'focus_complete', advisorId: 'a1' },
        { at: '2026-10-20T10:00:00Z', eventType: 'note_created', advisorId: 'a1' },
        { at: '2026-10-19T10:00:00Z', eventType: 'emotion_logged', advisorId: 'a1' },
      ],
    },
    {
      id: 'a2', name: '退役者', role: 'scholar', personality: 'warm', state: 'retired',
      affinity: 80, level: 4, totalInteractions: 120,
      createdAt: '2026-01-01T00:00:00Z', lastActiveAt: null, unlocked: true,
      retired: true, retiredAt: '2026-06-15T00:00:00Z',
    },
  ],
  // KV 真源在 schema.kvStore 内（getKV 读 s.kvStore[key]，非独立 localStorage 键）
  kvStore: {
    'hf:knowledge': [
      { id: 'k1', title: '节点一', desc: '', cat: 'concept', links: ['k2'] },
      { id: 'k2', title: '节点二', desc: '', cat: 'rule', links: ['k1'] },
      { id: 'k3', title: '节点三', desc: '', cat: 'concept', links: [] },
    ],
    'hf:knowledge_relations': [
      { id: 'r1', sourceId: 'k1', targetId: 'k2', type: 'related', label: '', createdAt: '2026-01-01T00:00:00Z' },
    ],
  },
}

const browser = await chromium.launch({ executablePath: exe })
const errors = []

async function visit(hash, shot) {
  const page = await browser.newPage({ viewport: { width: 1288, height: 800 } })
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${hash}] ` + m.text()) })
  page.on('pageerror', (e) => errors.push(`[${hash}] PAGEERR ` + e.message))
  await page.addInitScript((args) => {
    localStorage.setItem('heartflow:storage', JSON.stringify(args.schema))
  }, { schema: seed })
  await page.goto('http://localhost:1001/#' + hash, { waitUntil: 'networkidle', timeout: 45000 })
  await page.waitForTimeout(2200)
  const result = await page.evaluate(() => {
    const q = (s) => document.querySelector(s)
    const qa = (s) => [...document.querySelectorAll(s)]
    const txt = (s) => q(s)?.textContent?.trim() ?? null
    const inHeader = (s) => { const el = q(s); return !!el && !!el.closest('.room-header') }
    const chain = () => {
      const h = (s) => { const el = q(s); return el ? el.clientHeight : -1 }
      return { view: h('.kg-view, .awl, .aar, .achat'), layout: h('.room-layout'), body: h('.room-layout__body') }
    }
    return {
      title: txt('.rh-title'), kicker: txt('.rh-kicker'), subtitle: txt('.rh-subtitle'),
      diamond: !!q('.rh-orn-diamond'),
      metaInHeader: inHeader('.kg-meta, .aar-overview'),
      actionsInHeader: inHeader('.rh-actions'),
      ornamentInHeader: inHeader('.rh-ornament'),
      breadcrumbInHeader: inHeader('.rh-breadcrumb, .room-header > button, .room-header nav'),
      chain: chain(),
      kgMeta: txt('.kg-meta'), kgNodes: qa('.kg-node').length, kgLines: qa('.kg-canvas line').length,
      kgBtns: qa('.kg-btn').length,
      awlSummary: qa('.awl-summary-card').length, awlItems: qa('.awl-timeline-item').length,
      awlFilters: qa('.awl-filter-btn').length,
      aarOverviewVals: qa('.aar-overview-value').map((e) => e.textContent?.trim()),
      aarCards: qa('.aar-card').length, aarChips: qa('.aar-active-chip').length,
      achatAvatar: !!q('.achat-avatar'), achatBadge: !!q('.achat-affinity-badge'),
      achatInput: !!q('.achat-input'), achatEmpty: !!q('.hf-empty'),
      achatConvH: q('.achat-conversation')?.clientHeight ?? -1,
      backBtn: !!q('.awl-back-btn, .aar-back-btn, .achat-back-btn'),
    }
  })
  await page.screenshot({ path: 'E:/Heartflow/heartflow/.workbuddy/shots/thread2-batch2-' + shot + '.png' })
  await page.close()
  return result
}

const out = {}
out.knowledgeGraph = await visit('/knowledge-graph', 'knowledgegraph')
out.advisorWitnessLog = await visit('/advisors/witness/a1', 'witnesslog')
out.advisorArchive = await visit('/advisors/archive', 'archive')
out.advisorChat = await visit('/advisors/chat/a1', 'chat')
await browser.close()
console.log(JSON.stringify({ ...out, errors }, null, 2))
