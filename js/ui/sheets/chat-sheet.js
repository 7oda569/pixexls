// Assistant chat — the browser-side seat for opencode-style endpoints.
// It talks the OpenAI chat-completions protocol, so any compatible endpoint works.
// With nothing configured it says so and sends nothing: no fake answers.
import { getLang } from '../../core/i18n.js';
import { readSettings, chatComplete, hasKey } from '../../engines/ai-engine.js';

const state = { messages: [], busy: false };

export function chatSheet(store, handlers = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const settings = readSettings();
  const configured = settings.mode === 'openai' && !!settings.endpoint;
  const html = `
    <div class="group">
      <h3>${L('المساعد', 'Assistant')}</h3>
      <p class="small-note" id="ch-status">${configured
        ? L(`متوصل: ${settings.endpoint} · موديل ${settings.model || 'افتراضي'}`, `Connected: ${settings.endpoint} · model ${settings.model || 'default'}`)
        : L('مفيش مزوّد متوصل. البرنامج بيتكلم بروتوكول متوافق مع OpenAI (/chat/completions) — حط الـendpoint والموديل في إعدادات AI، وأي مزوّد متوافق (أو بروكسي لـopencode) هيشتغل هنا. الـCLI نفسه مابيشتغلش في تاب.', 'No provider connected. The editor speaks the OpenAI-compatible protocol (/chat/completions) — set the endpoint and model in AI settings and any compatible provider (or a proxy in front of opencode) works here. The CLI itself cannot run in a tab.')}</p>
      ${configured ? '' : `<div class="row wrap"><button class="btn" id="ch-open-settings">${L('افتح إعدادات AI', 'Open AI settings')}</button></div>`}
    </div>
    <div class="group">
      <div id="ch-log" style="display:flex;flex-direction:column;gap:8px;max-height:260px;overflow:auto"></div>
      <div class="row" style="margin-top:8px;gap:6px">
        <input type="text" id="ch-input" class="text" style="flex:1" placeholder="${L('اكتب طلبك…', 'Type your request…')}" ${configured ? '' : 'disabled'}>
        <button class="btn primary" id="ch-send" ${configured ? '' : 'disabled'}>${L('ابعت', 'Send')}</button>
      </div>
      <p class="small-note" id="ch-note"></p>
    </div>`;

  const bind = (root) => {
    const log = root.querySelector('#ch-log');
    const input = root.querySelector('#ch-input');
    const send = root.querySelector('#ch-send');
    const note = root.querySelector('#ch-note');

    const renderLog = () => {
      if (!log) return;
      log.innerHTML = state.messages.map((m) => `
        <div style="align-self:${m.role === 'user' ? 'flex-start' : 'flex-end'};max-width:92%;
          background:${m.role === 'user' ? 'rgba(124,92,255,.18)' : 'rgba(255,255,255,.06)'};
          border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:8px 10px;white-space:pre-wrap;font-size:13px">
          ${m.content.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]))}
        </div>`).join('');
      log.scrollTop = log.scrollHeight;
    };
    renderLog();

    root.querySelector('#ch-open-settings')?.addEventListener('click', () => handlers.openAI?.());

    const submit = async () => {
      if (state.busy || !input) return;
      const text = input.value.trim();
      if (!text) return;
      state.busy = true;
      state.messages.push({ role: 'user', content: text });
      input.value = '';
      renderLog();
      if (note) note.textContent = L('بيفكر…', 'Thinking…');
      const r = await chatComplete(state.messages.map((m) => ({ role: m.role, content: m.content })));
      state.busy = false;
      if (r.ok) {
        state.messages.push({ role: 'assistant', content: r.text });
        if (note) note.textContent = '';
      } else {
        if (note) {
          note.textContent = r.reason === 'notConfigured'
            ? L('مفيش مزوّد متوصل.', 'No provider connected.')
            : r.reason === 'httpError'
              ? L(`المزوّد رفض الطلب (${r.status}).`, `The provider refused (${r.status}).`)
              : L(`فشل: ${r.reason}`, `Failed: ${r.reason}`);
        }
      }
      renderLog();
    };

    send?.addEventListener('click', submit);
    input?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  };

  return { title: L('المساعد', 'Assistant'), html, bind };
}
