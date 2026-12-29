// The other end of the brief handoff: another tool (the brief reader) leaves a spec for Pixexls,
// and this turns it into a project — size, margins, colours and type sizes. It deliberately puts
// no text and no elements in: a brief carries specs, not content, and inventing copy here would be
// guessing on the user's behalf.
//
// The spec is read once and deleted, so a later new document never opens with an old brief's size.

const KEY = 'pixexls.brief.spec';

function parse(raw) {
  if (!raw) return null;
  try {
    const spec = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!spec || typeof spec !== 'object') return null;
    const w = Math.round(Number(spec.w ?? spec.width_px));
    const h = Math.round(Number(spec.h ?? spec.height_px));
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 16 || h < 16 || w > 8000 || h > 8000) return null;
    return spec;
  } catch { return null; }
}

function fromQuery() {
  try {
    const url = new URL(location.href);
    const b64 = url.searchParams.get('brief_spec');
    if (!b64) return null;
    const json = decodeURIComponent(escape(atob(b64.replace(/-/g, '+').replace(/_/g, '/'))));
    return parse(json);
  } catch { return null; }
}

export function readIncomingSpec() {
  const fromUrl = fromQuery();
  if (fromUrl) return { spec: fromUrl, source: 'url' };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const spec = parse(raw);
      if (spec) return { spec, source: 'storage' };
    }
  } catch { /* private mode */ }
  return null;
}

export function clearIncomingSpec() {
  try { localStorage.removeItem(KEY); } catch { /* private mode */ }
  try {
    const url = new URL(location.href);
    if (url.searchParams.has('brief_spec')) {
      url.searchParams.delete('brief_spec');
      history.replaceState(null, '', url.toString());
    }
  } catch { /* older browsers */ }
}

function normalizeColors(list) {
  const out = [];
  for (const c of Array.isArray(list) ? list : []) {
    const hex = typeof c === 'string' ? c : c && c.hex;
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (m) out.push(`#${m[1].toUpperCase()}`);
  }
  return [...new Set(out)].slice(0, 8);
}

// Build the project. Returns what it actually did, so the caller can tell the user the truth.
export async function applyIncomingSpec(store, spec) {
  const w = Math.round(Number(spec.w ?? spec.width_px));
  const h = Math.round(Number(spec.h ?? spec.height_px));
  const margin = Math.max(0, Math.round(Number(spec.margin_px) || Math.round(Math.min(w, h) * 0.06)));
  const colors = normalizeColors(spec.colors || spec.palette);
  const sizes = spec.sizes || {};
  const fonts = spec.fonts || {};

  const name = spec.platform ? `بريف — ${spec.platform}` : 'مشروع من بريف';
  const doc = store.newDocument({ name, width: w, height: h });
  if (colors.length) {
    doc.background = 'color';
    doc.backgroundColor = colors[0];
    try {
      const pal = await import('./palette.js');
      pal.setPalette(colors);
    } catch { /* the palette panel is a bonus, the project still builds */ }
  }
  // Margins as real guides, so the safe area is visible while designing, not just a number.
  let guides = 0;
  if (margin > 0 && margin * 2 < Math.min(w, h)) {
    for (const [axis, pos] of [['x', margin], ['x', w - margin], ['y', margin], ['y', h - margin]]) {
      if (store.addGuide(axis, pos)) guides += 1;
    }
  }
  // Type sizes and fonts become the defaults the text tool starts with.
  const body = Math.round(Number(sizes.body) || 0);
  if (body > 0) store.toolSettings.text.size = body;
  if (fonts.body && typeof fonts.body === 'string') store.toolSettings.text.font = fonts.body;
  try {
    localStorage.setItem('pixexls.typeScale', JSON.stringify(sizes || {}));
    localStorage.setItem('pixexls.brief.fonts', JSON.stringify(fonts || {}));
  } catch { /* private mode */ }

  store.commit('brief-project', { coalesce: false });
  store.bus.emit('doc:changed', doc);
  return { ok: true, w, h, margin, colors: colors.length, guides, typeSize: body, font: fonts.body || '' };
}
