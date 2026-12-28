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

## API: الصلاحيات على جداول الـAPI

الفانكشن `pixexls-api` بتشتغل بمفتاح service role. أي جدول بتعمله من SQL Editor لازم تدّي الصلاحية صريح:

```sql
grant select, insert, update on public.pixexls_api_docs to service_role;
```

من غيرها `docs.list` / `docs.save` بيرجّعوا `500 queryFailed: permission denied for table pixexls_api_docs`، وباقي الأفعال (`ping` · `geometry` · `layout` · `diagnose` · `report`) شغالة — يعني العطل بيبان في فعل واحد بس.

## إدارة التوكنات: فانكشن `pixexls-admin`

الكود في `supabase/functions/pixexls-admin/index.ts`. محتاج خطوتين على السيرفر (مرة واحدة):

1. **سر الإدارة**: Edge Functions → Secrets → أضف `PIXEXLS_ADMIN_SECRET` بقيمة طويلة عشوائية.
2. **النشر**: Edge Functions → Deploy a new function → الاسم `pixexls-admin` → الصق الملف → Deploy.

بعد كده، من التطبيق: الإعدادات → API → «إدارة التوكنات»: اكتب السر، اسم الوكيل، الصلاحيات والسقف، واضغط «اعمل توكن». التوكن بيظهر **مرة واحدة** (الداتابيز بتخزن الـhash بس) والسر مابيتحفظش في المتصفح.

الفحص المحلي: `node tests/e2e149.mjs` — بيغطي اللوحة كلها بسيرفر واقف مكان الفانكشن (السر في الهيدر، مفيش تخزين، الأخطاء مفهومة).
