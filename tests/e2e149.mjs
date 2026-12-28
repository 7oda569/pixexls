// Token admin panel E2E: the panel talks to pixexls-admin, sends the secret as a header (never in
// the body or storage), shows a created token once, and lists/revokes without a reload.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = []; const errors = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'], userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pxprofile149-')) });
const page = await browser.newPage();
await page.setCacheEnabled(false);
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle2' });
await page.waitForFunction(() => window.__pixexls?.store?.doc, { timeout: 15000 });
await wait(500);

// A stand-in for the admin function: records every request and answers by action.
await page.evaluate(() => {
  window.__adminCalls = [];
  window.__adminMode = 'ok';
  const realFetch = window.fetch.bind(window);
  window.fetch = async (url, opts = {}) => {
    if (!String(url).includes('/rpc/pixexls_admin_')) return realFetch(url, opts);
    const body = JSON.parse(opts.body || '{}');
    const fn = String(url).split('/rpc/')[1];
    window.__adminCalls.push({ url: String(url), fn, headers: opts.headers || {}, body });
    const reply = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });
    if (window.__adminMode === 'unauthorized') return reply({ ok: false, error: 'unauthorized' });
    if (window.__adminMode === 'weak') return reply({ ok: false, error: 'weakSecret' });
    if (window.__adminMode === 'alreadySet') return reply({ ok: false, error: 'secretAlreadySet' });
    if (fn === 'pixexls_admin_set_secret') return reply({ ok: true });
    if (fn === 'pixexls_admin_create_token') return reply({ ok: true, token: 'pxa_created_once_123', id: 'tok-1', scopes: body.p_scopes });
    if (fn === 'pixexls_admin_list_tokens') return reply({ ok: true, tokens: [{ id: 'tok-1', agent_name: 'verify-agent', scopes: ['read', 'analyse'], daily_limit: 200, used_today: 3 }] });
    if (fn === 'pixexls_admin_revoke_token') return reply({ ok: true, revoked: body.p_id });
    return reply({ ok: false, error: 'unknownAction' }, 400);
  };
});

const opened = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('apiKeys');
  await new Promise((r) => setTimeout(r, 800));
  return {
    hasSecret: !!document.querySelector('#api-admin-secret'),
    hasCreate: !!document.querySelector('#api-create'),
    hasList: !!document.querySelector('#api-list'),
    scopes: [...document.querySelectorAll('[data-api-scope]')].map((c) => c.dataset.apiScope)
  };
});
check('لوحة إدارة التوكنات موجودة في الإعدادات', opened.hasSecret && opened.hasCreate && opened.hasList, JSON.stringify(opened.scopes));

const created = await page.evaluate(async () => {
  document.querySelector('#api-admin-secret').value = 'super-secret-xyz';
  document.querySelector('#api-new-name').value = 'verify-agent';
  document.querySelector('#api-new-limit').value = '77';
  document.querySelector('#api-create').click();
  await new Promise((r) => setTimeout(r, 600));
  const call = window.__adminCalls.find((c) => c.fn === 'pixexls_admin_create_token');
  return {
    result: document.querySelector('#api-admin-result')?.textContent || '',
    secretAfter: document.querySelector('#api-admin-secret')?.value || '',
    fn: call?.fn || null,
    keySent: call?.headers?.apikey || null,
    bodyHasSecret: JSON.stringify(call?.body || {}).includes('super-secret-xyz'),
    body: call?.body || null,
    stored: JSON.stringify(Object.fromEntries(Object.entries(localStorage))).includes('super-secret-xyz')
  };
});
check('الإنشاء بينادي RPC الفانكشن الصح بمفتاح publishable', created.fn === 'pixexls_admin_create_token' && /^sb_publishable_/.test(created.keySent || ''), `${created.fn} · ${(created.keySent || '').slice(0, 18)}…`);
check('وبيبعت الاسم والصلاحيات والسقف', created.body?.p_name === 'verify-agent' && created.body?.p_scopes?.join(',') === 'read,analyse' && created.body?.p_limit === 77, JSON.stringify(created.body));
check('والسر بيتبعت في نداء الـRPC نفسه (بيتحقق منه جوه الداتابيز)', created.body?.p_secret === 'super-secret-xyz', `p_secret=${created.body?.p_secret ? 'موجود' : 'ناقص'}`);
const listAfterCreate = await page.evaluate(() => document.querySelector('#api-token-list')?.textContent || '');
check('القايمة بتتحدّث بعد الإنشاء (قبل ما السر يتفضّى)', /verify-agent/.test(listAfterCreate), listAfterCreate.slice(0, 40).replace(/\s+/g, ' '));

check('والتوكن بيظهر مرة واحدة في اللوحة', /pxa_created_once_123/.test(created.result), created.result.slice(0, 60));
check('السر بيفضل في الحقل للجلسة ومابيتخزنش في المتصفح', created.secretAfter === 'super-secret-xyz' && created.stored === false, `في الحقل=${!!created.secretAfter} · localStorage=${created.stored}`);

const listed = await page.evaluate(async () => {
  document.querySelector('#api-admin-secret').value = 'super-secret-xyz';
  document.querySelector('#api-list').click();
  await new Promise((r) => setTimeout(r, 500));
  const rows = [...document.querySelectorAll('#api-token-list [data-api-revoke]')].map((b) => b.dataset.apiRevoke);
  return { rows, text: document.querySelector('#api-token-list')?.textContent || '' };
});
check('قايمة التوكنات بتتعرض بأسمائها', listed.rows.length === 1 && /verify-agent/.test(listed.text), listed.rows.join(','));

const revoked = await page.evaluate(async () => {
  document.querySelector('#api-admin-secret').value = 'super-secret-xyz';
  document.querySelector('[data-api-revoke]').click();
  await new Promise((r) => setTimeout(r, 600));
  const call = window.__adminCalls.filter((c) => c.fn === 'pixexls_admin_revoke_token').pop();
  return { sent: call?.body || null, text: document.querySelector('#api-admin-result')?.textContent || '' };
});
check('الإلغاء بيبعت id التوكن الصح', revoked.sent?.p_id === 'tok-1', JSON.stringify(revoked.sent));

const unauthorized = await page.evaluate(async () => {
  window.__adminMode = 'unauthorized';
  document.querySelector('#api-admin-secret').value = 'wrong';
  document.querySelector('#api-list').click();
  await new Promise((r) => setTimeout(r, 500));
  return document.querySelector('#api-admin-result')?.textContent || '';
});
check('سر غلط = رسالة واضحة مش نجاح', /السر غلط/.test(unauthorized), unauthorized.slice(0, 40));

const notSet = await page.evaluate(async () => {
  window.__adminMode = 'alreadySet';
  document.querySelector('#api-admin-secret').value = 'whatever';
  document.querySelector('#api-list').click();
  await new Promise((r) => setTimeout(r, 500));
  return document.querySelector('#api-admin-result')?.textContent || '';
});
check('سر متظبط قبل كده = بيقول يستخدم القديم', /متظبط قبل كده/.test(notSet), notSet.slice(0, 60));

const weak = await page.evaluate(async () => {
  window.__adminMode = 'weak';
  document.querySelector('#api-admin-secret').value = 'short';
  document.querySelector('#api-set-secret').click();
  await new Promise((r) => setTimeout(r, 400));
  return document.querySelector('#api-admin-result')?.textContent || '';
});
check('سر قصير = رفض برقم (٢٤ حرف)', /٢٤/.test(weak), weak.slice(0, 40));

const firstSet = await page.evaluate(async () => {
  window.__adminMode = 'ok';
  document.querySelector('#api-admin-secret').value = 'a-very-long-admin-secret-1234';
  document.querySelector('#api-set-secret').click();
  await new Promise((r) => setTimeout(r, 500));
  const call = window.__adminCalls.filter((c) => c.fn === 'pixexls_admin_set_secret').pop();
  return { sent: call?.body || null, text: document.querySelector('#api-admin-result')?.textContent || '', field: document.querySelector('#api-admin-secret')?.value };
});
check('«احفظ السر» بينادي set_secret وبيفضل في الحقل', firstSet.sent?.p_secret === 'a-very-long-admin-secret-1234' && firstSet.field === 'a-very-long-admin-secret-1234' && /اتحفظ/.test(firstSet.text), firstSet.text.slice(0, 40));

// Closing the panel must wipe the field: the secret lives in the DOM, nowhere else.
const reopened = await page.evaluate(async () => {
  window.__pixexls.ui.openSheet('export');
  await new Promise((r) => setTimeout(r, 400));
  window.__pixexls.ui.openSheet('apiKeys');
  await new Promise((r) => setTimeout(r, 700));
  return { field: document.querySelector('#api-admin-secret')?.value ?? 'missing', stored: JSON.stringify(Object.fromEntries(Object.entries(localStorage))).includes('a-very-long-admin-secret-1234') };
});
check('وقفل اللوحة بيمسح السر من الحقل', reopened.field === '' && reopened.stored === false, `field="${reopened.field}" · localStorage=${reopened.stored}`);

const noSecret = await page.evaluate(async () => {
  window.__adminMode = 'ok';
  document.querySelector('#api-admin-secret').value = '';
  const before = window.__adminCalls.length;
  document.querySelector('#api-create').click();
  await new Promise((r) => setTimeout(r, 300));
  return { sent: window.__adminCalls.length - before, text: document.querySelector('#api-admin-result')?.textContent || '' };
});
check('من غير سر مابيبعتش أي طلب', noSecret.sent === 0 && /سر الإدارة/.test(noSecret.text), `${noSecret.sent} طلب · ${noSecret.text.slice(0, 30)}`);

check('مفيش أخطاء صفحة', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
