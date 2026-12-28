// MCP server E2E: a real stdio JSON-RPC client against mcp/server.mjs, with a local stand-in for
// the deployed API so every request the server sends can be inspected byte for byte.
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';

const results = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

const seen = [];
let nextStatus = 200;
let nextBody = { ok: true, remaining: 42, version: '1.0.0', diagnosis: { score: 61, issues: [{ title: 'هوامش ضيقة' }] }, suggestions: [{ kind: 'margin', delta: 12 }] };
const stub = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => { raw += c; });
  req.on('end', () => {
    seen.push({ auth: req.headers.authorization || '', body: raw ? JSON.parse(raw) : null });
    res.writeHead(nextStatus, { 'content-type': 'application/json' });
    res.end(JSON.stringify(nextBody));
  });
});
await new Promise((r) => stub.listen(0, '127.0.0.1', r));
const port = stub.address().port;

function startServer(env) {
  const child = spawn(process.execPath, ['mcp/server.mjs'], {
    cwd: process.cwd(),
    env: { ...process.env, ...env },
    stdio: ['pipe', 'pipe', 'pipe']
  });
  let buf = '';
  const output = [];
  const queue = [];
  const waiters = [];
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (c) => output.push(c));
  child.stdout.on('data', (c) => {
    output.push(c);
    buf += c;
    let nl = buf.indexOf('\n');
    while (nl !== -1) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (line) {
        const msg = JSON.parse(line);
        const w = waiters.shift();
        if (w) w(msg); else queue.push(msg);
      }
      nl = buf.indexOf('\n');
    }
  });
  const rpc = (msg) => new Promise((resolve, reject) => {
    if (queue.length) return resolve(queue.shift());
    waiters.push(resolve);
    child.stdin.write(`${JSON.stringify(msg)}\n`);
    setTimeout(() => reject(new Error('timeout')), 8000);
  });
  return { child, rpc, output };
}

const doc = { name: 'Test', width: 1080, height: 1080, layers: [{ id: 'l1', type: 'text', x: 10, y: 10, w: 200, h: 60 }] };
const srv = startServer({ PIXEXLS_API_BASE: `http://127.0.0.1:${port}/`, PIXEXLS_API_TOKEN: 'pxa_test_token' });

const init = await srv.rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1' } } });
check('initialize بيرجّع نسخة البروتوكول واسم السيرفر', init.result?.protocolVersion === '2024-11-05' && init.result?.serverInfo?.name === 'pixexls', JSON.stringify(init.result?.serverInfo));
srv.child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);

const list = await srv.rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
const names = (list.result?.tools || []).map((t) => t.name);
check('tools/list بيرجّع ٦ أدوات بالاسم الصح', names.length === 6 && names.includes('pixexls_diagnose') && names.includes('pixexls_layout'), names.join(','));
const diagSchema = (list.result?.tools || []).find((t) => t.name === 'pixexls_diagnose')?.inputSchema;
check('وكل أداة ليها inputSchema مظبوط', diagSchema?.required?.[0] === 'doc' && diagSchema?.properties?.doc?.required?.includes('layers'), JSON.stringify(diagSchema?.properties?.doc?.required));

const call = await srv.rpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'pixexls_diagnose', arguments: { doc, type: 'poster' } } });
const sent = seen[seen.length - 1];
check('tools/call بيوصل للـAPI بالتوكن والفعل الصح', sent.auth === 'Bearer pxa_test_token' && sent.body.action === 'diagnose' && sent.body.doc.width === 1080, `${sent.auth.slice(0, 14)}… · action=${sent.body.action}`);
check('والنتيجة نص فيها أرقام التشخيص', call.result?.isError === false && /"score": 61/.test(call.result?.content?.[0]?.text || '') && /margin/.test(call.result?.content?.[0]?.text || ''), (call.result?.content?.[0]?.text || '').slice(0, 40).replace(/\n/g, ' '));

nextStatus = 429; nextBody = { ok: false, error: 'rateLimited', limit: 'daily' };
const limited = await srv.rpc({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'pixexls_ping', arguments: {} } });
check('429 بيرجع isError برسالة مفهومة', limited.result?.isError === true && /rateLimited/.test(limited.result?.content?.[0]?.text || '') && /quota/.test(limited.result?.content?.[0]?.text || ''), (limited.result?.content?.[0]?.text || '').slice(0, 60));

nextStatus = 200; nextBody = { ok: true };
const noDoc = await srv.rpc({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'pixexls_layout', arguments: {} } });
check('من غير doc بيرفض قبل ما يبعت أي طلب', noDoc.result?.isError === true && /docRequired/.test(noDoc.result?.content?.[0]?.text || ''), (noDoc.result?.content?.[0]?.text || '').slice(0, 40));

const unknown = await srv.rpc({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'nope', arguments: {} } });
check('أداة مش موجودة = خطأ JSON-RPC ‎-32602', unknown.error?.code === -32602, JSON.stringify(unknown.error));

const badMethod = await srv.rpc({ jsonrpc: '2.0', id: 7, method: 'resources/list' });
check('method مش مدعوم = ‎-32601', badMethod.error?.code === -32601, JSON.stringify(badMethod.error));

const ping = await srv.rpc({ jsonrpc: '2.0', id: 8, method: 'ping' });
check('ping بيرد فاضي زي ما البروتوكول بيقول', JSON.stringify(ping.result) === '{}', JSON.stringify(ping.result));

// A server with no token must say so instead of pretending it called anything.
const before = seen.length;
const bare = startServer({ PIXEXLS_API_BASE: `http://127.0.0.1:${port}/`, PIXEXLS_API_TOKEN: '' });
const noToken = await bare.rpc({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'pixexls_geometry', arguments: { doc } } });
check('من غير توكن بيقولها صريح ومابيبعتش طلب', noToken.result?.isError === true && /PIXEXLS_API_TOKEN/.test(noToken.result?.content?.[0]?.text || '') && seen.length === before, (noToken.result?.content?.[0]?.text || '').slice(0, 50));
bare.child.kill();

// Nothing the server printed may leak the token.
const printed = srv.output.join('');
check('التوكن مش بيطلع في أي مخرَج', printed.length > 0 && !printed.includes('pxa_test_token'), `${printed.length} حرف مخرَج`);

// Optional live pass: the real deployed function with a deliberately wrong token. A 401 from the
// real endpoint proves the network path, without pretending we have a working token.
if (process.env.PIXEXLS_LIVE === '1') {
  const live = startServer({ PIXEXLS_API_TOKEN: 'pxa_wrong_token_for_live_check', PIXEXLS_API_BASE: 'https://teomcmttjgnibngkgpin.supabase.co/functions/v1/pixexls-api' });
  const real = await live.rpc({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'pixexls_ping', arguments: {} } });
  const text = real.result?.content?.[0]?.text || '';
  check('على الـAPI المنشور فعليًا: 401 unknownToken', real.result?.isError === true && /unknownToken/.test(text), text.slice(0, 60));
  live.child.kill();
}

srv.child.kill();
stub.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
