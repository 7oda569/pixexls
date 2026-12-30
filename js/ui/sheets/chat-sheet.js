// Assistant chat — the browser-side seat for opencode-style endpoints.
// It talks the OpenAI chat-completions protocol, so any compatible endpoint works.
// With nothing configured it says so and sends nothing: no fake answers.
import { getLang } from '../../core/i18n.js';
import { readSettings, chatComplete, hasKey } from '../../engines/ai-engine.js';
import { imageMessage, shrinkImage, dataUrlBytes, partsText } from '../../engines/ai-vision.js';

const state = { messages: [], busy: false, pending: null };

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
        <button class="btn" id="ch-pick" title="${L('ابعت صورة مع الرسالة', 'Send a picture with the message')}" ${configured ? '' : 'disabled'}>${L('صورة', 'Picture')}</button>
        <button class="btn primary" id="ch-send" ${configured ? '' : 'disabled'}>${L('ابعت', 'Send')}</button>
      </div>
      <input type="file" id="ch-file" accept="image/*" hidden>
      <div class="row" id="ch-attach" hidden style="gap:8px;align-items:center;margin-top:6px">
        <img id="ch-thumb" alt="" style="width:56px;height:56px;object-fit:cover;border-radius:8px;border:1px solid rgba(255,255,255,.15)">
        <span class="small-note" id="ch-attach-note"></span>
        <button class="btn" id="ch-attach-x">${L('شيل', 'Remove')}</button>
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
      // With a picture attached the message becomes content parts; the picture is shrunk first and
      // never written to storage, so it exists only for this request.
      let content = text;
      if (state.pending) {
        const small = await shrinkImage(state.pending, { maxSide: 768, quality: 0.8 });
        content = imageMessage(text, [small]).content;
      }
      state.messages.push({ role: 'user', content });
      state.pending = null;
      const attach = root.querySelector('#ch-attach');
      if (attach) attach.hidden = true;
      input.value = '';
      renderLog();
      if (note) note.textContent = L('بيفكر…', 'Thinking…');
      const r = await chatComplete(state.messages.map((m) => ({ role: m.role, content: m.content })), { model: readSettings().model });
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

    const file = root.querySelector('#ch-file');
    const pick = root.querySelector('#ch-pick');
    const attach = root.querySelector('#ch-attach');
    const thumb = root.querySelector('#ch-thumb');
    const attachNote = root.querySelector('#ch-attach-note');
    pick?.addEventListener('click', () => file?.click());
    file?.addEventListener('change', async () => {
      const f = file.files && file.files[0];
      if (!f) return;
      const raw = await new Promise((resolve) => {
        const rd = new FileReader();
        rd.onload = () => resolve(String(rd.result || ''));
        rd.onerror = () => resolve('');
        rd.readAsDataURL(f);
      });
      if (!raw.startsWith('data:image/')) { if (note) note.textContent = L('الملف مش صورة.', 'That file is not an image.'); return; }
      const small = await shrinkImage(raw, { maxSide: 768, quality: 0.8 });
      state.pending = small;
      if (thumb) thumb.src = small;
      if (attachNote) attachNote.textContent = `${Math.round(dataUrlBytes(small) / 1024)} KB · ${L('هتتبعت مع الرسالة وتترمي', 'sent with the message, then dropped')}`;
      if (attach) attach.hidden = false;
    });
    root.querySelector('#ch-attach-x')?.addEventListener('click', () => {
      state.pending = null;
      if (attach) attach.hidden = true;
    });
    send?.addEventListener('click', submit);
    input?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  };

  return { title: L('المساعد', 'Assistant'), html, bind };
}
