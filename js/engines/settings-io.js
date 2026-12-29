// Settings that travel — shortcuts, plugins and AI provider settings as one file.
// There is no account and no server, so "sync between devices" is a file you carry
// yourself. The AI key is deliberately never written into that file.
import { listPlugins, installPlugin } from './plugin-engine.js';
import { readSettings as readAI } from './ai-engine.js';
import { encodeJsonPayload, decodeJsonPayload, SAFE_URL_LENGTH } from './share-link.js';
import { readPalette, setPalette } from './palette.js';
import { readStyles, setStyles } from './text-styles.js';
import { readPresets, setPresets } from './effect-presets.js';

// A settings link is the file without the cable: the whole settings payload rides in the URL hash,
// so a phone can pick it up by opening a link. Same codec as design share links, same length limit.
export const SETTINGS_HASH_PREFIX = '#s=';

export const SETTINGS_VERSION = 1;

const BINDINGS_KEY = 'pixexls.bindings.v1';
const PLUGINS_KEY = 'pixexls.plugins.v1';
const AI_KEY = 'pixexls.ai.v1';
const LANG_KEY = 'pixexls:lang';

function readJson(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
}

export function exportSettings() {
  const ai = readAI();
  return {
    kind: 'pixexls-settings',
    version: SETTINGS_VERSION,
    exportedAt: new Date().toISOString(),
    lang: (() => { try { return localStorage.getItem(LANG_KEY) || 'ar'; } catch { return 'ar'; } })(),
    bindings: readJson(BINDINGS_KEY) || {},
    plugins: listPlugins(),
    // Colours and styles are part of "how I work", so they travel with the rest of the settings.
    palette: readPalette(),
    textStyles: readStyles(),
    effectPresets: readPresets(),
    ai: { mode: ai.mode, endpoint: ai.endpoint, model: ai.model, imageWidth: ai.imageWidth, imageHeight: ai.imageHeight }
  };
}

export async function buildSettingsLink(baseUrl = location.href) {
  const payload = await encodeJsonPayload(exportSettings());
  const base = String(baseUrl).split('#')[0];
  const url = `${base}${SETTINGS_HASH_PREFIX}${payload}`;
  return { url, length: url.length, tooLong: url.length > SAFE_URL_LENGTH };
}

export function settingsPayloadFromHash(hash = location.hash) {
  const h = String(hash || '');
  if (!h.startsWith(SETTINGS_HASH_PREFIX)) return null;
  const payload = h.slice(SETTINGS_HASH_PREFIX.length);
  return payload.length > 1 ? payload : null;
}

// Throws only when the payload itself is unreadable; a readable payload with the wrong shape comes
// back as { ok: false, reason }, which is what the banner shows.
export async function applySettingsPayload(payload) {
  let data;
  try { data = await decodeJsonPayload(payload); } catch { return { ok: false, reason: 'badLink' }; }
  return importSettings(data);
}

export function settingsFileName() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `pixexls-settings-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.json`;
}

// Apply a settings file. Anything malformed is reported instead of half-applied.
export function importSettings(raw) {
  let data = raw;
  if (typeof raw === 'string') {
    try { data = JSON.parse(raw); } catch { return { ok: false, reason: 'notJson' }; }
  }
  if (!data || data.kind !== 'pixexls-settings') return { ok: false, reason: 'notSettings' };
  const summary = { bindings: 0, plugins: 0, palette: 0, textStyles: 0, effectPresets: 0, ai: false };
  try {
    if (data.bindings && typeof data.bindings === 'object') {
      const clean = {};
      for (const [id, spec] of Object.entries(data.bindings)) {
        if (spec && typeof spec.key === 'string' && spec.key) {
          clean[id] = { key: spec.key, meta: !!spec.meta, shift: !!spec.shift, alt: !!spec.alt };
        }
      }
      localStorage.setItem(BINDINGS_KEY, JSON.stringify(clean));
      summary.bindings = Object.keys(clean).length;
    }
    if (Array.isArray(data.palette)) summary.palette = setPalette(data.palette);
    if (Array.isArray(data.textStyles)) summary.textStyles = setStyles(data.textStyles);
    if (Array.isArray(data.effectPresets)) summary.effectPresets = setPresets(data.effectPresets);
    if (Array.isArray(data.plugins)) {
      for (const plugin of data.plugins) {
        if (plugin && typeof plugin.code === 'string') { installPlugin(plugin); summary.plugins += 1; }
      }
    }
    if (data.ai && typeof data.ai === 'object') {
      // The key is never imported: it belongs to the device that typed it.
      const current = readJson(AI_KEY) || {};
      localStorage.setItem(AI_KEY, JSON.stringify({
        ...current,
        mode: data.ai.mode === 'openai' ? 'openai' : 'free',
        endpoint: String(data.ai.endpoint || ''),
        model: String(data.ai.model || ''),
        imageWidth: Number(data.ai.imageWidth) || 1024,
        imageHeight: Number(data.ai.imageHeight) || 1024,
        key: current.key || ''
      }));
      summary.ai = true;
    }
    if (typeof data.lang === 'string' && (data.lang === 'ar' || data.lang === 'en')) {
      localStorage.setItem(LANG_KEY, data.lang);
    }
  } catch (err) {
    return { ok: false, reason: 'failed', message: String(err && err.message || err) };
  }
  return { ok: true, summary };
}

export function clearLocalSettings() {
  try {
    localStorage.removeItem(BINDINGS_KEY);
    localStorage.removeItem(PLUGINS_KEY);
    localStorage.removeItem(AI_KEY);
  } catch { /* private mode */ }
  return true;
}

export { PLUGINS_KEY };
