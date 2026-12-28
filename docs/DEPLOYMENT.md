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

## إدارة التوكنات: دوال SQL (الطريق الشغال)

الفانكشن `pixexls-admin` مش منشورة، والبديل الشغال أحسن: **٥ دوال `security definer`** في الداتابيز بينادي عليها التطبيق عبر PostgREST بالمفتاح publishable — مفيش نشر ولا service role في المتصفح.

```sql
-- ١) تحقق من السر
create or replace function public.pixexls_admin_check(p_secret text)
returns boolean language plpgsql security definer set search_path = public as $fn$
declare h text;
begin
  select value into h from public.pixexls_config where key = 'admin_secret_hash';
  if h is null then return false; end if;
  return h = public.pixexls_api_make_hash(p_secret);
end $fn$;

-- ٢) حفظ السر أول مرة (٢٤ حرف على الأقل، ومحدش يغيّره بعد كده)
create or replace function public.pixexls_admin_set_secret(p_secret text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
begin
  if length(coalesce(p_secret,'')) < 24 then return jsonb_build_object('ok', false, 'error', 'weakSecret'); end if;
  if exists (select 1 from public.pixexls_config where key = 'admin_secret_hash') then
    return jsonb_build_object('ok', false, 'error', 'secretAlreadySet');
  end if;
  insert into public.pixexls_config(key, value) values ('admin_secret_hash', public.pixexls_api_make_hash(p_secret));
  return jsonb_build_object('ok', true);
end $fn$;

-- ٣) إنشاء توكن (بيرجع البلاين مرة واحدة؛ المخزّن الـhash بس)
create or replace function public.pixexls_admin_create_token(p_secret text, p_name text, p_scopes text[] default array['read','analyse'], p_limit int default 200)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare v_token text; v_id uuid; v_scopes text[];
begin
  if not public.pixexls_admin_check(p_secret) then return jsonb_build_object('ok', false, 'error', 'unauthorized'); end if;
  if coalesce(trim(p_name),'') = '' then return jsonb_build_object('ok', false, 'error', 'nameRequired'); end if;
  v_scopes := coalesce((select array_agg(s) from unnest(coalesce(p_scopes, array['read','analyse'])) s where s in ('read','analyse','write')), array['read']);
  v_token := 'pxa_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.pixexls_api_tokens(agent_name, token_hash, scopes, daily_limit)
    values (left(trim(p_name),60), public.pixexls_api_make_hash(v_token), v_scopes, greatest(1, least(100000, coalesce(p_limit,200))))
    returning id into v_id;
  return jsonb_build_object('ok', true, 'token', v_token, 'id', v_id, 'scopes', v_scopes);
end $fn$;

-- ٤) عرض التوكنات
create or replace function public.pixexls_admin_list_tokens(p_secret text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare out jsonb;
begin
  if not public.pixexls_admin_check(p_secret) then return jsonb_build_object('ok', false, 'error', 'unauthorized'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'agent_name', agent_name, 'scopes', scopes, 'daily_limit', daily_limit, 'used_today', used_today, 'revoked', revoked, 'created_at', created_at) order by created_at desc), '[]'::jsonb)
    into out from public.pixexls_api_tokens;
  return jsonb_build_object('ok', true, 'tokens', out);
end $fn$;

-- ٥) إلغاء توكن
create or replace function public.pixexls_admin_revoke_token(p_secret text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $fn$
begin
  if not public.pixexls_admin_check(p_secret) then return jsonb_build_object('ok', false, 'error', 'unauthorized'); end if;
  update public.pixexls_api_tokens set revoked = true where id = p_id;
  return jsonb_build_object('ok', true, 'revoked', p_id);
end $fn$;

grant execute on function public.pixexls_admin_set_secret(text) to anon, authenticated;
grant execute on function public.pixexls_admin_create_token(text, text, text[], int) to anon, authenticated;
grant execute on function public.pixexls_admin_list_tokens(text) to anon, authenticated;
grant execute on function public.pixexls_admin_revoke_token(text, uuid) to anon, authenticated;
grant execute on function public.pixexls_admin_check(text) to anon, authenticated;

notify pgrst, 'reload schema';   -- من غيره PostgREST بيرجّع 404 «function not found»
```

**ملاحظات تشغيلية:**
- `gen_random_bytes` مش موجود على المشروع (pgcrypto مش متسطّب) — التوكن بيتولد من `gen_random_uuid()` مرتين.
- أي `create function` جديد محتاج `notify pgrst, 'reload schema'` وإلا PostgREST مش هيشوفه.
- السر مايتغيّرش بعد أول مرة من التطبيق؛ لو اتنسي: `delete from public.pixexls_config where key = 'admin_secret_hash';` وبعدها حدده من جديد.
