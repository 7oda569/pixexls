# MCP — نفس أفعال الـAPI كأدوات

`mcp/server.mjs` سيرفر MCP صغير (JSON-RPC 2.0 على stdio) بيعرّض أفعال الـHTTP API كأدوات. مفيش منطق جديد جواه: كل أداة بتبعت فعل واحد للـAPI المنشور، فاللي المساعد بيقيسه هو بالظبط اللي المحرر بيقيسه.

## التشغيل

```bash
PIXEXLS_API_TOKEN=pxa_… node mcp/server.mjs
```

- `PIXEXLS_API_TOKEN` — توكن من نوع `analyse` (أو `write` لو محتاج `docs.save`). بيتقرأ من البيئة، **مابيتطبعش** في أي مخرَج.
- `PIXEXLS_API_BASE` — اختياري، الافتراضي هو الفانكشن المنشورة.

مثال تعريف في عميل MCP:

```json
{
  "mcpServers": {
    "pixexls": {
      "command": "node",
      "args": ["/path/to/pixexls/mcp/server.mjs"],
      "env": { "PIXEXLS_API_TOKEN": "pxa_…" }
    }
  }
}
```

## الأدوات

| الأداة | فعل الـAPI | الصلاحية | بيرجّع |
|---|---|---|---|
| `pixexls_ping` | `ping` | read | التوكن شغال + السقف اليومي الباقي |
| `pixexls_geometry` | `geometry` | read | هوامش · توازن · تكدّس · صناديق الطبقات |
| `pixexls_diagnose` | `diagnose` | analyse | التشخيص + اقتراحات مرقّمة |
| `pixexls_layout` | `layout` | analyse | درجة التخطيط + أول ٣ أولويات |
| `pixexls_report` | `report` | analyse | تقرير ماركداون جاهز للّصق |
| `pixexls_docs_list` | `docs.list` | read | المستندات المحفوظة عبر الـAPI |

كل أداة بتحتاج `doc` بنفس شكل مستند المحرر: `{name, width, height, layers:[…]}`.

## الأخطاء

أي رفض من الـAPI بيرجع نتيجة أداة بـ`isError: true` ورسالة بتقول السبب (`missingToken` · `unknownToken` · `scopeRequired` · `rateLimited` · `docRequired`). التوكن الغلط أو المنتهي **مابيتحولش لنجاح وهمي**، ومن غير توكن السيرفر بيقولها صريح ومابيبعتش أي طلب.

## الاختبار

```bash
node tests/mcp-protocol.mjs              # ١٢ فحص محلي بسيرفر HTTP واقف مكان الـAPI
PIXEXLS_LIVE=1 node tests/mcp-protocol.mjs   # + فحص حقيقي على الـAPI المنشور بتوكن غلط (401)
```

الفحص المحلي بيتأكد من: `initialize` · `tools/list` (٦ أدوات بـinputSchema) · `tools/call` بيبعت `action` والتوكن صح · النتيجة نص فيها أرقام · 429 و401 بيتحوّلوا لـ`isError` مفهوم · `doc` ناقص بيترفض قبل أي طلب · أدوات/ميثودز غلط بترجّع أكواد JSON-RPC الصح · التوكن مابيظهرش في المخرَج.

## حدود

- التوكن بيتعمل من SQL Editor في سوبابيز (المفتاح اللي بيعمل توكنات لازم يفضل على السيرفر). من غير توكن شغال، الأدوات بترفض بوضوح.
- مفيش أدوات بتعدّل تصميم المستخدم — القراءة والقياس بس، زائد `docs.save` لو حبيت تضيفه بنفس النمط.
