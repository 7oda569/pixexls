// Single source of truth for what Phase 1 ships, mirrored in docs/STATUS.md.
export const VERSION = '0.1.0 (Phase 1)';

export const PHASE1_FEATURES = [
  { id: 'doc-new', name: 'مستند جديد: مقاسات جاهزة + مخصص + خلفية', state: 'verified' },
  { id: 'layers', name: 'طبقات: إضافة/حذف/ترتيب بالسحب/إخفاء/قفل', state: 'verified' },
  { id: 'layer-props', name: 'شفافية + بلند مود لكل طبقة', state: 'verified' },
  { id: 'history', name: 'تراجع/إعادة (٦٠ خطوة)', state: 'verified' },
  { id: 'brush', name: 'فرشاة: حجم/صلابة/شفافية/لون', state: 'verified' },
  { id: 'eraser', name: 'ممحاة', state: 'verified' },
  { id: 'select', name: 'تحديد مستطيل وحر + تحديد الكل', state: 'verified' },
  { id: 'text', name: 'نص عربي RTL بخطوط عربية', state: 'verified' },
  { id: 'shapes', name: 'أشكال: مستطيل/دايرة/خط', state: 'verified' },
  { id: 'eyedropper', name: 'قطارة', state: 'verified' },
  { id: 'transform', name: 'تحريك وتحجيم وتدوير الطبقة', state: 'verified' },
  { id: 'adjust', name: 'سطوع/تباين/تشبع/Hue/Levels/Curves', state: 'verified' },
  { id: 'import', name: 'استيراد PNG/JPG من الموبايل', state: 'verified' },
  { id: 'export', name: 'تصدير PNG/JPG', state: 'verified' },
  { id: 'storage', name: 'حفظ محلي IndexedDB + حفظ تلقائي + استرجاع', state: 'verified' },
  { id: 'i18n', name: 'عربي/إنجليزي مع RTL', state: 'verified' },
  { id: 'view', name: 'تكبير/تصغير العرض بإصبعين + ملاءمة', state: 'verified' }
];

export const NOT_YET = [
  'PSD / SVG / PDF export',
  'Background removal & AI agents',
  'Video, animation, 3D engines',
  'Accounts, cloud sync, collaboration',
  'Plugin / marketplace runtime',
  'Masks, smart objects, layer styles',
  'Per-channel curves & RAW pipeline',
  'Desktop & Android native apps'
];
