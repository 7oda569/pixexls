// Single source of truth for what the app ships right now, mirrored in docs/STATUS.md.
// Keep this honest: the About sheet reads it, and the golden rule is that nothing
// here may claim a feature we do not have (or hide one we do).
export const VERSION = '0.149.09';

export const PHASE1_FEATURES = [
  { id: 'ocr', name: 'OCR عربي على الجهاز: استخراج نص من صورة أو من طبقة (Tesseract.js، صفر مفاتيح وصفر سيرفر) + لوحة OCR جوه المحرر', state: 'verified' },
  { id: 'pdf-vector', name: 'PDF بنص متجه: النص العربي بيتكتب كنص حقيقي بخط مضمّن (HarfBuzz + مجموعة Amiri ٢٢٨KB) — مش صورة', state: 'verified' },
  { id: 'bg-model', name: 'إزالة خلفية بموديل u2netp محلي (onnxruntime-web) — بدون سيرفر وبدون مفتاح', state: 'verified' },
  { id: 'video-layer', name: 'كليب فيديو كطبقة متحركة في التصميم: تشغيل/إيقاف/تكرار/كتم/سرعة + تصدير الحركة فيديو/GIF', state: 'verified' },
  { id: 'video-clip', name: 'قص كليب فيديو: استيراد، تحديد من/لفين، كليب جديد + الفريم كصورة', state: 'verified' },
  { id: 'pdf-sign', name: 'توقيع مرئي على الـPDF: ترسمه مرة، وتسحبه لمكانه على الصفحة وقت التصدير', state: 'verified' },
  { id: 'face-swap', name: 'تبديل وش: صورتين → صورة واحدة، شريط تقدّم، اقتراح بتراجع واحد', state: 'verified' },
  { id: 'doc-new', name: 'مستند جديد: مقاسات جاهزة + مخصص + خلفية (لون/تدرج)', state: 'verified' },
  { id: 'layers', name: 'طبقات: إضافة/حذف/ترتيب بالسحب/قدّم للكل وابعت للآخر/إخفاء/قفل/مجموعات + نسخ طبقة ولصقها في صفحة أو مشروع تاني، أو في صفحة تانية من غير ما تسيب اللي إنت فيها + نسخ ستايل الطبقة (تأثيرات/بلند/شفافية/فلاتر)', state: 'verified' },
  { id: 'layer-props', name: 'شفافية + بلند مود + تحويل (موضع/مقاس/دوران/تحجيم)', state: 'verified' },
  { id: 'history', name: 'تراجع/إعادة + سجل خطوات في شيت الإصدارات', state: 'verified' },
  { id: 'brush', name: 'فرشاة: حجم/صلابة/شفافية/لون + ممحاة + قطارة + استنساخ', state: 'verified' },
  { id: 'select', name: 'تحديد مستطيل/حر: عكس · توسيع · تقليص · تعبئة · نعومة · تحديد لطبقة · قص', state: 'verified' },
  { id: 'text', name: 'نص عربي RTL بخطوط عربية + نص غني بتدرج', state: 'verified' },
  { id: 'shapes', name: 'أشكال: مستطيل/دايرة/خط + تدرجات على الشكل', state: 'verified' },
  { id: 'paths', name: 'مسارات: عُقد، سحب العُقد، مسار → تحديد، تصدير SVG', state: 'verified' },
  { id: 'adjust', name: 'سطوع/تباين/تشبع/Hue/Levels/Curves + قنوات RGB', state: 'verified' },
  { id: 'effects', name: 'تأثيرات طبقة: ظل/حدود/توهج + فلاتر (بلور/شارب/حبيبات/فينييت/موشن/خريطة تدرج)', state: 'verified' },
  { id: 'timeline', name: 'خط زمني: إطارات (إضافة/تكرار/حذف/ترتيب) + انتقال بخصائص متعددة ومنحنيات + تشغيل + تصدير WebM', state: 'verified' },
  { id: 'import', name: 'استيراد صور PNG/JPG/WEBP (ملف أو دفعة واحدة) + ملف مشروع JSON', state: 'verified' },
  { id: 'export', name: 'تصدير PNG/JPG/SVG/PSD/PDF (بمدى صفحات) + نسخ الصورة للحافظة + كل الصفحات كصور في ZIP (ومعاها PDF اختياري) + علامة مائية على الصادر + ملف مشروع', state: 'verified' },
  { id: 'storage', name: 'حفظ محلي IndexedDB + حفظ تلقائي + استرجاع بعد التعطّل', state: 'verified' },
  { id: 'pwa', name: 'تطبيق ويب قابل للتثبيت + يفتح أوفلاين (service worker)', state: 'verified' },
  { id: 'commands', name: 'لوحة أوامر (Ctrl+K) + محرّر اختصارات + اقتراحات حسب السياق', state: 'verified' },
  { id: 'i18n', name: 'عربي/إنجليزي مع RTL', state: 'verified' },
  { id: 'gif', name: 'تصدير GIF متحرك (مكتوب في البرنامج: median cut + LZW)', state: 'verified' },
  { id: 'mp4', name: 'تصدير MP4 عبر ffmpeg.wasm جوه المتصفح', state: 'verified' },
  { id: 'push', name: 'إشعارات Push حقيقية (اشتراك + إرسال + ست حالات)', state: 'verified' },
  { id: 'plugins', name: 'ساندبوكس إضافات: تثبيت من نص، صلاحيات، تشغيل، سجل', state: 'verified' },
  { id: 'prompt', name: 'باني برومبت عربي (كاميرا/إضاءة/ستايل/نسبة/نيجاتيف) بدون مفتاح', state: 'verified' },
  { id: 'ai-text', name: 'مزوّدو نصوص (Gemini أساسي · Groq احتياطي · NVIDIA للاختيار) + اختبار اتصال', state: 'verified' },
  { id: 'arabic-type', name: 'طباعة عربية: كشيدة، أرقام هندية، عزل اتجاه، فحص تغطية الخط', state: 'verified' },
  { id: 'pages', name: 'صفحات متعددة: إضافة/نسخ نسخة حقيقية/ترتيب/حذف + PDF بكل الصفحات', state: 'verified' },
  { id: 'bleed', name: 'هوامش طباعة (bleed) + علامات قص + TrimBox/BleedBox', state: 'verified' },
  { id: 'text-path', name: 'نص على مسار (كلمة كلمة، مش حرف حرف)', state: 'verified' },
  { id: 'boolean', name: 'بوليان مسارات: اتحاد/طرح/تقاطع بثقوب حقيقية', state: 'verified' },
  { id: 'clip', name: 'قص طبقة على شكل طبقة تانية (أي نوع)', state: 'verified' },
  { id: 'guides', name: 'أدلة ذكية: علوق على الطبقات والكانفس', state: 'verified' },
  { id: 'api', name: 'HTTP API للقياس (توكنات بصلاحيات وسقف يومي)', state: 'verified' },
  { id: 'mcp', name: 'سيرفر MCP بيعرّض الـAPI كأدوات للمساعدين', state: 'verified' },
  { id: 'tokens', name: 'إدارة توكنات من داخل التطبيق (دوال SQL آمنة)', state: 'verified' },
  { id: '3d', name: 'مشهد ثلاثي الأبعاد حقيقي بـWebGL: مكعب/كرة/حلقة + استيراد GLB + خامات + تحويله لطبقة', state: 'verified' },
  { id: 'audio', name: 'صوت متعدد المسارات (حتى ٤): ميكس في التصدير + قص + تلاشي + إزاحة + موجة', state: 'verified' },
  { id: 'plugin-gallery', name: 'سوق إضافات محلي: ٦ إضافات جاهزة بكودها، تثبيت بضغطة، وصلاحيات صريحة', state: 'verified' }
];

// What is genuinely not built. Anything that moves into PHASE1_FEATURES must leave
// this list in the same change.
export const NOT_YET = [
  'حسابات ومزامنة سحابية وتعاون لحظي',
  'سوق إضافات عام بنشر ومشاركة من المستخدمين (الموجود: سوق محلي بـ٦ إضافات جاهزة + تثبيت من نص + تثبيت من لينك JSON)',
  'تطبيقات سطح المكتب وأندرويد الأصلية',
  'مزامنة تلقائية لحظية للإعدادات بين الأجهزة (الموجود: ملف إعدادات + لينك إعدادات تفتحه على الجهاز التاني ويطبّق بعد موافقتك)',
  'ترتيب السطر المخلوط عربي/لاتيني جوه PDF متجه — السطر بيطلع كمجموعة واحدة (السبب والقياس في docs/ARABIC-PDF.md)',
  'توقيع رقمي مشفّر بشهادة (PAdES) في الـPDF — محتاج شهادة توقيع من جهة تصديق؛ الموجود: توقيع مرئي بيتحط على الصفحة',
  'الجودة العالية (hyperSwap + GPEN، ٨٠-١٠٠ ثانية) متوقفة على سيرفر خارجي معطّل عندهم؛ الشغّال دلوقتي الاحتياطي (٧ ثواني، جودة أقل)'
];
