// Single source of truth for what the app ships right now, mirrored in docs/STATUS.md.
// Keep this honest: the About sheet reads it, and the golden rule is that nothing
// here may claim a feature we do not have (or hide one we do).
export const VERSION = '0.49.9';

export const PHASE1_FEATURES = [
  { id: 'doc-new', name: 'مستند جديد: مقاسات جاهزة + مخصص + خلفية (لون/تدرج)', state: 'verified' },
  { id: 'layers', name: 'طبقات: إضافة/حذف/ترتيب بالسحب/إخفاء/قفل/مجموعات', state: 'verified' },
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
  { id: 'import', name: 'استيراد صور PNG/JPG/WEBP + ملف مشروع JSON', state: 'verified' },
  { id: 'export', name: 'تصدير PNG/JPG/SVG/PSD/PDF + ملف مشروع', state: 'verified' },
  { id: 'storage', name: 'حفظ محلي IndexedDB + حفظ تلقائي + استرجاع بعد التعطّل', state: 'verified' },
  { id: 'pwa', name: 'تطبيق ويب قابل للتثبيت + يفتح أوفلاين (service worker)', state: 'verified' },
  { id: 'commands', name: 'لوحة أوامر (Ctrl+K) + محرّر اختصارات + اقتراحات حسب السياق', state: 'verified' },
  { id: 'i18n', name: 'عربي/إنجليزي مع RTL', state: 'verified' }
];

// What is genuinely not built. Anything that moves into PHASE1_FEATURES must leave
// this list in the same change.
export const NOT_YET = [
  'محرّر صوت وموسيقى (Audio Engine)',
  'محرّر فيديو بمسارات صوت/فيديو متعددة (تصدير WebM من الإطارات فقط)',
  'موديلات 3D ومحرّر ثلاثي الأبعاد',
  'إزالة خلفية وموديلات ذكاء اصطناعي (مفيش موديل متوصّل)',
  'حسابات ومزامنة سحابية وتعاون لحظي',
  'سوق إضافات وتشغيل إضافات (قرار لسه معلّق)',
  'Push notifications ومزامنة خلفية',
  'تطبيقات سطح المكتب وأندرويد الأصلية',
  'تصدير MP4/GIF (المتصفح بيسجّل WebM بس)',
  'مزامنة الاختصارات بين الأجهزة'
];
