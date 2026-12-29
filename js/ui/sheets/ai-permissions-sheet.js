// AI permissions panel (req. 308): three powers, each with what it actually sends, and the key's
// home said out loud. A capability that is off refuses with a sentence, not a silent failure.
import { t, getLang } from '../../core/i18n.js';
import { CAPABILITIES, getPermissions, setPermission } from '../../engines/ai-permissions.js';
import { readSettings } from '../../engines/ai-engine.js';

export function aiPermissionsSheet() {
  const ar = getLang() === 'ar';
  const L = (a, e) => (ar ? a : e);
  const perms = getPermissions();
  let settings = {};
  try { settings = readSettings() || {}; } catch { settings = {}; }
  const keyMode = settings.mode || 'none';

  const html = `
    <div class="group">
      <h3>${L('الصلاحيات', 'Permissions')}</h3>
      <p class="small-note">${L('كل صلاحية بتتحكم في حاجة واحدة بس، والوصف بيقول بالحرف إيه اللي بيطلع من الجهاز.', 'Each permission controls one thing, and its description says exactly what leaves the device.')}</p>
      ${CAPABILITIES.map((c) => `
        <div class="row wrap" style="gap:8px;align-items:flex-start;padding:8px 0;border-top:1px solid var(--line)">
          <label class="row" style="gap:8px;align-items:flex-start;flex:1;min-width:180px">
            <input type="checkbox" data-cap="${c.id}" ${perms[c.id] ? 'checked' : ''} ${c.locked ? 'disabled' : ''} style="margin-top:3px">
            <span>
              <span style="display:block;font-size:12px">${ar ? c.ar : c.en}</span>
              <span class="small-note" style="display:block">${ar ? c.detailAr : c.detailEn}</span>
            </span>
          </label>
          ${c.locked ? `<span class="small-note">${L('مقفول — بيتحكم فيه مستوى المراجعة', 'Fixed — governed by the review level')}</span>` : ''}
        </div>`).join('')}
      <div class="small-note" id="aip-state" role="status" aria-live="polite"></div>
    </div>
    <div class="group">
      <h3>${L('المفتاح فين', 'Where the key lives')}</h3>
      <p class="small-note">${keyMode === 'openai'
        ? L('فيه مزوّد متوصل بمفتاح محفوظ على جهازك (localStorage) — الموقع عمومي، فمفيش مفتاح جوّه الكود. مسح بيانات المتصفح بيمسح المفتاح.', 'A provider is connected with a key stored on your device (localStorage) — the site is public, so no key sits in the code. Clearing browser data removes it.')
        : keyMode === 'proxy'
          ? L('المفتاح على السيرفر (Supabase Secrets) ومابيوصلش للمتصفح خالص.', 'The key is on the server (Supabase Secrets) and never reaches the browser.')
          : L('مفيش مفتاح متظبط. الأدوات الشغالة من غير مفتاح: المحلّل، باني البرومبت، ومولّد الصور المجاني.', 'No key is set. The tools that work without one: the analyst, the prompt builder, and the free image generator.')}</p>
      <p class="small-note">${L('الصلاحيات دي بتتطبق على البرنامج كله: المساعد، المنسّق، وكل زرار بيبعت حاجة بره.', 'These permissions apply everywhere: the assistant, the orchestrator, and any button that sends something out.')}</p>
    </div>`;

  function bind(root) {
    const state = root.querySelector('#aip-state');
    root.querySelectorAll('[data-cap]').forEach((box) => {
      box.addEventListener('change', () => {
        const out = setPermission(box.dataset.cap, box.checked);
        if (!out.ok) {
          box.checked = !box.checked;
          if (state) state.textContent = out.reason === 'locked' ? L('الصلاحية دي مقفولة — المستوى في «الموافقات» هو اللي بيتحكم فيها.', 'This one is fixed — the level in Approvals governs it.') : L('مش عارف أغيّرها.', 'Could not change it.');
          return;
        }
        if (state) {
          state.textContent = box.checked
            ? L('اتفتحت — هتشتغل من دلوقتي.', 'Allowed — it applies from now on.')
            : L('اتقفلت — البرنامج هيمتنع ويقول السبب بدل ما يبعت.', 'Off — the app will refuse and say why instead of sending.');
        }
      });
    });
  }
  return { title: t('aiPermissionsTitle') || L('صلاحيات الـAI', 'AI permissions'), html, bind };
}
