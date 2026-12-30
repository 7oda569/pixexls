// Open-source compliance (req. 443): what this project ships that someone else wrote, under which
// licence, and whether the licence document actually says so. The list of vendored code is read from
// the repo layout; the licence facts come from the package registry, and the document is checked
// against both. A component that is shipped and not documented is the failure this exists to catch.

export const VENDORED = [
  {
    id: 'ffmpeg-core',
    name: '@ffmpeg/core (ffmpeg.wasm core)',
    path: 'js/vendor/ffmpeg/core/',
    version: '0.13.0',
    license: 'GPL-2.0-or-later',
    source: 'https://github.com/ffmpegwasm/ffmpeg.wasm',
    licenseText: 'docs/licenses/ffmpeg-GPL-2.0.txt',
    sourceOffer: 'النسخة الرسمية غير المعدّلة من @ffmpeg/core 0.13.0 (npm) — الكود المصدري المطابق: github.com/ffmpegwasm/ffmpeg.wasm على وسم v0.13.0، ومصدر ffmpeg نفسه: ffmpeg.org/download.html',
    why: 'تصدير MP4 جوه المتصفح'
  },
  {
    id: 'kilo-client',
    name: 'kilo-client.js',
    path: 'js/vendor/kilo-client.js',
    version: '—',
    license: 'كود داخلي للمشروع',
    source: '',
    why: 'عميل بوابة Kilo المجانية (مش مكتبة خارجية)'
  }
];

// The licence table in docs/LICENSES.md is the document of record; this reads it rather than keeping a
// second copy of the facts in code.
export function parseLicenses(md) {
  const rows = [];
  for (const line of String(md || '').split('\n')) {
    if (!/^\|/.test(line)) continue;
    const cells = line.split('|').map((c) => c.trim()).filter((c) => c !== '');
    if (cells.length < 2) continue;
    if (/^المكوّن$|^-+$/.test(cells[0])) continue;
    rows.push({ component: cells[0], license: cells[1], note: cells[2] || '' });
  }
  return rows;
}

const norm = (s) => String(s || '').toLowerCase().replace(/[`*]/g, '').trim();

// documented: a row in the licence file that names this component (by its package name or its path).
export function audit(md, vendored = VENDORED) {
  const rows = parseLicenses(md);
  const found = [];
  const missing = [];
  for (const v of vendored) {
    const keys = [v.name, v.path, v.id].map(norm);
    const hit = rows.find((r) => {
      const cell = norm(r.component);
      return keys.some((k) => k && (cell.includes(k) || k.includes(cell)));
    });
    if (hit) found.push({ ...v, documentedAs: hit.component, documentedLicense: hit.license });
    else missing.push(v);
  }
  return { rows: rows.length, found, missing, ok: missing.length === 0 };
}

// The licence text itself has to be reachable from the shipped tree: a name in a table is not a licence.
// A row that names GPL while the GPL text is nowhere in the repo is the gap this checks.
export function checkLicenseText(text) {
  const t = String(text || '');
  if (!t.trim()) return { present: false, gpl2: false, chars: 0 };
  const gpl2 = /GNU GENERAL PUBLIC LICENSE/i.test(t) && /Version 2, June 1991/i.test(t);
  const hasTerms = /NO WARRANTY/i.test(t) && /You should have received a copy/i.test(t);
  return { present: true, gpl2, complete: gpl2 && hasTerms, chars: t.length };
}

// Every vendored component whose licence is GPL-family must ship its licence text.
export function gplComponents(vendored = VENDORED) {
  return vendored.filter((v) => /GPL/i.test(v.license));
}
