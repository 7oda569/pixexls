// API keys panel — the one place in the app that talks about tokens.
// It never stores a token: you paste one, it is used for a single live check, and it is dropped.
// Creating or revoking tokens needs the service role, which must never live in a browser, so that
// part stays in the Supabase SQL editor and this panel says so plainly.
import { getLang } from '../../core/i18n.js';
import { PROVIDERS, readPrefs, modelFor, testConnection, readLog as readAiLog } from '../../engines/text-provider.js';

const ENDPOINT = 'https://teomcmttjgnibngkgpin.supabase.co/functions/v1/pixexls-api';
const ADMIN_ENDPOINT = 'https://teomcmttjgnibngkgpin.supabase.co/functions/v1/pixexls-admin';

export function apiKeysSheet(store, handlers = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);

  const html = `
    <div class="group">
      <h3>${L('الـHTTP API (احتياطي)', 'HTTP API (fallback)')}</h3>
      <p class="small-note">${L('للوكيل اللي برّه المتصفح. مش بيتحكم في تاب مفتوح — بيقرا تصميم محفوظ ويرجّع قياس.', 'For agents outside the browser. It cannot control an open tab — it reads a saved design and returns measurements.')}</p>
      <div class="row" style="gap:6px">
        <input class="input" id="api-endpoint" readonly value="${ENDPOINT}" style="flex:1;direction:ltr">
        <button class="btn" id="api-copy-endpoint">${L('انسخ', 'Copy')}</button>
      </div>
      <p class="small-note">${L('الصلاحيات: read · analyse · write — والسقف اليومي لكل توكن.', 'Scopes: read · analyse · write — with a daily ceiling per token.')}</p>
    </div>

    <div class="group">
      <h3>${L('اختبر توكن', 'Test a token')}</h3>
      <p class="small-note">${L('التوكن بيتستعمل للفحص بس ومابيتحفظش في أي مكان.', 'The token is used for this check only and is never saved.')}</p>
      <div class="row" style="gap:6px">
        <input class="input" id="api-token" placeholder="pxa_…" style="flex:1;direction:ltr" autocomplete="off">
        <button class="btn primary" id="api-test">${L('اختبر', 'Test')}</button>
      </div>
      <div id="api-result" class="small-note" style="white-space:pre-wrap"></div>
    </div>

    <div class="group">
      <h3>${L('إدارة التوكنات (سر الإدارة)', 'Manage tokens (admin secret)')}</h3>
      <p class="small-note">${L('سر الإدارة بيتحفظ في سوبابيز (Secrets) وبيتبعت مرة واحدة لكل عملية — مابيتحفظش في المتصفح ولا في المشروع.', 'The admin secret lives in Supabase secrets and is sent once per action — it is never stored in the browser or the project.')}</p>
      <div class="row" style="gap:6px">
        <input class="input" id="api-admin-secret" type="password" placeholder="${L('سر الإدارة', 'admin secret')}" style="flex:1;direction:ltr" autocomplete="off">
        <button class="btn" id="api-list">${L('اعرض التوكنات', 'List tokens')}</button>
      </div>
      <div class="row" style="gap:6px;margin-top:6px">
        <input class="input" id="api-new-name" placeholder="${L('اسم الوكيل', 'agent name')}" style="flex:1">
        <input class="input" id="api-new-limit" type="number" min="1" max="100000" value="200" style="width:90px">
      </div>
      <div class="row wrap" style="gap:10px;margin-top:6px">
        ${[['read', L('قراءة', 'read')], ['analyse', L('تحليل', 'analyse')], ['write', L('كتابة', 'write')]].map(([id, label]) => `<label class="row" style="gap:4px"><input type="checkbox" data-api-scope="${id}" ${id === 'write' ? '' : 'checked'}> <span class="lbl">${label}</span></label>`).join('')}
        <button class="btn primary" id="api-create">${L('اعمل توكن', 'Create token')}</button>
      </div>
      <div id="api-admin-result" class="small-note" style="white-space:pre-wrap"></div>
      <div id="api-token-list" style="margin-top:6px"></div>
    </div>

    <div class="group">
      <h3>${L('إزاي تعمل توكن', 'How to create a token')}</h3>
      <p class="small-note">${L('من SQL Editor في سوبابيز — المفتاح اللي بيعمل التوكن لازم يفضل على السيرفر، مش في المتصفح.', 'From the Supabase SQL editor — the key that creates tokens has to stay on the server, never in a browser.')}</p>
      <pre id="api-sql" style="direction:ltr;text-align:left;white-space:pre-wrap;font-size:11px;background:#141110;border:1px solid var(--line);border-radius:10px;padding:8px;margin:0">insert into public.pixexls_api_tokens (agent_name, token_hash, scopes, daily_limit)
values ('my-agent', public.pixexls_api_make_hash('ضع-توكن-طويل-عشوائي'), array['read','analyse'], 200);</pre>
      <div class="row" style="gap:6px;margin-top:6px">
        <button class="btn" id="api-copy-sql">${L('انسخ الأمر', 'Copy the statement')}</button>
      </div>
      <p class="small-note">${L('احفظ التوكن عندك — الداتابيز مابتخزّن غير الـhash، فمفيش طريقة تطلّعه تاني.', 'Keep the token yourself — the database stores only the hash, so it cannot be shown again.')}</p>
    </div>

    <div class="group">
      <h3>${L('مفاتيح مزوّدي النصوص', 'Text provider keys')}</h3>
      <p class="small-note">${L('المفاتيح مش في الواجهة ومابتعرضش: بتتحفظ في Supabase Secrets والدالة بتستخدمها.', 'Keys are never in the UI: they live in Supabase Secrets and the function uses them.')}</p>
      <div id="api-providers" class="small-note"></div>
      <div class="row" style="gap:6px;margin-top:6px">
        <button class="btn" id="api-provider-test">${L('افحص المزوّد الافتراضي', 'Check the default provider')}</button>
      </div>
      <p class="small-note" id="api-provider-note"></p>
    </div>`;

  const bind = (root) => {
    const result = root.querySelector('#api-result');
    const providerNote = root.querySelector('#api-provider-note');
    const providerBox = root.querySelector('#api-providers');

    const paintProviders = () => {
      const prefs = readPrefs();
      providerBox.innerHTML = PROVIDERS.map((p) => {
        const role = p.id === prefs.defaultProvider ? L('أساسي', 'default') : p.id === prefs.backupProvider ? L('احتياطي', 'backup') : L('متاح', 'available');
        return `<div>${p.name} · ${role} · ${modelFor(p.id, prefs)}</div>`;
      }).join('');
    };
    paintProviders();

    const copy = async (text, btn) => {
      try {
        await navigator.clipboard.writeText(text);
        const old = btn.textContent;
        btn.textContent = L('اتنسخ ✓', 'Copied ✓');
        setTimeout(() => { btn.textContent = old; }, 1500);
      } catch (err) {
        btn.textContent = L('انسخ يدوي', 'Copy manually');
      }
    };
    root.querySelector('#api-copy-endpoint')?.addEventListener('click', (e) => copy(ENDPOINT, e.currentTarget));
    root.querySelector('#api-copy-sql')?.addEventListener('click', (e) => copy(root.querySelector('#api-sql').textContent, e.currentTarget));

    root.querySelector('#api-test')?.addEventListener('click', async () => {
      const token = String(root.querySelector('#api-token').value || '').trim();
      if (!token) { result.textContent = L('محتاج توكن الأول.', 'Paste a token first.'); return; }
      result.textContent = L('بيختبر…', 'testing…');
      let out;
      try {
        const res = await fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
          body: JSON.stringify({ action: 'ping' })
        });
        const body = await res.json().catch(() => null);
        out = { status: res.status, body };
      } catch (err) {
        result.textContent = L('مش قادر أوصل للسيرفر.', 'Could not reach the server.');
        return;
      }
      const b = out.body || {};
      if (out.status === 200 && b.ok) {
        result.textContent = L(
          `شغال ✓ · الوكيل: ${b.agent} · الصلاحيات: ${(b.scopes || []).join(', ')} · فاضل النهاردة: ${b.remaining}`,
          `Working ✓ · agent: ${b.agent} · scopes: ${(b.scopes || []).join(', ')} · remaining today: ${b.remaining}`
        );
      } else if (out.status === 401) {
        result.textContent = L(`التوكن مرفوض (401 — ${b.error || 'unknownToken'}).`, `Token rejected (401 — ${b.error || 'unknownToken'}).`);
      } else if (out.status === 403) {
        result.textContent = L(`التوكن شغال بس ناقصه صلاحية (403 — ${b.scope || b.error}).`, `Token works but a scope is missing (403 — ${b.scope || b.error}).`);
      } else if (out.status === 429) {
        result.textContent = L('التوكن وصل سقفه اليومي (429).', 'The token hit its daily ceiling (429).');
      } else {
        result.textContent = L(`رد غير متوقع (${out.status} — ${b.error || ''}).`, `Unexpected answer (${out.status} — ${b.error || ''}).`);
      }
    });

    // Admin actions: the secret is read from the field at click time and never kept anywhere.
    const adminResult = root.querySelector('#api-admin-result');
    const tokenList = root.querySelector('#api-token-list');
    const secret = () => String(root.querySelector('#api-admin-secret')?.value || '').trim();
    const callAdmin = async (body) => {
      const key = secret();
      if (!key) return { ok: false, error: 'secretRequired' };
      try {
        const res = await fetch(ADMIN_ENDPOINT, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-admin-secret': key },
          body: JSON.stringify(body)
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || data.ok === false) return { ok: false, error: data?.error || `http${res.status}`, detail: data?.detail };
        return data;
      } catch (err) {
        return { ok: false, error: 'network', detail: String(err?.message || err) };
      }
    };
    const explain = (res) => (res.error === 'secretRequired' ? L('اكتب سر الإدارة الأول.', 'Type the admin secret first.')
      : res.error === 'unauthorized' ? L('السر غلط.', 'Wrong secret.')
      : res.error === 'adminSecretNotSet' ? L('السر مش متظبط على السيرفر — ضيفه في Secrets باسم PIXEXLS_ADMIN_SECRET.', 'The secret is not set on the server — add PIXEXLS_ADMIN_SECRET in Secrets.')
      : res.error === 'nameRequired' ? L('اكتب اسم للوكيل.', 'Give the agent a name.')
      : res.error === 'network' ? L('مشكلة شبكة.', 'Network problem.')
      : res.error ? `${res.error}${res.detail ? ': ' + res.detail : ''}` : '');
    const renderTokens = (tokens) => {
      if (!tokens) { tokenList.innerHTML = ''; return; }
      if (!tokens.length) { tokenList.innerHTML = `<p class="small-note">${L('مفيش توكنات.', 'No tokens.')}</p>`; return; }
      tokenList.innerHTML = tokens.map((tk) => `<div class="row" style="gap:6px;align-items:center;justify-content:space-between">
        <span class="small-note" style="margin:0;direction:ltr">${tk.agent_name} · ${(tk.scopes || []).join('+')} · ${tk.used_today ?? 0}/${tk.daily_limit}</span>
        <button class="btn" data-api-revoke="${tk.id}">${L('إلغاء', 'Revoke')}</button>
      </div>`).join('');
      tokenList.querySelectorAll('[data-api-revoke]').forEach((btn) => btn.addEventListener('click', async () => {
        const res = await callAdmin({ action: 'tokens.revoke', id: btn.dataset.apiRevoke });
        adminResult.textContent = res.ok ? L('التوكن اتلغى.', 'Token revoked.') : explain(res);
        if (res.ok) {
          const again = await callAdmin({ action: 'tokens.list' });
          if (again.ok) renderTokens(again.tokens);
        }
      }));
    };
    root.querySelector('#api-list')?.addEventListener('click', async () => {
      adminResult.textContent = L('بيسأل…', 'Asking…');
      const res = await callAdmin({ action: 'tokens.list' });
      adminResult.textContent = res.ok ? L(`${res.tokens.length} توكن.`, `${res.tokens.length} token(s).`) : explain(res);
      if (res.ok) renderTokens(res.tokens);
    });
    root.querySelector('#api-create')?.addEventListener('click', async () => {
      const name = String(root.querySelector('#api-new-name')?.value || '').trim();
      const scopes = [...root.querySelectorAll('[data-api-scope]')].filter((c) => c.checked).map((c) => c.dataset.apiScope);
      const dailyLimit = Number(root.querySelector('#api-new-limit')?.value) || 200;
      adminResult.textContent = L('بيعمل…', 'Creating…');
      const res = await callAdmin({ action: 'tokens.create', name, scopes, dailyLimit });
      if (!res.ok) { adminResult.textContent = explain(res); return; }
      // Shown once: the database keeps only the hash, so this is the only time it can be copied.
      adminResult.textContent = L('التوكن (هيبان مرة واحدة بس): ', 'Token (shown once): ') + res.token;
      root.querySelector('#api-admin-secret').value = '';
      const again = await callAdmin({ action: 'tokens.list' }).catch(() => null);
      if (again?.ok) renderTokens(again.tokens);
    });

    root.querySelector('#api-provider-test')?.addEventListener('click', async () => {
      const prefs = readPrefs();
      providerNote.textContent = L('بيفحص…', 'checking…');
      const out = await testConnection(prefs.defaultProvider);
      providerNote.textContent = out.state === 'ready'
        ? L(`المزوّد شغال ✓ (${out.model || ''} · ${out.ms}ms)`, `Provider works ✓ (${out.model || ''} · ${out.ms}ms)`)
        : out.state === 'waitingKey'
          ? L('مستني المفتاح — الدالة شغالة ومفيش مفتاح محفوظ لسه.', 'Waiting for the key — the function runs, no key stored yet.')
          : L(`مش شغال: ${out.reason || out.state}`, `Not working: ${out.reason || out.state}`);
      paintProviders();
    });
  };

  return { title: L('مفاتيح الـAPI', 'API keys'), html, bind };
}
