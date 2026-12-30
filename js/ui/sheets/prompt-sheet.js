// Prompt builder panel — an Arabic idea in, a full image prompt out. Rules, no model.
import { getLang } from '../../core/i18n.js';
import { buildPrompt, promptBlock, STYLES, RATIOS, SHOTS, DESIGN_TYPES } from '../../engines/prompt-engine.js';
import { status as aiStatus, enhancePrompt } from '../../engines/ai-engine.js';
import { presetAiPrompt } from './ai-sheet.js';
import { esc } from '../ui-kit.js';
import { addPrompt, listPrompts, clearPrompts, promptFileName, listVersions, saveVersion, deleteVersion, diffVersions } from '../../engines/prompt-history.js';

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
      <h3>${L('آخر البرومبتات', 'Recent prompts')}</h3>
      <div id="pb-history"></div>
      <div class="row wrap" style="margin-top:6px">
        <button class="btn" id="pb-history-clear">${L('امسح السجل', 'Clear the list')}</button>
      </div>
    </div>
    <div class="group">
      <h3>${L('نسخ محفوظة', 'Saved versions')}</h3>
      <p class="small-note">${L('البرومبت اللي عجبك بيتحفظ باسم، ويفضل موجود حتى لو السجل اليومي اتمسح. تقدر ترجّعه أو تقارنه بأحدث نسخة.', 'A prompt you like is kept under a name, and stays even if the rolling list is cleared. Restore it or compare it with the newest one.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:6px">
        <input type="text" class="grow" id="pb-version-name" placeholder="${L('اسم النسخة…', 'Version name…')}">
        <button class="btn primary" id="pb-version-save">${L('احفظ البرومبت الحالي', 'Save the current prompt')}</button>
      </div>
      <div class="small-note" id="pb-version-msg" role="status" aria-live="polite"></div>
      <div id="pb-versions"></div>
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

    const historyEl = root.querySelector('#pb-history');
    const designLabel = (id) => {
      const d = DESIGN_TYPES.find((x) => x.id === id);
      return d ? (ar ? d.ar : d.en) : '';
    };
    const renderHistory = () => {
      if (!historyEl) return;
      const items = listPrompts().slice(0, 5);
      if (!items.length) {
        historyEl.innerHTML = `<p class="small-note">${L('لسه مفيش برومبتات محفوظة على الجهاز ده.', 'No prompts saved on this device yet.')}</p>`;
        return;
      }
      historyEl.innerHTML = items.map((it, i) => `
        <div class="row wrap" style="gap:6px;align-items:center;margin:4px 0">
          <span class="small-note" style="flex:1;min-width:120px">${(it.idea || it.prompt).slice(0, 48)}${designLabel(it.design) ? ` · ${designLabel(it.design)}` : ''}</span>
          <button class="btn" data-history-restore="${i}">${L('رجّعه', 'Restore')}</button>
          <button class="btn" data-history-download="${i}">${L('نزّل', 'Download')}</button>
        </div>`).join('');
      historyEl.querySelectorAll('[data-history-restore]').forEach((b) => b.addEventListener('click', () => {
        const it = listPrompts()[Number(b.dataset.historyRestore)];
        if (!it) return;
        ideaEl.value = it.idea || '';
        lastOpts = { ...lastOpts, design: it.design || lastOpts.design, style: it.style || lastOpts.style, ratio: it.ratio || lastOpts.ratio };
        root.querySelectorAll('[data-opt-key]').forEach((x) => x.classList.toggle('on', lastOpts[x.dataset.optKey] === x.dataset.optVal));
        render();
        note.textContent = L('رجّعنا البرومبت ده.', 'That prompt is back.');
      }));
      historyEl.querySelectorAll('[data-history-download]').forEach((b) => b.addEventListener('click', () => {
        const it = listPrompts()[Number(b.dataset.historyDownload)];
        if (!it) return;
        const blob = new Blob([`${it.prompt}\n\nNegative prompt: ${it.negative}\nAspect ratio: ${it.ratio}\n`], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = promptFileName(it);
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }));
    };

    // ---------- saved versions (req. 296) ----------
    const versionsEl = root.querySelector('#pb-versions');
    const versionMsg = root.querySelector('#pb-version-msg');
    const versionName = root.querySelector('#pb-version-name');
    const currentEntry = () => ({
      prompt: out ? out.value : '',
      negative: lastOpts.negative || '',
      idea: ideaEl ? ideaEl.value : '',
      design: lastOpts.design,
      style: lastOpts.style,
      ratio: lastOpts.ratio,
      seed: lastOpts.seed || 0
    });
    const renderVersions = () => {
      if (!versionsEl) return;
      const list = listVersions();
      if (!list.length) { versionsEl.innerHTML = `<p class="small-note">${L('مفيش نسخ محفوظة لسه.', 'No saved versions yet.')}</p>`; return; }
      versionsEl.innerHTML = list.slice(0, 8).map((v, i) => `
        <div class="row wrap" style="gap:6px;align-items:center;margin:5px 0" data-pv-row="${v.id}">
          <b style="flex:1;min-width:110px">${esc(v.name)}</b>
          <span class="small-note">${designLabel(v.design)}${v.ratio ? ` · ${esc(v.ratio)}` : ''}</span>
          <button class="btn" data-pv-restore="${v.id}">${L('رجّعه', 'Restore')}</button>
          ${i > 0 ? `<button class="btn" data-pv-diff="${v.id}|${list[0].id}">${L('قارن بالأحدث', 'Compare with newest')}</button>` : ''}
          <button class="btn" data-pv-delete="${v.id}">${L('احذف', 'Delete')}</button>
        </div>`).join('') + '<div class="small-note" id="pb-diff-out" style="white-space:pre-wrap"></div>';
      versionsEl.querySelectorAll('[data-pv-restore]').forEach((b) => b.addEventListener('click', () => {
        const v = listVersions().find((x) => x.id === b.dataset.pvRestore);
        if (!v) return;
        if (ideaEl) ideaEl.value = v.idea || '';
        lastOpts = { ...lastOpts, design: v.design || lastOpts.design, style: v.style || lastOpts.style, ratio: v.ratio || lastOpts.ratio, seed: v.seed || 0, negative: v.negative || '' };
        root.querySelectorAll('[data-opt-key]').forEach((x) => x.classList.toggle('on', lastOpts[x.dataset.optKey] === x.dataset.optVal));
        render();
        if (v.prompt && out) out.value = v.prompt;
        if (versionMsg) versionMsg.textContent = L(`رجّعنا «${v.name}».`, `Restored “${v.name}”.`);
      }));
      versionsEl.querySelectorAll('[data-pv-diff]').forEach((b) => b.addEventListener('click', () => {
        const [idA, idB] = b.dataset.pvDiff.split('|');
        const all = listVersions();
        const d = diffVersions(all.find((x) => x.id === idA), all.find((x) => x.id === idB));
        const outBox = versionsEl.querySelector('#pb-diff-out');
        if (!outBox) return;
        if (!d.ok) { outBox.textContent = L('مقدرتش أقارن.', 'Could not compare.'); return; }
        if (d.same) { outBox.textContent = L('النسختين زي بعض في البرومبت والإعدادات.', 'The two versions are identical in prompt and settings.'); return; }
        const parts = [];
        if (d.changed.length) parts.push(`${L('إعدادات اتغيّرت:', 'settings changed:')} ${d.changed.map((c) => `${c.field} ${c.from || '—'} → ${c.to || '—'}`).join(' · ')}`);
        if (d.added.length) parts.push(`${L('كلمات اتضافت:', 'words added:')} ${d.added.join(' ')}`);
        if (d.removed.length) parts.push(`${L('كلمات اتشالت:', 'words removed:')} ${d.removed.join(' ')}`);
        outBox.textContent = parts.join('\n');
      }));
      versionsEl.querySelectorAll('[data-pv-delete]').forEach((b) => b.addEventListener('click', () => {
        const res = deleteVersion(b.dataset.pvDelete);
        renderVersions();
        if (versionMsg) versionMsg.textContent = res.ok ? L('اتحذفت النسخة.', 'Version deleted.') : L('مقدرتش أحذفها.', 'Could not delete it.');
      }));
    };

    root.querySelector('#pb-version-save')?.addEventListener('click', () => {
      const res = saveVersion(versionName && versionName.value, currentEntry());
      if (versionMsg) {
        versionMsg.textContent = res.ok ? L(`اتحفظت «${res.version.name}».`, `Saved “${res.version.name}”.`)
          : res.reason === 'noName' ? L('اكتب اسم للنسخة الأول.', 'Give the version a name first.')
          : res.reason === 'empty' ? L('مفيش برومبت لسه — اكتب فكرة الأول.', 'There is no prompt yet — write an idea first.')
          : res.reason === 'full' ? L(`وصلت الحد (${res.limit} نسخة).`, `Reached the limit (${res.limit} versions).`)
          : L('مقدرتش أحفظ (التخزين ممتلئ أو المتصفح مانع).', 'Could not save (storage full or blocked).');
      }
      if (res.ok && versionName) versionName.value = '';
      renderVersions();
    });

    renderVersions();
    root.querySelector('#pb-history-clear')?.addEventListener('click', () => {
      clearPrompts();
      renderHistory();
      renderVersions();
      note.textContent = L('اتمسح السجل — النسخ المحفوظة زي ما هي.', 'The list is cleared — saved versions are untouched.');
    });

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
      if (r) {
        addPrompt({ prompt: r.prompt, negative: r.negative, idea: ideaEl.value, design: r.design, style: r.style, ratio: r.ratio, seed: r.seed });
        renderHistory();
        note.textContent = L('جاهز — انسخه في أي مولد صور.', 'Ready — paste it into any image generator.');
      }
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

    renderHistory();
    if (lastIdea) render();
  };

  return { title: L('باني البرومبت', 'Prompt builder'), html, bind };
}
