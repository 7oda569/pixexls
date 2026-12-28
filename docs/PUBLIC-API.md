# PUBLIC API — اللي جوه الصفحة (الأساس) + خطة الـHTTP (احتياطي)

> **الحالة:** الـAPI اللي جوه الصفحة **مبني ومتحقَّق** (e2e139). الـHTTP API على سوبابيز **لسه مش مبني**، ومكتوب تحت خطته بالحرف — أي سطر هنا عن الـHTTP هو **تصميم**، مش وعد بشيء شغال.
>
> **القرار (من محمود):** الـAPI اللي جوه الصفحة هو **الأساس**، والـHTTP **مسار احتياطي** للوكلاء اللي برّه المتصفح. الاتنين بيشتركوا في نفس أسماء الأوامر، والـHTTP بينادي نفس المحرّكات.

---

## ١) نقطة الدخول: `window.__pixexls`

```js
window.__pixexls = {
  store,       // الحالة والمستند وكل التعديلات — المصدر الوحيد للحقيقة
  bus,         // أحداث (on / emit) — نفس اللي الواجهة بتسمعه
  view,        // الكانفس: التحويل بين شاشة وإحداثيات المستند
  ui,          // فتح اللوحات: ui.openSheet('analysis')
  shell,       // القوائم والأوامر
  mobile,      // أدوات واجهة الموبايل
  videoEngine  // محرّك الفيديو
};
```

مفيش حاجة سرية في الواجهة: **مفيش مفاتيح ولا توكنز** جوه الصفحة، وكل نداء لمزوّد خارجي بيروح لدالة سيرفر على سوبابيز.

## ٢) `store` — التعديلات

كل تعديل بيعدّي على `store` عشان التاريخ والحفظ التلقائي وإعادة الرسم يفضلوا متزامنين.

### المستند
| الأمر | بيرجّع | ملاحظة |
|---|---|---|
| `store.doc` | `Document` | `{id, name, width, height, background, backgroundColor, layers[], groups[], reference}` |
| `store.newDocument({width,height,background,backgroundColor})` | `Document` | مستند جديد |
| `store.setDocument(doc)` | — | تحميل مستند محفوظ |
| `store.resizeCanvas(w,h)` · `store.rotateCanvas(deg)` · `store.flipCanvas(axis)` | — | تحويلات المستند |
| `store.setBackgroundGradient({...})` | — | خلفية تدرّج |

### الطبقات
| الأمر | بيرجّع | ملاحظة |
|---|---|---|
| `store.addLayer(type, opts)` | `Layer` | `type`: `raster` · `text` · `shape` · `path` |
| `store.addImageLayer(src, w, h, name)` | `Layer` | `src` = data URL |
| `store.updateLayer(id, patch, {commit, coalesce, label})` | `bool` | `patch` من حقول الطبقة |
| `store.deleteLayer(id)` · `store.duplicateLayerById(id)` · `store.reorderLayer(id, index)` | — | |
| `store.setActiveLayer(id)` · `store.selectAllLayers()` · `store.clearLayerSelection()` | — | |
| `store.alignSelected(edge)` · `store.distributeSelected(axis)` · `store.moveSelectedBy(dx,dy)` | — | |
| `store.mergeDown()` · `store.flattenLayers()` | — | |
| `store.setLayerEffect(id, patch)` · `store.resetLayerEffects(id)` | — | ظل/حدود/توهج |
| `store.setFilters(patch)` · `store.resetFilters()` | — | فلاتر الطبقة النشطة |

### الماسك والتحديد
`store.addMask()` · `removeMask()` · `resetMask()` · `invertMask()` · `setMaskEditing(bool)`
`store.selectionIds()` · `toggleLayerSelection(id)` · `selectAllLayers()`

### الألوان والتحويل
`store.setAdjust({brightness,contrast,saturation,hue})` · `store.resetAdjust()`
`store.startPerspective()` · `movePerspCorner(i,{x,y})` · `applyPerspective()` · `cancelPerspective()`

### التحليل والذكاء (كلها في المتصفح، بدون مفتاح)
| الأمر | بيرجّع |
|---|---|
| `await store.detectSmartLayers({scope})` | `{ok, seg, source}` — كشف عناصر من صورة مسطّحة |
| `store.applySmartLayers(detection, {include, includeBackground, names})` | `{ok, count, ids}` — طبقات شفافة بعلامة `approx` |
| `store.stageSuggestion(suggestion)` | `{ok, count}` — تعديل **مرحّل** مابيغيّرش حاجة |
| `store.applyStagedEdits()` | `{ok, applied, label}` — خطوة واحدة في التاريخ |
| `store.clearStagedEdits()` | `true` |
| `store.hasStagedEdits` · `store.stagedEditRows()` | حالة التعديل المرحّل |
| `store.setReference({src,name,w,h})` | `true` — صورة مرجع بتتحفظ مع المشروع |

### التاريخ والحفظ
`store.undo()` · `store.redo()` · `store.historyState()` · `store.commit(label)` · `store.saveProjectFile()`

## ٣) `bus` — الأحداث

```js
window.__pixexls.bus.on('doc:changed', (doc) => { /* ... */ });
```

| الحدث | متى |
|---|---|
| `doc:changed` | أي تعديل على المستند |
| `doc:loaded` | تحميل مشروع |
| `layer:selected` | تغيير الطبقة النشطة |
| `selection:changed` | تغيير التحديد |
| `history:changed` | خطوة جديدة في التاريخ |
| `edits:changed` | تعديل مرحّل اتغيّر |
| `tool:changed` · `grid:changed` · `mask:editing` · `persp:changed` | حالة الأدوات |
| `save:status` | حفظ تلقائي |
| `toast` | رسالة للمستخدم (مفتاح ترجمة) |

## ٤) `ui` — فتح اللوحات

```js
window.__pixexls.ui.openSheet('analysis');   // تحليل التصميم
window.__pixexls.ui.openSheet('assistant');  // المساعد
window.__pixexls.ui.openSheet('workflow');   // مسار ١٤ خطوة
window.__pixexls.ui.openSheet('extract');    // الطبقات الذكية
window.__pixexls.ui.openSheet('settingsIO'); // الإعدادات
```

## ٥) Plugin API — إضافات بتشتغل في Worker معزول

الإضافة كود JavaScript بيتنفّذ في **Worker** منفصل، فلو دخلت في لوب لانهائي بيتقفل بعد مهلة بدل ما يجمّد المحرر.

```js
// شكل الإضافة
{
  id: 'my-plugin',
  name: 'اسم الإضافة',
  permissions: ['doc:write'],       // من غيرها الكتابة بترمي permission denied
  code: `
    pixexls.log('طبقات:', pixexls.doc.layers.length);
    pixexls.setLayer(pixexls.doc.layers[0].id, { opacity: 0.5 });
    pixexls.notify('تم');
  `
}
```

| الأمر | بيبعت عملية |
|---|---|
| `pixexls.doc` | نسخة **للقراءة فقط** من المستند (`{width,height,background,layers[]}`) |
| `pixexls.log(...)` | سطر في لوج الإضافة |
| `pixexls.notify(text)` | رسالة للمستخدم |
| `pixexls.setLayer(id, patch)` | تعديل طبقة |
| `pixexls.addLayer(layer)` | إضافة طبقة |
| `pixexls.deleteLayer(id)` | حذف طبقة |

**الحقول المسموحة في `patch`:** `x` · `y` · `w` · `h` · `rotation` · `opacity` · `fill` · `color` · `text` · `name` · `visible`. أي حقل برّاها **بيترمى وقت التطبيق** (`applyPluginOps`) — مش في الـsandbox.

**الصلاحيات:** `doc:read` (ضمنية) · `doc:write` · `notify`. من غير `doc:write` الأوامر التلاتة بترمي `permission denied: doc:write`.

**التنفيذ:** `runPlugin(plugin, doc, {timeout})` → `{ops, log}` · `applyPluginOps(store, ops, label)` → خطوة تاريخ واحدة · `installPlugin` · `uninstallPlugin` · `grantPlugin(id, perms)` · `revokeGrant(id)` · `missingPermissions(plugin)`.

## ٦) ثبات الـAPI

- **ثابت:** `store` (الأوامر في الجدول فوق) · `bus` (الأحداث) · `ui.openSheet` · Plugin API.
- **مش ثابت:** أي حاجة جوه `js/ui/` أو أسماء دوال داخلية في `js/engines/` — ممكن تتغيّر من غير إعلان.
- كل إضافة جديدة بتتضاف، ومفيش أمر بيتشال من غير سطر في CHANGELOG.

---

## ٧) الـHTTP API (احتياطي) — **مبني ومتحقَّق**

**الغرض:** وكيل برّه المتصفح يحلّل تصميمًا محفوظًا ويقرا نتايجه. **مش بيقدر يتحكم في تاب مفتوح عند المستخدم** — المتصفح بيمنع ده، ومفيش ادّعاء غير كده.

**العنوان:** `https://teomcmttjgnibngkgpin.supabase.co/functions/v1/pixexls-api`
**الدالة:** `supabase/functions/pixexls-api/` (`handler.ts` + `index.ts` المولّد) · **الميجريشن:** `supabase/migrations/0005_pixexls_api.sql`

### المصادقة
```
Authorization: Bearer <token>
Content-Type: application/json
{ "action": "ping" }
```
- التوكن بيتخزن **hash SHA-256 بس** في `pixexls_api_tokens` — مش النص الأصلي.
- `revoked` بيقفل التوكن فورًا · `daily_limit` سقف يومي بيتصفّر مع اليوم.
- RLS مفعّل على الجدولين **بدون سياسات**: الخدمة الوحيدة اللي بتلمسهم هي الدالة بمفتاح service role.

### الصلاحيات (scopes)
| scope | الأكشنات |
|---|---|
| `read` | `ping` · `docs.list` · `docs.get` |
| `analyse` | `geometry` · `layout` · `diagnose` · `report` |
| `write` | `docs.save` |

### الأكشنات
| action | المدخل | المخرج |
|---|---|---|
| `ping` | — | `{ok, agent, scopes, remaining, version}` |
| `geometry` | `doc` | الهندسة الكاملة (هوامش · توازن · محاذاة · شبكة) |
| `layout` | `doc`, `type?`, `goal?` | تقرير ذكاء التخطيط (١٣ بُعد + الدرجة) |
| `diagnose` | `doc` | التشخيص + الاقتراحات |
| `report` | `doc` | تقرير `.md` |
| `docs.list` | — | قائمة التصاميم المحفوظة |
| `docs.save` | `doc`, `name?` | `{id}` |

> **صريح:** `geometry` و`layout` و`diagnose` و`report` بيشتغلوا على **هندسة الطبقات** — الألوان والفراغات محتاجة بكسلات، فبيرجّعوا `partial: true` مع ملاحظة. مفيش نتايج مخترعة.

### إنشاء توكن (من SQL Editor في سوبابيز)
```sql
insert into public.pixexls_api_tokens (agent_name, token_hash, scopes, daily_limit)
values ('my-agent', public.pixexls_api_make_hash('ضع-توكن-طويل-عشوائي'), array['read','analyse'], 200);
```
احفظ التوكن الأصلي عندك — قاعدة البيانات مابتشوفهوش تاني.

### نتائج الاختبار الفعلي (٢٨ ديسمبر ٢٠٢٦، على الدالة المنشورة)
| الحالة | الطلب | النتيجة |
|---|---|---|
| بدون توكن | `{action:'ping'}` | **401** `missingToken` |
| توكن غلط | `{action:'ping'}` | **401** `unknownToken` |
| توكن `read` على `diagnose` | `{action:'diagnose',doc}` | **403** `scopeRequired: analyse` |
| توكن كامل `ping` | — | **200** `{agent, scopes, remaining:199}` |
| توكن بحد يومي ١ — أول نداء | `{action:'ping'}` | **200** `remaining:0` |
| نفس التوكن — تاني نداء | `{action:'ping'}` | **429** `rateLimited` |
| `diagnose` على مستند حقيقي | ٣ طبقات | **200** تشخيص + ٣ اقتراحات |
| `layout` على نفس المستند | `poster` | **200** درجة **٥٩/١٠٠** و«هierarchy/whitespace» معلّمين كـ`unmeasured` |
| أكشن غير معروف | `{action:'nope'}` | **400** `unknownAction` |

**التحقق الأمني:** `Verify JWT with legacy secret` = **OFF** (الدالة بتعمل مصادقتها بنفسها) · التوكنز التجريبية اتمسحت بعد الاختبار (`tokens_left = 0`) · مفيش Service Role ولا مفتاح في الواجهة.

### اللي لسه
- **MCP**: أدوات MCP بتغلّف نفس الأكشنات — لسه.
- **واجهة إدارة المفاتيح في التطبيق**: إنشاء/إلغاء توكن من داخل بيكسلز — لسه (دلوقتي من SQL Editor).
- **تحليل بكسلات على السيرفر** (الألوان والفراغات): محتاج تحميل صورة أو رفعها — لسه.
