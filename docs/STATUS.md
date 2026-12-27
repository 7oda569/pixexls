# STATUS — حالة كل ميزة

الحالات: Not Started · In Progress · Implemented · Tested · Verified

| الميزة | الحالة | الاختبار |
|---|---|---|
| مستند جديد + مقاسات جاهزة/مخصص + خلفية | Verified | e2e: new document preset 1080×1920 |
| طبقات: إضافة/حذف/نسخ/ترتيب بالسحب | Verified | e2e2: drag reorder, panel list |
| إخفاء/قفل/شفافية/١٢ بلند مود | Verified | e2e: visibility toggle |
| تراجع وإعادة (٦٠ خطوة) | Verified | e2e: undo/redo stroke |
| فرشاة (حجم/صلابة/شفافية/لون) | Verified | e2e: brush stroke op |
| ممحاة | Verified | e2e2: paint=255 → erase=0 |
| تحديد مستطيل + حر + تحديد الكل + قص الرسم | Verified | e2e: clipped stroke · e2e2: lasso path |
| تحديد متقدم: جديد / إضافة / طرح (even-odd) | Verified | e2e10: ثقب مطروح + منطقة مضافة |
| نص عربي RTL + خطوط عربية + محاذاة/اتجاه | Verified | e2e: Arabic layer · e2e2: 29,475 glyph px |
| أشكال: مستطيل/دايرة/خط | Verified | e2e: shape layer 352×235 |
| قطارة | Verified | e2e: picks #ff0000 painted pixel |
| تحريك/تحجيم/تدوير الطبقة | Verified | e2e: rotation=30° |
| سطوع/تباين/تشبع/Hue | Verified | e2e: contrast=40 |
| Levels | Verified | e2e2: rendered pixels changed |
| Curves (منحنى تفاعلي) | Verified | e2e2: control point added, pixels changed |
| استيراد PNG/JPG/WEBP | Verified | e2e2: 240×160 image layer |
| تصدير PNG | Verified | e2e: 64KB blob |
| تصدير JPG بجودة | Verified | e2e: 18KB blob |
| حفظ IndexedDB + حفظ تلقائي + استرجاع | Verified | e2e: reload restores · e2e2: autosave record |
| عربي/إنجليزي + RTL | Verified | e2e: dir flips to ltr |
| تكبير/تصغير/ملاءمة العرض | Verified | e2e: 0.34 → 0.43 |
| واجهة موبايل بدون تجاوز أفقي | Verified | e2e2: scrollWidth 390 = clientWidth 390 |
| إزالة الخلفية (من نقطة أو من الحواف + نعومة) | Verified | e2e3: corner 255→40 والمادة فضلت |
| ماسك لكل طبقة (فرشاة تُظهر/ممحاة تُخفي، عكس، تصفير، حذف) | Verified | e2e3: يخفي المتلوّن فقط + العكس |
| ماسك محفوظ مع المشروع | Verified | e2e3: reload وفيه ماسك وفلاتر |
| فلاتر: بلور · شارب · توهج · حبيبات · فينييت | Verified | e2e3: البكسل بيتغير فعلًا |
| موشن بلور (بزاوية) + تدرّج خريطة (لونين) | Verified | e2e8: ٦ فحوص |
| تقليل التشويش (median ٣×٣) + وضوح Clarity | Verified | e2e11: sd ٧٤→٣٠ ثم ٣٠→٥٤ |
| قص المستند على التحديد (مع إزاحة كل الطبقات) | Verified | e2e11: 1080→402 وتراجع بيرجّع المقاس |
| تصحيح المنظور (سحب ٤ أركان + homography) | Verified | e2e13: ٨ فحوص + بكسلات في الأركان |
| ٤ قوالب جاهزة (اقتباس/ستوري إعلان/بوست بسيط/يوتيوب) بطبقات حقيقية | Verified | e2e12: ٩ فحوص |
| تصدير PSD بطبقات (اسم/شفافية/بلند/إخفاء + أسماء عربية) | Verified | e2e4: 3 طبقات مقروءة بـparser + RLE |
| تصدير SVG (أشكال ونص متجه + صور مضمّنة) | Verified | e2e4 + رندر فعلي في Chrome |
| تصدير PDF صفحة للطباعة | Verified | e2e4 + pdfinfo/pdftoppm (غير فارغة) |
| عمليات Boolean على المسارات | Not Started | — |
| فيديو/أنيميشن/3D | Not Started | — |
| وكلاء ذكاء اصطناعي | Not Started | — |
| حسابات/سحابة/تعاون | Not Started | — |
| إضافات/متاجر | Not Started | — |
| تصدير SVG بيطلع الأشكال بدون تأثيرات الطبقة (ظل/حدود/توهج) — معروف ومقصود حاليًا | Known limit | e2e17 |

**النتيجة:** ٢٨٧ فحص End-to-End ناجح من ٢٨٧ (Chrome، مقاس ٣٩٠×٨٤٤).
| سجل الإصدارات: حفظ نسخة باسم + قائمة + استرجاع + حذف (بتفضل بعد إعادة التحميل) | Verified | e2e15: ١٣ فحص |
| مجموعات طبقات: فولدر جديد، نقل طبقة لمجموعة، إخفاء/طيّ المجموعة، تغيير الاسم، فك المجموعة، وحفظها مع المشروع | Verified | e2e16: ١٦ فحص |
| تأثيرات الطبقة: ظل + حدود + توهج (غير مدمّرة، بتظهر في التصدير) | Verified | e2e17: ١٤ فحص |
| ختم النسخ + معالجة البقع: تحديد مصدر، نسخ بإزاحة، معالجة بقع بمتوسط المحيط، حجم/صلابة/شفافية، حفظ وتراجع | Verified | e2e18: ١٣ فحص |
| تحويلات اللوحة: تغيير المقاس (± تحجيم المحتوى)، تدوير ٩٠° يمين/شمال، قلب أفقي/رأسي | Verified | e2e19: ١٣ فحص |
| تحديد متعدد للطبقات + محاذاة (٦ اتجاهات) + توزيع متساوي + تحريك المجموعة مع بعض | Verified | e2e20: ١٢ فحص |
| نص: تباعد حروف + تباعد أسطر + محاذاة رأسية (فوق/وسط/تحت) | Verified | e2e21: ١٠ فحوص |
| شبكة + محاذاة للشبكة (على العرض فقط، مش في التصدير) | Verified | e2e22: ١٠ فحوص |
| بحث الطبقات بالاسم + فلاتر سريعة (مخفية/مقفولة/نصوص/أشكال/صور/Smart) بعدّادات | Verified | e2e23: ١١ فحص |
| لوكات جاهزة (٦ لوكات: دافي/بارد/باهت/أبيض وأسود/فينتاج/سينمائي) + إلغاء اللوك | Verified | e2e24: ١٠ فحوص |
| ملف مشروع محمول: تصدير/فتح .pixexls.json مع تحقق من الملف | Verified | e2e25: ١٣ فحص |
| شل الواجهة الجديد (قوائم/شريط أدوات/ريل/لوحات/شريط حالة) | Verified | e2e26: ١٩ فحص |
| لوحة طبقات مربوطة في الشل الجديد (بحث/فلاتر/ترتيب/تحديد متعدد) | Verified | e2e23 + e2e26 |
| لوحة الخصائص (مقاس/مكان/دوران/شفافية) | Verified | e2e26 |
| لوحة اللون والعينات | Verified | e2e26 |
| قنوات (Channels) | Not Started — «قريبًا» في الواجهة | — |
| مسارات (Paths panel) | Not Started — «قريبًا» | — |
| الخط الزمني / أنيميشن / فيديو | Not Started — «قريبًا» | — |
| مساعد AI | Not Started — «قريبًا» | — |
| إضافات (Plugins) | Not Started — «قريبًا» | — |
| مشاركة (Share) | Not Started — «قريبًا» | — |
| 3D Model · Edit Video (أدوات سريعة) | Not Started — «قريبًا» | — |
