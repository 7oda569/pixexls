// Prompt builder panel — an Arabic idea in, a full image prompt out. Rules, no model.
import { getLang } from '../../core/i18n.js';
import { buildPrompt, promptBlock, STYLES, RATIOS, SHOTS, DESIGN_TYPES } from '../../engines/prompt-engine.js';
import { status as aiStatus, enhancePrompt } from '../../engines/ai-engine.js';
import { presetAiPrompt } from './ai-sheet.js';

let lastIdea = '';
let lastOpts = { design: 'post', style: 'photo', ratio: '4:5', shot: 'wide', background: 'clean', variant: 0 };

// Longest side 1024: the free generator keeps the aspect ratio and its own pixel bucket, so
// asking for a 4:5 frame is what actually matters.
function sizeForRatio(ratio) {
  const [w, h] = String(ratio || '1:1').split(':').map(Number);
  if (!w || !h) return { width: 1024, height: 1024 };
  return w >= h ? { width: 1024, height: Math.round((1024 * h) / w) } : { width: Math.round((1024 * w) / h), height: 1024 };
}

export function promptSheet(store, handlers = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const ai = aiStatus();
  const chipRow = (list, key, labelOf) => `<div class="row wrap" style="gap:4px">${list.map((item) =>
    `<button class="chip ${lastOpts[key] === item.id ? 'on' : ''}" data-opt-key="${key}" data-opt-val="${item.id}">${labelOf(item)}</button>`).join('')}</div>`;

  const html = `
    <div class="group">
      <h3>${L('فكرتك', 'Your idea')}</h3>
      <textarea id="pb-idea" class="text" rows="3" style="width:100%" placeholder="${L('مثال: كوب قهوة على طاولة خشب، إضاءة دافئة، ستايل فوتوغرافي', 'e.g. a cup of coffee on a wooden table, warm light, photographic')}">${lastIdea}</textarea>
      <p class="small-note">${L('اكتب بالعربي عادي. البرنامج بيلقط الموضوع والستايل واللون والوقت من كلامك، والباقي قواعد مكتوبة.', 'Write in plain Arabic. The builder reads the subject, style, colour and time of day from your words; the rest comes from written rules.')}</p>
    </div>
    <div class="group">
      <h3>${L('نوع التصميم', 'Design type')}</h3>
      ${chipRow(DESIGN_TYPES, 'design', (d) => (ar ? d.ar : d.en))}
      <p class="small-note">${L('النوع بيحدد مكان الموضوع والمقاس والمساحة اللي تتحط فيها الكتابة.', 'The type decides where the subject sits, the size, and where the text goes.')}</p>
      <h3 style="margin-top:8px">${L('الستايل', 'Style')}</h3>
      ${chipRow(STYLES, 'style', (s) => (ar ? s.ar : s.en))}
      <h3 style="margin-top:8px">${L('اللقطة', 'Shot')}</h3>
      ${chipRow(SHOTS, 'shot', (s) => (ar ? s.ar : s.en))}
      <h3 style="margin-top:8px">${L('النسبة', 'Aspect ratio')}</h3>
      ${chipRow(RATIOS, 'ratio', (r) => (ar ? `${r.ar}` : r.en))}
      <h3 style="margin-top:8px">${L('الخلفية', 'Background')}</h3>
      <div class="row wrap" style="gap:4px">
        <button class="chip ${lastOpts.background === 'clean' ? 'on' : ''}" data-opt-key="background" data-opt-val="clean">${L('نضيفة', 'Clean')}</button>
        <button class="chip ${lastOpts.background === 'plain' ? 'on' : ''}" data-opt-key="background" data-opt-val="plain">${L('سادة', 'Plain')}</button>
        <button class="chip ${lastOpts.background === 'scene' ? 'on' : ''}" data-opt-key="background" data-opt-val="scene">${L('بيئة طبيعية', 'Natural scene')}</button>
      </div>
    </div>
    <div class="group">
      <div class="row wrap">
        <button class="btn primary" id="pb-build">${L('ابنِ البرومبت', 'Build the prompt')}</button>
        <button class="btn" id="pb-again">${L('نسخة تانية', 'Another version')}</button>
        <button class="btn" id="pb-copy">${L('نسخ', 'Copy')}</button>
        <button class="btn" id="pb-generate">${L('ولّد صورة بالبرومبت ده', 'Generate an image with this prompt')}</button>
        ${ai.connected ? `<button class="btn" id="pb-ai">${L('حسّنه بالموديل', 'Enhance with the model')}</button>` : ''}
      </div>
      <p class="small-note" id="pb-note">${ai.note}</p>
    </div>
    <div class="group">
      <h3>${L('البرومبت', 'The prompt')}</h3>
      <textarea id="pb-out" class="text" rows="6" style="width:100%;direction:ltr;font-family:monospace;font-size:12px" readonly></textarea>
      <div class="small-note" id="pb-parts" style="white-space:pre-wrap"></div>
    </div>`;

  const bind = (root) => {
    const out = root.querySelector('#pb-out');
    const parts = root.querySelector('#pb-parts');
    const note = root.querySelector('#pb-note');
    const ideaEl = root.querySelector('#pb-idea');
    let current = null;

    const render = () => {
      const r = buildPrompt(ideaEl.value, lastOpts);
      if (!r.ok) {
        out.value = '';
        parts.textContent = '';
        note.textContent = L('اكتب فكرة الأول.', 'Write an idea first.');
        current = null;
        return null;
      }
      current = r;
      out.value = promptBlock(r);
      parts.textContent = r.notes.join('\n');
      return r;
    };

    root.querySelectorAll('[data-opt-key]').forEach((btn) => btn.addEventListener('click', () => {
      const key = btn.dataset.optKey;
      lastOpts[key] = btn.dataset.optVal;
      root.querySelectorAll(`[data-opt-key="${key}"]`).forEach((b) => b.classList.toggle('on', b === btn));
      // A design type carries its own ratio: move the ratio chips with it so the panel
      // never shows a 9:16 story under a 4:5 selection.
      if (key === 'design') {
        const d = DESIGN_TYPES.find((x) => x.id === btn.dataset.optVal);
        if (d) {
          lastOpts.ratio = d.ratio;
          root.querySelectorAll('[data-opt-key="ratio"]').forEach((b) => b.classList.toggle('on', b.dataset.optVal === d.ratio));
        }
      }
      if (ideaEl.value.trim()) render();
    }));

    root.querySelector('#pb-build')?.addEventListener('click', () => {
      lastIdea = ideaEl.value;
      const r = render();
      if (r) note.textContent = L('جاهز — انسخه في أي مولد صور.', 'Ready — paste it into any image generator.');
    });

    root.querySelector('#pb-again')?.addEventListener('click', () => {
      if (!ideaEl.value.trim()) { note.textContent = L('اكتب فكرة الأول.', 'Write an idea first.'); return; }
      lastOpts.variant = (lastOpts.variant || 0) + 1;
      const r = render();
      if (r) note.textContent = L('نسخة تانية من نفس الفكرة.', 'A different take on the same idea.');
    });

    root.querySelector('#pb-generate')?.addEventListener('click', () => {
      const r = current || render();
      if (!r || !r.ok) { note.textContent = L('اكتب فكرة الأول.', 'Write an idea first.'); return; }
      const size = sizeForRatio(r.ratio);
      presetAiPrompt({ prompt: r.prompt, width: size.width, height: size.height, seed: r.seed, negative: r.negative, design: r.design });
      handlers.openSheet?.('ai');
    });

    root.querySelector('#pb-copy')?.addEventListener('click', async () => {
      if (!out.value) { note.textContent = L('مفيش برومبت تنسخه لسه.', 'Nothing to copy yet.'); return; }
      let ok = false;
      try { await navigator.clipboard.writeText(out.value); ok = true; } catch { ok = false; }
      if (!ok) { out.focus(); out.select(); try { ok = document.execCommand('copy'); } catch { ok = false; } }
      note.textContent = ok ? L('اتنسخ ✓', 'Copied ✓') : L('حدّد وانسخ يدوي.', 'Select and copy it yourself.');
    });

    root.querySelector('#pb-ai')?.addEventListener('click', async () => {
      if (!current) { note.textContent = L('ابنِ البرومبت الأول.', 'Build the prompt first.'); return; }
      note.textContent = L('بنبعت للموديل…', 'asking the model…');
      const r = await enhancePrompt(current.prompt, 'image');
      if (r.ok) { out.value = r.text; note.textContent = L('الموديل حسّنه.', 'The model improved it.'); return; }
      const why = r.reason === 'noModel' ? L('الموديل مش متوصل — البرومبت القواعدي زي ما هو.', 'No model connected — the rule-based prompt stays.')
        : r.reason === 'serverNotConfigured' ? L('سيرفر Pixexls شغال بس مفيش مفتاح متظبط — البرومبت القواعدي زي ما هو.', 'The Pixexls server is up but has no key set — the rule-based prompt stays.')
        : r.reason === 'quota' ? L('عدّيت الحد بالساعة على السيرفر — جرّب بعد شوية.', 'Over the hourly limit on the server — try later.')
        : r.reason === 'network' ? L('مشكلة شبكة — جرّب تاني.', 'Network problem — try again.')
        : L('الموديل مردّش — البرومبت القواعدي زي ما هو.', 'The model did not answer — the rule-based prompt stays.');
      note.textContent = why;
    });

    if (lastIdea) render();
  };

  return { title: L('باني البرومبت', 'Prompt builder'), html, bind };
}
