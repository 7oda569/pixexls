// Document migrations (req. 142/271): an old file must open, keep its artwork, and be upgraded.
import { migrateDocument, CURRENT } from '../js/engines/doc-migrations.js';
import { validateDocument } from '../js/engines/document-engine.js';
let pass = 0; let fail = 0;
const check = (n, ok, d = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}`); } else { fail += 1; console.log(`FAIL  ${n} — ${d}`); } };

const legacy = {
  id: 'old', name: 'ملف قديم', width: 800, height: 600, background: 'white',
  layers: [
    { id: 'l1', type: 'text', x: 10, y: 10, w: 300, h: 60, text: 'قديم', fill: '#ff0000', fontSize: 42 },
    { id: 'l2', type: 'raster', x: 0, y: 0, w: 800, h: 600 }
  ]
};

const m = migrateDocument(structuredClone(legacy));
check('ملف من غير رقم نسخة اترقّى للنسخة الحالية', m.to === CURRENT && m.from === 0, JSON.stringify({ from: m.from, to: m.to }));
check('الخطوات مسجّلة', m.applied.length >= 1, JSON.stringify(m.applied.map((a) => a.name)));
check('لون النص القديم بقى color', m.doc.layers[0].color === '#ff0000', JSON.stringify(m.doc.layers[0].color));
check('حجم النص القديم بقى size', m.doc.layers[0].size === 42, String(m.doc.layers[0].size));
check('طبقة الرسم خدت سجل رسم فاضي', Array.isArray(m.doc.layers[1].ops), String(m.doc.layers[1].ops));

const v = validateDocument(structuredClone(legacy));
check('الفتح العادي بيرقّي وبيسيب الرسم', v.layers.length === 2 && v.width === 800 && v.layers[0].text === 'قديم', JSON.stringify({ layers: v.layers.length, w: v.width }));
check('الفتح بيسجّل إن الملف كان قديم', !!v.migration && v.migration.from === 0, JSON.stringify(v.migration));

const fresh = { version: CURRENT, id: 'new', name: 'جديد', width: 100, height: 100, background: 'transparent', layers: [{ id: 'a', type: 'shape', x: 0, y: 0, w: 10, h: 10 }] };
const same = migrateDocument(structuredClone(fresh));
check('ملف حديث مابيتغيّرش', same.applied.length === 0, JSON.stringify(same.applied));

console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
