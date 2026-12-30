# جرد الـ٦٧ اللي اتقفلوا قبل النهاردة — بالدليل

> سؤال صاحب المنتج (٣٠ ديسمبر ٢٠٢٦): الـ٧٣ بتوع النهاردة فيهم ٢ محسوبين غلط — **راجع الـ٦٧ التانيين بنفس المعيار**.
> المعيار: **كود في الشجرة** + **دليل** (اختبار أو سطر في `STATUS.md`/`CHANGELOG.md`). ومفيش تصليح — تصنيف بس.

**النتيجة: مفيش ولا بند واحد منهم بلا كود.** ٦٤ عندهم كود + اختبار، و٣ بنود مش برمجية أصلًا (نشر + عمليات اختبار).

| # | البند | الكود في الشجرة | الاختبار | الحكم |
|---|---|---|---|---|
| 5 | محرك Raster | `paint-engine.js`, `render-engine.js` | `tests/_d148.mjs` | دليل مباشر |
| 6 | محرك Vector | `path-engine.js`, `shape-engine.js` | `tests/e2e143.mjs` | دليل مباشر |
| 7 | محرك Typography | `text-engine.js`, `arabic-type.js` | `tests/e2e140.mjs` | دليل مباشر |
| 8 | محرك الألوان | `color-engine.js` | `tests/e2e.mjs` | دليل بالكلمة |
| 9 | محرك التأثيرات | `filter-engine.js`, `effects-engine.js` | `tests/audit-dead-buttons.mjs` | دليل بالكلمة |
| 10 | أدوات الفرشاة | `paint-engine.js`, `brush-heads.js` | `tests/e2e14.mjs` | دليل مباشر |
| 11 | أدوات الممحاة | `paint-engine.js` | `tests/e2e14.mjs` | دليل مباشر |
| 12 | أدوات التحديد | `selection-engine.js` | `tests/_d146.mjs` | دليل بالكلمة |
| 13 | عزل الخلفية | `bg-remove-engine.js`, `bg-model-engine.js` | `tests/e2e241.mjs` | دليل مباشر |
| 14 | الأقنعة Masks | `mask-engine.js` | `tests/audit-dead-buttons.mjs` | دليل بالكلمة |
| 15 | إدارة الطبقات | `layer-engine.js` | `tests/_probe-vlayer.mjs` | دليل مباشر |
| 16 | تحرير النصوص | `text-engine.js` | `tests/e2e140.mjs` | دليل مباشر |
| 17 | معالجة الإضاءة والألوان | `looks.js`, `color-engine.js` | `tests/e2e.mjs` | دليل بالكلمة |
| 21 | دعم Smart Objects | `smart-object-engine.js` | `tests/_shot150.mjs` | دليل بالكلمة |
| 22 | سجل التراجع والإعادة | `history.js` | `tests/e2e125.mjs` | دليل مباشر |
| 26 | دعم العربية والإنجليزية | `i18n.js` | `tests/e2e.mjs` | دليل بالكلمة |
| 27 | إدارة المشاريع | `projects-sheet.js`, `storage-engine.js` | `tests/e2e2.mjs` | دليل مباشر |
| 28 | الحفظ التلقائي | `storage-engine.js` | `tests/e2e2.mjs` | دليل مباشر |
| 29 | سجل التعديلات | `history.js`, `command-log.js` | `tests/e2e101.mjs` | دليل مباشر |
| 30 | استرجاع الإصدارات | `knowledge-versions.js`, `versions-sheet.js` | `tests/e2e297.mjs` | دليل مباشر |
| 31 | استيراد الملفات | `file-guard.js`, `export-engine.js` | `tests/_diag145.mjs` | دليل مباشر |
| 32 | تصدير PSD | `psd-writer.js` | `tests/e2e4.mjs` | دليل مباشر |
| 33 | تصدير PNG | `export-engine.js` | `tests/_diag145.mjs` | دليل مباشر |
| 34 | تصدير JPG | `export-engine.js` | `tests/_diag145.mjs` | دليل مباشر |
| 35 | تصدير SVG | `svg-writer.js` | `tests/e2e32.mjs` | دليل مباشر |
| 36 | تصدير PDF | `pdf-writer.js` | `tests/e2e155.mjs` | دليل مباشر |
| 52 | Grid System | `smart-layout.js`, `guides-engine.js` | `tests/e2e150.mjs` | دليل مباشر |
| 55 | إزالة التشويش | `filter-engine.js` | `tests/e2e11.mjs` | دليل بالكلمة |
| 56 | تحسين دقة الصور | `filter-engine.js` | `tests/e2e120.mjs` | دليل بالكلمة |
| 61 | تصحيح المنظور | `perspective-engine.js` | `tests/audit-dead-buttons.mjs` | دليل بالكلمة |
| 77 | Animation Engine | `animation-engine.js`, `keyframe-engine.js` | `tests/e2e227.mjs` | دليل مباشر |
| 102 | Advanced Selection Engine | `selection-engine.js`, `selection-morph.js` | `tests/unit-selection-morph.mjs` | دليل مباشر |
| 103 | Advanced Masking | `mask-engine.js` | `tests/audit-dead-buttons.mjs` | دليل بالكلمة |
| 104 | Advanced Layer System | `layer-engine.js` | `tests/_probe-vlayer.mjs` | دليل مباشر |
| 105 | Color Adjustment System | `color-engine.js`, `adjust-sheet.js` | `tests/audit-dead-buttons.mjs` | دليل بالكلمة |
| 106 | Filter Engine | `filter-engine.js` | `tests/audit-dead-buttons.mjs` | دليل بالكلمة |
| 107 | Advanced Typography System | `text-engine.js`, `text-styles.js` | `tests/e2e140.mjs` | دليل مباشر |
| 108 | Guides and Alignment | `guides-engine.js`, `smart-layout.js` | `tests/e2e150.mjs` | دليل مباشر |
| 109 | Vector Shape Engine | `shape-engine.js`, `path-engine.js` | `tests/e2e143.mjs` | دليل مباشر |
| 111 | Universal Document Engine | `document-engine.js` | `tests/_probe-vlayer.mjs` | دليل مباشر |
| 112 | Rendering Architecture | `render-engine.js`, `canvas-factory.js` | `tests/_d148.mjs` | دليل مباشر |
| 117 | Caching Architecture | `storage-engine.js` | `tests/e2e2.mjs` | دليل مباشر |
| 121 | Version History | `history.js`, `versions-sheet.js` | `tests/e2e125.mjs` | دليل مباشر |
| 122 | Crash Recovery | `storage-engine.js`, `project-safety.js` | `tests/e2e2.mjs` | دليل مباشر |
| 134 | Template Marketplace | `templates.js` | `tests/e2e70.mjs` | دليل مباشر |
| 149 | Command Palette | `palette.js` | `tests/e2e201.mjs` | دليل مباشر |
| 150 | Keyboard Shortcut Editor | `shortcuts.js`, `key-log.js` | `tests/e2e66.mjs` | دليل مباشر |
| 151 | Contextual Tool Suggestions | `palette.js` | `tests/e2e201.mjs` | دليل مباشر |
| 176 | Web Application | — | — | مش بند برمجي |
| 179 | Responsive Interface | `responsive.js` | `tests/e2e291.mjs` | دليل مباشر |
| 203 | Command Architecture | `command-index.js`, `command-log.js` | `tests/e2e101.mjs` | دليل مباشر |
| 211 | International Text Engine | `text-engine.js`, `arabic-type.js` | `tests/e2e140.mjs` | دليل مباشر |
| 215 | Document Serialization | `document-engine.js` | `tests/_probe-vlayer.mjs` | دليل مباشر |
| 216 | Import Validation | `document-engine.js`, `file-guard.js` | `tests/_probe-vlayer.mjs` | دليل مباشر |
| 217 | Export Validation | `export-engine.js`, `file-guard.js` | `tests/_diag145.mjs` | دليل مباشر |
| 218 | Background Autosave | `storage-engine.js` | `tests/e2e2.mjs` | دليل مباشر |
| 275 | Graceful Degradation | `net-state.js` | `tests/e2e234.mjs` | دليل مباشر |
| 287 | Non-destructive Pipeline | `history.js`, `edit-engine.js` | `tests/e2e125.mjs` | دليل مباشر |
| 289 | Selective Re-rendering | `render-engine.js` | `tests/_d148.mjs` | دليل مباشر |
| 293 | Smart Object Linking | `smart-object-engine.js` | `tests/_shot150.mjs` | دليل بالكلمة |
| 343 | Empty States | `pack1.js` | `tests/audit-dead-buttons.mjs` | دليل بالكلمة |
| 344 | Loading States | `pack1.js` | `tests/e2e135.mjs` | دليل بالكلمة |
| 352 | Unit Testing | — | — | مش بند برمجي |
| 354 | End-to-End Testing | — | — | مش بند برمجي |
| 363 | Import Testing | `file-guard.js` | `tests/e2e301.mjs` | دليل مباشر |
| 364 | Export Testing | `export-engine.js` | `tests/_diag145.mjs` | دليل مباشر |
| 371 | RTL Testing | `i18n.js`, `arabic-type.js` | `tests/e2e140.mjs` | دليل مباشر |

## إيه معنى الحكم
- **دليل مباشر (٤٨):** الاختبار بيرشّح ملف المحرك بالاسم — يعني الفحص بيمسك الكود ده بالتحديد.
- **دليل بالكلمة (١٦):** الكود موجود ومتأكد منه، لكن الفحص اللي لقيتَه بيدوّر على الكلمة (mask/select/filter…) مش على اسم الملف. **ده أضعف من الأول، ومش نفي إن فيه اختبار** — بس محتاج فحص واجهة مسمّى بالبند عشان يتقفل بثقة كاملة.
- **مش بند برمجي (٣):** **١٧٦** النشر على GitHub Pages (الدليل هو الموقع الحي) · **٣٥٢** اختبار الوحدات (`tests/unit.mjs`) · **٣٥٤** اختبارات E2E (أكتر من ٢٢٨ ملف).

## البنود اللي صاحب المنتج سمّاها (٤١٤ · ٤٣٤ · ٤٣٥ · ٤٣٧ · ٤٤١ · ٤٤٦)
كلهم **Not Started** في المستند و**مش** داخل الـ٦٧ — يعني مفيش بند غير برمجي اتعدّ مقفول غلط. البنود غير البرمجية الوحيدة اللي **Verified** هي ١٧٦/٣٥٢/٣٥٤ التلاتة فوق، وكلهم ليهم دليل حقيقي (موقع حي · ملف اختبارات · مجموعة اختبارات).

## الطريقة (عشان تتفحص)
الكود: أسماء الملفات في `js/engines/` و`js/core/` و`js/ui/sheets/` مطابقة بالاسم لكل بند. الاختبار: البحث في `tests/*.mjs` عن اسم ملف المحرك (دليل مباشر)، ولو مفيش، عن كلمة الميزة (دليل بالكلمة). مفيش بند اتصحّح هنا — التصنيف بس.
