// Knowledge versions panel (req. 250): versions of the design knowledge (tokens, guides, document
// numbers), what changed between them, and one press to put a version back.
import { getLang } from '../../core/i18n.js';
import { list, record, diff, restore, remove, toJson, capture } from '../../engines/knowledge-versions.js';
import { extractTokens, saveTokens } from '../../engines/design-tokens.js';

export function knowledgeSheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);

  const html = `
    <div class="group">
      <h3>${L('نسخ المعرفة', 'Knowledge versions')}</h3>
      <p class="small-note">${L('التوكنز والأدلة وأرقام المستند — القواعد اللي التصميم ماشي عليها — بتتحفظ كنسخ. كل نسخة بتقول إيه اللي اتغير فيها عن اللي قبلها، وزرار واحد بيرجّعها. البكسلات ليها سجل تراجع لوحده (سجل القرارات).', 'Tokens, guides and the document numbers — the rules the design follows — kept as versions. Each version says what changed from the one before it, and one button puts it back. The pixels have their own history (decision history).')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <input type="text" class="grow" id="kv-note" placeholder="${L('النسخة دي ليه؟ (اختياري)', 'Why this version? (optional)')}" maxlength="80">
        <button class="btn primary" id="kv-save">${L('اعمل نسخة من المعرفة الحالية', 'Version the current knowledge')}</button>
      </div>
      <div class="row wrap" style="gap:6px;margin-top:6px">
        <button class="btn" id="kv-extract">${L('اقرأ التوكنز من التصميم الأول', 'Read the tokens from the design first')}</button>
        <button class="btn" id="kv-export">${L('صدّر كل النسخ (JSON)', 'Export all versions (JSON)')}</button>
      </div>
      <div class="small-note" id="kv-state" role="status" aria-live="polite"></div>
      <div class="small-note" id="kv-out"></div>
    </div>
    <div class="group"><div id="kv-list"></div></div>`;

  function render(root) {
    const listEl = root.querySelector('#kv-list');
    if (!listEl) return;
    const items = list();
    const state = root.querySelector('#kv-state');
    const cur = capture(store);
    if (state) {
      const t = cur?.tokens;
      state.textContent = t
        ? L(`${items.length} نسخة محفوظة · التوكنز الحالية: ${(t.colours || []).length} لون، ${(t.type || []).length} مقاس نص، ${(t.spacing || []).length} مسافة، ${(t.radius || []).length} حافة.`, `${items.length} saved versions · current tokens: ${(t.colours || []).length} colours, ${(t.type || []).length} text sizes, ${(t.spacing || []).length} spacing steps, ${(t.radius || []).length} radii.`)
        : L(`${items.length} نسخة محفوظة · التصميم ده مفيهوش توكنز لسه — اضغط «اقرأ التوكنز من التصميم الأول».`, `${items.length} saved versions · this design has no tokens yet — press "Read the tokens from the design first".`);
    }
    if (!items.length) {
      listEl.innerHTML = `<p class="small-note">${L('مفيش نسخ لسه.', 'No versions yet.')}</p>`;
      return;
    }
    const rows = [...items].reverse().map((v) => {
      const idx = items.findIndex((x) => x.id === v.id);
      const prev = idx > 0 ? items[idx - 1].data : null;
      const d = diff(prev, v.data);
      const when = new Date(v.at).toLocaleString('ar-EG');
      const bits = d.length
        ? d.map((x) => `<div class="small-note">${L('•', '•')} <b>${x.label}</b> — ${x.detail}</div>`).join('')
        : `<div class="small-note">${L('أول نسخة (مفيش اللي قبلها تقارن بيه).', 'First version (nothing before it to compare with).')}</div>`;
      return `
        <div class="group" data-kv-row="${v.id}" style="border:1px solid var(--line);border-radius:12px;padding:10px;margin-bottom:8px">
          <div style="font-weight:600">${when}${v.note ? ` — ${v.note.replace(/[<>]/g, '')}` : ''}</div>
          ${bits}
          <div class="row wrap" style="gap:6px;margin-top:6px">
            <button class="btn" data-kv-restore="${v.id}">${L('رجّع المعرفة دي', 'Restore this knowledge')}</button>
            <button class="btn" data-kv-del="${v.id}">${L('امسح النسخة', 'Delete this version')}</button>
          </div>
        </div>`;
    }).join('');
    listEl.innerHTML = rows;

    listEl.querySelectorAll('[data-kv-restore]').forEach((b) => b.addEventListener('click', () => {
      const r = restore(store, b.dataset.kvRestore);
      const out = root.querySelector('#kv-out');
      if (out) out.textContent = r.ok ? L(`اترجعت المعرفة: ${r.tokens ? 'التوكنز' : 'بدون توكنز'} + ${r.guides} دليل${r.name ? ` + اسم المستند «${r.name}»` : ''}. خطوة واحدة في التراجع.${r.sizeKept ? ` المقاس (${r.size}) ما اترجعش — تصغير/تكبير المستند مش من نسخة معرفة.` : ''}`, `Knowledge restored: ${r.tokens ? 'tokens' : 'no tokens'} + ${r.guides} guides${r.name ? ` + the document name “${r.name}”` : ''}. One undo step.${r.sizeKept ? ` The canvas size (${r.size}) was left alone — a knowledge version does not recrop the design.` : ''}`) : L('مش قادر أرجّع النسخة دي.', 'Could not restore that version.');
      render(root);
    }));
    listEl.querySelectorAll('[data-kv-del]').forEach((b) => b.addEventListener('click', () => {
      remove(b.dataset.kvDel);
      const out = root.querySelector('#kv-out');
      if (out) out.textContent = L('اتمسحت النسخة.', 'Version deleted.');
      render(root);
    }));
  }

  function bind(root) {
    render(root);
    root.querySelector('#kv-save').addEventListener('click', () => {
      const note = root.querySelector('#kv-note').value;
      const r = record(store, note);
      const out = root.querySelector('#kv-out');
      if (out) {
        out.textContent = !r.ok
          ? L('مش قادر أحفظ النسخة.', 'Could not save the version.')
          : r.changed
            ? L(`اتحفظت نسخة جديدة (${r.count}).`, `New version saved (${r.count}).`)
            : L('المعرفة زي ما هي من آخر نسخة — مفيش نسخة مكرّرة اتسجلت.', 'Knowledge is unchanged since the last version — no duplicate was recorded.');
      }
      render(root);
    });
    root.querySelector('#kv-extract').addEventListener('click', () => {
      const r = extractTokens(store);
      const out = root.querySelector('#kv-out');
      if (!r.ok) { if (out) out.textContent = L('مش قادر أقرأ التوكنز.', 'Could not read the tokens.'); return; }
      saveTokens(store, r.tokens);
      if (out) out.textContent = L(`اتقرت التوكنز: ${r.tokens.colours.length} لون · ${r.tokens.type.length} مقاس نص · ${r.tokens.spacing.length} مسافة · الوحدة الأساسية ${r.tokens.base}px (${r.tokens.baseSource === 'measured' ? 'مقاسة' : 'افتراضية'}).`, `Tokens read: ${r.tokens.colours.length} colours · ${r.tokens.type.length} text sizes · ${r.tokens.spacing.length} spacing steps · base ${r.tokens.base}px (${r.tokens.baseSource === 'measured' ? 'measured' : 'default'}).`);
      render(root);
    });
    root.querySelector('#kv-export').addEventListener('click', () => {
      const blob = new Blob([toJson()], { type: 'application/json;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'knowledge-versions.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      const out = root.querySelector('#kv-out');
      if (out) out.textContent = L(`اتصدّرت ${list().length} نسخة كـ JSON.`, `Exported ${list().length} versions as JSON.`);
    });
  }

  return { title: L('نسخ المعرفة', 'Knowledge versions'), html, bind };
}
