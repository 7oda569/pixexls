// The AI text block — four buttons, one honest answer. It calls the provider registry, shows what
// came back, and stages the change so it lands only when the user presses Apply.
import { generateText } from '../engines/text-provider.js';
import { TASKS, buildPrompt, cleanResult, splitTitles } from '../engines/text-tasks.js';

const TASK_TEXT = {
  rewrite: ['أعد الصياغة', 'Rewrite'],
  proofread: ['دقّق لغويًا', 'Proofread'],
  titles: ['اقترح عناوين', 'Suggest titles'],
  adCopy: ['نص إعلاني', 'Ad copy'],
  describe: ['وصف التصميم', 'Describe the design']
};

export function textAiHtml({ ar = true, tasks = ['rewrite', 'proofread', 'titles', 'adCopy'] } = {}) {
  const L = (a, e) => (ar ? a : e);
  return `
    <div class="group" id="ai-text-block">
      <h3>${L('نص بالذكاء الاصطناعي', 'AI text')}</h3>
      <div class="row wrap" style="gap:6px">
        ${tasks.map((id) => `<button class="btn" data-ai-task="${id}">${ar ? TASK_TEXT[id][0] : TASK_TEXT[id][1]}</button>`).join('')}
      </div>
      <p class="small-note" id="ai-text-note">${L('المزوّد واللوج في الإعدادات. لو مفيش مفتاح، هقولك «مستني المفتاح» بدل ما أدّعي نتيجة.', 'The provider and log live in Settings. With no key this says “waiting for the key” instead of inventing an answer.')}</p>
      <div id="ai-text-out" hidden>
        <textarea id="ai-text-result" rows="4" class="input" style="width:100%"></textarea>
        <div class="row wrap" style="gap:6px;margin-top:4px">
          <button class="btn primary" id="ai-text-apply">${L('استخدم النص', 'Use this text')}</button>
          <button class="btn" id="ai-text-cancel">${L('إلغاء', 'Cancel')}</button>
        </div>
      </div>
    </div>`;
}

export function bindTextAi(root, store, { layerId = null, ar = true } = {}) {
  const L = (a, e) => (ar ? a : e);
  const note = root.querySelector('#ai-text-note');
  const out = root.querySelector('#ai-text-out');
  const result = root.querySelector('#ai-text-result');
  if (!note) return;
  const layer = layerId ? (store.doc.layers || []).find((l) => l.id === layerId) : null;

  const runTask = async (taskId) => {
    const text = layer ? String(layer.text || '') : '';
    if (taskId !== 'describe' && !text.trim()) {
      note.textContent = L('مفيش نص في الطبقة دي.', 'This layer has no text.');
      return;
    }
    note.textContent = L('بيشتغل…', 'working…');
    const prompt = buildPrompt(taskId, { text, doc: store.doc });
    const res = await generateText(taskId, prompt);
    if (!res.ok) {
      note.textContent = res.reason === 'waitingKey'
        ? L('مستني المفتاح — سجّل مفتاح Gemini أو Groq في الإعدادات وبعدها الزرار ده هيشتغل.', 'Waiting for the key — save a Gemini or Groq key in Settings and this button works.')
        : res.reason === 'deviceNotRegistered'
          ? L('الجهاز مش مسجّل عند الوسيط — فعّل الإشعارات من الإعدادات (زرار «تشغيل») وبعدها جرّب تاني.', 'This device is not registered with the proxy — enable notifications in Settings, then try again.')
          : L(`مش نافع: ${res.reason}`, `could not: ${res.reason}`);
      out.hidden = true;
      return;
    }
    const clean = taskId === 'titles' ? splitTitles(cleanResult(res.text)).join('\n') : cleanResult(res.text);
    result.value = clean;
    out.hidden = false;
    note.textContent = `${L('جاي من', 'from')} ${res.provider} · ${res.ms}ms — ${L('لسه مفيش حاجة اتغيّرت', 'nothing changed yet')}`;
    root.dataset.aiProvider = res.provider;
  };

  root.querySelectorAll('[data-ai-task]').forEach((btn) => btn.addEventListener('click', () => runTask(btn.dataset.aiTask)));

  root.querySelector('#ai-text-cancel')?.addEventListener('click', () => {
    out.hidden = true;
    result.value = '';
    store.clearStagedEdits();
    note.textContent = L('اتلغى — التصميم زي ما هو.', 'Cancelled — the design is unchanged.');
  });

  root.querySelector('#ai-text-apply')?.addEventListener('click', () => {
    const value = String(result.value || '').trim();
    if (!value) { note.textContent = L('النص فاضي.', 'The text is empty.'); return; }
    if (!layer) { note.textContent = L('اختار طبقة نص الأول.', 'Select a text layer first.'); return; }
    const staged = store.stageSuggestion({
      id: 'ai-text',
      kind: 'text',
      title: L('نص من المساعد', 'Text from the assistant'),
      why: L('النص الجديد بيستبدل نص الطبقة — خطوة واحدة وقابلة للـUndo.', 'The new text replaces the layer text — one step, undoable.'),
      confidence: 0.6,
      changes: [{ layerId: layer.id, before: { text: layer.text }, after: { text: value } }]
    });
    if (!staged.ok) { note.textContent = L('مقدرتش أجهّز التعديل.', 'Could not stage the change.'); return; }
    // Nothing is written here: the proposal waits in the review panel with its before/after.
    note.textContent = L('الاقتراح مستني موافقتك في «مراجعة الاقتراحات» — التصميم لسه زي ما هو.', 'The proposal is waiting in "Review proposals" — the design is unchanged.');
    store.bus.emit('sheet:open', 'review');
    out.hidden = true;
    result.value = '';
  });
}
