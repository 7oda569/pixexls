# DEPLOYMENT

## المكان الحالي
- الريبو: https://github.com/7oda569/pixexls
- الموقع: https://7oda569.github.io/pixexls/ (GitHub Pages، فرع `main`، مجلد الجذر)

## النشر من جديد
```bash
git clone https://github.com/7oda569/pixexls.git
cd pixexls
# عدّل الملفات
git add -A && git commit -m "وصف التغيير"
git push
```
GitHub Pages بيبني تلقائيًا خلال دقيقة تقريبًا.

## ملاحظات
- الموقع ملفات ثابتة: مفيش build ولا خطوة تجميع. أي تعديل في `index.html`/`css`/`js` بيظهر مباشرة.
- `.nojekyll` موجود عشان GitHub Pages ما يشغّلش Jekyll على الملفات.
- المسارات نسبية بالكامل، فالموقع شغال تحت أي sub-path (زي `/pixexls/`).
- مفيش متغيرات بيئة ولا أسرار مطلوبة للتشغيل.
