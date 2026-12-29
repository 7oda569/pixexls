// Issue report panel (req. 391): say what broke, see exactly what will be attached, then copy or
// download it. Nothing leaves the device by itself — the panel says so instead of pretending.
import { getLang } from '../../core/i18n.js';
import {
  ISSUE_KINDS, collectContext, buildReport, reportToText, listReports, saveReport,
  deleteReport, clearReports, downloadReport, copyReport
} from '../../engines/issue-report.js';

export function issueReportSheet(store, opts = {}) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const prefillKind = ISSUE_KINDS.some((k) => k.id === opts.kind) ? opts.kind : 'bug';
  const prefillWhat = opts.panel ? L(`اللوحة «${opts.panel}» وقعت.`, `The “${opts.panel}” panel crashed.`) : '';
  const saved = listReports();

  const html = `
    <div class="group">
      <h3>${L('إيه نوع البلاغ؟', 'What kind of report?')}</h3>
      <div class="row wrap" style="gap:6px" id="ir-kinds">
        ${ISSUE_KINDS.map((k) => `<button class="chip ${k.id === prefillKind ? 'on' : ''}" data-kind="${k.id}">${ar ? k.ar : k.en}</button>`).join('')}
      </div>
    </div>
    <div class="group">
      <h3>${L('التفاصيل', 'The details')}</h3>
      <label class="small-note" for="ir-what">${L('إيه اللي حصل؟', 'What happened?')}</label>
      <textarea class="input" id="ir-what" rows="3" placeholder="${L('مثال: ضغطت «تصدير PDF» والنص العربي طلع مربعات.', 'e.g. I pressed Export PDF and the Arabic text came out as boxes.')}">${prefillWhat}</textarea>
      <label class="small-note" for="ir-expected" style="margin-top:8px;display:block">${L('إيه اللي كنت متوقعه؟', 'What did you expect?')}</label>
      <textarea class="input" id="ir-expected" rows="2" placeholder="${L('اختياري', 'optional')}"></textarea>
      <label class="small-note" for="ir-steps" style="margin-top:8px;display:block">${L('خطوات تعيد المشكلة', 'Steps to repeat it')}</label>
      <textarea class="input" id="ir-steps" rows="2" placeholder="${L('١) افتح التصميم ٢) اضغط…', '1) open the design 2) press…')}"></textarea>
    </div>
    <div class="group">
      <h3>${L('اللي هيتشال مع البلاغ', 'What goes with the report')}</h3>
      <p class="small-note">${L('ده بيتكتب لوحده عشان البلاغ يبقى مفيد: الإصدار، الشاشة، الأداة، آخر ١٢ أمر، وآخر الأخطاء.', 'This is filled in for you so the report is useful: version, screen, tool, the last 12 commands, the last errors.')}</p>
      <div class="row wrap" style="gap:10px;margin-top:6px">
        <label class="row" style="gap:6px;align-items:center">
          <input type="checkbox" id="ir-diag" checked>
          <span class="small-note">${L('اشمل بيانات الجهاز والبرنامج', 'Include diagnostics')}</span>
        </label>
        <label class="row" style="gap:6px;align-items:center">
          <input type="checkbox" id="ir-names">
          <span class="small-note">${L('اشمل اسم التصميم وأسماء الطبقات', 'Include the design and layer names')}</span>
        </label>
      </div>
      <pre id="ir-preview" dir="${ar ? 'rtl' : 'ltr'}" style="max-height:170px;overflow:auto;font-size:11px;line-height:1.5;background:var(--panel-2);border:1px solid var(--line);border-radius:10px;padding:8px;margin:8px 0 0;white-space:pre-wrap;text-align:${ar ? 'right' : 'left'}"></pre>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn primary" id="ir-copy">${L('انسخ البلاغ', 'Copy the report')}</button>
        <button class="btn" id="ir-save">${L('احفظه في البرنامج', 'Save it in the app')}</button>
        <button class="btn" id="ir-download">${L('نزّل ملف', 'Download a file')}</button>
      </div>
      <div class="small-note" id="ir-state" role="status" aria-live="polite"></div>
      <p class="small-note" style="margin-top:8px">${L('مفيش سيرفر ولا حساب: البلاغ بيتكتب على جهازك وإنت اللي تبعته. مفيش حاجة بتتبعت لوحدها.', 'No server, no account: the report is written on your device and you send it. Nothing is sent by itself.')}</p>
    </div>
    <div class="group">
      <h3>${L('بلاغات محفوظة', 'Saved reports')}</h3>
      <div class="small-note" id="ir-count"></div>
      <div class="list-plain" id="ir-list"></div>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn" id="ir-clear">${L('امسح كل البلاغات', 'Clear all reports')}</button>
      </div>
    </div>`;

  function bind(root) {
    const state = root.querySelector('#ir-state');
    const preview = root.querySelector('#ir-preview');
    const diagEl = root.querySelector('#ir-diag');
    const namesEl = root.querySelector('#ir-names');
    let kind = prefillKind;

    const draft = () => {
      const includeNames = !!namesEl.checked;
      const context = diagEl.checked
        ? collectContext(store, { includeNames, panel: opts.panel || '' })
        : { version: collectContext(store, { includeNames }).version, at: new Date().toISOString() };
      return buildReport({
        kind,
        what: root.querySelector('#ir-what').value,
        expected: root.querySelector('#ir-expected').value,
        steps: root.querySelector('#ir-steps').value,
        context,
        includeNames
      });
    };

    const refresh = () => {
      const report = draft();
      preview.textContent = reportToText(report);
      return report;
    };

    const renderSaved = () => {
      const rows = listReports();
      const count = root.querySelector('#ir-count');
      const list = root.querySelector('#ir-list');
      if (count) count.textContent = rows.length ? L(`${rows.length} بلاغ محفوظ على الجهاز`, `${rows.length} report(s) saved on this device`) : L('مفيش بلاغات محفوظة لسه.', 'No saved reports yet.');
      if (!list) return;
      list.innerHTML = rows.map((r) => `
        <li style="display:block">
          <div class="row" style="gap:8px;align-items:baseline">
            <span style="flex:1;font-size:12px">${r.title || r.kindLabel}</span>
            <span class="small-note">${String(r.at || '').slice(0, 16).replace('T', ' ')}</span>
            <button class="chip" data-copy="${r.id}">${L('انسخ', 'Copy')}</button>
            <button class="chip" data-del="${r.id}">${L('احذف', 'Delete')}</button>
          </div>
        </li>`).join('');
      list.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
        const report = listReports().find((r) => r.id === b.dataset.copy);
        if (!report) return;
        const res = await copyReport(report);
        if (state) state.textContent = res.ok ? L('اتنسخ — الصقه في أي مكان.', 'Copied — paste it anywhere.') : L('النسخ اترفض من المتصفح.', 'The browser refused the clipboard.');
      }));
      list.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
        deleteReport(b.dataset.del);
        renderSaved();
        if (state) state.textContent = L('اتحذف.', 'Deleted.');
      }));
    };

    root.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => {
      kind = b.dataset.kind;
      root.querySelectorAll('[data-kind]').forEach((x) => x.classList.toggle('on', x === b));
      refresh();
    }));
    ['#ir-what', '#ir-expected', '#ir-steps'].forEach((sel) => root.querySelector(sel)?.addEventListener('input', refresh));
    diagEl?.addEventListener('change', refresh);
    namesEl?.addEventListener('change', refresh);

    root.querySelector('#ir-copy')?.addEventListener('click', async () => {
      const report = draft();
      if (!report.what) { if (state) state.textContent = L('اكتب الأول إيه اللي حصل.', 'Write what happened first.'); return; }
      const res = await copyReport(report);
      if (state) state.textContent = res.ok ? L('اتنسخ — الصقه في أي مكان.', 'Copied — paste it anywhere.') : L('النسخ اترفض من المتصفح — استخدم «نزّل ملف».', 'The browser refused the clipboard — use “Download a file”.');
    });

    root.querySelector('#ir-save')?.addEventListener('click', () => {
      const report = draft();
      if (!report.what) { if (state) state.textContent = L('اكتب الأول إيه اللي حصل.', 'Write what happened first.'); return; }
      const res = saveReport(report);
      renderSaved();
      if (state) state.textContent = res.ok ? L('اتحفظ على الجهاز.', 'Saved on this device.') : L('مساحة التخزين مليانة.', 'Storage is full.');
    });

    root.querySelector('#ir-download')?.addEventListener('click', () => {
      const report = draft();
      if (!report.what) { if (state) state.textContent = L('اكتب الأول إيه اللي حصل.', 'Write what happened first.'); return; }
      const name = downloadReport(report);
      if (state) state.textContent = L(`اتنزّل: ${name}`, `Downloaded: ${name}`);
    });

    root.querySelector('#ir-clear')?.addEventListener('click', () => {
      clearReports();
      renderSaved();
      if (state) state.textContent = L('اتمسحوا كلهم.', 'All cleared.');
    });

    refresh();
    renderSaved();
  }

  return { title: L('الإبلاغ عن مشكلة', 'Report an issue'), html, bind };
}
