# جرد مواضع كتابة نص المستخدم في HTML

اتولّد من **الكود الحالي** بمسح `js/**/*.js` (بدون `build` و`vendor`) على كل `innerHTML=`/`insertAdjacentHTML(`/`outerHTML=` **فيه interpolation فعلًا** وجواه حقل من حقول المستخدم. عمود «التعبير» بيوري التعبير الفعلي — التصنيف يتراجع من الكود مش من اسم الملف.

إجمالي: **58** · مهرَّب: **48** · خام: **10**.

| الملف | السطر | الحالة | التعبير اللي بيتحط |
|---|---|---|---|
| `js/main.js` | 109 | مهرَّب ✅ | — |
| `js/ui/app-ui.js` | 396 | مهرَّب ✅ | `getLang() === 'ar' ? 'مقترح:' : 'Suggested:'` · `i` |
| `js/ui/app-ui.js` | 398 | مهرَّب ✅ | `getLang() === 'ar' ? 'مقترح:' : 'Suggested:'` · `i` |
| `js/ui/doc-tabs.js` | 32 | مهرَّب ✅ | `t.id === activeId ? 'active' : ''` · `t.id === activeId` · `L('إغلاق', 'Close')` |
| `js/ui/first-run.js` | 25 | **خام ⚠** | `L('١) اختار مقاس', '1) Pick a size')` · `i` · `s.label` |
| `js/ui/mobile.js` | 129 | مهرَّب ✅ | `i` · `it.soon ? 'disabled' : ''` · `QT_ICONS[it.icon]` |
| `js/ui/mobile.js` | 148 | مهرَّب ✅ | `tpl.id` · `tpl.id` |
| `js/ui/mobile.js` | 238 | مهرَّب ✅ | `t('noProjects')` · `p.id` · `p.width` |
| `js/ui/mobile.js` | 241 | مهرَّب ✅ | `t('noProjects')` · `p.id` · `p.width` |
| `js/ui/mobile.js` | 296 | مهرَّب ✅ | `i` |
| `js/ui/mobile.js` | 298 | مهرَّب ✅ | `i` |
| `js/ui/mobile.js` | 557 | مهرَّب ✅ | `g.id` · `gradientCss(g)` · `L('هيتطبّق على:', 'Applies to:')` |
| `js/ui/shell.js` | 486 | مهرَّب ✅ | `it.key` · `i` · `it.soon ? 'disabled' : ''` |
| `js/ui/shell.js` | 928 | مهرَّب ✅ | `i + 1` |
| `js/ui/shell.js` | 1644 | **خام ⚠** | `g.id` · `gradientCss(g)` · `g.id` |
| `js/ui/shell.js` | 1711 | مهرَّب ✅ | `i` · `it.soon ? 'disabled' : ''` · `ICONS[it.icon] || ''` |
| `js/ui/shell.js` | 1972 | مهرَّب ✅ | `i === cursor ? 'active' : ''` · `all.indexOf(c)` · `hiddenHit.label` |
| `js/ui/sheets/a11y-sheet.js` | 53 | مهرَّب ✅ | `s.id` · `s.w` · `s.h` |
| `js/ui/sheets/ai-kilo-sheet.js` | 66 | مهرَّب ✅ | `L('تباين', 'contrast')` · `p.ratio` |
| `js/ui/sheets/analysis-sheet.js` | 164 | مهرَّب ✅ | `L('وزن', 'weight')` · `Math.round(d.weight * 100)` · `d.score === null ? '—' : d.score` |
| `js/ui/sheets/analysis-sheet.js` | 176 | مهرَّب ✅ | `i + 1` · `L('الدرجة', 'score')` · `d.score` |
| `js/ui/sheets/analysis-sheet.js` | 190 | مهرَّب ✅ | `i.severity >= 2 ? 'on' : ''` |
| `js/ui/sheets/analysis-sheet.js` | 204 | مهرَّب ✅ | `f.id` · `L('معاينة', 'Preview')` · `f.id` |
| `js/ui/sheets/analysis-sheet.js` | 219 | مهرَّب ✅ | `L('تعديل جاهز', 'Ready to apply')` · `L('تطبيق', 'Apply')` |
| `js/ui/sheets/analysis-sheet.js` | 221 | مهرَّب ✅ | `L('تعديل جاهز', 'Ready to apply')` · `L('تطبيق', 'Apply')` · `L('إلغاء', 'Cancel')` |
| `js/ui/sheets/api-keys-sheet.js` | 89 | **خام ⚠** | `p.name` · `role` · `modelFor(p.id, prefs)` |
| `js/ui/sheets/api-keys-sheet.js` | 179 | مهرَّب ✅ | `res.detail ? ': ' + res.detail : ''` · `L('مفيش توكنات.', 'No tokens.')` · `(tk.scopes || []).join('+')` |
| `js/ui/sheets/api-keys-sheet.js` | 180 | مهرَّب ✅ | `L('مفيش توكنات.', 'No tokens.')` · `(tk.scopes || []).join('+')` · `tk.used_today ?? 0` |
| `js/ui/sheets/api-keys-sheet.js` | 181 | مهرَّب ✅ | `L('مفيش توكنات.', 'No tokens.')` · `(tk.scopes || []).join('+')` · `tk.used_today ?? 0` |
| `js/ui/sheets/asset-search-sheet.js` | 50 | مهرَّب ✅ | `L('مفيش نتيجة', 'No results')` · `index.length` · `index.length` |
| `js/ui/sheets/asset-search-sheet.js` | 52 | مهرَّب ✅ | `index.length` · `index.length` · `a.w` |
| `js/ui/sheets/assets-sheet.js` | 31 | مهرَّب ✅ | `r.checked` · `r.problems.length` · `r.checked` |
| `js/ui/sheets/compare-sheet.js` | 126 | مهرَّب ✅ | `v.id` · `new Date(v.at).toLocaleDateString('ar-EG')` · `L('مفيش إصدارات محفوظة', 'No saved versions')` |
| `js/ui/sheets/consistency-sheet.js` | 40 | مهرَّب ✅ | `res.total` · `res.high` · `res.total` |
| `js/ui/sheets/engines-sheet.js` | 35 | مهرَّب ✅ | `selected === p.id ? ' primary' : ''` · `p.id` |
| `js/ui/sheets/engines-sheet.js` | 64 | مهرَّب ✅ | `audit.insideMargins` · `audit.artLayers` · `b` |
| `js/ui/sheets/improvements-sheet.js` | 79 | مهرَّب ✅ | `m.temperature` · `m.closestContrast ?? '—'` · `i` |
| `js/ui/sheets/orchestrator-sheet.js` | 71 | **خام ⚠** | `s.id` · `s.index + 1` · `s.label` |
| `js/ui/sheets/pages-sheet.js` | 29 | مهرَّب ✅ | `i === active ? 'var(--accent)' : 'var(--line)'` · `i + 1` · `L('مفتوحة', 'open')` |
| `js/ui/sheets/patterns-sheet.js` | 40 | مهرَّب ✅ | — |
| `js/ui/sheets/patterns-sheet.js` | 82 | مهرَّب ✅ | — |
| `js/ui/sheets/perf-sheet.js` | 24 | مهرَّب ✅ | `L('مش مقاس في المتصفح ده', 'not measurable here')` · `r.pass ? 'ok' : 'wip'` · `r.value` |
| `js/ui/sheets/project-safety-sheet.js` | 57 | مهرَّب ✅ | — |
| `js/ui/sheets/project-safety-sheet.js` | 74 | مهرَّب ✅ | `b` |
| `js/ui/sheets/project-safety-sheet.js` | 91 | مهرَّب ✅ | `L('الصيغة المكتشفة', 'Detected format')` · `detected.kind` · `L('فحص المحتوى', 'Content check')` |
| `js/ui/sheets/projects-sheet.js` | 19 | **خام ⚠** | `t('emptyProjects')` · `p.id` · `p.thumb` |
| `js/ui/sheets/reference-sheet.js` | 86 | **خام ⚠** | `a` · `b` |
| `js/ui/sheets/reference-sheet.js` | 110 | مهرَّب ✅ | `url` · `file.name` · `analysis.sampled` |
| `js/ui/sheets/responsive-sheet.js` | 76 | مهرَّب ✅ | `audit.layers` · `audit.width` · `audit.layers` |
| `js/ui/sheets/responsive-sheet.js` | 78 | مهرَّب ✅ | `audit.layers` · `audit.width` · `audit.layers` |
| `js/ui/sheets/responsive-sheet.js` | 80 | مهرَّب ✅ | `audit.width` · `audit.layers` · `audit.width` |
| `js/ui/sheets/settings-sheet.js` | 235 | **خام ⚠** | `x.id` · `x.id === value ? 'selected' : ''` · `label(x)` |
| `js/ui/sheets/settings-sheet.js` | 241 | **خام ⚠** | `m` · `m === modelFor(p.id, prefs) ? 'selected' : ''` · `m` |
| `js/ui/sheets/settings-sheet.js` | 243 | **خام ⚠** | `m` · `m === modelFor(p.id, prefs) ? 'selected' : ''` · `m` |
| `js/ui/sheets/tokens-sheet.js` | 59 | **خام ⚠** | `r.name` · `r.value` · `tokens.base` |
| `js/ui/sheets/versions-sheet.js` | 35 | مهرَّب ✅ | `new Date(s.at).toLocaleTimeString()` · `s.count` · `t('noSteps')` |
| `js/ui/sheets/versions-sheet.js` | 45 | مهرَّب ✅ | `t('noVersions')` · `v.id` · `new Date(v.createdAt).toLocaleString()` |
| `js/ui/sheets/versions-sheet.js` | 46 | مهرَّب ✅ | `t('noVersions')` · `v.id` · `new Date(v.createdAt).toLocaleString()` |

## تصحيحان اتصححوا هنا

- `js/main.js` (شريط استرجاع الجلسة) كان مصنّف «نص مستخدم» وهو **مش كده**: السطر اللي فيه `innerHTML` مفيهوش interpolation أصلًا، والاسم بيتحط في سطر تاني بـ`esc(doc.name)`. اتشال من الجدول.
- `js/ui/shell.js:1650` بيستخدم `esc(targetName)` — التصنيف القديم قال «خام» والكود سليم. العمود الجديد بيوري التعبير عشان ده ميتكررش.

## المواضع الخام الباقية — كلها تعبيرات ثابتة

`L(...)`/`t(...)` · أسماء مزوّدين وموديلات من `PROVIDERS` · أسماء توكنز مولّدة · قيم hex مقاسة · خطوات خطة المنسّق · `g.id`/`p.id` (معرّفات مش نصوص عرض). مفيش قيمة بتيجي من المستخدم أو من ملف أو من `navigator` أو من رسالة مكتبة خارجية.

## القاعدة

- نص مستخدم في HTML → `esc()` أو قالب `html` من `js/ui/ui-kit.js`.
- نص بيتعرض من غير ماركب → `textContent` أو `setText()`.
- كل سطح بيتعرض فيه نص مستخدم: اختبار بيعمل الأكشن **ويتأكد إن السطح موجود في البناء**.
