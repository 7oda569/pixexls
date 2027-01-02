// Documentation hub (req. 251 · 261 · 262 · 265 · 390): the documents that already live in the repo,
// read from the published site at open time. The numbers shown are parsed out of the files themselves,
// so a doc that changes changes the panel — nothing here is a copy typed into the code.

export const DOCS = [
  { id: 'requirements', path: 'docs/REQUIREMENTS.md', item: '251', cat: 'product', ar: 'متطلبات المنتج', en: 'Product requirements' },
  { id: 'roadmap', path: 'docs/ROADMAP.md', item: '265', cat: 'product', ar: 'خريطة الطريق', en: 'Product roadmap' },
  { id: 'status', path: 'docs/STATUS.md', item: '261', cat: 'product', ar: 'حالة المنتج', en: 'Product status' },
  { id: 'limits', path: 'docs/LIMITS.md', item: '261', cat: 'product', ar: 'الحدود المعروفة', en: 'Known limits' },
  { id: 'security', path: 'docs/SECURITY.md', item: '261', cat: 'product', ar: 'الأمان', en: 'Security' },
  { id: 'threat', path: 'docs/THREAT-MODEL.md', item: '254', cat: 'product', ar: 'نموذج التهديد', en: 'Threat model' },
  { id: 'cost', path: 'docs/COST-MODEL.md', item: '255', cat: 'product', ar: 'نموذج التكلفة', en: 'Cost model' },
  { id: 'capacity', path: 'docs/CAPACITY.md', item: '256', cat: 'dev', ar: 'خطة السعة', en: 'Capacity' },
  { id: 'release', path: 'docs/RELEASE.md', item: '258', cat: 'dev', ar: 'إدارة الإصدار', en: 'Release management' },
  { id: 'data', path: 'docs/DATA-ARCHITECTURE.md', item: '253', cat: 'dev', ar: 'معمارية البيانات', en: 'Data architecture' },
  { id: 'support', path: 'docs/SUPPORT.md', item: '263', cat: 'product', ar: 'الدعم وحلقة التغذية الراجعة', en: 'Support and feedback' },
  { id: 'beta', path: 'docs/BETA-UAT.md', item: '259', cat: 'product', ar: 'البيتا واختبار القبول', en: 'Beta and acceptance' },
  { id: 'help', path: 'docs/HELP.md', item: '390', cat: 'help', ar: 'مركز المساعدة', en: 'Help center' },
  { id: 'architecture', path: 'docs/ARCHITECTURE.md', item: '262', cat: 'dev', ar: 'المعمارية', en: 'Architecture' },
  { id: 'api', path: 'docs/API.md', item: '262', cat: 'dev', ar: 'الواجهة البرمجية', en: 'API' },
  { id: 'publicApi', path: 'docs/PUBLIC-API.md', item: '262', cat: 'dev', ar: 'الواجهة العامة', en: 'Public API' },
  { id: 'devGuide', path: 'docs/DEV-GUIDE.md', item: '262', cat: 'dev', ar: 'دليل المطوّر', en: 'Developer guide' },
  { id: 'testing', path: 'docs/TESTING.md', item: '262', cat: 'dev', ar: 'الاختبار', en: 'Testing' },
  { id: 'deployment', path: 'docs/DEPLOYMENT.md', item: '262', cat: 'dev', ar: 'النشر', en: 'Deployment' },
  { id: 'adr', path: 'docs/adr/README.md', item: '266', cat: 'dev', ar: 'قرارات الهندسة', en: 'Architecture decisions' }
];

export const CATEGORIES = [
  { id: 'product', ar: 'المنتج', en: 'Product' },
  { id: 'help', ar: 'المساعدة', en: 'Help' },
  { id: 'dev', ar: 'المطوّرون', en: 'Developers' }
];

// One document, split on its `##` headings. The first block (before any heading) becomes «نظرة عامة».
export function parseSections(md, { overview = 'نظرة عامة' } = {}) {
  const text = String(md || '');
  const parts = text.split(/^##\s+/m);
  const out = [];
  const head = parts.shift() || '';
  const clean = (s) => s.replace(/^#\s+.*$/m, '').trim();
  if (clean(head)) out.push({ title: overview, body: clean(head) });
  for (const part of parts) {
    const nl = part.indexOf('\n');
    const title = (nl === -1 ? part : part.slice(0, nl)).trim();
    const body = (nl === -1 ? '' : part.slice(nl + 1)).trim();
    if (title) out.push({ title, body });
  }
  return out;
}

// Requirement rows are `| 251 | Title | Status |`; the status vocabulary is the file's own.
export function parseRequirementStats(md) {
  const rows = String(md || '').split('\n').filter((l) => /^\|\s*\d+\s*\|/.test(l));
  const by = new Map();
  for (const row of rows) {
    const cells = row.split('|').map((c) => c.trim()).filter((c) => c !== '');
    const status = cells[cells.length - 1] || '—';
    by.set(status, (by.get(status) || 0) + 1);
  }
  return { total: rows.length, by: [...by.entries()].sort((a, b) => b[1] - a[1]) };
}

// A short excerpt around the first hit, so a result shows why it matched.
export function excerpt(body, query, size = 140) {
  const text = String(body || '').replace(/\s+/g, ' ').trim();
  const at = text.toLowerCase().indexOf(String(query || '').toLowerCase());
  if (at === -1) return text.slice(0, size);
  const from = Math.max(0, at - 40);
  return `${from > 0 ? '…' : ''}${text.slice(from, from + size)}${text.length > from + size ? '…' : ''}`;
}

// Search across the loaded documents. Every hit names its document and section, so nothing is quoted
// without saying where it came from.
export function searchDocs(loaded, query, limit = 40) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  const hits = [];
  for (const doc of loaded || []) {
    for (const section of doc.sections || []) {
      const hay = `${section.title}\n${section.body}`.toLowerCase();
      if (!hay.includes(q)) continue;
      hits.push({ docId: doc.id, doc: doc.title, section: section.title, text: excerpt(section.body, q), inTitle: section.title.toLowerCase().includes(q) });
    }
  }
  return hits.sort((a, b) => Number(b.inTitle) - Number(a.inTitle)).slice(0, limit);
}

// Reads every document in parallel; a document that fails is reported as failed, never as empty.
export async function loadDocs({ docs = DOCS, base = '' } = {}) {
  const results = await Promise.all(docs.map(async (d) => {
    try {
      const res = await fetch(`${base}${d.path}?v=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return { ...d, ok: false, reason: `HTTP ${res.status}` };
      const text = await res.text();
      if (!text.trim()) return { ...d, ok: false, reason: 'empty' };
      return { ...d, ok: true, text, sections: parseSections(text), stats: d.id === 'requirements' ? parseRequirementStats(text) : null };
    } catch (err) {
      return { ...d, ok: false, reason: String(err && err.message ? err.message : err).slice(0, 80) };
    }
  }));
  return results;
}
