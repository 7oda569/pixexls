# فتحات الموديلات في المتصفح (AI model slots)

**الحالة النهاردة: تلات فتحات موجودة وفاضية بقصد.** مفيش موديل متوصل، مفيش تنزيل، مفيش مفتاح، ومفيش طلب شبكة من الملف ده.
الفتحة الفاضية بترجّع سبب مفهوم (`noModel`) بدل ما تدّعي إنها شغالة أو ترمي استثناء.

## العقد

كل موديل بيتسجل بنفس الشكل، ومدخل واحد للكل:

```js
import { registerModel, runModel, modelStatus } from './js/engines/ai-models.js';

registerModel('matte', {
  id: 'rmbg-1.4',
  name: 'RMBG-1.4',
  license: 'non-commercial',
  sizeBytes: 176_000_000,
  run: async ({ image, width, height }, options) => ({ image: outputImageOrCanvas, kind: 'mask' })
});

const out = await runModel('matte', { image: sourceCanvas, width, height }, {});
// out = { ok: true, image, kind: 'mask', ms }
// أو   { ok: false, reason: 'noModel' | 'noInput' | 'badOutput' | 'failed', message?, error?, ms? }
```

## الفتحات التلاتة

| الفتحة | الداخل | الخارج | مرشّح |
|---|---|---|---|
| `matte` — قص الخلفية | صورة RGBA | **قناع ألفا** بنفس المقاس (أبيض = ظاهر، شفاف = مخفي) | RMBG-1.4 · وu2netp المتوصل حاليًا عبر `bg-model-engine.js` |
| `upscale` — تكبير الدقة | صورة RGBA + معامل (٢ أو ٤) | صورة بمقاس × المعامل | Swin2SR |
| `depth` — خريطة العمق | صورة RGBA | **قناع رمادي** بنفس المقاس (فاتح = قريب) | Depth-Anything v2 |

**مهم**: القناع هنا **ألفا** زي باقي الماسكات في بيكسلز — أي موديل بيرجّع قناع أبيض/أسود لازم يتحوّل لألفا عند التسجيل، مش عند الاستخدام.

## إزاي يتركّب موديل حقيقي بعدين

1. ملف جديد في `js/engines/` بيغلّف الموديل (تحميل، جلسة، تشغيل) — **مش تعديل على `ai-models.js`**.
2. `registerModel('<slot>', { id, name, license, sizeBytes, run })` عند أول استخدام (مش عند فتح الصفحة، عشان مفيش تنزيل من غير طلب).
3. `modelStatus()` هي اللي الواجهة بتقرا منها: `ready` بيبقى `true` لوحده، وأي زرار بيظهر بناءً عليها.
4. مفيش مفتاح ولا سيرفر: الموديل بيشتغل في المتصفح (WASM/WebGPU) والملفات من نفس الموقع.

## الدليل

`tests/unit-ai-models.mjs` — **١٩/١٩**: التلات فتحات موجودة وفاضية · الفتحة الفاضية بترجّع `noModel` ورسالة مفهومة · الموديل الناقص (`run` مش دالة) بيترفض عند التسجيل · موديل تجريبي بيدخل من نفس المدخل ويرجّع قناع بمقاسه ووقته · موديل بيرمي بيتسجل كـ`failed` مع سببه · موديل بيرجّع فاضي بيتسجل كـ`badOutput` · الإلغاء بيرجّع الفتحة فاضية.

## الاستبعادات السبعة — مزوّدين مش هيتحطوا في البوابة

الكاتالوج اتبنى ٣١ ديسمبر ٢٠٢٦ — الحدود المجانية بتتغير، فأي مزوّد هنا يتحقق قبل الاعتماد عليه.

1. **SambaNova Cloud** — الخطة المجانية انتهت. التوثيق الرسمي: كل حساب بياخد حدود Developer Tier، ولازم **وسيلة دفع + كريديت مشتراة**. من غيرها بيرجّع HTTP 402. · https://docs.sambanova.ai/docs/en/models/rate-limits
2. **Cerebras** — كريديت تجريبي ٥ دولار مرة واحدة بس، والتسعير الرسمي بيقول لازم **تضيف وسيلة دفع صالحة**. كارت = مستبعد. · https://www.cerebras.ai/pricing
3. **Mistral (La Plateforme)** — الخطة المجانية **صفر استخدام API**. المفاتيح المجانية بتفشل في chat completions بـ HTTP 402 كود 2314. · https://docs.mistral.ai/deployment/laplateforme/tier/
4. **GitHub Models** — **اتشال في ٣٠ يوليو ٢٠٢٦** (playground ومكتبة الموديلات وinference API وBYOK). · https://docs.github.com/en/github-models/use-github-models/prototyping-with-ai-models
5. **Hugging Face Inference Providers** — الحساب المجاني **صفر كريديت شهري**؛ لازم تشتري كريديت أو PRO بـ٢ دولار/شهر. · https://huggingface.co/docs/inference-providers/pricing
6. **موديلات صور Gemini (عيلة Nano Banana)** — كلها **«Not available»** على الخطة المجانية في جدول التسعير الرسمي: nano-banana-3 · nano-banana-2.1 · 3.1-flash-image · 3.1-flash-lite-image · 3-pro-image · 2.5-flash-image. · https://ai.google.dev/gemini-api/docs/pricing
7. **OpenRouter لتوليد الصور** — مفيش endpoint صور مجاني: كل الـ`:free` (حوالي ١٥) بترجّع نص، وبعضها بياخد صورة كمدخل. · https://openrouter.ai/openrouter/free

**القاعدة اللي بتمنعهم**: صفر كارت · صفر حساب مدفوع · صفر كريديت مشترى. أي مزوّد محتاج واحدة من التلاتة مكانه مش هنا.

## حدود معروفة (LIMITS)

- **تعديل صورة موجودة (image-to-image) مش متاح** على Workers AI في الـWorker الحالي — التوليد من وصف بس. أوامر التعديل النصية شغل البرنامج نفسه، والواجهة مبتوعدش بتعديل صورة موجودة.
- **النص والصور من نفس الحصة**: ١٠ آلاف neuron/يوم على الـWorker. صورة flux ≈ ٢٥٩ neuron (≈٣٥–٣٨ صورة)، والجملة النصية جزء صغير من ده.
- **العدّاد تقديري**: بيتحسب محليًا على الجهاز، ومش شايف أجهزة تانية على نفس الـWorker.
- **٣٠ طلب/دقيقة لكل IP** على الـWorker — الرسالة بتقول كده لما تحصل.
- **الـWorker بيقبل من أصل واحد**: `https://7oda569.github.io`. أي أصل تاني بياخد 403 مقصود.
