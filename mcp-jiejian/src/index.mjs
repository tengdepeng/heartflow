// Heartflow 借鉴分析 MCP server —— streamable HTTP（无状态 JSON 模式）
// 监听 HOST:PORT/mcp（默认 0.0.0.0:8787，可用 HOST/PORT 环境变量覆盖）；本地接线用 http://localhost:8787/mcp
import http from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { loadCorpus } from './corpus.mjs';
import { registerTools } from './tools.mjs';

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';

const banner = loadCorpus();
console.error(`[mcp-jiejian] 已加载 ${banner.docs.length} 个文档，根目录 ${banner.root}`);

function makeServer() {
  const corpus = loadCorpus(); // 每请求重载（TTL 缓存）→ 语料改动热生效，无需重启
  const server = new McpServer({ name: 'heartflow-jiejian', version: '1.0.0' });
  registerTools(server, corpus);
  return server;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

const httpServer = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname !== '/mcp') {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  if (req.method === 'POST') {
    let body;
    try {
      const raw = await readBody(req);
      body = raw ? JSON.parse(raw) : undefined;
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Invalid JSON');
      return;
    }
    try {
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      const server = makeServer();
      await server.connect(transport);
      res.on('close', () => {
        transport.close().catch(() => {});
      });
      await transport.handleRequest(req, res, body);
    } catch (e) {
      console.error('[mcp-jiejian] request error:', e);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Internal error');
      }
    }
    return;
  }

  if (req.method === 'GET') {
    // 无状态模式不维持 SSE 会话
    res.writeHead(405, { Allow: 'POST', 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  if (req.method === 'DELETE') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('OK');
    return;
  }

  res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Method Not Allowed');
});

httpServer.listen(PORT, HOST, () => {
  console.error(`[mcp-jiejian] MCP streamable HTTP 监听 http://${HOST}:${PORT}/mcp`);
});
