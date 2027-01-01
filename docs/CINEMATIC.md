# الاستوديو السينمائي — أداة مستقلة جوه بيكسلز

**مسجّلة في سجل الأدوات** (`SHEETS` في `js/ui/app-ui.js` + قائمة `shell.js`) وبتفتح من القائمة → «الاستوديو السينمائي».
**مفيش موديل ومفيش مفتاح في أي جزء منها**؛ الجزء اللي محتاج موديل بيقوله «محتاج مفتاح مجاني» بدل ما يخترع نتيجة.

## الأجزاء

| الجزء | الحالة | الاختبار |
|---|---|---|
| ١ — مدير المراجع بالأدوار | ✅ **0.149.07** | `e2e435` ١٥/١٥ |
| ٢ — مكتبة المعرفة (١٢ صيغة · ١١ جانر) | ✅ **0.149.08** | `e2e436` ١١/١١ |
| ٣ — مولّد الاتجاهات (٣–٥ اتجاهات مختلفة) | ✅ **0.149.09** | `e2e437` ١١/١١ |
| ٤ — بنّاء البرومبت + تقييم ١٢ معيار + النقل للمحرر | ✅ **0.149.10** | `e2e438` ١٦/١٦ |

## الجزء ١: مدير المراجع

- **٩ أدوار**: شخصية · وش/هوية · زي · خلفية · إضاءة · لون · تكوين · تايبوغرافي · ستايل.
- **الصورة من غير دور مرفوضة** (`needsRole`) — الاستوديو مش بيفترض إن المرجع يتنسخ.
- **الترتيب له معنى**: أول مرجع لأي دور هو الأساسي.
- **ميزانية ٦MB** لكل المجموعة على الجهاز، والرفض بيقول الرقم بدل ما يمسح صورة في صمت.
- **«الناقص»**: البانل بيقول أنهي أدوار مفيش لها مرجع، عشان الأجزاء الجاية تطلب اللي ناقص بدل ما تخترع.

## مكتبة المرجع بتاعت المستخدم (`js/engines/design-references.js`)

١٠ مراجع من حساب Pinterest بتاعه (تصدير ٣١ ديسمبر)، كل واحد بمصدره ولينكه و«بيوضح إيه». **الأوزان محسوبة من القائمة نفسها**، مش مكتوبة بإيد:

مساحة سلبية **٧** · تايبوغرافي **٦** · تباين **٦** · تسلسل **٦** · عمق **٥** · لون **٤** · توازن **٤** · إضاءة ٣.

دي **ذوقه الحقيقي**، فأي تقييم جاي لازم يوزن على الأساس ده — والتايبوغرافي العربي بطل الكادر مش عنصر ثانوي.


## The prompt now follows the shared pack (0.149.30)

`buildPrompt()` keeps its old shape — seven sections, the format's own ratio and exclusions, one
`why` line per decision — but it no longer carries its own rules:

- **Budget** comes from `docs/prompt-pack.json` (`promptSkeleton.lengthBudget`): the Worker accepts
  350–900 characters, Pollinations 300–700. A provider entry here that carries no limit now inherits
  the pack's, so the two paths cannot drift apart.
- **Lint** is the pack's own check (`lintPrompt`), and its findings land in `why` next to every other
  decision. An Arabic word, an overrun, or a request the model cannot honour is said out loud.

The builder behind the panel (`js/engines/prompt-builder.js`) is the same engine the sheet
«بناء البرومبت» uses: idea in Arabic or English, a ready brief, a ratio, the place the design needs
empty, and one line per section saying where it came from.
