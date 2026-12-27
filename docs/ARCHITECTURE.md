# ARCHITECTURE — كيف مبني Pixexls

## المبدأ
المحركات منفصلة عن بعضها بواجهات واضحة، والواجهة لا تلمس البكسل: هي بتنادي `Store` والـ`Store` بينادي المحركات.
كل تعديل يمر من نقطة واحدة (`Store.commit`) فالسجل والحفظ التلقائي وإعادة الرسم بيحصلوا مع بعض.

```
UI (js/ui)  ──▶  Store (js/core/store.js)  ──▶  Engines (js/engines)
   ▲                     │
   └──── EventBus ◀──────┘        History · Autosave · IndexedDB
```

## المحركات وحدودها
| المحرك | الملف | مسؤوليته | لا يعرف عن |
|---|---|---|---|
| Document Engine | `engines/document-engine.js` | نموذج المستند، المقاسات، التحقق، التسلسل | الواجهة، البكسل |
| Layer Engine | `engines/layer-engine.js` | إنشاء/ترتيب/نسخ الطبقات وخصائصها | كيف تُرسم |
| Paint Engine | `engines/paint-engine.js` | تنفيذ عمليات الرسم وإعادة بنائها | السجل، الواجهة |
| Selection Engine | `engines/selection-engine.js` | مسارات التحديد (مستطيل/حر) | الطبقات |
| Color Engine | `engines/color-engine.js` | تعديلات البكسل (سطوع/تباين/تشبع/Hue/Levels/Curves) | مصدر الصورة |
| Text Engine | `engines/text-engine.js` | تخطيط النص العربي/RTL والرسم | الطبقات |
| Shape Engine | `engines/shape-engine.js` | رسم الأشكال | الطبقات |
| Render Engine | `engines/render-engine.js` | تركيب الطبقات (تحويل + شفافية + بلند) | الواجهة |
| Export Engine | `engines/export-engine.js` | تسطيح المستند وتصدير PNG/JPG + مصغرات | الواجهة |
| Storage Engine | `engines/storage-engine.js` | IndexedDB، الحفظ التلقائي، قائمة المشاريع | الرسم |

## نموذج البيانات
```js
doc = { version, id, name, width, height, background: 'transparent'|'color',
        backgroundColor, layers: [Layer], activeLayerId, createdAt, updatedAt }

Layer = { id, name, type: 'raster'|'text'|'shape', visible, locked, opacity, blend,
          x, y, rotation, scaleX, scaleY, adjust, w, h, ...بيانات النوع }

raster.ops = [ {type:'brush'|'eraser', color, size, hardness, opacity, points[]}
             | {type:'image', src, x, y, w, h} | {type:'clear'} ]
text  = { text, font, size, color, align, direction, lineHeight }
shape = { shape:'rect'|'ellipse'|'line', fill, stroke, strokeWidth, radius }
adjust = { brightness, contrast, saturation, hue, levels, curves }
```

## خط الأنابيب (Pipeline)
1. **رسم:** كل ضربة فرشاة تُرسم فورًا على كانفس الطبقة (تحديث لحظي)، وتُسجَّل كعملية في `layer.ops`.
2. **إعادة البناء:** التراجع/الفتح يعيد تشغيل `ops` من الصفر — فالرسم غير مُدمِّر.
3. **اللون:** `adjust` تُطبَّق على نسخة من كانفس الطبقة وتُخزَّن في كاش (مفتاحه إصدار الرسم + مفتاح المحتوى + قيم التعديل).
4. **التركيب:** `render-engine` يرسم الطبقات بالترتيب مع التحويل حول مركز الطبقة، والشفافية، والبلند.
5. **العرض:** كانفس العرض بمقاس المستند، والزوم والتحريك بيحصلوا بـ CSS transform على الغلاف (رسم نقي بمقاس المستند).
6. **التصدير:** نفس مسار التركيب بمقاس ١:١ ثم `toBlob`.

## التراجع (Undo/Redo)
`History` بيخزّن لقطة JSON كاملة للمستند (بدون كانفسات) لكل عملية، بحد ٦٠ خطوة.
اللقطات منسوخة نسخًا عميقًا، فالعمليات الجديدة لا تلمس اللقطات القديمة.

## الحفظ المحلي
IndexedDB (`pixexls/projects`) — كل مشروع سجل فيه: الاسم، المقاس، التاريخ، مصغّر، وبيانات المستند.
حفظ تلقائي بعد ٩٠٠ms من آخر تعديل، مع مؤشر «بيتحفظ…/محفوظ»، واسترجاع آخر مشروع عند الفتح.

## نقاط التوسّع (للمراحل الجاية)
- محرك جديد = ملف في `engines/` + تسجيله في `render-engine.layerBitmap` (نوع طبقة جديد).
- محرك تصدير جديد = دالة في `export-engine` + زرار في لوحة المستند.
- أداة جديدة = عنصر في `TOOLS` + فرع في `canvas-view.onDown`.
- لغة جديدة = قاموس في `core/i18n.js`.
