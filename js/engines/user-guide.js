// The user guide, in one place (req. 389). The app renders it as a searchable panel, and
// `node scripts/make-user-guide.mjs` writes docs/USER-GUIDE.md from the same data, so the guide
// inside the app and the guide in the repo can never drift apart.
//
// Every topic here describes something the app actually does. A button is attached only when it has a
// real target (`opens` = a panel that exists, `tool` = a tool in the toolbar); nothing here is a
// placeholder that goes nowhere.

export const GUIDE_SECTIONS = [
  { id: 'start', ar: 'البداية', en: 'Getting started' },
  { id: 'draw', ar: 'الرسم والتعديل', en: 'Drawing and editing' },
  { id: 'text', ar: 'النص', en: 'Text' },
  { id: 'layout', ar: 'التخطيط والترتيب', en: 'Layout' },
  { id: 'export', ar: 'التصدير والمشاركة', en: 'Export and share' },
  { id: 'ai', ar: 'الذكاء الاصطناعي', en: 'AI' },
  { id: 'files', ar: 'الملفات والنسخ', en: 'Files and versions' },
  { id: 'help', ar: 'لو حصلت مشكلة', en: 'When something goes wrong' }
];

export const GUIDE_TOPICS = [
  {
    id: 'first-run', section: 'start', ar: 'أول مرة تفتح البرنامج', en: 'Opening it for the first time',
    arSteps: [
      'أول مرة بيظهر كارت فيه ٣ خطوات: مقاس، صورة، أو قالب جاهز.',
      'بعد كده الكارت ما بيظهرش تاني — القائمة فيها نفس الاختيارات في أي وقت.',
      'الشغل بيتحفظ على الجهاز تلقائيًا، فلو قفلت الصفحة وفتحتها تاني بترجع زي ما سبتها.'
    ],
    enSteps: [
      'The first visit shows a three-step card: a size, an image, or a ready template.',
      'After that the card does not come back; the menu has the same choices any time.',
      'Work is saved on the device automatically, so reopening the page brings it back as you left it.'
    ]
  },
  {
    id: 'canvas-size', section: 'start', ar: 'تغيير مقاس اللوحة', en: 'Changing the artboard size',
    arSteps: [
      'من القائمة → «المستند» تكتب العرض والطول، أو تختار مقاس جاهز.',
      'لو عندك رسم بالفعل، سيب «تحجيم المحتوى» مقفول عشان الطبقات تفضل بمقاسها.',
      'لو التخطيط الذكي مستخدم، الطبقات بتترتّب تاني لوحدها على المقاس الجديد.'
    ],
    enSteps: [
      'Menu → Document: type the width and height, or pick a preset.',
      'With artwork already on the canvas, leave content scaling off so layers keep their size.',
      'If a smart layout is in use, the layers re-arrange themselves on the new size.'
    ],
    opens: 'doc'
  },
  {
    id: 'import', section: 'start', ar: 'إدخال صورة', en: 'Adding an image',
    arSteps: [
      'زر الصورة في الشريط بياخد صورة واحدة أو أكتر — كل صورة بتبقى طبقة لوحدها.',
      'الصور الكبيرة بتتصغّر للمقاس المناسب؛ تقدر تكبّرها من إيد التحديد.',
      '«غطّي الكانفس» بيخلي الصورة تملأ المستند، و«احتوي» بيخليها تدخل جوّاه كاملة.'
    ],
    enSteps: [
      'The image button takes one or more files; each becomes its own layer.',
      'Large photos are fitted on import; you can scale them by the selection handles.',
      'Cover fills the document with the image, Contain fits the whole image inside it.'
    ]
  },
  {
    id: 'brush', section: 'draw', ar: 'الفرشاة ورؤوسها', en: 'The brush and its heads',
    arSteps: [
      'اختار أداة الفرشاة، وفي شريط الخيارات تحت بتظبط اللون والحجم والصلابة والشفافية.',
      '«رأس الفرشاة» فيه ٦ رؤوس: مدوّر، ناعم، مسطّح، شعيرات، سبراي، فحم.',
      'الرأس بيتحفظ مع الخطوة، فلو قفلت المشروع وفتحته الرسم بيطلع زي ما هو.'
    ],
    enSteps: [
      'Pick the brush; the options bar below sets colour, size, hardness and opacity.',
      'Brush head offers six tips: round, soft, flat, bristle, spray, charcoal.',
      'The head is stored with the stroke, so a reopened project paints exactly the same.'
    ],
    tool: 'brush'
  },
  {
    id: 'eraser', section: 'draw', ar: 'الممحاة والتحديد', en: 'Eraser and selections',
    arSteps: [
      'الممحاة بتمسح من الطبقة المفتوحة بس، وبتحترم التحديد لو فيه تحديد.',
      'التحديد المستطيل والحر بيقفلوا الرسم جوّاهم؛ «قص المستند على التحديد» بيحول التحديد لمقاس.',
      'زر «شيل التحديد» بيرجّع الرسم الحر تاني.'
    ],
    enSteps: [
      'The eraser only erases the active layer, and respects a selection when one exists.',
      'Rectangle and free selections clip drawing to them; Crop document to selection turns one into the size.',
      'Deselect removes the selection so drawing is free again.'
    ],
    tool: 'eraser'
  },
  {
    id: 'text', section: 'text', ar: 'إضافة نص عربي', en: 'Adding Arabic text',
    arSteps: [
      'أداة النص → اضغط على الكانفس → اكتب. النص بيتكتب من اليمين لليسار افتراضيًا.',
      'الخط والحجم واللون من لوحة النص؛ فيه خطوط عربية مدمجة بتشتغل من غير إنترنت.',
      'لو النص طويل على الصندوق، البرنامج بيصغّره جوّا الصندوق بدل ما يقصّه.'
    ],
    enSteps: [
      'Text tool → click the canvas → type. Text runs right-to-left by default.',
      'Font, size and colour live in the text panel; bundled Arabic fonts work offline.',
      'If the text outgrows its box, it scales down inside the box instead of being cut off.'
    ],
    opens: 'text'
  },
  {
    id: 'smart-layout', section: 'layout', ar: 'التخطيط الذكي', en: 'Smart layout',
    arSteps: [
      'اختار طبقتين أو أكتر (Shift + ضغطة)، بعدها القائمة → «تخطيط ذكي».',
      'اختار صف أو عمود أو شبكة أو توزيع متساوي، وظبط المسافة والهامش وعدد الأعمدة.',
      'الترتيب من اليمين لليسار جوه الصف، ومن فوق لتحت.',
      'التخطيط بيتخزن على المستند: لو غيّرت المقاس الطبقات بتترتّب تاني لوحدها، وتراجع واحد بيرجّع المكان.'
    ],
    enSteps: [
      'Select two or more layers (Shift + click), then Menu → Smart layout.',
      'Choose row, column, grid or equal gaps, and set the gap, padding and column count.',
      'Order is right-to-left inside a row, top to bottom overall.',
      'The layout is stored on the document: a resize re-arranges it, and one undo restores the old positions.'
    ],
    opens: 'smartLayout'
  },
  {
    id: 'layers', section: 'layout', ar: 'الطبقات', en: 'Layers',
    arSteps: [
      'لوحة الطبقات فيها الترتيب والاسم والقفل والإخفاء، وسحب الطبقة بيغيّر ترتيبها.',
      '«قدّم للكل» و«ابعت للآخر» بينقلوا الطبقة في الترتيب.',
      'الطبقة المقفولة ما بتتحركش بالغلط، والمخفية ما بتتصدّرش.'
    ],
    enSteps: [
      'The layers panel shows order, name, lock and visibility; dragging reorders.',
      'Bring to front and send to back move a layer in the stack.',
      'A locked layer cannot be moved by accident, and a hidden one is not exported.'
    ],
    opens: 'layers'
  },
  {
    id: 'export-image', section: 'export', ar: 'تصدير صورة', en: 'Exporting an image',
    arSteps: [
      'القائمة → «تصدير» → اختار PNG أو JPG أو WebP.',
      'PNG بيحفظ الخلفية الشفافة، JPG بيصغّر الملف، WebP أحسن حجم للويب.',
      'التصدير بيشتغل على الجهاز نفسه — مفيش رفع لأي سيرفر.'
    ],
    enSteps: [
      'Menu → Export → choose PNG, JPG or WebP.',
      'PNG keeps transparency, JPG makes a smaller file, WebP gives the best size for the web.',
      'Export runs on the device; nothing is uploaded to a server.'
    ],
    opens: 'export'
  },
  {
    id: 'export-video', section: 'export', ar: 'تصدير فيديو MP4', en: 'Exporting MP4 video',
    arSteps: [
      'الفيديو بيتصدّر من لوحة التصدير، ومحرّك الترميز بيتحمّل أول مرة (بيقولك حجم التحميل قبل ما يبدأ).',
      'التصدير بيكمّل من آخر نقطة لو قفلت الصفحة أو خفيت التاب، وبيرجع يكمل من الشيك بوينت.',
      'الجودة بتتظبط من الخط الزمني، مش من لوحة التصدير.'
    ],
    enSteps: [
      'Video exports from the export panel; the encoder downloads on first use and the size is shown before it starts.',
      'Export resumes from its checkpoint after a reload or a hidden tab.',
      'Quality is set on the timeline, not in the export panel.'
    ],
    opens: 'export'
  },
  {
    id: 'preview', section: 'export', ar: 'معاينة قبل التصدير', en: 'Previewing before export',
    arSteps: [
      'زر «معاينة» العائم بيفتح التصميم على الشاشة كاملة.',
      'لو التصميم فيه حركة، المعاينة بتشغّلها، وفيه إيقاف مؤقت.',
      'Esc بيقفل المعاينة ويرجّعك للتحرير.'
    ],
    enSteps: [
      'The floating Preview button shows the design full screen.',
      'If the design has motion, preview plays it, with a pause control.',
      'Esc closes the preview and returns to editing.'
    ]
  },
  {
    id: 'ai-permissions', section: 'ai', ar: 'صلاحيات الـAI: إيه اللي بيطلع من الجهاز', en: 'AI permissions: what leaves your device',
    arSteps: [
      'القائمة → AI → «صلاحيات الـAI»: تلات صلاحيات مفصولة — قراءة التصميم (على جهازك) · إرسال نص لمزوّد خارجي · إرسال البرومبت لمولّد صور مجاني.',
      'كل واحدة ليها وصف بيقول بالحرف إيه اللي بيتبعت ولمين. النص الخارجي مقفول افتراضيًا؛ الصور مفتوحة لأن البرومبت بس هو اللي بيتبعت.',
      '«يعدّل التصميم» مش زرار: أي تعديل بيروح بوابة المراجعة، ومستوى المراجعة في لوحة «الموافقات» هو اللي بيتحكم فيه.',
      'لو قفلت صلاحية، البرنامج بيمتنع ويقول السبب («إرسال البرومبت لمولّد الصور مقفول…») بدل ما يفشل بصمت أو يبعت.'
    ],
    enSteps: [
      'Menu → AI → "AI permissions": three separate powers — reading the design (on your device), sending text to an outside provider, and sending the prompt to a free image generator.',
      'Each one says exactly what is sent and to whom. Outside text is off by default; images are on because only the prompt leaves.',
      '"Change the design" is not a switch: every change goes to the review gate, governed by the review level in Approvals.',
      'If a permission is off, the app refuses and says why ("sending the prompt to the image generator is off…") instead of failing quietly or sending anyway.'
    ]
  },
  {
    id: 'orchestrator', section: 'ai', ar: 'منسّق الخطوات: خطة بتشتغل لوحدها', en: 'Step orchestrator: a plan that runs itself',
    arSteps: [
      'القائمة → «منسّق الخطوات (وكلاء AI)»: اختار هدف (بوست كامل · تنضيف التصميم · صورة خلفية) وشوف الخطوات قبل ما تشغّل.',
      'كل خطوة من قدرة حقيقية موجودة: تحليل التصميم على الجهاز، باني البرومبت بقواعده، مولّد الصور المجاني، وبوابة المراجعة.',
      'الخطوة بتقول نتيجتها لوحدها (تم/فشل/اتخطّى)، وأول خطوة تفشل بتوقف الخطة — مفيش «خلص» على شغل ما حصلش.',
      'أي تغيير في التصميم بيروح لبوابة المراجعة، مش بيتطبّق من هنا. ومولّد الصور المجاني عنده تبريد ٤٥ ثانية لكل شبكة، والبرنامج بيقول كام ثانية فاضلة.'
    ],
    enSteps: [
      'Menu → "Step orchestrator (AI agents)": pick a goal (full post · clean the design · background image) and read the steps before running.',
      'Every step is a capability that already exists: the on-device analyst, the rule-based prompt builder, the free image generator, and the review gate.',
      'Each step reports its own outcome (done/failed/skipped) and the first failure stops the plan — no "done" for work that did not happen.',
      'Anything that would change the design goes to the review gate, never applied here. The free image generator cools down for 45 seconds per network, and the panel says how many are left.'
    ]
  },
  {
    id: 'consistency', section: 'help', ar: 'تدقيق الاتساق', en: 'Consistency audit',
    arSteps: [
      'القائمة → «تدقيق الاتساق»: البرنامج بيفحص واجهته بنفسه وبيعرض النتيجة بأرقام.',
      'بيفحص خمس حاجات: معرّفات DOM مكررة · صفوف قائمة بتفتح لا شيء · نصوص مش مترجمة · عناصر من غير اسم · وكلمة واحدة بأكتر من شكل.',
      'الفحص بيقرا اللي على الشاشة دلوقتي، فلو عايز تفحص لوحة معينة افتحها الأول وبعدين دوس «افحص دلوقتي».',
      'ده تدقيق خفيف للاتساق؛ التدقيق الصارم للتسميات والتباين في «تدقيق الوصول».'
    ],
    enSteps: [
      'Menu → "Consistency audit": the app checks its own surface and shows the result with counts.',
      'Five checks: duplicate DOM ids, menu rows that open nothing, untranslated strings, controls without a name, and one idea written two ways.',
      'It reads what is on screen now, so to audit a panel open it first and press "Run the audit".',
      'This is the light consistency pass; the strict labelling and contrast check is in "Accessibility audit".'
    ]
  },
  {
    id: 'charts', section: 'draw', ar: 'رسوم وجداول جوّه التصميم', en: 'Charts and tables inside the design',
    arSteps: [
      'القائمة → «رسوم وجداول»: الصق أرقامك، سطر لكل صف — «يناير, 12» أو رقم لوحده. بيقبل اللصق من جدول بفواصل أو تاب.',
      'اختار الشكل: أعمدة · خط · دائري · جدول. واكتب عنوان لو عايز، وحدّد المقاس.',
      '«معاينة» بتوريك الرسم قبل ما يتحط، و«أضف للتصميم» بيحطه كطبقة (وتراجع واحد بيشيله).',
      'البيانات بتتحفظ مع الطبقة: افتحها تاني من اللوحة وهتلاقي نفس الأرقام والشكل — تقدر تصحّح رقم بدل ما ترسم من الأول.'
    ],
    enSteps: [
      'Menu → "Charts and tables": paste your numbers, one row per line — "January, 12" or a number alone. It accepts spreadsheet pastes with commas or tabs.',
      'Pick the shape: bars, line, pie or table. Add a title if you want, and set the size.',
      '"Preview" shows it before it lands; "Add to the design" puts it on the canvas as a layer (one undo removes it).',
      'The data is saved with the layer: reopen it from the panel and the same numbers and shape are there — fix a number instead of redrawing.'
    ]
  },
  {
    id: 'language', section: 'start', ar: 'لغة الواجهة', en: 'Interface language',
    arSteps: [
      'زرار اللغة في الشريط (أو عرض → «لغة الواجهة») بيفتح لوحة فيها كل اللغات.',
      'كل لغة مكتوب جنبها اتجاهها (RTL/LTR) ونسبة تغطيتها من نصوص الواجهة — النسبة محسوبة من القواميس نفسها، مش تقدير.',
      'اللغة بتغيّر نصوص الواجهة واتجاه الصفحة وشكل الأرقام والتواريخ (١٬٢٣٤٫٥ في العربي · 1 234,5 في الفرنساوي).',
      'لو لغة ناقصة، الناقص بيظهر بالإنجليزي — مش مفتاح فاضي ولا مربع فاضي — واللوحة بتقول كام نص لسه إنجليزي.',
      'التصميم نفسه مش بيتأثر: ألوانه ونصوصه زي ما هي مهما غيّرت لغة الواجهة.'
    ],
    enSteps: [
      'The language button in the bar (or View → "Interface language") opens a panel with every language.',
      'Each language shows its direction (RTL/LTR) and its coverage of the interface text — counted from the dictionaries themselves, not estimated.',
      'The language changes the interface text, the page direction, and how numbers and dates are written (1,234.5 in English · 1 234,5 in French).',
      'A partial language falls back to English — never an empty key or a blank box — and the panel says how many strings are still English.',
      'Your design is not affected: its colours and text stay the same whatever language the interface is in.'
    ]
  },
  {
    id: 'colour-analysis', section: 'layout', ar: 'تحليل الألوان والإضاءة', en: 'Colour and lighting',
    arSteps: [
      'صورة → «تحليل الألوان والإضاءة»: بيقرا بكسلات التصميم كله ويطلع البالِت اللي مستخدم فعلًا مع نسبة كل لون.',
      'الإضاءة بتتقسم تلات درجات: ظل (تحت ٢٠٪ سطوع) · وسط · ضوء (فوق ٨٠٪) — تصميم كله «وسط» بيبان مسطّح.',
      '«الحرارة» رقم من -٢٥٥ لـ٢٥٥: موجب دافي (أحمر أكتر)، سالب بارد (أزرق أكتر)، وقريب من الصفر محايد.',
      '«علاقة الألوان» بتحدد: لون واحد · متجاورة · متكاملة · ثلاثية — من درجات الألوان الموجودة فعلًا، مش من نظريات.',
      '«أقرب لونين» بيوريك أقل تباين بين ألوان البالِت — لو قريب من ١:١ يبقى اللونين بيلخبطوا في التمييز.',
      '«احفظ البالِت في عيناتي» بيضيف الألوان لشريط العينات، و«انسخ الألوان» بياخد الـhex.'
    ],
    enSteps: [
      'Image → "Colour and lighting": it reads the pixels of the whole design and lists the palette actually used, with each colour’s share.',
      'Lighting splits into three bands: shadow (under 20% luminance) · midtone · highlight (over 80%) — an all-midtone design reads flat.',
      'Temperature is a number from −255 to 255: positive is warm (more red), negative is cool (more blue), near zero is neutral.',
      'Hue relationship names what the colours actually form: monochrome · analogous · complementary · triadic — measured, not asserted.',
      'Closest two colours shows the smallest contrast inside the palette — near 1:1 means two colours that are hard to tell apart.',
      'Save the palette to my swatches adds them to the swatch strip, and Copy the colours takes the hex list.'
    ]
  },
  {
    id: 'color-manage', section: 'export', ar: 'إدارة الألوان (ICC)', en: 'Colour management (ICC)',
    arSteps: [
      'لما تستورد صورة، البرنامج بيقرا البروفايل اللوني اللي جواها (اللي بيحدد ألوانها الحقيقية) وبيحفظه على الطبقة.',
      'صورة → «إدارة الألوان (ICC)»: بتشوف اسم البروفايل ومساحته ونوعه، وهل البناء ده يقدر يحوّله.',
      '«قِس فرق الألوان» بيوريك أكبر فرق والمتوسط في أول بكسلات قبل ما تحوّل.',
      '«حوّل الطبقة لـsRGB» بيعيد حساب بكسلات الطبقة بالتحويل الصح (مصفوفة الألوان + منحنى كل قناة)، والبروفايل بيتشال بعدها لأن الألوان بقت sRGB. تراجع واحد بيرجّع الحالة القديمة.',
      'بروفايلات LUT/CLUT (مطابع CMYK وسكانر) مش مدعومة: محتاجة مُدخِّل جدول ثلاثي الأبعاد (٣٣×٣٣×٣٣ × ٣ ≈ ١٠٧٬٨١١ قيمة لكل اتجاه) — اللوحة بتقول ده صريح بدل ما تعرض زرار مش بيعمل حاجة.'
    ],
    enSteps: [
      'When you import a picture the app reads the colour profile inside it — the thing that defines what its numbers actually mean — and keeps it on the layer.',
      'Image → "Colour management (ICC)": the profile name, colour space and kind, and whether this build can convert it.',
      'Measure the colour shift shows the biggest and average difference in the first pixels before you convert.',
      'Convert the layer to sRGB recomputes the layer pixels with the real transform (colorant matrix plus a curve per channel), then drops the profile because the colours are sRGB now. One undo brings the old state back.',
      'LUT/CLUT profiles (CMYK presses, scanners) are not supported: they need a 3D CLUT interpolator (33×33×33 × 3 ≈ 107,811 values per direction). The panel says so instead of showing a switch that does nothing.'
    ]
  },
  {
    id: 'local-edit', section: 'draw', ar: 'تعديل جزء من الصورة', en: 'Editing one part of a picture',
    arSteps: [
      'اختار الطبقة، وارسم تحديد (مستطيل أو حبل) حوالين الجزء اللي عايز تعدّله.',
      'القائمة → «تعديل جزء من الصورة»: اللوحة بتقول الجزء المحدد مقاسه كام، أو إن مفيش تحديد فهيتطبق على الطبقة كلها.',
      'حرّك السطوع/التباين/التشبع/درجة اللون/التنعيم، واضبط «نعومة الحواف» عشان الحد يبان طبيعي مش مقصوص.',
      '«طبّق على الجزء» — التعديل بيتخزن على الطبقة ويتحسب كل مرة، فتقدر تشيله من نفس اللوحة في أي وقت، وتراجع واحد بيشيله كمان.',
      'لو غيّرت رأيك في الجزء: شيل التعديل، ارسم تحديد جديد، وطبّق تاني — مفيش حاجة اتحرقت في الصورة.'
    ],
    enSteps: [
      'Select the layer, then draw a selection (rectangle or lasso) around the part you want to change.',
      'Menu → "Edit a part of the picture": the panel names the selected region and its size, or says there is no selection so the whole layer applies.',
      'Move brightness / contrast / saturation / hue / blur, and set Edge softness so the boundary looks natural instead of cut out.',
      'Press Apply to the part — the edit is stored on the layer and re-applied on every render, so it can be removed from the same panel, and one undo takes it away.',
      'Changed your mind about the region? Remove the edit, draw a new selection, apply again — nothing was baked into the pixels.'
    ]
  },
  {
    id: 'themes', section: 'start', ar: 'ثيمات الواجهة', en: 'Editor themes',
    arSteps: [
      'القائمة → «ثيمات الواجهة»: أربعة أشكال — داكن (الافتراضي) · فاتح · أزرق ليلي · ورقي.',
      'الاختيار بيتطبق على طول وبيتحفظ على جهازك، وبيترجع قبل أول رسم للصفحة فمفيش وميض بلون غلط.',
      'ده شكل البرنامج مش التصميم: التصدير بيتصدّر زي ما هو مهما كان الثيم.',
      'كل ثيم بيتقاس على الشاشة نفسها: كل كلمة ظاهرة بتتقاس على اللون اللي هي مرسومة عليه، وأقل نسبة لازم تكون ٤٫٥:١ — والرقم وعدد العناصر اللي تحته معروضين في اللوحة.'
    ],
    enSteps: [
      'Menu → "Editor themes": four looks — Dark (default), Light, Midnight, Paper.',
      'The choice applies immediately and is saved on your device; it is applied before the first paint, so there is no flash of the wrong colour.',
      'This is the app’s look, not your design: exports are exactly what you made, whatever the theme.',
      'Every theme is contrast-checked before it ships (text, muted text, background) — 4.5:1 minimum, with the numbers shown in the panel.'
    ]
  },
  {
    id: 'usage-mode', section: 'start', ar: 'وضع مبتدئ ووضع محترف', en: 'Beginner and expert mode',
    arSteps: [
      'القائمة → «وضع الاستخدام»: اختار «مبتدئ» أو «محترف». الاختيار بيتحفظ على جهازك.',
      '«مبتدئ» بيخلي ٦ أدوات من ١٢ (تحريك، فرشاة، ممحاة، تحديد، نص، شكل) و٢٨ لوحة من ٤٦: بيخبي القلم والعصا السحرية والاستنساخ واليد والحبل، واللوحات المتخصصة (3D، كليب فيديو، باني البرومبت، الأقنعة، الصلاحيات، الموافقات، منسّق الخطوات…)، وصفوفها من القوائم نفسها.',
      'مفيش حاجة اتشالت أو اتقفلت: بدّل لـ«محترف» في أي وقت وكل حاجة ترجع زي ما كانت.',
      'لوحة «وضع الاستخدام» بتقول العدد الظاهر وبتسمّي كل حاجة مخفية — تقدر تشوف الفرق قبل ما تبدّل.'
    ],
    enSteps: [
      'Menu → "Usage mode": pick Beginner or Expert. The choice is remembered on your device.',
      'Beginner keeps the essentials (move, brush, eraser, selection, text, shape) and hides the pen, magic wand, clone, hand and lasso tools, plus the machinery menus (plugins, permissions, approvals, settings).',
      'Nothing is removed or disabled: switch to Expert any time and everything comes back as it was.',
      'On a phone, beginner mode cuts the clutter in the side rail and the menu.'
    ]
  },
  {
    id: 'search', section: 'start', ar: 'البحث في كل حاجة', en: 'Search across everything',
    arSteps: [
      'اضغط في مربع البحث اللي في الشريط فوق، أو Ctrl/Cmd + K — الاتنين بيفتحوا نفس لوحة البحث.',
      'البحث بيلاقي: طبقات التصميم المفتوح · مشاريعك المحفوظة · أوامر البرنامج (أدوات، لوحات، تصدير…).',
      'بيفهم العربي بالـ«ال»: «الشعار» بيلاقي «شعار الشركة»، وبيتجاهل التشكيل.',
      'اختار أي نتيجة وبتنفّذ فعلًا: الطبقة بتتختار، المشروع بيفتح، والأمر بيشتغل — مفيش صف بيعمل حاجة نصّية.'
    ],
    enSteps: [
      'Tap the search box in the top bar, or press Ctrl/Cmd + K — both open the same search panel.',
      'It searches: layers of the open design, your saved projects, and the app commands (tools, panels, export…).',
      'Arabic matches with or without the article: «الشعار» finds «شعار الشركة», and harakat are ignored.',
      'Picking a result does the real thing: the layer is selected, the project opens, the command runs — no decorative rows.'
    ]
  },
  {
    id: 'compare', section: 'files', ar: 'مقارنة قبل/بعد', en: 'Before / after comparison',
    arSteps: [
      'القائمة → «مقارنة قبل/بعد»: اختار إصدار محفوظ (أو الصورة المرجع) وشوف الاتنين جنب بعض بنفس المقاس.',
      'اسحب الشريط في النص: الشمال «بعد» واليمين «قبل» — بتشوف الفرق في نفس المكان بدل ما تفتح وتقفل.',
      'تحت الصور سطر بيقول اللي اتغيّر بالأرقام: كام طبقة اتضافت، كام اتشالت، كام اتحركت، وكام نص اتغيّر — والتفصيل بأسماء الطبقات والأماكن.',
      'الصورتين بيتولّدوا من نفس مسار التصدير، فاللي بتقارنه هو اللي هيتصدّر فعلًا. ومحتاج إصدار محفوظ الأول من «سجل الإصدارات» → «احفظ إصدار».'
    ],
    enSteps: [
      'Menu → "Before / after": pick a saved version (or the reference image) and see both at the same scale.',
      'Drag the divider: left is after, right is before — you see the difference in place instead of opening and closing files.',
      'Under the pictures a line gives the numbers: how many layers were added, removed, moved, or had their text changed, with names and positions below.',
      'Both pictures come from the export path, so you compare what would actually be exported. Save a version first from Versions → "Save a version".'
    ]
  },
  {
    id: 'approvals', section: 'ai', ar: 'الموافقات: مين بيوافق على تعديلات المساعد', en: 'Approvals: who signs off on the assistant',
    arSteps: [
      'القائمة → «الموافقات وسجل القرارات»: أربع فئات (تحريك ومحاذاة، نصوص، صور، حذف أو إخفاء طبقات) ولكل واحدة اختيارين.',
      '«راجعني دايمًا» = كل اقتراح بيستنى موافقتك في لوحة «مراجعة الاقتراحات».',
      '«راجع الخطير بس» = التعديلات البسيطة بتتطبّق على طول، واللي بيغيّر صورة أو يخفي/يحذف طبقة بيفضل بيستنى — في الحالتين.',
      'كل «طبّق المحدد» أو «ارفض الكل» بيتكتب في السجل بالوقت وعدد الصفوف، وتقدر تمسح السجل من غير ما تغيّر المستويات.'
    ],
    enSteps: [
      'Menu → "Approvals and decisions": four categories (move and align, text, images, deleting or hiding layers), each with two choices.',
      '"Always review" means every proposal waits for you in the review panel.',
      '"Risky only" lets simple edits through and still stops anything that replaces an image or hides/deletes a layer.',
      'Every "Apply selected" or "Decline all" is written to the log with the time and row count; clearing the log leaves your levels alone.'
    ]
  },
  {
    id: 'bg-model', section: 'ai', ar: 'شيل الخلفية بموديل على جهازك', en: 'Remove the background with an on-device model',
    arSteps: [
      'افتح الطبقة اللي فيها الصورة، وبعدين القائمة → «الماسك» → «شيل الخلفية بالموديل».',
      'أول مرة بس بيحمّل الموديل (~٤٫٦MB) وبيقولك «بيجهّز الموديل» — بعد كده بيتخزن على الجهاز وبيشتغل بسرعة.',
      'الموديل بيدور على الموضوع في الصورة وبيشيل اللي حواليه. مش بيعتمد على لون معيّن زي «امسح من الحواف»، فبيشتغل مع خلفيات متدرّجة.',
      'النتيجة ماسك مش حذف: البكسلات الأصلية زي ما هي، وتقدر ترسم في الماسك بالفرشاة أو ترجّعها بـ«حذف الماسك».',
      'لو الصورة معقّدة (شعر، تفاصيل رفيعة) راجع الحواف، ولو الموديل مشتغلش استخدم «امسح من الحواف» كبديل.'
    ],
    enSteps: [
      'Open the layer with the picture, then Menu → Mask → "Remove background (model)".',
      'The first run only downloads the model (~4.6 MB) and says "Preparing the model"; after that it is stored on the device and runs quickly.',
      'The model looks for the subject and removes what surrounds it, so it also works on gradients, unlike the colour-tolerance "Remove from edges".',
      'The result is a mask, not a deletion: the pixels stay untouched, and you can brush in the mask or undo it with "Delete mask".',
      'For hard pictures (hair, fine detail) check the edges; if the model does not run, "Remove from edges" is the fallback.'
    ]
  },
  {
    id: 'ai-kilo', section: 'ai', ar: 'المساعد الذكي', en: 'The AI assistant',
    arSteps: [
      'القائمة → «مساعد AI» فيه أربع وظايف: تحليل التصميم بأرقام، اقتراح ألوان بتباين محسوب، كتابة نص عربي كطبقة، وبناء مشروع من بريف.',
      'كل نتيجة بتتحط في المستند — مفيش نص بيتكتب في الشات وخلاص.',
      'المفتاح بيتحفظ على جهازك، وما بيتحطّش في الكود ولا بيتبعت في أي هيدر غريب.'
    ],
    enSteps: [
      'Menu → AI assistant has four jobs: analyse the design with real numbers, suggest palettes with computed contrast, write Arabic copy into a text layer, and build a project from a brief.',
      'Every result lands in the document, not just in the chat.',
      'Your key stays on your device; it is never written into the code.'
    ],
    opens: 'ai'
  },
  {
    id: 'brief', section: 'ai', ar: 'استقبال بريف من أداة تانية', en: 'Receiving a brief from another tool',
    arSteps: [
      'البرنامج بيقرا مواصفات من `localStorage` باسم `pixexls.brief.spec` أو من رابط فيه `?brief_spec=`، ويبني مشروع بالمقاس والهوامش والألوان.',
      'المحتوى ما بيتألّفش من عنده — بيعمل المشروع فاضي بالألوان والمقاس بس.',
      'بعد القراءة بيمسح المفتاح، فالبريف بيتطبّق مرة واحدة.'
    ],
    enSteps: [
      'The app reads a spec from localStorage under `pixexls.brief.spec` or from `?brief_spec=`, and builds a project with that size, margin and colours.',
      'It invents no content: you get an empty project with the right size and colours.',
      'The key is deleted after reading, so a brief applies once.'
    ]
  },
  {
    id: 'projects', section: 'files', ar: 'المشاريع والحفظ', en: 'Projects and saving',
    arSteps: [
      'كل مشروع بيتحفظ على الجهاز، ولوحة «المشاريع» بتفتح أي واحد منهم.',
      'التبويبات فوق بتخليك تتنقل بين أكتر من مستند مفتوح.',
      'لو النت قطع، البرنامج بيكمل شغل، ولما يرجع بيحاول يحفظ تاني.'
    ],
    enSteps: [
      'Every project is saved on the device; the Projects panel opens any of them.',
      'Tabs above the canvas switch between several open documents.',
      'If the connection drops, work continues and saving retries when it returns.'
    ],
    opens: 'projects'
  },
  {
    id: 'versions', section: 'files', ar: 'النسخ والتراجع', en: 'Versions and undo',
    arSteps: [
      'Ctrl+Z تراجع وCtrl+Shift+Z إعادة، والبرنامج بيحتفظ بستين خطوة.',
      '«سجل النسخ» بيعمل نسخة محفوظة تقدر ترجعلها بعدين.',
      '«سجل الخطوات» بيوريك آخر الأوامر اللي اتعملت بالاسم.'
    ],
    enSteps: [
      'Ctrl+Z undoes and Ctrl+Shift+Z redoes; sixty steps are kept.',
      'Version history saves a snapshot you can come back to later.',
      'The step log lists the recent commands by name.'
    ],
    opens: 'versions'
  },
  {
    id: 'offline', section: 'files', ar: 'الشغل من غير إنترنت', en: 'Working offline',
    arSteps: [
      'البرنامج بيفتح من غير إنترنت بعد أول زيارة، لأن الملفات بتتخزن على الجهاز.',
      'لو ظهرت علامة «مفيش اتصال»، الشغل بيكمل والحفظ بيستنى.',
      'لو فيه نسخة جديدة جاهزة، بيظهر شريط تقدر تحدّث منه وقت ما تحب.'
    ],
    enSteps: [
      'After the first visit the app opens without a connection, because the files are stored on the device.',
      'An offline pill means work continues and saving waits.',
      'When a new version is ready a bar offers to update on your terms.'
    ]
  },
  {
    id: 'issue-report', section: 'help', ar: 'الإبلاغ عن مشكلة', en: 'Reporting an issue',
    arSteps: [
      'القائمة → مساعدة → «الإبلاغ عن مشكلة»: اختار النوع (حاجة مش شغالة · نتيجة غلط · بطء · طلب ميزة · لوحة وقعت).',
      'اكتب إيه اللي حصل وإيه اللي كنت متوقعه وخطوات تعيد المشكلة.',
      'البرنامج بيحط مع البلاغ بيانات مفيدة لوحده: الإصدار، الشاشة، الأداة، آخر ١٢ أمر، وآخر الأخطاء — والمعاينة بتوريك كل كلمة قبل ما تبعتها.',
      'اسم التصميم وأسماء الطبقات مش بيتشالوا غير لما تعلّم على الخانة بتاعتهم — المحتوى بتاعك مش بيانات تشخيص.',
      '«انسخ البلاغ» أو «نزّل ملف» أو «احفظه في البرنامج». مفيش سيرفر ولا حساب: مفيش حاجة بتتبعت لوحدها، وإنت اللي تبعتها.',
      'لو لوحة وقعت، صفحة الخطأ نفسها فيها زرار «بلّغ عن المشكلة» بيفتح البلاغ واسم اللوحة مكتوب.'
    ],
    enSteps: [
      'Menu → Help → "Report an issue": pick the kind (broken · wrong result · slow · feature request · panel crashed).',
      'Write what happened, what you expected, and the steps that repeat it.',
      'The app fills in the facts that make a report useful — version, screen, tool, the last 12 commands, the last errors — and the preview shows every word before you send it.',
      'The design name and layer names are left out unless you tick their box: your content is not diagnostics.',
      'Copy the report, download it as a file, or keep it in the app. There is no server and no account: nothing is sent by itself.',
      'If a panel crashed, its error page has a "Report this" button that opens the report with the panel name already in the box.'
    ]
  },
  {
    id: 'problem-panel', section: 'help', ar: 'لو اللوحة ما فتحتش', en: 'If a panel will not open',
    arSteps: [
      'جرّب تقفل اللوحة بـEsc وافتحها تاني من القائمة.',
      'لو البرنامج قال «حصل خطأ غير متوقع»، فيه زرار «احفظ وأعد التحميل» — شغلك محفوظ على الجهاز.',
      'لو المشكلة فضلت، افتح «حول» وابعت رقم النسخة اللي مكتوب هناك.'
    ],
    enSteps: [
      'Close the panel with Esc and open it again from the menu.',
      'If the app says something went wrong, the bar offers Save and reload; your work is saved on the device.',
      'If it keeps happening, open About and send the version number shown there.'
    ],
    opens: 'about'
  },
  {
    id: 'problem-slow', section: 'help', ar: 'لو البرنامج بقى بطيء', en: 'If it gets slow',
    arSteps: [
      'الصور الكبيرة والطبقات الكتير هما السبب الغالب — «حوّل لصورة» بيقلل عدد الطبقات.',
      'التصدير للفيديو بياخد وقت على الأجهزة الضعيفة؛ سيب التاب مفتوح وهو بيكمّل لوحده.',
      'قفل التابات الزيادة بيرجّع الذاكرة.'
    ],
    enSteps: [
      'Large images and many layers are the usual cause; Rasterize reduces the layer count.',
      'Video export takes a while on weaker devices; leave the tab open and it finishes on its own.',
      'Closing extra tabs gives memory back.'
    ]
  }
];

// Search over both languages, so a user can type "brush" or "فرشاة" and land on the same topic.
// Arabic search has to survive the definite article: someone types «الاختبارات» and the text says
// «اختبارات». Both sides are compared with a leading «ال» stripped, word by word.
export function normaliseArabic(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[\u064B-\u0652]/g, '')
    .split(/\s+/)
    .map((w) => (w.length > 3 && w.startsWith('ال') ? w.slice(2) : w))
    .join(' ');
}

export function matchesQuery(haystack, query) {
  const q = normaliseArabic(query).trim();
  if (!q) return true;
  const hay = normaliseArabic(haystack);
  return q.split(/\s+/).every((word) => hay.includes(word));
}

export function searchGuide(query, { lang = 'ar' } = {}) {
  const q = String(query || '').trim();
  if (!q) return GUIDE_TOPICS.slice();
  return GUIDE_TOPICS.filter((tp) =>
    matchesQuery([tp.ar, tp.en, ...(tp.arSteps || []), ...(tp.enSteps || []), tp.section].join(' '), q)
  );
}

export function topicsInSection(sectionId) {
  return GUIDE_TOPICS.filter((tp) => tp.section === sectionId);
}
