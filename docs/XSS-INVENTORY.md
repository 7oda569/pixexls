# جرد مواضع كتابة نص المستخدم في HTML

اتولّد آليًا بمسح `js/**/*.js` (بدون `build` و`vendor`) على كل `innerHTML=` و`insertAdjacentHTML(` و`outerHTML=` اللي جواهم حقل من حقول المستخدم: اسم مستند · اسم طبقة · اسم إضافة/وصفها/إصدارها · اسم ملف · عنوان · ملاحظة.

إجمالي المواضع اللي بتلمس نص مستخدم: **55** — مهرَّب: **31** · خام: **24**.

| الملف | السطر | الحالة |
|---|---|---|
| `js/main.js` | 108 | **خام ⚠** |
| `js/main.js` | 137 | **خام ⚠** |
| `js/ui/app-ui.js` | 394 | مهرَّب ✅ |
| `js/ui/app-ui.js` | 396 | مهرَّب ✅ |
| `js/ui/doc-tabs.js` | 32 | مهرَّب ✅ |
| `js/ui/first-run.js` | 25 | **خام ⚠** |
| `js/ui/mobile.js` | 129 | مهرَّب ✅ |
| `js/ui/mobile.js` | 148 | مهرَّب ✅ |
| `js/ui/mobile.js` | 238 | مهرَّب ✅ |
| `js/ui/mobile.js` | 241 | مهرَّب ✅ |
| `js/ui/mobile.js` | 296 | **خام ⚠** |
| `js/ui/mobile.js` | 298 | **خام ⚠** |
| `js/ui/mobile.js` | 557 | **خام ⚠** |
| `js/ui/shell.js` | 481 | مهرَّب ✅ |
| `js/ui/shell.js` | 923 | مهرَّب ✅ |
| `js/ui/shell.js` | 1639 | مهرَّب ✅ |
| `js/ui/shell.js` | 1706 | مهرَّب ✅ |
| `js/ui/shell.js` | 1943 | مهرَّب ✅ |
| `js/ui/sheets/a11y-sheet.js` | 53 | مهرَّب ✅ |
| `js/ui/sheets/ai-kilo-sheet.js` | 66 | مهرَّب ✅ |
| `js/ui/sheets/analysis-sheet.js` | 163 | **خام ⚠** |
| `js/ui/sheets/analysis-sheet.js` | 175 | **خام ⚠** |
| `js/ui/sheets/analysis-sheet.js` | 189 | **خام ⚠** |
| `js/ui/sheets/analysis-sheet.js` | 203 | **خام ⚠** |
| `js/ui/sheets/analysis-sheet.js` | 218 | **خام ⚠** |
| `js/ui/sheets/analysis-sheet.js` | 220 | **خام ⚠** |
| `js/ui/sheets/api-keys-sheet.js` | 87 | **خام ⚠** |
| `js/ui/sheets/api-keys-sheet.js` | 177 | **خام ⚠** |
| `js/ui/sheets/api-keys-sheet.js` | 178 | **خام ⚠** |
| `js/ui/sheets/api-keys-sheet.js` | 179 | **خام ⚠** |
| `js/ui/sheets/asset-search-sheet.js` | 50 | مهرَّب ✅ |
| `js/ui/sheets/asset-search-sheet.js` | 52 | مهرَّب ✅ |
| `js/ui/sheets/assets-sheet.js` | 31 | مهرَّب ✅ |
| `js/ui/sheets/compare-sheet.js` | 124 | **خام ⚠** |
| `js/ui/sheets/consistency-sheet.js` | 39 | **خام ⚠** |
| `js/ui/sheets/engines-sheet.js` | 35 | مهرَّب ✅ |
| `js/ui/sheets/engines-sheet.js` | 64 | مهرَّب ✅ |
| `js/ui/sheets/orchestrator-sheet.js` | 70 | **خام ⚠** |
| `js/ui/sheets/pages-sheet.js` | 27 | **خام ⚠** |
| `js/ui/sheets/patterns-sheet.js` | 40 | مهرَّب ✅ |
| `js/ui/sheets/project-safety-sheet.js` | 57 | مهرَّب ✅ |
| `js/ui/sheets/project-safety-sheet.js` | 91 | مهرَّب ✅ |
| `js/ui/sheets/projects-sheet.js` | 22 | مهرَّب ✅ |
| `js/ui/sheets/reference-sheet.js` | 110 | مهرَّب ✅ |
| `js/ui/sheets/responsive-sheet.js` | 43 | مهرَّب ✅ |
| `js/ui/sheets/responsive-sheet.js` | 76 | مهرَّب ✅ |
| `js/ui/sheets/responsive-sheet.js` | 78 | مهرَّب ✅ |
| `js/ui/sheets/responsive-sheet.js` | 80 | مهرَّب ✅ |
| `js/ui/sheets/settings-sheet.js` | 235 | **خام ⚠** |
| `js/ui/sheets/settings-sheet.js` | 241 | **خام ⚠** |
| `js/ui/sheets/settings-sheet.js` | 243 | **خام ⚠** |
| `js/ui/sheets/tokens-sheet.js` | 59 | **خام ⚠** |
| `js/ui/sheets/versions-sheet.js` | 35 | مهرَّب ✅ |
| `js/ui/sheets/versions-sheet.js` | 45 | مهرَّب ✅ |
| `js/ui/sheets/versions-sheet.js` | 46 | مهرَّب ✅ |

## القاعدة اللي بتمنع التكرار

- أي نص مستخدم بيتكتب في HTML يعدّي على `esc()` أو قالب `html` من `js/ui/ui-kit.js` (بيهرّب كل قيمة تلقائيًا، و`raw()` للقطع الموثوقة بس).
- أي نص بيتعرض في مكان مش محتاج ماركب (سجل، رسالة، عنوان خلية) يتكتب بـ`textContent` أو `setText()`.
- `tests/e2e302.mjs` بيعمل الأكشن الأول (تثبيت إضافة، تشغيلها، إعادة تسمية طبقة، تعديل ملاحظة) وبعدين بيفحص — مش بيفحص اللوحة وهي ساكنة.
