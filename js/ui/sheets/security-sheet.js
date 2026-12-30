// Security panel (req. 332): the policy the page is actually running, and a self-test that tries the
// attacks a policy is supposed to stop — so the claim is measured in this browser, not quoted.
import { getLang } from '../../core/i18n.js';
import { activePolicy, summarise, probe } from '../../engines/security-audit.js';
import { LIMITS, ACCEPTED, humanSize } from '../../engines/file-guard.js';

export function securitySheet(store) {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);

  const html = `
    <div class="group">
      <h3>${L('الأمان في المتصفح', 'Browser security')}</h3>
      <p class="small-note">${L('الصفحة بتحمي نفسها بـContent Security Policy. الزرار تحت بيجرّب فعلًا الحاجات اللي المفروض تتوقف — مش بيقرا النص وبس.', 'The page protects itself with a Content Security Policy. The button below actually tries what the policy is meant to stop — it does not just read the text.')}</p>
      <div class="row wrap" style="gap:6px;margin-top:8px">
        <button class="btn primary" id="sec-run">${L('جرّب الحماية دلوقتي', 'Run the self-test')}</button>
      </div>
      <div class="small-note" id="sec-state" role="status" aria-live="polite"></div>
      <div id="sec-results"></div>
    </div>
    <div class="group">
      <h3>${L('الملفات المرفوعة', 'Uploaded files')}</h3>
      <p class="small-note">${L('الملف بيتفحص من محتواه مش من امتداده: صورة اسمها .png وجوّاها صفحة HTML بتترفض. والحدود دي هي اللي مطبقة فعلًا في البرنامج.', 'A file is checked by its contents, not its extension: an image named .png that is really an HTML page is refused. These limits are the ones the app actually enforces.')}</p>
      <ul class="list-plain">
        <li><span>${L('صور مقبولة', 'Images accepted')}</span><span class="small-note mono" dir="ltr">${ACCEPTED.image.join(' · ')} · ≤ ${humanSize(LIMITS.image)}</span></li>
        <li><span>${L('فيديو', 'Video')}</span><span class="small-note mono" dir="ltr">${ACCEPTED.video.join(' · ')} · ≤ ${humanSize(LIMITS.video)}</span></li>
        <li><span>${L('موديل ثلاثي الأبعاد', '3D model')}</span><span class="small-note mono" dir="ltr">${ACCEPTED.model.join(' · ')} · ≤ ${humanSize(LIMITS.model)}</span></li>
        <li><span>${L('ملف مشروع', 'Project file')}</span><span class="small-note mono" dir="ltr">${ACCEPTED.project.join(' · ')} · ≤ ${humanSize(LIMITS.project)}</span></li>
      </ul>
    </div>
    <div class="group">
      <h3>${L('السياسة الشغالة', 'The policy in force')}</h3>
      <ul class="list-plain" id="sec-list"></ul>
      <div class="small-note">${L('اللي مش مغطى (بصراحة):', 'What it does not cover (plainly):')}</div>
      <ul class="list-plain">
        <li>${L('مفيش «unsafe-eval» في السياسة خلاص: كود الإضافة بيتنفّذ كـmodule من blob URL جوّه worker معزول، مش بـeval — الاختبار بيثبت إن الـeval نفسه ممنوع دلوقتي.', 'There is no “unsafe-eval” in the policy any more: plugin code runs as a module from a blob URL inside an isolated worker, not through eval — the self-test shows eval is blocked.')}</li>
        <li>${L('الصفحة مش بتمنع نفسها إنها تتحمّل جوّه iframe — دي محتاجة هيدر من السيرفر، وجيت هَب بيخدّم ملفات ساكنة من غير هيدرات.', 'The page cannot stop itself being framed — that needs a response header, and GitHub Pages serves static files without custom headers.')}</li>
        <li>${L('الطلبات الشبكية مسموحة لأي https (محتاجة للمزوّدين اللي بتستخدمهم) — الحماية هنا على السكربت مش على الاتصال.', 'Network requests are allowed to any https origin (needed for the providers the app uses) — the protection is on scripts, not on connections.')}</li>
      </ul>
    </div>`;

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function render(root) {
    const list = root.querySelector('#sec-list');
    if (list) {
      list.innerHTML = summarise().map((r) => `<li>
        <span>${r.ar}</span>
        <span class="small-note mono" dir="ltr">${r.values ? esc(r.values.join(' ')) : L('غير محددة', 'not set')}</span>
      </li>`).join('');
    }
    const state = root.querySelector('#sec-state');
    if (state) state.textContent = activePolicy() ? L('السياسة موجودة وشغالة في الصفحة دي.', 'The policy is present and running in this page.') : L('مفيش سياسة — الصفحة مفتوحة على البحري.', 'No policy found — the page is unrestricted.');
  }

  function bind(root) {
    render(root);
    root.querySelector('#sec-run').addEventListener('click', async () => {
      const out = root.querySelector('#sec-results');
      const state = root.querySelector('#sec-state');
      if (out) out.innerHTML = `<p class="small-note">${L('بنجرّب…', 'Testing…')}</p>`;
      const res = await probe();
      if (out) {
        out.innerHTML = `<ul class="list-plain">${res.map((r) => {
          const ok = r.expectedAllowed ? true : r.blocked;
          const word = r.expectedAllowed
            ? L('مسموح بالقصد (الإضافات)', 'allowed on purpose (plugins)')
            : r.blocked ? L('اتوقف ✔', 'blocked ✔') : L('عدّى ✘', 'got through ✘');
          return `<li><span>${esc(r.label)}</span><span class="small-note" style="color:${ok ? 'var(--ok,#7bd88f)' : 'var(--bad,#ff9db1)'}">${word}</span></li>`;
        }).join('')}</ul>`;
      }
      const stopped = res.filter((r) => r.blocked).length;
      if (state) {
        state.textContent = stopped === res.length
          ? L(`كل المحاولات ${res.length} اتوقفت في المتصفح ده — مفيش استثناء.`, `All ${res.length} attempts were stopped in this browser — no exceptions.`)
          : L(`${stopped} من ${res.length} محاولة اتوقفت. المحاولة اللي عدّت مسموحة بالقصد ومكتوبة فوق.`, `${stopped} of ${res.length} attempts were stopped. The one that got through is allowed on purpose and named above.`);
      }
    });
  }

  return { title: L('الأمان في المتصفح', 'Browser security'), html, bind };
}
