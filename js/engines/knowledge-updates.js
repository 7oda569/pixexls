// Knowledge base updates (req. 413): the project's written knowledge goes stale silently — the design
// changes and the recorded version does not, or the release notes stop mentioning the version that is
// actually running. This checks both and says which one is behind, with the one action that fixes it.

import { list as listKnowledge, capture, diff } from './knowledge-versions.js';
import { ADRS } from './adr.js';

export const CHECK = {
  version: { ar: 'نسخة المعرفة', en: 'Knowledge version' },
  docs: { ar: 'المستندات', en: 'Documents' },
  adr: { ar: 'القرارات الهندسية', en: 'Architecture decisions' }
};

// The design against the last recorded knowledge version.
export function checkKnowledge(store) {
  const snap = capture(store);
  const versions = listKnowledge();
  if (!versions.length) {
    return { id: 'version', ok: false, reason: 'none', detail: 'مفيش نسخة معرفة مسجّلة للمشروع ده لسه.' };
  }
  const last = versions[versions.length - 1];
  const changes = diff(last.data, snap);
  return changes.length
    ? { id: 'version', ok: false, reason: 'behind', detail: `التصميم اتغيّر بعد آخر نسخة في ${changes.length} حاجة.`, changes }
    : { id: 'version', ok: true, reason: 'current', detail: `آخر نسخة مطابقة للتصميم الحالي (${versions.length} نسخة).` };
}

// Do the release documents mention the version that is running? A doc that stops being updated is how
// a knowledge base rots: it still reads true, it just describes an older program.
export async function checkDocs(version, { base = '', docs = ['docs/STATUS.md', 'docs/CHANGELOG.md'] } = {}) {
  const rows = [];
  for (const path of docs) {
    try {
      const res = await fetch(`${base}${path}?v=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) { rows.push({ path, ok: false, detail: `مش قادر أحمّل ${path} (HTTP ${res.status}).` }); continue; }
      const text = await res.text();
      const found = text.includes(version);
      rows.push({ path, ok: found, detail: found ? `${path} بيذكر ${version}.` : `${path} مش بيذكر ${version} — المستند أقدم من البرنامج.` });
    } catch (err) {
      rows.push({ path, ok: false, detail: `مش قادر أحمّل ${path}.` });
    }
  }
  return { id: 'docs', ok: rows.every((r) => r.ok), rows };
}

// The decision log lives in code; a count of zero is the only thing that can go wrong without a test.
export function checkAdr(adrs = ADRS) {
  return { id: 'adr', ok: Array.isArray(adrs) && adrs.length > 0, count: adrs.length, detail: adrs.length ? `${adrs.length} قرار مسجّل.` : 'مفيش قرارات هندسية مسجّلة.' };
}

export async function checkAll(store, { version, base = '' } = {}) {
  const version_ = checkKnowledge(store);
  const docs = await checkDocs(version, { base });
  const adr = checkAdr();
  const items = [version_, { ...docs, detail: docs.rows.map((r) => r.detail).join(' · ') }, adr];
  return { items, stale: items.filter((i) => !i.ok).length };
}
