# DEPENDENCIES

## وقت التشغيل (في المتصفح)
**صفر مكتبات.** كل حاجة Canvas API وWeb APIs قياسية:
IndexedDB · Canvas 2D · Pointer Events · File/Blob · localStorage (لغة + آخر مشروع).

الخطوط من Google Fonts (CDN): Cairo · Tajawal · Almarai · Noto Kufi Arabic · Reem Kufi · Amiri — رخصة OFL.
لو النت قطع، المتصفح بيرجع لخط النظام والعربي لسه بيتكتب صح.

## للتطوير فقط
| الحزمة | الغرض | الترخيص |
|---|---|---|
| puppeteer-core | تشغيل اختبارات E2E | Apache-2.0 |

## ما تم تجنّبه عن قصد
أطر عمل (React/Vue) ومكتبات رسم خارجية — لتقليل الحجم والمخاطر، وولأن Canvas المباشر أدق في التحكم بالبكسل.
