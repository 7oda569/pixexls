// The status docs drifted from the code: rows said "Not Started" for Boolean paths, the video
// editor, MCP and the API-keys panel while each of them had a passing test. This check reads
// docs/STATUS.md and refuses that combination, so the honest «لسه» list cannot hide a shipped
// feature again.
import fs from 'node:fs';

const results = [];
const check = (n, p, d = '') => { results.push({ name: n, pass: p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
// Evidence cells usually name a test without the extension ("e2e146: ١٦ فحص"), so match both.
const TEST_REF = /(e2e\d+|mcp-protocol)(?:\.mjs)?/g;
const norm = (ref) => (ref.endsWith('.mjs') ? ref : `${ref}.mjs`);
// "Not Started" plus a test reference is a contradiction. «لسه» with a test reference is not:
// that is the honest shape for a partly-built feature, and it must carry a written reason.
const lies = (row) => /^Not Started/.test(row[2]) && !!(row[3] || '').match(TEST_REF);
const unreasoned = (row) => /^«لسه»/.test(row[2]) && (row[3] || '').replace(/[—\s]/g, '').length < 8;

const md = fs.readFileSync('docs/STATUS.md', 'utf8');
const rows = md.split('\n').filter((l) => l.trim().startsWith('|')).map((l) => l.split('|').map((c) => c.trim()));
// rows[0] is the header, rows[1] the --- separator; keep only real rows with a status cell
// split('|') on "| feature | status | evidence |" leaves an empty first and last cell, so the
// columns are c[1] = feature, c[2] = status, c[3] = evidence.
const table = rows.filter((c) => c.length >= 5 && c[1] && c[2] && !/^-+$/.test(c[2]) && c[2] !== 'الحالة');

// Proof the detector works: the row that was actually wrong before this file existed.
const SAMPLE = ['', 'عمليات Boolean على المسارات', 'Not Started', '—', ''];
const SAMPLE_BAD = ['', 'عمليات Boolean على المسارات', 'Not Started', 'e2e146: ١٦ فحص', ''];
check('الفحص بيمسك الحالة اللي كانت غلط فعلًا', !lies(SAMPLE) && lies(SAMPLE_BAD), 'صف «لسه» بدليل = مرفوض');

const notStarted = table.filter((c) => /^Not Started|^«لسه»/.test(c[2]));
const lyingRows = notStarted.filter(lies);
check('مفيش صف «Not Started» ومعاه ملف اختبار', lyingRows.length === 0,
  lyingRows.slice(0, 3).map((c) => c[1].slice(0, 40)).join(' | ') || `${notStarted.length} صف «لسه»`);

const bareOpen = table.filter(unreasoned);
check('كل صف «لسه» مكتوب جنبه سبب مش شرطة', bareOpen.length === 0,
  bareOpen.slice(0, 3).map((c) => c[1].slice(0, 40)).join(' | ') || `${notStarted.length} صف`);

const verified = table.filter((c) => /Verified/.test(c[2]));
const noEvidence = verified.filter((c) => !c[3] || c[3] === '—');
check('كل صف Verified وراه دليل مكتوب', noEvidence.length === 0,
  noEvidence.slice(0, 3).map((c) => c[0].slice(0, 40)).join(' | ') || `${verified.length} صف Verified`);

const refs = [...new Set(table.flatMap((c) => (c[3] || '').match(TEST_REF) || []))].map(norm);
const missingFiles = refs.filter((f) => !fs.existsSync(`tests/${f}`));
check('كل ملف اختبار مذكور في STATUS موجود فعلًا', missingFiles.length === 0,
  missingFiles.join(', ') || `${refs.length} ملف`);

// The in-app list is the one the user reads in «عن البرنامج», so it is checked here too.
const { NOT_YET, PHASE1_FEATURES } = await import('../js/core/status.js');
const shippedIds = new Set(PHASE1_FEATURES.map((f) => f.id));
const needIds = ['ocr', 'pdf-vector', 'bg-model'];
const missingIds = needIds.filter((id) => !shippedIds.has(id));
check('المزايا اللي نزلت ومش في القايمة القديمة بقت في قايمة «متاح»', missingIds.length === 0, missingIds.join(', ') || needIds.join(' · '));

const staleNotYet = NOT_YET.filter((n) => /^OCR|^PDF نص متجه|^إزالة خلفية بموديل/.test(n.trim()));
check('«لسه» مافيهاش OCR ولا PDF متجه ولا موديل خلفية', staleNotYet.length === 0, staleNotYet.join(' | ') || `${NOT_YET.length} بند`);

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
