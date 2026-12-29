// Effect presets without a browser.
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k)
};
const { readPresets, savePreset, removePreset, setPresets, allPresets, findPreset, presetPatch, effectsFromLayer, sanitizeEffects, BUILTIN_PRESETS, MAX_PRESETS } = await import('../js/engines/effect-presets.js');

const results = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };

check('فيه ٣ ستايلات جاهزة', BUILTIN_PRESETS.length === 3 && allPresets().length === 3, String(allPresets().length));
check('كل جاهز ليه تأثير شغال', BUILTIN_PRESETS.every((p) => Object.values(p.effects).some((e) => e.on === true)));

const layer = {
  id: 'l1', name: 'شكل',
  effects: {
    shadow: { on: true, color: '#112233', blur: 30, dx: 4, dy: 10, opacity: 0.6 },
    glow: { on: false, color: '#e8b464', blur: 10, opacity: 0.5 }
  }
};
const fromLayer = effectsFromLayer(layer);
check('بياخد الظل والتوهج من الطبقة', fromLayer.shadow.on === true && fromLayer.shadow.blur === 30 && fromLayer.glow.on === false,
  JSON.stringify(Object.keys(fromLayer)));
check('طبقة بدون تأثيرات بترجع فاضي', Object.keys(effectsFromLayer({})).length === 0);

check('الحفظ بيرفض اسم فاضي', savePreset('', layer).reason === 'noName');
check('الحفظ بيرفض طبقة بدون تأثيرات', savePreset('x', {}).reason === 'noEffects');
const saved = savePreset('ظلي الخاص', layer);
check('الحفظ شغال', saved.ok && readPresets().length === 1, JSON.stringify(readPresets().map((p) => p.name)));
check('نفس الاسم بيستبدل', savePreset('ظلي الخاص', layer).replaced === true && readPresets().length === 1);
check('الستايلات المحفوظة بتيجي بعد الجاهزة', allPresets().length === 4 && allPresets()[3].name === 'ظلي الخاص');

const patch = presetPatch(findPreset('builtin-soft-shadow'));
check('باتش الستايل الجاهز فيه الظل شغال', patch.effects.shadow.on === true && patch.effects.shadow.blur === 24 && patch.effects.shadow.dy === 12,
  JSON.stringify(patch.effects.shadow));
check('والستايل مايجيبش حقول تانية', patch.effects.stroke === undefined && patch.effects.glow === undefined);

const wild = sanitizeEffects({ shadow: { on: 1, color: 'red', blur: 999, dy: -999, opacity: 5 }, glow: { on: 0 } });
check('الأرقام والألوان بتتنضّف', wild.shadow.blur === 80 && wild.shadow.dy === -80 && wild.shadow.opacity === 1 && wild.shadow.color === '#000000',
  JSON.stringify(wild.shadow));
check('on بقى boolean', wild.shadow.on === true && wild.glow.on === false);

for (let i = 0; i < MAX_PRESETS + 4; i += 1) savePreset(`ستايل ${i}`, layer);
check('الحد الأقصى محترم', readPresets().length === MAX_PRESETS, String(readPresets().length));

const first = readPresets()[0].id;
check('الحذف شغال', removePreset(first).ok && !readPresets().some((p) => p.id === first));
check('حذف مش موجود بيرجع سبب', removePreset('nope').reason === 'notFound');
check('ستايل مش موجود = null', findPreset('nope') === null);
check('presetPatch لستايل فاضي = null', presetPatch(null) === null);

// setPresets is the settings-import path
check('استيراد ستايلات تأثيرات بيسقط الغلط', setPresets([{ name: 'أ', effects: { shadow: { on: true } } }, { nope: 1 }, null]) === 1,
  String(readPresets().length));
check('والاستيراد بينضّف الأرقام', readPresets()[0].effects.shadow.blur === 18 && readPresets()[0].effects.shadow.color === '#000000',
  JSON.stringify(readPresets()[0].effects.shadow));
check('والاستيراد بيحترم الحد', setPresets(Array.from({ length: MAX_PRESETS + 3 }, (_, i) => ({ name: `p${i}`, effects: { glow: { on: true } } }))) === MAX_PRESETS,
  String(readPresets().length));
check('استيراد مش array بيمسح', setPresets(0) === 0 && readPresets().length === 0);

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
