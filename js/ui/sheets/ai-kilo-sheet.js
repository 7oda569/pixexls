// The AI panel (Kilo free gateway, no key). Four jobs that end in the document, not in a chat box:
// read the design, suggest a palette, write the copy, read a brief into a project.
import { getLang } from '../../core/i18n.js';
import { esc } from '../ui-kit.js';
import { analyseDesignWithAi, suggestPalettes, writeCopy, readBrief, applyPalette, applyCopy, applyBrief } from '../../engines/ai-design.js';

export function aiKiloSheet(store, deps = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const html = [
    '<div class="group">',
    '<h3>' + L('الذكاء الاصطناعي (مجاني، بدون مفتاح)', 'AI (free, no key)') + '</h3>',
    '<p class="small-note" style="color:#e0b072">' + L('الطلبات بتروح لمزوّد مجاني وممكن تتسجل وتتستخدم في تحسين خدماته — متحطّش بيانات شخصية ولا أسرار ولا أسماء عملاء. تصميم وألوان ونصوص إعلانية آمنة.', 'Requests go to a free provider that may log them and use them to improve its service — do not put personal data, secrets or client names in here. Designs, colours and ad copy are fine.') + '</p>',
    '<p class="small-note" id="ak-status">' + L('جاهز · موديل مجاني · ٢٠٠ طلب/ساعة', 'Ready · free model · 200 requests/hour') + '</p>',
    '</div>',
    '<div class="group">',
    '<h3>' + L('١) حلّل تصميمي', '1) Read my design') + '</h3>',
    '<p class="small-note">' + L('بيقرا الأرقام من الكانفس (ألوان، تباين، هوامش، محاذاة، تراكبات) ويرجّع ملاحظات مرقّمة بالأرقام دي.', 'Measures the canvas (colours, contrast, margins, alignment, overlaps) and answers with numbered notes that cite those numbers.') + '</p>',
    '<button class="btn primary" id="ak-analyse">' + L('حلّل', 'Analyse') + '</button>',
    '<ol id="ak-notes" class="small-note" style="padding-inline-start:18px"></ol>',
    '</div>',
    '<div class="group">',
    '<h3>' + L('٢) اقترح باليت', '2) Suggest a palette') + '</h3>',
    '<button class="btn" id="ak-palette">' + L('٣ باليتات', '3 palettes') + '</button>',
    '<div id="ak-palettes"></div>',
    '</div>',
    '<div class="group">',
    '<h3>' + L('٣) اكتب نص', '3) Write the copy') + '</h3>',
    '<input class="input" id="ak-topic" placeholder="' + L('الموضوع (اختياري)', 'Topic (optional)') + '">',
    '<button class="btn" id="ak-copy">' + L('اكتب', 'Write') + '</button>',
    '<div id="ak-copy-out" class="small-note"></div>',
    '</div>',
    '<div class="group">',
    '<h3>' + L('٤) اقرأ بريف', '4) Read a brief') + '</h3>',
    '<p class="small-note">' + L('الصق البريف، وهيطلع مشروع جديد بالمقاس والهوامش والألوان — من غير نصوص من عندي.', 'Paste the brief; you get a new project with its size, margins and colours — no invented copy.') + '</p>',
    '<textarea class="input" id="ak-brief" rows="4" placeholder="' + L('مثال: بوست مربع لقهوة مختصة، ألوان دافية، عنوان قصير', 'e.g. square post for a specialty coffee shop, warm colours, short headline') + '"></textarea>',
    '<button class="btn" id="ak-brief-go">' + L('اقرا واعمل مشروع', 'Read and build the project') + '</button>',
    '<div id="ak-brief-out" class="small-note"></div>',
    '</div>'
  ].join('');

  const bind = (root) => {
    const status = root.querySelector('#ak-status');
    const fail = (err) => {
      // The AI falling over must never look like a dead button: say what happened and what still works.
      const msg = String(err && err.message || err);
      status.textContent = L(`الـAI مش راد: ${msg} — كل حاجة يدوية لسه شغالة`, `AI is not answering: ${msg} — everything manual still works`);
      status.style.color = '#e08a7a';
    };
    const busy = (on, label) => { status.style.color = ''; status.textContent = on ? label : ''; };

    root.querySelector('#ak-analyse').addEventListener('click', async () => {
      busy(true, L('بيقيس ويقرا…', 'Measuring and reading…'));
      try {
        const r = await analyseDesignWithAi(store);
        root.querySelector('#ak-notes').innerHTML = r.notes.map((n) => `<li>${esc(n)}</li>`).join('');
        status.textContent = `${r.model} · ${r.ms}ms${r.cached ? L(' · من الكاش', ' · cached') : ''}`;
      } catch (err) { fail(err); }
    });

    root.querySelector('#ak-palette').addEventListener('click', async () => {
      busy(true, L('بيختار ألوان…', 'Choosing colours…'));
      try {
        const r = await suggestPalettes(store);
        const host = root.querySelector('#ak-palettes');
        host.innerHTML = r.palettes.map((p, i) => `
          <div class="group" style="margin-top:8px">
            <strong>${esc(p.name)}</strong>
            <span class="small-note"> · ${L('تباين', 'contrast')} ${p.ratio}:1</span>
            <div style="display:flex;gap:6px;margin:6px 0">${p.colors.map((c) => `<span title="${esc(c)}" style="width:34px;height:34px;border-radius:8px;border:1px solid #2c333d;background:${esc(c)}"></span>`).join('')}</div>
            <button class="btn primary" data-apply="${i}">${L('نزّلها على التصميم', 'Apply to the design')}</button>
          </div>`).join('');
        host.querySelectorAll('[data-apply]').forEach((b) => b.addEventListener('click', () => {
          const p = r.palettes[Number(b.dataset.apply)];
          const res = applyPalette(store, p);
          status.textContent = res.ok ? L(`اتطبقت على ${res.colored} شكل و${res.texts} نص`, `Applied to ${res.colored} shapes and ${res.texts} texts`) : L('الباليتة مش صالحة', 'That palette is not usable');
          deps.refresh?.();
        }));
        status.textContent = `${r.model} · ${r.ms}ms${r.cached ? L(' · من الكاش', ' · cached') : ''}`;
      } catch (err) { fail(err); }
    });

    root.querySelector('#ak-copy').addEventListener('click', async () => {
      busy(true, L('بيكتب…', 'Writing…'));
      try {
        const topic = root.querySelector('#ak-topic').value || '';
        const r = await writeCopy(store, topic);
        const out = root.querySelector('#ak-copy-out');
        out.innerHTML = `
          <div>${esc(r.headline)}</div>
          <div style="opacity:.8">${esc(r.subhead)}</div>
          <div style="opacity:.7">${esc(r.cta)}</div>
          <button class="btn primary" id="ak-copy-apply" style="margin-top:6px">${L('حطّهم كطبقات نص', 'Put them in as text layers')}</button>`;
        out.querySelector('#ak-copy-apply').addEventListener('click', () => {
          const res = applyCopy(store, r);
          status.textContent = res.ok ? L(`اتضاف ${res.added} طبقة نص`, `Added ${res.added} text layers`) : L('مفيش نص يتحط', 'No copy to place');
          deps.refresh?.();
        });
        status.textContent = `${r.model} · ${r.ms}ms${r.cached ? L(' · من الكاش', ' · cached') : ''}`;
      } catch (err) { fail(err); }
    });

    root.querySelector('#ak-brief-go').addEventListener('click', async () => {
      const text = root.querySelector('#ak-brief').value.trim();
      if (!text) { status.textContent = L('الصق بريف الأول.', 'Paste a brief first.'); return; }
      busy(true, L('بيقرا البريف…', 'Reading the brief…'));
      try {
        const r = await readBrief(text);
        const res = await applyBrief(store, r.spec);
        const headAr = r.spec.headline ? ' · عنوان مقترح: ' + r.spec.headline : '';
        const headEn = r.spec.headline ? ' · suggested headline: ' + r.spec.headline : '';
        root.querySelector('#ak-brief-out').textContent = L(
          'مشروع جديد ' + res.w + '×' + res.h + ' · ' + res.colors + ' لون' + headAr,
          'New project ' + res.w + '×' + res.h + ' · ' + res.colors + ' colours' + headEn
        );
        status.textContent = `${r.model} · ${r.ms}ms${r.cached ? L(' · من الكاش', ' · cached') : ''}`;
        deps.refresh?.();
      } catch (err) { fail(err); }
    });
  };

  return { title: L('الذكاء الاصطناعي', 'AI'), html, bind };
}
