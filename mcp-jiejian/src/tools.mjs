// 6 个 MCP 工具注册（聚焦集）
import { z } from 'zod';
import {
  searchDocs,
  listCategories,
  readDoc,
  lookupApp,
  lookupRoom,
  getGapsDoc,
  parseGaps,
  roomBenchmark,
} from './corpus.mjs';

export function registerTools(server, corpus) {
  server.registerTool(
    'search_jiejian',
    {
      title: '检索借鉴分析',
      description:
        '在 Heartflow「借鉴分析」语料库（16 大类 + 169 个逐 App 分析 + 缺口报告）中全文检索，返回相关文档与片段。多词默认 AND。',
      inputSchema: {
        query: z.string().describe('检索词，可多词空格分隔（默认 AND）'),
        limit: z.number().int().min(1).max(50).optional().describe('返回条数，默认 12'),
      },
    },
    async ({ query, limit }) => {
      const hits = searchDocs(corpus, query, limit || 12);
      if (!hits.length)
        return { content: [{ type: 'text', text: `未找到与「${query}」相关的借鉴分析。` }] };
      const text = hits
        .map((h, i) => `${i + 1}. 【${h.title}】 (${h.id})\n   ${h.snippet}`)
        .join('\n\n');
      return {
        content: [{ type: 'text', text: `检索「${query}」命中 ${hits.length} 条：\n\n${text}` }],
      };
    }
  );

  server.registerTool(
    'list_categories',
    {
      title: '列出 16 大类与对应房间',
      description: '返回借鉴分析的 16 大分类、对应文件与影响的 Heartflow 房间/模块。',
      inputSchema: {},
    },
    async () => {
      const cats = listCategories();
      const text = cats
        .map((c) => `第${c.num}类 ${c.name}\n  文件: ${c.file}\n  房间: ${c.rooms}`)
        .join('\n\n');
      return { content: [{ type: 'text', text: `借鉴分析 16 大类：\n\n${text}` }] };
    }
  );

  server.registerTool(
    'read_doc',
    {
      title: '读取指定文档全文',
      description:
        '按文档名/编号读取借鉴分析文档全文。支持：大类编号(如 "07" / "第07类")、App 名(如 "DeepSeek")、文件名片段。',
      inputSchema: {
        doc: z.string().describe('文档标识：编号 / 类名 / App名 / 文件名片段'),
      },
    },
    async ({ doc }) => {
      const hit = readDoc(corpus, doc);
      if (!hit) return { content: [{ type: 'text', text: `未找到文档：${doc}` }] };
      return { content: [{ type: 'text', text: `# ${hit.title}\n\n${hit.text}` }] };
    }
  );

  server.registerTool(
    'lookup_by_app',
    {
      title: '按 App 查借鉴点',
      description:
        '查找某款 App 的逐 App 分析（按App/<App>.md）及其在分类文档中的提及段落。',
      inputSchema: {
        app: z.string().describe('App 名称，如 DeepSeek / Forest / Anki'),
      },
    },
    async ({ app }) => {
      const r = lookupApp(corpus, app);
      if (!r) return { content: [{ type: 'text', text: `未找到与「${app}」相关的借鉴分析。` }] };
      let text = '';
      if (r.appFile) text += `# ${r.appFile.title}\n\n${r.appFile.text}\n\n`;
      if (r.mentions.length) {
        text +=
          `## 在分类文档中的提及：\n` +
          r.mentions
            .map(
              (m) =>
                `### ${m.title} (${m.id})\n` +
                m.sections.map((s) => `**${s.heading}**\n${s.body}`).join('\n')
            )
            .join('\n\n');
      }
      return { content: [{ type: 'text', text }] };
    }
  );

  server.registerTool(
    'lookup_by_room',
    {
      title: '按房间反查 App',
      description:
        '给定 Heartflow 房间/模块（如 镜我 / 情绪花房 / 模块七），返回该房间可借鉴的 App 列表（来自 README 反向索引）。',
      inputSchema: {
        room: z.string().describe('房间或模块名，如 镜我 / 情绪花房 / 模块十六'),
      },
    },
    async ({ room }) => {
      const text = lookupRoom(corpus, room);
      if (!text)
        return { content: [{ type: 'text', text: `未在反向索引中找到房间「${room}」。` }] };
      return { content: [{ type: 'text', text: `房间「${room}」对应可借鉴 App：\n\n${text}` }] };
    }
  );

  server.registerTool(
    'get_gaps',
    {
      title: '现行缺口复核（已收敛）',
      description:
        '返回权威缺口复核的已收敛结果。**默认只给「仍待处理」的真缺口**（符号 / 定义位置 / 判定与建议动作），避免把已闭环项当活派。候选 172 个唯一符号 → 真缺口 11 条 → 均已闭环（0 待处理）。scope=all 看全部 11 条（含已闭环记录）；scope=raw 看原报告全文。',
      inputSchema: {
        scope: z
          .enum(['pending', 'all', 'raw'])
          .optional()
          .describe('pending(默认)=仍待处理 / all=全部11条 / raw=原报告全文'),
      },
    },
    async ({ scope }) => {
      const doc = getGapsDoc(corpus);
      if (!doc) return { content: [{ type: 'text', text: '未找到缺口复核文档。' }] };
      const mode = scope || 'pending';
      if (mode === 'raw')
        return { content: [{ type: 'text', text: `# ${doc.title}\n\n${doc.text}` }] };

      const g = parseGaps(corpus);
      if (!g)
        return {
          content: [{ type: 'text', text: '缺口报告解析失败，请用 scope=raw 查看原文。' }],
        };

      const sym = g.stats.uniqueSymbols ?? '?';
      let text =
        `缺口复核（${g.source}）：候选 ${sym} 个唯一符号 → 真缺口 ${g.total} 条 → ` +
        `已闭环 ${g.done.length} / 仍待处理 ${g.pending.length}。\n`;

      const list = mode === 'all' ? g.items : g.pending;
      if (!list.length) {
        text += '\n（当前没有仍待处理的真缺口 —— 11 条均已闭环。）';
      } else {
        text +=
          '\n' +
          list
            .map((it) => {
              const tag = it.status === 'done' ? '已闭环' : '待处理';
              let s = `【${tag}】#${it.no} \`${it.symbol}\` — ${it.rooms || '（房间见原文）'}\n`;
              s += `  优先级: ${it.prio}\n`;
              if (it.def) s += `  定义: ${it.def}\n`;
              if (it.action) s += `  判定/动作: ${it.action}`;
              return s;
            })
            .join('\n\n');
      }
      return { content: [{ type: 'text', text }] };
    }
  );

  server.registerTool(
    'room_benchmark',
    {
      title: '为房间找可借鉴 App',
      description:
        '给定 Heartflow 房间/功能，返回：①该房间**已落地**的借鉴件（勿重提，来自借鉴落地台账）②语料候选 App（README 反向索引）③全文检索命中。用于为新房间物色可借鉴 App：先看已落地，再从候选里挑未落地的。',
      inputSchema: {
        room: z.string().describe('房间或功能关键词，如 镜我 / 情绪花房 / 自律工坊 / 新房间名'),
      },
    },
    async ({ room }) => {
      const r = roomBenchmark(corpus, room);
      if (!r) return { content: [{ type: 'text', text: '请提供房间/功能关键词。' }] };
      let text = `房间「${r.room}」借鉴 Benchmark：\n`;
      text += `\n【已落地 ${r.landed.length} 项（勿重提）】\n`;
      text += r.landed.length
        ? r.landed
            .map((it) => `- [${it.cluster}] ${it.feature}（${it.source}）→ ${it.view} [${it.status}]`)
            .join('\n')
        : '（该房间暂无已落地借鉴件，或关键词未命中台账）';
      text += `\n\n【语料候选 App（README 反向索引）】\n${
        r.candidates || '（未在 README 反向索引命中——可能是新房间，看下方全文检索）'
      }`;
      text += `\n\n【语料全文检索命中】\n${
        r.hits.length ? r.hits.map((h) => `- ${h.title} (${h.id})`).join('\n') : '（无）'
      }`;
      return { content: [{ type: 'text', text }] };
    }
  );
}
