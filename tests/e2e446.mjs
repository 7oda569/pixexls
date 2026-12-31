// The day the storage is full. What the person sees has to say what happened and what to do — a red
// "not saved" is not enough when the work on screen is about to be lost.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8124';
const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 390, height: 844 });
await p.setCacheEnabled(false); // a cached main.js would hide a fresh build from this test
await p.goto(`${BASE}/`, { waitUntil: 'load' });
await p.evaluate(() => localStorage.setItem('pixexls.onboarded', String(Date.now())));
await p.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2600));
await p.evaluate(() => { const btn = document.querySelector('#fr-close, #first-run button'); if (btn) btn.click(); });

// 1. The wording itself, for each reason, before any failure is simulated.
const words = await p.evaluate(async () => {
  const m = await import('./js/engines/storage-engine.js');
  const quota = Object.assign(new Error('QuotaExceededError'), { name: 'QuotaExceededError' });
  return {
    quota: m.saveFailureMessage(quota, true),
    quotaEn: m.saveFailureMessage(quota, false),
    privateMode: m.saveFailureMessage(new Error('IndexedDB unavailable'), true),
    other: m.saveFailureMessage(new Error('boom'), true)
  };
});
check('a full storage tells the person it is full, and what to do', /مساحة/.test(words.quota) && /المشاريع|صدّر/.test(words.quota), words.quota);
check('the English wording says the same thing', /full/i.test(words.quotaEn) && /export|Projects/i.test(words.quotaEn), words.quotaEn);
check('a browser that refuses storage is named as the cause', /وضع خاص|المتصفح/.test(words.privateMode), words.privateMode);
check('an unknown failure still tells them to export before closing', /صدّر/.test(words.other), words.other);

// 2. The interface half, through the real listener: the store reports a failed save with its reason,
// and what appears on screen is what the person would see. (The engine half — the reason travelling
// from the write to the store — is checked in the wording test above plus the store's own callback.)
const shown = await p.evaluate(async () => {
  const st = window.__pixexls.store;
  const quota = Object.assign(new Error('QuotaExceededError'), { name: 'QuotaExceededError' });
  st.saveError = quota;
  st.saveState = 'error'; // the real path sets both; two listeners read them
  st.bus.emit('save:status', 'error');
  await new Promise((r) => setTimeout(r, 300));
  const label = document.querySelector('#save-state, .save-state, [data-save-state]');
  const labelClass = label ? label.className : '';
  const body = document.body.innerText;
  st.saveError = null;
  st.saveState = 'saved';
  st.bus.emit('save:status', 'saved');
  // The warning is a toast, and a toast lingers for a few seconds by design — wait it out before
  // saying the warning was cleared.
  await new Promise((r) => setTimeout(r, 5200));
  return {
    body, label: label ? label.textContent.trim() : '', labelClass,
    afterLabel: label ? label.textContent.trim() : '',
    afterClass: label ? label.className : '',
    afterBody: document.body.innerText
  };
});
check('the save badge switches to its error state while failing', /error/.test(shown.labelClass) && !/error/.test(shown.afterClass), `${shown.labelClass} → ${shown.afterClass}`);
check('the screen says the storage is full, in a sentence', /مساحة التخزين اتملّت/.test(shown.body), (shown.body.match(/مساحة التخزين[^\n]{0,90}/) || [''])[0]);
check('the sentence names both ways out', /المشاريع/.test(shown.body) && /صدّر/.test(shown.body));
check('a successful save after the failure clears the warning', !/مساحة التخزين اتملّت/.test(shown.afterBody) && !/error/.test(shown.afterClass), `${shown.afterLabel} · ${shown.afterClass}`);
check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 200));

await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
