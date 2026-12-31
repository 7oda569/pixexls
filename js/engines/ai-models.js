// One contract for every on-device image model (req. 113/308, and the ground the browser-model work
// lands on). Three slots, each with a fixed shape: an image goes in, an image or a mask comes out.
// Nothing here downloads, fetches, or holds a key — a slot is empty until something registers a model
// in it, and an empty slot says so instead of pretending to work.
//
// The shape is deliberately the same for a background remover, an upscaler and a depth estimator, so
// wiring a real model later is one `registerModel('matte', ...)` and nothing else in the app moves.

export const SLOTS = {
  matte: {
    id: 'matte',
    ar: 'قص الخلفية',
    en: 'Background matte',
    // What goes in and what comes out, in words, because a slot that lies about its output is worse
    // than an empty slot.
    input: { kind: 'image', note: 'صورة RGBA بمقاسها الأصلي' },
    output: { kind: 'mask', note: 'قناع ألفا بنفس المقاس — أبيض = ظاهر، شفاف = مخفي' },
    candidates: ['RMBG-1.4', 'u2netp (المتوصل حاليًا عبر bg-model-engine)']
  },
  upscale: {
    id: 'upscale',
    ar: 'تكبير الدقة',
    en: 'Upscale',
    input: { kind: 'image', note: 'صورة RGBA + معامل التكبير (٢ أو ٤)' },
    output: { kind: 'image', note: 'صورة بنفس المقاس × المعامل' },
    candidates: ['Swin2SR']
  },
  depth: {
    id: 'depth',
    ar: 'خريطة العمق',
    en: 'Depth map',
    input: { kind: 'image', note: 'صورة RGBA' },
    output: { kind: 'mask', note: 'تدرّج رمادي بنفس المقاس — فاتح = قريب' },
    candidates: ['Depth-Anything v2']
  }
};

const installed = new Map();

const isFn = (v) => typeof v === 'function';

// A model is accepted only if it can actually answer the contract. A half-registered model that fails
// later inside a stroke is worse than a slot that says "nothing here yet".
export function registerModel(slotId, model) {
  const slot = SLOTS[slotId];
  if (!slot) return { ok: false, reason: 'unknownSlot', slot: slotId };
  if (!model || typeof model !== 'object') return { ok: false, reason: 'notAModel', slot: slotId };
  if (!isFn(model.run)) return { ok: false, reason: 'noRun', slot: slotId };
  installed.set(slotId, {
    id: String(model.id || slotId),
    name: String(model.name || model.id || slotId),
    license: model.license ? String(model.license) : null,
    sizeBytes: Number(model.sizeBytes) || 0,
    run: model.run
  });
  return { ok: true, slot: slotId, id: installed.get(slotId).id };
}

export function unregisterModel(slotId) {
  return installed.delete(slotId);
}

export function modelOf(slotId) {
  return installed.get(slotId) || null;
}

// What the app asks before it offers a button: is there a model, what is it, and what does it claim to
// produce. `ready: false` is the honest answer today for all three slots.
export function modelStatus() {
  return Object.values(SLOTS).map((slot) => {
    const m = installed.get(slot.id);
    return {
      slot: slot.id,
      ar: slot.ar,
      en: slot.en,
      ready: !!m,
      model: m ? { id: m.id, name: m.name, license: m.license, sizeBytes: m.sizeBytes } : null,
      input: slot.input,
      output: slot.output
    };
  });
}

// Run a slot. An empty slot is not an error to throw on: it returns a reason the UI can show, so a
// missing model never looks like a broken button.
export async function runModel(slotId, input, options = {}) {
  const slot = SLOTS[slotId];
  if (!slot) return { ok: false, reason: 'unknownSlot', slot: slotId };
  const m = installed.get(slotId);
  if (!m) return { ok: false, reason: 'noModel', slot: slotId, message: `مفيش موديل متوصل في «${slot.ar}» — الفتحة موجودة وفاضية بقصد.` };
  if (!input || !input.image) return { ok: false, reason: 'noInput', slot: slotId };
  const started = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  try {
    const out = await m.run({ image: input.image, width: input.width, height: input.height }, options);
    const ended = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (!out || !out.image) return { ok: false, reason: 'badOutput', slot: slotId, ms: Math.round(ended - started) };
    return { ok: true, slot: slotId, image: out.image, kind: out.kind || slot.output.kind, ms: Math.round(ended - started) };
  } catch (err) {
    const ended = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    return { ok: false, reason: 'failed', slot: slotId, error: String((err && err.message) || err), ms: Math.round(ended - started) };
  }
}
