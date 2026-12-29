// Developer guide (req. 143/262), kept next to the user guide so the in-app documentation center has
// both audiences in one place. Every path and command here is checked against the repository.
import { GUIDE_SECTIONS, matchesQuery } from './user-guide.js';

export const DEV_SECTIONS = [
  { id: 'arch', ar: 'البنية', en: 'Architecture' },
  { id: 'ui', ar: 'الواجهة', en: 'Interface' },
  { id: 'data', ar: 'البيانات', en: 'Data' },
  { id: 'test', ar: 'الاختبارات', en: 'Testing' },
  { id: 'ship', ar: 'البناء والنشر', en: 'Build and deploy' }
];

export const DEV_TOPICS = [
  {
    id: 'dev-layout', section: 'arch', ar: 'فين إيه في المشروع', en: 'Where things live',
    arSteps: [
      '`js/core/` الحالة والأساسيات: `store.js` (المستند والاختيار والتراجع)، `history.js`، `i18n.js`، `idb.js`، `status.js` (رقم النسخة وقوايم الميزات).',
      '`js/engines/` كل المنطق اللي مش ليه علاقة بالـDOM: المستند، التصدير، التحليل، الفرش، التخطيط، الهجرات، الإضافات… وكل واحد ليه اختبار وحدة أو E2E.',
      '`js/ui/` الواجهة: `app-ui.js` (الشريط واللوحات)، `canvas-view.js` (الرسم والتفاعل)، `shell.js` (الدوك والحالة)، و`js/ui/sheets/` لوحة لكل ملف.',
      '`index.html` فيه الهيكل بس؛ الشغل كله في `js/`.'
    ],
    enSteps: [
      '`js/core/` holds state and primitives: `store.js` (document, selection, undo), `history.js`, `i18n.js`, `idb.js`, `status.js` (version and feature lists).',
      '`js/engines/` is all logic that does not touch the DOM: document model, export, analysis, brushes, layout, migrations, plugins. Each has unit or E2E coverage.',
      '`js/ui/` is the interface: `app-ui.js` (rail and panels), `canvas-view.js` (drawing and input), `shell.js` (dock and state), and `js/ui/sheets/` with one file per panel.',
      '`index.html` only carries the shell; everything runs from `js/`.'
    ]
  },
  {
    id: 'dev-panel', section: 'ui', ar: 'إضافة لوحة جديدة', en: 'Adding a panel',
    arSteps: [
      'اعمل ملف في `js/ui/sheets/` يرجّع `{ title, html, bind }` — `bind` بيربط الأزرار وياخد عنصر اللوحة.',
      'صدّره من أحد `pack1..4.js` (أو استورده مباشرة) وزوّد `case` في `sheetFor()` في `app-ui.js`، وسطر في `MENU_ITEMS`.',
      'أي معرّف في اللوحة لازم يكون فريد على مستوى الصفحة كلها — استخدم بادئة زي `slx-`؛ الاختبار `tests/e2e262.mjs` بيفحص كل اللوحات.',
      'لو اللوحة بتفشل في التجهيز، حدود الأخطاء بتعرض رسالة جوّاها بدل لوحة فاضية (`showPanelError`).'
    ],
    enSteps: [
      'Add a file in `js/ui/sheets/` returning `{ title, html, bind }`; `bind` wires the buttons and receives the panel element.',
      'Export it from one of `pack1..4.js` (or import it directly), add a `case` in `sheetFor()` in `app-ui.js`, and a line in `MENU_ITEMS`.',
      'Every id must be unique across the whole page — prefix them (like `slx-`). `tests/e2e262.mjs` checks every panel.',
      'A panel that throws shows an in-panel message instead of an empty sheet (`showPanelError`).'
    ]
  },
  {
    id: 'dev-store', section: 'data', ar: 'المستند والتراجع', en: 'The document and undo',
    arSteps: [
      'أي تغيير بيعدّل `store.doc` وبيتنهي بـ`store.commit(label)` — وده اللي بيعمل خطوة تراجع واحدة.',
      '`modelDoc()` في `document-engine.js` هو قايمة الحقول اللي بتتحفظ وبتدخل لقطات التراجع؛ أي حقل جديد لازم يتضاف هناك وفي `validateDocument`.',
      'مثال من الواقع: `resizeBase` و`layer.base` كانوا بره `modelDoc` فكانوا بيضيعوا مع أول تراجع.',
      '`validateDocument` بيشغّل الهجرات (`doc-migrations.js`) قبل الفحص، فملف قديم بيفتح بدل ما يترفض.'
    ],
    enSteps: [
      'Any change mutates `store.doc` and ends with `store.commit(label)` — that is what makes one undo step.',
      '`modelDoc()` in `document-engine.js` is the whitelist of saved fields and undo snapshots; a new field must be added there and in `validateDocument`.',
      'Real example: `resizeBase` and `layer.base` were outside `modelDoc`, so the first undo dropped them.',
      '`validateDocument` runs the migrations (`doc-migrations.js`) before checking, so an old file opens instead of being rejected.'
    ]
  },
  {
    id: 'dev-test', section: 'test', ar: 'إضافة اختبار', en: 'Adding a test',
    arSteps: [
      'اختبارات المتصفح في `tests/e2eNNN.mjs` بـpuppeteer-core على Chrome المثبّت (`/opt/google/chrome/chrome`)، وبتشتغل محليًا وعلى المنشور بـ`BASE=https://7oda569.github.io/pixexls`.',
      'كل فحص بيطبع `PASS`/`FAIL` بالعربي وبيخرج بكود غير صفر لو فيه فشل — والنتيجة في آخر سطر `N/M passed`.',
      'اختبارات الوحدة في `tests/unit-*.mjs` للمنطق اللي مش محتاج DOM (التخطيط، الهجرات).',
      'قاعدة: الفحص لازم يقيس اللي المستخدم بيشوفه. لو بتختبر زرار، اضغطه من الواجهة مش بـ`querySelector` جوّا اللوحة — كده اتكشف تعارض `sl-apply`.'
    ],
    enSteps: [
      'Browser tests live in `tests/e2eNNN.mjs` using puppeteer-core against installed Chrome (`/opt/google/chrome/chrome`), locally and against the deployed site with `BASE=https://7oda569.github.io/pixexls`.',
      'Every check prints PASS/FAIL and the process exits non-zero on failure; the last line is `N/M passed`.',
      'Unit tests live in `tests/unit-*.mjs` for logic that needs no DOM (layout, migrations).',
      'Rule: a check must measure what the user sees. Test a button by clicking it through the UI, not with `querySelector` scoped inside the panel — that is how the `sl-apply` clash stayed hidden.'
    ]
  },
  {
    id: 'dev-ship', section: 'ship', ar: 'البناء والنشر', en: 'Build and deploy',
    arSteps: [
      '`npm run build` بيبني بـesbuild إلى `js/build/` (splitting، والملفات متتبعة في الريبو).',
      'ارفع رقم النسخة في `js/core/status.js` **و**`sw.js` مع بعض، وبعد التعديل اعمل `touch` للملفين قبل `git add` — تعديل بنفس الطول ممكن git ما يشوفهوش.',
      'بعد الرفع استنى ~٩٠ ثانية واقرا الرقم من `js/core/status.js` على الموقع قبل ما تقول إن النسخة وصلت.',
      'الموقع GitHub Pages من فرع `main`؛ الـservice worker بيخزّن الهيكل، فأي نسخة جديدة بتوصل للمستخدم بإشعار مش بتحديث قسري.'
    ],
    enSteps: [
      '`npm run build` bundles with esbuild into `js/build/` (splitting; the output is committed).',
      'Bump the version in `js/core/status.js` **and** `sw.js` together, and `touch` both before `git add` — a same-length edit can be invisible to git.',
      'After pushing, wait ~90s and read the version from `js/core/status.js` on the live site before claiming it shipped.',
      'The site is GitHub Pages from `main`; the service worker caches the shell, so a new version reaches users as an offer, not a forced reload.'
    ]
  }
];

export function searchDevGuide(query) {
  const q = String(query || '').trim();
  if (!q) return DEV_TOPICS.slice();
  return DEV_TOPICS.filter((tp) => matchesQuery([tp.ar, tp.en, ...(tp.arSteps || []), ...(tp.enSteps || [])].join(' '), q));
}

export function devTopicsInSection(sectionId) {
  return DEV_TOPICS.filter((tp) => tp.section === sectionId);
}

export { GUIDE_SECTIONS };
