// The command index (req. 242/243) — one list of every command the app has, with the words a person
// would actually type to find it. The palette searches this; the beginner/expert switch filters it;
// the mode panel counts it. One source, so a command cannot be findable in one place and missing in
// another, and «ثيم» cannot miss «ثيمات الواجهة» because the synonyms live next to the command.
import { ADVANCED_SHEETS } from './usage-mode.js';

// Every panel that opens from the menus, the rail or the palette.
// syn = other words for the same thing (Arabic and English), including the words a beginner uses.
export const SHEET_COMMANDS = [
  { kind: 'guide', ar: 'مركز التوثيق', en: 'Document centre', group: { ar: 'مساعدة', en: 'Help' }, syn: ['دليل', 'شرح', 'توثيق', 'مساعدة', 'guide', 'docs', 'help', 'manual'] },
  { kind: 'a11y', ar: 'تدقيق الوصول', en: 'Accessibility audit', group: { ar: 'مساعدة', en: 'Help' }, syn: ['وصول', 'تباين', 'قراءة', 'a11y', 'accessibility', 'contrast'] },
  { kind: 'consistency', ar: 'تدقيق الاتساق', en: 'Consistency audit', group: { ar: 'مساعدة', en: 'Help' }, syn: ['تدقيق', 'اتساق', 'فحص', 'أخطاء', 'audit', 'consistency', 'check'] },
  { kind: 'layers', ar: 'لوحة الطبقات', en: 'Layers panel', group: { ar: 'لوحات', en: 'Panels' }, syn: ['طبقة', 'طبقات', 'لاير', 'ترتيب', 'قفل', 'قفل الطبقة', 'إخفاء', 'عرض', 'layers', 'layer', 'lock', 'hide'] },
  { kind: 'adjust', ar: 'تعديلات الألوان', en: 'Adjustments', group: { ar: 'صورة', en: 'Image' }, syn: ['سطوع', 'تباين', 'تشبع', 'ألوان', 'adjust', 'brightness', 'contrast', 'saturation'] },
  { kind: 'colourAnalysis', ar: 'تحليل الألوان والإضاءة', en: 'Colour and lighting', group: { ar: 'صورة', en: 'Image' }, syn: ['ألوان', 'تحليل', 'إضاءة', 'بالِت', 'باليت', 'تشبع', 'حرارة', 'تباين', 'colour', 'color', 'analysis', 'lighting', 'palette', 'harmony'] },
  { kind: 'improvements', ar: 'اقتراحات ومراجعة النتيجة', en: 'Suggestions and review', group: { ar: 'صورة', en: 'Image' }, syn: ['اقتراح', 'اقتراحات', 'تحسين', 'مراجعة', 'قبل', 'بعد', 'حلّل تاني', 'suggest', 'suggestion', 'improve', 'improvement', 'review', 'before', 'after'] },
  { kind: 'reference', ar: 'تحليل المرجع', en: 'Reference analysis', group: { ar: 'صورة', en: 'Image' }, syn: ['مرجع', 'ريفيرنس', 'تحليل المرجع', 'مقارنة', 'صورة مرجعية', 'reference', 'compare', 'moodboard'] },
  { kind: 'tokens', ar: 'توكنز التصميم', en: 'Design tokens', group: { ar: 'صورة', en: 'Image' }, syn: ['توكنز', 'توكن', 'متغيرات', 'ألوان النظام', 'مسافات', 'design tokens', 'tokens', 'css variables'] },
  { kind: 'responsive', ar: 'التصميم المتجاوب', en: 'Responsive design', group: { ar: 'صورة', en: 'Image' }, syn: ['متجاوب', 'نقاط توقف', 'موبايل', 'تابلت', 'عرض', 'responsive', 'breakpoints', 'mobile', 'tablet'] },
  { kind: 'engines', ar: 'محركات التصميم', en: 'Design engines', group: { ar: 'صورة', en: 'Image' }, syn: ['محرك', 'محركات', 'مستند', 'مطبوع', 'شعار', 'منتج', 'ويب', 'تطبيق', 'رسم فني', 'engine', 'print', 'logo', 'product', 'web', 'app', 'technical'] },
  { kind: 'projectSafety', ar: 'سلامة المشروع', en: 'Project safety', group: { ar: 'صورة', en: 'Image' }, syn: ['سلامة', 'فحص', 'بصمة', 'قفل', 'صيغة', 'تحقق', 'integrity', 'checksum', 'lock', 'format', 'validate'] },
  { kind: 'assetSearch', ar: 'بحث الأصول والتشابه', en: 'Asset search and similarity', group: { ar: 'صورة', en: 'Image' }, syn: ['بحث', 'أصول', 'صور', 'شبيه', 'لون', 'تشابه', 'التشابه', 'مشابه', 'متشابه', 'شبه', 'زي بعض', 'قريب', 'asset', 'search', 'similar', 'similarity', 'looks like', 'find image'] },
  { kind: 'patterns', ar: 'مكتبة الأنماط', en: 'Pattern library', group: { ar: 'صورة', en: 'Image' }, syn: ['نمط', 'أنماط', 'قالب', 'بطاقة', 'هيرو', 'تنقل', 'نموذج', 'pattern', 'layout', 'card', 'hero', 'navbar', 'form'] },
  { kind: 'security', ar: 'الأمان في المتصفح', en: 'Browser security', group: { ar: 'عرض', en: 'View' }, syn: ['أمان', 'حماية', 'csp', 'xss', 'csrf', 'سياسة', 'اختراق', 'security', 'policy', 'protection'] },
  { kind: 'adr', ar: 'سجل القرارات الهندسية', en: 'Architecture decisions', group: { ar: 'عرض', en: 'View' }, syn: ['adr', 'قرار', 'قرارات', 'هندسي', 'معمارية', 'ليه', 'decision', 'decisions', 'architecture', 'rationale'] },
  { kind: 'perf', ar: 'ميزانيات الأداء', en: 'Performance budgets', group: { ar: 'عرض', en: 'View' }, syn: ['أداء', 'سرعة', 'ميزانية', 'بطيء', 'حجم', 'ذاكرة', 'performance', 'budget', 'speed', 'memory', 'size'] },
  { kind: 'apiContract', ar: 'عقود الواجهات البرمجية', en: 'API contracts', group: { ar: 'عرض', en: 'View' }, syn: ['عقد', 'عقود', 'api', 'واجهة', 'موديول', 'دوال', 'contract', 'contracts', 'module'] },
  { kind: 'ossCompliance', ar: 'التزام المصادر المفتوحة', en: 'Open-source compliance', group: { ar: 'مساعدة', en: 'Help' }, syn: ['تراخيص', 'مصادر مفتوحة', 'ترخيص', 'gpl', 'license', 'licences', 'oss'] },
  { kind: 'knowledgeUpdates', ar: 'تحديثات قاعدة المعرفة', en: 'Knowledge base updates', group: { ar: 'عرض', en: 'View' }, syn: ['تحديث', 'قاعدة معرفة', 'قديم', 'متأخر', 'updates', 'stale', 'knowledge base'] },
  { kind: 'knowledgeIndex', ar: 'فهرس معرفة المشروع', en: 'Project knowledge index', group: { ar: 'عرض', en: 'View' }, syn: ['معرفة', 'فهرس', 'بحث', 'قرارات', 'مراجع', 'knowledge', 'index', 'search'] },
  { kind: 'referenceSets', ar: 'مجموعات المراجع', en: 'Reference collections', group: { ar: 'عرض', en: 'View' }, syn: ['مراجع', 'مجموعة', 'مرجع', 'ألوان', 'reference', 'collections', 'moodboard'] },
  { kind: 'workspaces', ar: 'مساحات العمل', en: 'Workspace profiles', group: { ar: 'عرض', en: 'View' }, syn: ['مساحة', 'مساحات', 'تخطيط', 'لوحات', 'workspace', 'profiles', 'layout', 'preset'] },
  { kind: 'dependencies', ar: 'خريطة الاعتماد', en: 'Dependency map', group: { ar: 'عرض', en: 'View' }, syn: ['اعتماد', 'خريطة', 'تبعية', 'لو حذفت', 'dependency', 'graph', 'impact', 'dependents'] },
  { kind: 'resources', ar: 'سجل الأصول', en: 'Resource registry', group: { ar: 'عرض', en: 'View' }, syn: ['أصول', 'موارد', 'خطوط', 'صور', 'ناقص', 'registry', 'resources', 'fonts', 'missing'] },
  { kind: 'docsHub', ar: 'مركز المساعدة والتوثيق', en: 'Help center and docs', group: { ar: 'مساعدة', en: 'Help' }, syn: ['مساعدة', 'توثيق', 'دوكيومنتيشن', 'مركز', 'متطلبات', 'خريطة', 'roadmap', 'docs', 'help', 'documentation', 'requirements'] },
  { kind: 'language', ar: 'لغة الواجهة', en: 'Interface language', group: { ar: 'عرض', en: 'View' }, syn: ['لغة', 'لغات', 'ترجمة', 'عربي', 'إنجليزي', 'language', 'locale', 'translation', 'arabic', 'english'] },
  { kind: 'colorManage', ar: 'إدارة الألوان (ICC)', en: 'Colour management (ICC)', group: { ar: 'صورة', en: 'Image' }, syn: ['ألوان', 'بروفايل', 'بروفايل لون', 'icc', 'color', 'colour', 'profile', 'color management', 'srgb', 'p3', 'adobe rgb'] },
  { kind: 'localEdit', ar: 'تعديل جزء من الصورة', en: 'Edit a part of the picture', group: { ar: 'صورة', en: 'Image' }, syn: ['جزء', 'منطقة', 'تحديد', 'محلي', 'تعديل جزء', 'local', 'region', 'part', 'partial'] },
  { kind: 'filters', ar: 'الفلاتر واللوكات', en: 'Filters and looks', group: { ar: 'صورة', en: 'Image' }, syn: ['فلتر', 'فلاتر', 'لوك', 'ستايل صورة', 'filter', 'filters', 'look', 'looks'] },
  { kind: 'mask', ar: 'الأقنعة', en: 'Masks', group: { ar: 'طبقة', en: 'Layer' }, syn: ['ماسك', 'قناع', 'أقنعة', 'قص', 'mask', 'masks'] },
  { kind: 'shapes', ar: 'مكتبة الأشكال', en: 'Shape library', group: { ar: 'أشكال', en: 'Shapes' }, syn: ['شكل', 'أشكال', 'مربع', 'دايرة', 'سهم', 'shape', 'shapes', 'icon'] },
  { kind: 'smartLayout', ar: 'تخطيط ذكي', en: 'Smart layout', group: { ar: 'تخطيط', en: 'Layout' }, syn: ['تخطيط', 'ترتيب', 'محاذاة', 'شبكة', 'layout', 'grid', 'align'] },
  { kind: 'templates', ar: 'القوالب', en: 'Templates', group: { ar: 'تصميم', en: 'Design' }, syn: ['قالب', 'قوالب', 'جاهز', 'template', 'templates'] },
  { kind: 'perspective', ar: 'تصحيح المنظور', en: 'Perspective', group: { ar: 'صورة', en: 'Image' }, syn: ['منظور', 'ميل', 'perspective', 'skew'] },
  { kind: 'faceSwap', ar: 'تبديل وش', en: 'Face swap', group: { ar: 'صورة', en: 'Image' }, syn: ['وش', 'وجه', 'تبديل', 'face', 'swap'] },
  { kind: 'videoTrim', ar: 'قص كليب فيديو', en: 'Cut a video clip', group: { ar: 'فيديو', en: 'Video' }, syn: ['فيديو', 'كليب', 'قص', 'video', 'clip', 'trim'] },
  { kind: 'videoLayer', ar: 'كليب فيديو في التصميم', en: 'Video clip in the design', group: { ar: 'فيديو', en: 'Video' }, syn: ['فيديو', 'كليب', 'حركة', 'video', 'clip', 'motion'] },
  { kind: 'versions', ar: 'سجل الإصدارات', en: 'Version history', group: { ar: 'ملف', en: 'File' }, syn: ['إصدار', 'نسخة', 'سجل', 'version', 'versions', 'history'] },
  { kind: 'history', ar: 'خطوات العمل', en: 'Step history', group: { ar: 'لوحات', en: 'Panels' }, syn: ['سجل', 'خطوات', 'تراجع', 'history', 'steps', 'undo'] },
  { kind: 'transform', ar: 'تحويل', en: 'Transform', group: { ar: 'طبقة', en: 'Layer' }, syn: ['تحويل', 'دوران', 'مقاس', 'تحجيم', 'transform', 'rotate', 'scale'] },
  { kind: 'doc', ar: 'مقاس اللوحة', en: 'Canvas size', group: { ar: 'صورة', en: 'Image' }, syn: ['لوحة', 'كانفس', 'مقاس', 'أبعاد', 'canvas', 'size', 'document'] },
  { kind: 'projects', ar: 'المشاريع', en: 'Projects', group: { ar: 'ملف', en: 'File' }, syn: ['مشروع', 'مشاريع', 'حفظ', 'project', 'projects', 'save'] },
  { kind: 'pages', ar: 'الصفحات', en: 'Pages', group: { ar: 'ملف', en: 'File' }, syn: ['صفحة', 'صفحات', 'page', 'pages'] },
  { kind: 'export', ar: 'التصدير', en: 'Export', group: { ar: 'ملف', en: 'File' }, syn: ['تصدير', 'حفظ صورة', 'png', 'jpg', 'pdf', 'export'] },
  { kind: 'share', ar: 'المشاركة', en: 'Share', group: { ar: 'ملف', en: 'File' }, syn: ['مشاركة', 'رابط', 'share', 'link'] },
  { kind: 'assets', ar: 'فحص الأصول الناقصة', en: 'Missing assets', group: { ar: 'ملف', en: 'File' }, syn: ['أصول', 'صور ناقصة', 'assets', 'missing'] },
  { kind: 'plugins', ar: 'لوحة الإضافات', en: 'Plugins panel', group: { ar: 'إضافات', en: 'Plugins' }, syn: ['إضافة', 'إضافات', 'بلجن', 'plugin', 'plugins'] },
  { kind: 'ocr', ar: 'استخراج نص من صورة', en: 'Extract text from an image', group: { ar: 'إضافات', en: 'Plugins' }, syn: ['ocr', 'نص من صورة', 'استخراج', 'قراءة نص', 'text from image'] },
  { kind: 'prompt', ar: 'باني البرومبت', en: 'Prompt builder', group: { ar: 'AI', en: 'AI' }, syn: ['برومبت', 'موجّه', 'وصف', 'prompt', 'builder'] },
  { kind: 'scene3d', ar: 'مشهد 3D', en: '3D scene', group: { ar: 'AI', en: 'AI' }, syn: ['3d', 'ثلاثي', 'مجسم', 'scene', 'model'] },
  { kind: 'ai', ar: 'مساعد AI', en: 'AI assistant', group: { ar: 'AI', en: 'AI' }, syn: ['ذكاء', 'توليد', 'صور بالوصف', 'ai', 'generate'] },
  { kind: 'aiKilo', ar: 'AI — تحليل وتصميم', en: 'AI — analyse and design', group: { ar: 'AI', en: 'AI' }, syn: ['ai', 'تحليل', 'اقتراح', 'analyse'] },
  { kind: 'chat', ar: 'المساعد (محادثة)', en: 'Assistant chat', group: { ar: 'AI', en: 'AI' }, syn: ['محادثة', 'شات', 'مساعد', 'chat', 'assistant'] },
  { kind: 'analysis', ar: 'تحليل التصميم', en: 'Design analysis', group: { ar: 'AI', en: 'AI' }, syn: ['تحليل', 'مراجعة', 'analysis'] },
  { kind: 'extract', ar: 'الطبقات الذكية', en: 'Smart layers', group: { ar: 'AI', en: 'AI' }, syn: ['طبقات ذكية', 'استخراج', 'smart', 'extract'] },
  { kind: 'assistant', ar: 'المساعد (أوامر)', en: 'Assistant (commands)', group: { ar: 'AI', en: 'AI' }, syn: ['مساعد', 'أوامر', 'assistant'] },
  { kind: 'workflow', ar: 'مسار التحليل', en: 'Analysis path', group: { ar: 'AI', en: 'AI' }, syn: ['مسار', 'خطوات', 'workflow'] },
  { kind: 'apiKeys', ar: 'مفاتيح الـAPI', en: 'API keys', group: { ar: 'AI', en: 'AI' }, syn: ['مفتاح', 'api', 'key', 'keys'] },
  { kind: 'settingsIO', ar: 'نقل الإعدادات', en: 'Move settings', group: { ar: 'إضافات', en: 'Plugins' }, syn: ['إعدادات', 'نسخ احتياطي', 'settings', 'backup'] },
  { kind: 'aiPermissions', ar: 'صلاحيات الـAI', en: 'AI permissions', group: { ar: 'AI', en: 'AI' }, syn: ['صلاحيات', 'أذونات', 'permissions'] },
  { kind: 'approvals', ar: 'الموافقات', en: 'Approvals', group: { ar: 'AI', en: 'AI' }, syn: ['موافقة', 'موافقات', 'approve', 'approvals'] },
  { kind: 'orchestrator', ar: 'منسّق الخطوات', en: 'Step orchestrator', group: { ar: 'AI', en: 'AI' }, syn: ['منسق', 'وكلاء', 'orchestrator', 'agents'] },
  { kind: 'review', ar: 'مراجعة التصميم', en: 'Design review', group: { ar: 'تصميم', en: 'Design' }, syn: ['مراجعة', 'review'] },
  { kind: 'compare', ar: 'مقارنة قبل/بعد', en: 'Before / after', group: { ar: 'تصميم', en: 'Design' }, syn: ['مقارنة', 'قبل بعد', 'compare', 'before after'] },
  { kind: 'theme', ar: 'ثيمات الواجهة', en: 'Editor themes', group: { ar: 'عرض', en: 'View' }, syn: ['ثيم', 'ثيمات', 'مظهر', 'ألوان الواجهة', 'دارك', 'فاتح', 'ليلي', 'ورقي', 'theme', 'themes', 'dark', 'light', 'midnight', 'paper', 'palette'] },
  { kind: 'text', ar: 'الخط والنص', en: 'Text and fonts', group: { ar: 'نص', en: 'Text' }, syn: ['خط', 'خطوط', 'خط عربي', 'نوع الخط', 'حجم الخط', 'نص', 'كتابة', 'font', 'fonts', 'type', 'typography'] },
  { kind: 'chart', ar: 'رسوم وجداول', en: 'Charts and tables', group: { ar: 'تصميم', en: 'Design' }, syn: ['رسم', 'رسوم', 'جدول', 'جداول', 'بيانات', 'chart', 'charts', 'table', 'graph', 'data'] },
  { kind: 'about', ar: 'عن البرنامج', en: 'About Pixexls', group: { ar: 'مساعدة', en: 'Help' }, syn: ['عن', 'إصدار', 'نسخة', 'about', 'version'] },
  { kind: 'shortcuts', ar: 'الاختصارات', en: 'Keyboard shortcuts', group: { ar: 'مساعدة', en: 'Help' }, syn: ['اختصارات', 'كيبورد', 'shortcuts', 'keys'] },
  { kind: 'issue', ar: 'الإبلاغ عن مشكلة', en: 'Report an issue', group: { ar: 'مساعدة', en: 'Help' }, syn: ['مشكلة', 'بلاغ', 'إبلاغ', 'بق', 'خطأ', 'عطل', 'شكوى', 'اقتراح', 'report', 'issue', 'bug', 'feedback', 'complaint'] },
  { kind: 'menu', ar: 'كل الأوامر', en: 'All commands', group: { ar: 'مساعدة', en: 'Help' }, syn: ['أوامر', 'قائمة', 'commands', 'menu'] }
];

// Menu rows are commands too, and the palette has to find them by the word a person has in mind —
// «استيراد» for «فتح صورة», «خط عربي» for the font panel. Keyed by the label the menu uses.
export const MENU_SYNONYMS = [
  { ar: 'فتح صورة', en: 'Open image', syn: ['استيراد', 'استورد', 'صورة', 'فتح', 'import', 'open', 'image', 'upload'] },
  { ar: 'فتح ملف مشروع', en: 'Open project file', syn: ['استيراد', 'مشروع', 'فتح', 'import', 'open', 'project'] },
  { ar: 'مستند جديد', en: 'New document', syn: ['جديد', 'مستند', 'تصميم جديد', 'new', 'document'] },
  { ar: 'حفظ', en: 'Save', syn: ['احفظ', 'تخزين', 'save', 'store'] },
  { ar: 'حفظ ملف المشروع', en: 'Save project file', syn: ['احفظ', 'مشروع', 'save', 'project'] },
  { ar: 'تصدير PNG', en: 'Export PNG', syn: ['تصدير', 'تنزيل', 'export', 'download', 'png'] },
  { ar: 'تصدير JPG', en: 'Export JPG', syn: ['تصدير', 'تنزيل', 'export', 'download', 'jpg'] },
  { ar: 'تصدير PDF', en: 'Export PDF', syn: ['تصدير', 'تنزيل', 'export', 'download', 'pdf'] },
  { ar: 'تصدير PSD', en: 'Export PSD', syn: ['تصدير', 'تنزيل', 'export', 'download', 'psd'] },
  { ar: 'تصدير SVG', en: 'Export SVG', syn: ['تصدير', 'تنزيل', 'export', 'download', 'svg'] },
  { ar: 'تكرار الطبقة', en: 'Duplicate layer', syn: ['نسخ', 'تكرار', 'duplicate', 'copy'] },
  { ar: 'حذف الطبقة', en: 'Delete layer', syn: ['مسح', 'حذف', 'delete', 'remove'] },
  { ar: 'دمج لأسفل', en: 'Merge down', syn: ['دمج', 'merge'] },
  { ar: 'تسطيح الكل', en: 'Flatten', syn: ['تسطيح', 'دمج', 'flatten', 'merge'] },
  { ar: 'تحديد الكل', en: 'Select all', syn: ['تحديد', 'select', 'all'] },
  { ar: 'إلغاء التحديد', en: 'Deselect', syn: ['تحديد', 'إلغاء', 'deselect'] },
  { ar: 'عكس التحديد', en: 'Invert selection', syn: ['عكس', 'تحديد', 'invert', 'selection'] },
  { ar: 'قص على التحديد', en: 'Crop to selection', syn: ['قص', 'قص الصورة', 'crop', 'trim'] },
  { ar: 'توسيع التحديد (+8)', en: 'Expand selection (+8)', syn: ['توسيع', 'تحديد', 'expand'] },
  { ar: 'تضييق التحديد (−8)', en: 'Contract selection (−8)', syn: ['تضييق', 'تحديد', 'contract'] },
  { ar: 'طبقة نص', en: 'Text layer', syn: ['نص', 'كتابة', 'text', 'type'] },
  { ar: 'طبقة رسم', en: 'Paint layer', syn: ['رسم', 'طبقة', 'paint', 'raster'] },
  { ar: 'طبقة شكل', en: 'Shape layer', syn: ['شكل', 'shape'] },
  { ar: 'مقاس اللوحة والتحويلات', en: 'Canvas size & transforms', syn: ['مقاس', 'لوحة', 'كانفس', 'تدوير', 'شفافية', 'دوران', 'canvas', 'size', 'rotate', 'opacity'] },
  { ar: 'الفلاتر واللوكات', en: 'Filters & looks', syn: ['فلتر', 'لوك', 'filter', 'look'] },
  { ar: 'إزالة الخلفية', en: 'Remove background', syn: ['خلفية', 'شيل الخلفية', 'background', 'remove'] },
  { ar: 'الشبكة', en: 'Grid', syn: ['شبكة', 'grid'] },
  { ar: 'ملاءمة الشاشة', en: 'Fit to screen', syn: ['ملاءمة', 'تكبير', 'fit', 'zoom'] },
  { ar: 'الصفحات', en: 'Pages', syn: ['صفحة', 'صفحات', 'page', 'pages'] },
  { ar: 'الاختصارات', en: 'Keyboard shortcuts', syn: ['اختصارات', 'كيبورد', 'shortcuts'] },
  { ar: 'عن البرنامج', en: 'About Pixexls', syn: ['عن', 'إصدار', 'about', 'version'] }
];

export const TOOL_COMMANDS = [
  { id: 'move', ar: 'أداة التحريك', en: 'Move tool', syn: ['تحريك', 'حرك', 'move'] },
  { id: 'brush', ar: 'أداة الفرشاة', en: 'Brush tool', syn: ['فرشاة', 'رسم', 'brush', 'paint'] },
  { id: 'clone', ar: 'أداة الاستنساخ', en: 'Clone tool', syn: ['استنساخ', 'clone', 'stamp'] },
  { id: 'eraser', ar: 'أداة الممحاة', en: 'Eraser tool', syn: ['ممحاة', 'مسح', 'eraser'] },
  { id: 'select-rect', ar: 'تحديد مستطيل', en: 'Rectangular selection', syn: ['تحديد', 'مستطيل', 'select', 'marquee'] },
  { id: 'lasso', ar: 'أداة الحبل', en: 'Lasso tool', syn: ['حبل', 'لاسو', 'lasso'] },
  { id: 'text', ar: 'أداة النص', en: 'Text tool', syn: ['نص', 'كتابة', 'text'] },
  { id: 'shape', ar: 'أداة الأشكال', en: 'Shape tool', syn: ['شكل', 'أشكال', 'shape'] },
  { id: 'eyedropper', ar: 'قطارة اللون', en: 'Eyedropper', syn: ['قطارة', 'لون', 'eyedropper', 'picker'] },
  { id: 'wand', ar: 'العصا السحرية', en: 'Magic wand', syn: ['عصا', 'سحرية', 'wand', 'magic'] },
  { id: 'pen', ar: 'أداة القلم', en: 'Pen tool', syn: ['قلم', 'مسار', 'pen', 'path'] },
  { id: 'hand', ar: 'أداة اليد', en: 'Hand tool', syn: ['يد', 'تحريك الشاشة', 'hand', 'pan'] }
];

// The advanced tools live in usage-mode.js; this is the one place that answers "is this advanced?".
export function sheetIsAdvanced(kind) {
  return ADVANCED_SHEETS.includes(kind);
}

// Rows for the palette: label + group + every word that should find it.
export function indexRows(lang = 'ar') {
  const ar = lang === 'ar';
  return SHEET_COMMANDS.map((c) => ({
    kind: c.kind,
    label: ar ? c.ar : c.en,
    group: ar ? c.group.ar : c.group.en,
    syn: c.syn.join(' '),
    advanced: sheetIsAdvanced(c.kind)
  }));
}

export function visibleSheetCount(mode) {
  return SHEET_COMMANDS.filter((c) => mode === 'expert' || !sheetIsAdvanced(c.kind)).length;
}
