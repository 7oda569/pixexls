// AI permissions (req. 308) — what the assistant is allowed to do, said plainly and enforced.
// Three separate powers, because they carry different risks: reading the design (stays on the
// device), sending anything to an outside provider (leaves the device), and writing to the design
// (goes through the review gate). The key never lives here; this file only decides what may happen.
const KEY = 'pixexls.aiPermissions.v1';

export const CAPABILITIES = [
  {
    id: 'readDesign',
    ar: 'يقرا التصميم (على جهازك)',
    en: 'Read the design (on your device)',
    detailAr: 'التحليل والقياس بيتمّوا جوّه المتصفح — مفيش حاجة بتطلع بره. من غير الإذن ده المحلّل والمساعد ما بيشتغلوش.',
    detailEn: 'Analysis and measurement happen inside the browser — nothing leaves. Without this the analyst and the assistant do not run.',
    default: true
  },
  {
    id: 'externalText',
    ar: 'يبعت نص لمزوّد نصي خارجي',
    en: 'Send text to an outside text provider',
    detailAr: 'لو ظبّطت مفتاح Gemini/Groq، النص (أو وصف الطبقات) بيتبعتلهم. مقفول افتراضيًا — مفيش حاجة بتطلع من غير ما تفتحه.',
    detailEn: 'With a Gemini/Groq key set, your text (or a description of the layers) is sent to them. Off by default — nothing leaves until you open it.',
    default: false
  },
  {
    id: 'externalImage',
    ar: 'يبعت البرومبت لمولّد صور مجاني',
    en: 'Send the prompt to a free image generator',
    detailAr: 'بيتبعت البرومبت بس (مش صورتك ولا تصميمك) لـPollinations. مقفول معناه إن زرار التوليد و«منسّق الخطوات» ما بيعملوش صور.',
    detailEn: 'Only the prompt is sent (never your picture or design) to Pollinations. Turned off, the generate button and the orchestrator make no images.',
    default: true
  },
  {
    id: 'writeDesign',
    ar: 'يعدّل التصميم',
    en: 'Change the design',
    detailAr: 'مفيش كتابة مباشرة: أي تعديل بيتحوّل لاقتراح في بوابة المراجعة، وبتوافق عليه صف-صف. الإذن ده ما بيتقفلش — بيتحكم فيه مستوى المراجعة في لوحة «الموافقات».',
    detailEn: 'Never a direct write: every change becomes a proposal in the review gate and you approve it row by row. This one cannot be switched off — the review level in Approvals governs it.',
    default: true,
    locked: true
  }
];

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const out = {};
    for (const c of CAPABILITIES) out[c.id] = typeof parsed[c.id] === 'boolean' ? parsed[c.id] : c.default;
    for (const c of CAPABILITIES) if (c.locked) out[c.id] = true;
    return out;
  } catch {
    const out = {};
    for (const c of CAPABILITIES) out[c.id] = c.default;
    return out;
  }
}

function write(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode */ }
  return state;
}

export function getPermissions() {
  return read();
}

export function setPermission(id, allowed) {
  const cap = CAPABILITIES.find((c) => c.id === id);
  if (!cap) return { ok: false, reason: 'unknownCapability' };
  if (cap.locked) return { ok: false, reason: 'locked' };
  const state = read();
  state[id] = !!allowed;
  write(state);
  return { ok: true, permissions: state };
}

export function can(id) {
  const state = read();
  if (id === 'writeDesign') return true; // the review gate is the control, not a switch
  return state[id] === true;
}

// One sentence per blocked capability, so a refusal explains itself instead of failing quietly.
export function deniedReason(id, lang = 'ar') {
  const ar = lang === 'ar';
  switch (id) {
    case 'readDesign':
      return ar ? 'قراءة التصميم مقفولة في «صلاحيات الـAI» — المحلّل مش هيشتغل من غيرها.' : 'Reading the design is switched off in AI permissions — the analyst cannot run without it.';
    case 'externalText':
      return ar ? 'إرسال النص لمزوّد خارجي مقفول في «صلاحيات الـAI» — مفيش نص طلع من الجهاز.' : 'Sending text to an outside provider is switched off in AI permissions — nothing left the device.';
    case 'externalImage':
      return ar ? 'إرسال البرومبت لمولّد الصور مقفول في «صلاحيات الـAI» — مفيش صورة اتولدت.' : 'Sending the prompt to the image generator is switched off in AI permissions — no image was made.';
    default:
      return ar ? 'الإذن ده مقفول.' : 'That permission is off.';
  }
}
