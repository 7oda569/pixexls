// Writes docs/USER-GUIDE.md from js/engines/user-guide.js, so the guide in the app and the guide in
// the repo are the same text. Run: node scripts/make-user-guide.mjs
import { writeFileSync } from 'node:fs';
import { GUIDE_SECTIONS, GUIDE_TOPICS } from '../js/engines/user-guide.js';

const lines = [
  '# دليل المستخدم — Pixexls',
  '',
  'الدليل ده بيتولّد من نفس البيانات اللي اللوحة جوه البرنامج بتقراها (`js/engines/user-guide.js`)،',
  'فأي تعديل بيتعمل في مكان واحد. لتحديثه: `node scripts/make-user-guide.mjs`.',
  ''
];
for (const sec of GUIDE_SECTIONS) {
  const topics = GUIDE_TOPICS.filter((t) => t.section === sec.id);
  if (!topics.length) continue;
  lines.push(`## ${sec.ar} · ${sec.en}`, '');
  for (const tp of topics) {
    lines.push(`### ${tp.ar}`, '');
    (tp.arSteps || []).forEach((s, i) => lines.push(`${i + 1}. ${s}`));
    lines.push('');
  }
}
writeFileSync(new URL('../docs/USER-GUIDE.md', import.meta.url), lines.join('\n'), 'utf8');
console.log(`docs/USER-GUIDE.md written · ${GUIDE_TOPICS.length} topics in ${GUIDE_SECTIONS.length} sections`);
