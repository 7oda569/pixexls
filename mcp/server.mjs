#!/usr/bin/env node
// Pixexls MCP server — the HTTP API exposed as MCP tools over stdio.
// It holds no logic of its own: every tool maps to one API action, so what the editor measures is
// exactly what an MCP client gets. A token is read from PIXEXLS_API_TOKEN and never printed.
//
//   PIXEXLS_API_TOKEN=pxa_… node mcp/server.mjs
//
// Protocol: JSON-RPC 2.0, one message per line, as MCP stdio transport specifies.

const API_BASE = process.env.PIXEXLS_API_BASE || 'https://teomcmttjgnibngkgpin.supabase.co/functions/v1/pixexls-api';
const TOKEN = process.env.PIXEXLS_API_TOKEN || '';
const PROTOCOL_VERSION = '2024-11-05';
const SERVER_INFO = { name: 'pixexls', version: '1.0.0' };

const DOC_SCHEMA = {
  type: 'object',
  description: 'Pixexls document: {name, width, height, layers:[{id,type,x,y,w,h,...}]} — the same shape the editor saves.',
  properties: {
    name: { type: 'string' },
    width: { type: 'number' },
    height: { type: 'number' },
    layers: { type: 'array', items: { type: 'object' } }
  },
  required: ['width', 'height', 'layers']
};

const TOOLS = [
  {
    name: 'pixexls_ping',
    description: 'Check the token and see the remaining daily quota.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    action: 'ping'
  },
  {
    name: 'pixexls_geometry',
    description: 'Measure a design: margins, balance, crowding, layer boxes. Numbers only, no model.',
    inputSchema: { type: 'object', properties: { doc: DOC_SCHEMA }, required: ['doc'] },
    action: 'geometry'
  },
  {
    name: 'pixexls_diagnose',
    description: 'Diagnose a design and return concrete suggestions. Geometric measurement — colours and whitespace need pixels and come back marked partial.',
    inputSchema: {
      type: 'object',
      properties: { doc: DOC_SCHEMA, type: { type: 'string', enum: ['poster', 'social', 'logo', 'print', 'web'] }, goal: { type: 'string' } },
      required: ['doc']
    },
    action: 'diagnose'
  },
  {
    name: 'pixexls_layout',
    description: 'Score the layout across its weighted dimensions and return the top priorities.',
    inputSchema: {
      type: 'object',
      properties: { doc: DOC_SCHEMA, type: { type: 'string', enum: ['poster', 'social', 'logo', 'print', 'web'] }, goal: { type: 'string' } },
      required: ['doc']
    },
    action: 'layout'
  },
  {
    name: 'pixexls_report',
    description: 'A markdown report of the design: measurements plus the diagnosis, ready to paste.',
    inputSchema: { type: 'object', properties: { doc: DOC_SCHEMA }, required: ['doc'] },
    action: 'report'
  },
  {
    name: 'pixexls_docs_list',
    description: 'List the documents saved through the API.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    action: 'docs.list'
  }
];

const BY_NAME = new Map(TOOLS.map((t) => [t.name, t]));

async function callApi(action, args) {
  if (!TOKEN) {
    return { isError: true, text: 'PIXEXLS_API_TOKEN is not set. Create a token in the app (Settings → API) and pass it in the environment.' };
  }
  let res;
  try {
    res = await fetch(API_BASE, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ action, ...args })
    });
  } catch (err) {
    return { isError: true, text: `Network error: ${err.message}` };
  }
  let body = null;
  try { body = await res.json(); } catch { body = null; }
  if (!res.ok || !body || body.ok === false) {
    const code = body?.error || `http${res.status}`;
    const hint = code === 'missingToken' ? 'The token was not sent.'
      : code === 'unknownToken' ? 'The token is not in the database (or was revoked).'
      : code === 'scopeRequired' ? `This token lacks the "${body?.scope}" scope.`
      : code === 'rateLimited' ? 'The daily quota for this token is used up.'
      : code === 'docRequired' ? 'This action needs a doc.'
      : 'The API refused the request.';
    return { isError: true, text: `${code}: ${hint}`, raw: body };
  }
  return { isError: false, text: JSON.stringify(body, null, 2), raw: body };
}

function send(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

async function handle(msg) {
  const { id, method, params } = msg;
  const isRequest = id !== undefined && id !== null;
  if (method === 'initialize') {
    if (isRequest) send({ jsonrpc: '2.0', id, result: { protocolVersion: PROTOCOL_VERSION, capabilities: { tools: { listChanged: false } }, serverInfo: SERVER_INFO } });
    return;
  }
  if (method === 'notifications/initialized' || method === 'notifications/cancelled') return;
  if (method === 'ping') {
    if (isRequest) send({ jsonrpc: '2.0', id, result: {} });
    return;
  }
  if (method === 'tools/list') {
    if (isRequest) {
      send({
        jsonrpc: '2.0',
        id,
        result: { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) }
      });
    }
    return;
  }
  if (method === 'tools/call') {
    if (!isRequest) return;
    const tool = BY_NAME.get(params?.name);
    if (!tool) {
      send({ jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown tool: ${params?.name}` } });
      return;
    }
    const args = params?.arguments || {};
    if (tool.action !== 'ping' && tool.action !== 'docs.list' && !args.doc) {
      send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: 'docRequired: pass the document in arguments.doc' }], isError: true } });
      return;
    }
    const out = await callApi(tool.action, args);
    send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: out.text }], isError: out.isError } });
    return;
  }
  if (isRequest) send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;
  let nl = buffer.indexOf('\n');
  while (nl !== -1) {
    const line = buffer.slice(0, nl).trim();
    buffer = buffer.slice(nl + 1);
    if (line) {
      let msg = null;
      try { msg = JSON.parse(line); } catch { send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
      if (msg) handle(msg).catch((err) => send({ jsonrpc: '2.0', id: msg.id ?? null, error: { code: -32603, message: String(err?.message || err) } }));
    }
    nl = buffer.indexOf('\n');
  }
});
process.stdin.on('end', () => process.exit(0));
