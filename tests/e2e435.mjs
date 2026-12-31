// The cinematic studio, part 1: the reference manager, plus the person's own reference library.
// Two things are checked here, both by number: the panel really stores pictures with a role each
// (through the file input, not by calling the module), and the taste weights come from the 10 references
// the person actually saved — negative space 7, typography 6, contrast 6, hierarchy 6, depth 5.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
const FIXTURE = '/workspace/pixexls-new/tests/fixtures/portrait-public-domain.jpg';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 390, height: 844 });
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => { localStorage.setItem('pixexls.onboarded', String(Date.now())); localStorage.removeItem('pixexls.cinematic.refs.v1'); });
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2400));
await p.evaluate(() => { const btn = document.querySelector('#fr-close, #first-run button'); if (btn) btn.click(); });

// The reference library the person brought: counted, not claimed.
const library = await p.evaluate(async () => {
  const m = await import('./js/engines/design-references.js');
  return { count: m.REFERENCES.length, weights: m.tasteWeights().slice(0, 7), categories: m.categoryCounts().slice(0, 4), summary: m.tasteSummary(true) };
});
check('the person’s reference library is loaded', library.count === 10, `${library.count} references`);
const w = (name) => (library.weights.find((x) => x.principle === name) || {}).count;
check('the weights match what the person actually saves', w('negative-space') === 7 && w('typography') === 6 && w('contrast') === 6 && w('hierarchy') === 6 && w('depth') === 5, library.summary);
check('the library knows what it does not cover yet', library.categories.length > 0, library.categories.map((c) => `${c.category}:${c.count}`).join(' · '));

// The tool is registered: it opens from the menu like every other panel.
await p.evaluate(() => window.__pixexls.shell.ui.openSheet('cinematic'));
await new Promise((r) => setTimeout(r, 900));
const opened = await p.evaluate(() => ({
  title: (document.querySelector('#sheet-title') || {}).textContent || '',
  hasAdd: !!document.querySelector('#cn-add'),
  hasFile: !!document.querySelector('#cn-file'),
  state: (document.querySelector('#cn-state') || {}).textContent || ''
}));
check('the cinematic studio opens as its own panel', /سينمائي|Cinematic/i.test(opened.title), opened.title);
check('it has a way to bring pictures in', opened.hasAdd && opened.hasFile);
check('it shows the space it has used', /MB/.test(opened.state), opened.state.trim());

// Two real pictures through the real file input.
const input = await p.$('#cn-file');
await input.uploadFile(FIXTURE, FIXTURE);
await new Promise((r) => setTimeout(r, 2500));
const added = await p.evaluate(async () => {
  const m = window.__pixexls.cinematic;
  const items = m.list();
  return { count: items.length, roles: items.map((i) => i.role), missing: m.missingRoles().length, budget: m.budget(), stored: !!localStorage.getItem('pixexls.cinematic.refs.v1') };
});
check('two pictures went in through the file input', added.count === 2, `${added.count} references`);
check('each one carries a role from the start', added.roles.every((r) => !!r), added.roles.join(','));
check('the set is saved on the device', added.stored === true, `${(added.budget.used / 1024).toFixed(0)} KB used`);
check('the panel knows which roles are still empty', added.missing === 8, `${added.missing} roles missing (both started as the default role)`);

// Changing a role and reordering, from the panel's own controls.
const edited = await p.evaluate(async () => {
  const m = window.__pixexls.cinematic;
  const first = m.list()[0];
  const sel = document.querySelector(`[data-role-for="${first.id}"]`);
  sel.value = 'lighting';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 400));
  const afterRole = m.list()[0].role;
  document.querySelector(`[data-down="${first.id}"]`)?.click();
  await new Promise((r) => setTimeout(r, 400));
  const order = m.list().map((i) => i.id);
  return { afterRole, movedTo: order.indexOf(first.id) };
});
check('a role can be changed in one tap', edited.afterRole === 'lighting', edited.afterRole);
check('the order can be changed, and order means something', edited.movedTo === 1, `now at ${edited.movedTo}`);

// A picture with no role is refused by the model itself: the studio must not guess.
const guarded = await p.evaluate(async () => {
  const m = window.__pixexls.cinematic;
  const noRole = m.addReference({ src: 'data:image/png;base64,AAAA', name: 'x' });
  const notImage = m.addReference({ src: 'hello', name: 'x', role: 'style' });
  return { noRole: noRole.reason, notImage: notImage.reason };
});
check('a picture without a role is refused', guarded.noRole === 'needsRole', guarded.noRole);
check('something that is not an image is refused', guarded.notImage === 'notImage', guarded.notImage);

check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await b.close();
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
