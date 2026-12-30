# LICENSES

| المكوّن | الترخيص | ملاحظة |
|---|---|---|
| كود Pixexls | MIT (شوف `LICENSE`) | ملك محمود حسين / 7oda569 |
| خطوط Google Fonts (Cairo, Tajawal, Almarai, Noto Kufi Arabic, Reem Kufi, Amiri) | SIL Open Font License 1.1 | تُحمَّل من CDN جوجل، مش مضمّنة |
| puppeteer-core (dev فقط) | Apache-2.0 | مش بيتشحن مع الموقع |
| Chrome (بيئة الاختبار) | بروبريتاري | اختبار فقط |
| **`@ffmpeg/core` 0.13.0** (نواة ffmpeg.wasm) — `js/vendor/ffmpeg/core/` | **GPL-2.0-or-later** | **بيتشحن مع الموقع** لتصدير MP4. الترخيص متأكد من سجل npm للحزمة. نص الترخيص والكود المصدري المطابق: <https://github.com/ffmpegwasm/ffmpeg.wasm> · الحزمة: <https://www.npmjs.com/package/@ffmpeg/core> |
| `kilo-client.js` — `js/vendor/kilo-client.js` | كود داخلي للمشروع (مكتوب مع المشروع) | مش مكتبة خارجية ولا فيه كود منسوخ |

## نص الترخيص الكامل — `@ffmpeg/core` (GPL-2.0-or-later)

نص رخصة GNU General Public License الإصدار ٢ كامل مضمّن في الريبو:
[`docs/licenses/ffmpeg-GPL-2.0.txt`](./licenses/ffmpeg-GPL-2.0.txt) — منسوخ حرفيًا من <https://www.gnu.org/licenses/old-licenses/gpl-2.0.txt>، ٣٣٨ سطر، بصمته `sha256 edaef632cbb643e4e7a221717a6c441a4c1a7c918e6e4d56debc3d8739b233f6`.

## عرض المصدر المطابق (written offer)

**المكوّن:** `@ffmpeg/core` الإصدار ٠٫١٣٫٠ — النسخة الرسمية المنشورة على npm، **غير معدّلة**.
**الكود المصدري المطابق:** <https://github.com/ffmpegwasm/ffmpeg.wasm> على وسم `v0.13.0` (مصدر الغلاف والبناء)، ومصدر ffmpeg نفسه: <https://ffmpeg.org/download.html>.
**مكان الملفات عندنا:** `js/vendor/ffmpeg/core/` (ملفات البناء زي ما هي من الحزمة، من غير أي تعديل).

## المكوّن ده منفصل

ffmpeg مكوّن منفصل بيتوزّع بترخيصه الخاص: ملفاته لوحدها في `js/vendor/ffmpeg/core/`، وبيتحمّل وقت الحاجة كملف مستقل جوه Web Worker، ومش متعدّل. كود Pixexls هو كود المشروع نفسه ومكتوب من الصفر — مش جزء من مكوّن ffmpeg ومش مبني على كوده.

> **مش استشارة قانونية.** اللي فوق وصف لحقيقة الملفات والتراخيص في الريبو. القرار النهائي (نضمّن نص GPL والكود المصدري زي ما هو متعمول دلوقتي، ولا نستبدل النواة ببناء LGPL) لصاحب المنتج.

كل الكود المكتوب من الصفر في هذا الريبو. لا يوجد كود منسوخ من أي منتج تجاري.
