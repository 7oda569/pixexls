// Architecture decision records (req. 266): the choices this project actually made, with the
// alternative that was rejected and the price of the choice. Written as data so the panel and the
// docs show the same text — a decision recorded in two places drifts.

export const ADRS = [
  {
    id: 'ADR-001',
    date: '2026-12-29',
    status: 'accepted',
    title: 'سجل التراجع هو المصدر الوحيد لتاريخ التعديلات',
    context: 'بند ٢٤٩ طلب «سجل قرارات» يقول إيه اللي اتغير وليه. الطريقة المعتادة سجل منفصل بيتكتب جنب التعديل.',
    decision: 'السجل بيتحسب من نفس نسخ سجل التراجع (٦٠ خطوة) بمقارنة نسختين حقيقيتين — مفيش سجل تاني.',
    alternatives: 'سجل منفصل بيكتبه كل أمر تعديل — بيسمح بتفاصيل أكتر، بس ممكن يقول تغيير مش حصل.',
    cost: 'السجل محدود بـ٦٠ خطوة، ومش بيتحفظ في ملف المشروع.'
  },
  {
    id: 'ADR-002',
    date: '2026-12-30',
    status: 'accepted',
    title: 'كود الإضافات بيتنفّذ كـmodule من blob، مش new Function',
    context: 'CSP من غير unsafe-eval بيمنع new Function. محرّك الإضافات كان بيستخدمه.',
    decision: 'الكود بيتغلّف في export default async function (pixexls) وبيتحمّل كـmodule من blob URL جوّه worker معزول.',
    alternatives: 'نسيب unsafe-eval في السياسة — أسهل، بس بيخلي أي سكربت محقون يقدر ينفّذ كود.',
    cost: 'blob: لازم يكون في script-src، وimport بجملة مش مسموح جوّه الإضافة.'
  },
  {
    id: 'ADR-003',
    date: '2026-12-30',
    status: 'accepted',
    title: 'السياسة عبر meta لأن الاستضافة مابتديش هيدرات',
    context: 'GitHub Pages بيقدّم ملفات ساكنة؛ مفيش طريقة تحدد Content-Security-Policy هيدر.',
    decision: 'السياسة في <meta http-equiv> في index.html، وبنقول صريح إن frame-ancestors وreport-uri مش ممكنين كده.',
    alternatives: 'سيرفر وسيط بيحط الهيدرات — بيضيف تكلفة ومزوّد، ومرفوض بقرار «مفيش فلوس».',
    cost: 'الصفحة مش بتمنع نفسها من التحميل جوّه iframe، ومفيش تقارير انتهاك.'
  },
  {
    id: 'ADR-004',
    date: '2026-12-30',
    status: 'accepted',
    title: 'نواة ffmpeg محلية بدل CDN',
    context: 'script-src كان فيه unpkg.com لتحميل نواة ffmpeg لتصدير MP4.',
    decision: 'النواة (33.1MB) ومكتبة @ffmpeg/util جوّه الريبو، والتحميل lazy أول مرة حد يصدّر MP4.',
    alternatives: 'نسيب unpkg — صفر حجم في الريبو، بس أصل خارجي في السياسة واعتماد على شبكة تانية.',
    cost: 'الريبو أكبر بـ٣٣ ميجا؛ المنشور بيخدّمه gzip 11.7MB على الشبكة.'
  },
  {
    id: 'ADR-005',
    date: '2026-12-30',
    status: 'accepted',
    title: 'ألوان الحقول متغيّرات ثيم، مش قيم ثابتة',
    context: 'تعبئة حقل ثابتة غامقة مع نص بيتبع الثيم = 1.13:1 على الثيم الفاتح.',
    decision: '--field-fill و--field-line و--field-ph معرّفة في كل ثيم (٤ ثيمات)، والاختبار يقيس الأربعة × عرضين.',
    alternatives: 'قيم ثابتة لكل الثيمات — أبسط، بس بتكسر أي ثيم فاتح.',
    cost: 'أي ثيم جديد لازم يعرّف التلاتة، وإلا بياخد قيم الثيم الغامق.'
  },
  {
    id: 'ADR-006',
    date: '2026-12-29',
    status: 'accepted',
    title: 'التوكنز بتتقاس من التصميم مش بتُفترض',
    context: 'بند ٥٤ طلب توكنز (ألوان، مقاسات، مسافات). الطريقة السريعة: شبكة ٨ نقط جاهزة.',
    decision: 'الألوان من البالِت المقاس، والمسافات من الفروق الحقيقية بين الطبقات، والوحدة الأساسية أكبر وحدة بتقسم أغلب الفروق؛ ولو الفروق أقل من ٤ بنقول إنها افتراضية.',
    alternatives: 'شبكة ٨ جاهزة — بتشتغل مع أي تصميم، بس بتوصف تصميم تاني مش اللي قدامك.',
    cost: 'تصميم مش منتظم بيطلع توكنز مش حلوة — وبنقول ده بصراحة في اللوحة.'
  },
  {
    id: 'ADR-007',
    date: '2026-12-30',
    status: 'accepted',
    title: 'الأنماط بتتحول لطبقات حقيقية مش صور',
    context: 'مكتبة أنماط (٢٤٤) ممكن تتخزن كصور جاهزة تتحط على الكانفس.',
    decision: 'كل نمط وصفة (شكل + نص) بتتبني بـcreateTextLayer/createShapeLayer في خطوة تراجع واحدة، بأسماء ظاهرة في لوحة الطبقات.',
    alternatives: 'صور مسطّحة — أسرع في التنفيذ، بس مش قابلة للتعديل ولا للتحجيم.',
    cost: 'كل نمط لازم يتحسب من مقاس المستند، والمعاينة بترسمه بنفس المسار (شغل أكتر).'
  },
  {
    id: 'ADR-008',
    date: '2026-12-30',
    status: 'accepted',
    title: 'نسخ المعرفة في ذاكرة المتصفح، مش في ملف المشروع',
    context: 'بند ٢٥٠ طلب نسخ للتوكنز والأدلة. التخزين ممكن في المستند نفسه أو في المتصفح.',
    decision: 'النسخ في localStorage (٣٠ نسخة)، والمستند بيفضل فيه التوكنز الحالية بس.',
    alternatives: 'النسخ جوّه المستند — بتسافر مع الملف، بس بتكبّر كل حفظ وبتتعارض مع التعديل المتزامن.',
    cost: 'مسح بيانات المتصفح بيضيع النسخ، والتصميم بيفضل.'
  },
  {
    id: 'ADR-009',
    date: '2026-12-30',
    status: 'accepted',
    title: 'نوع الملف من محتواه مش من امتداده',
    context: 'file.type في المتصفح بييجي من الامتداد، فصفحة HTML اسمها .png بتعدي.',
    decision: 'أول ١٦ بايت هي اللي بتقرر النوع (file-guard.js)، والحدود معلنة في اللوحة بنفس أرقام الكود.',
    alternatives: 'الاعتماد على MIME + accept — أسرع، وبيعدّي ملفات متنكرة.',
    cost: 'كل رافع جديد لازم يمر على الفحص (لسه ٥ رافعات).'
  },
  {
    id: 'ADR-010',
    date: '2026-12-29',
    status: 'accepted',
    title: 'الخلفية مستثناة من الفهرس والتشابه والقياسات',
    context: 'الطبقة اللي بتملا الكانفس بتدخل في أي قياس شكلي وتخرب النتيجة.',
    decision: 'الخلفية مش أصل في فهرس الصور، ومش بتتحرك في تظبيط المسافات، ومش داخلة في التشابه — والسبب مكتوب في اللوحة بكلام المستخدم.',
    alternatives: 'ندخلها ونفلترها بعدين — بتخلّي كل تصميم «شبيه بنفسه» وبتخرب المسافات.',
    cost: 'مستخدم عنده صورة واحدة بس مش هيلاقي حاجة يتقارن بيها — بنقولها له صريح.'
  },
  {
    id: 'ADR-011',
    date: '2026-12-27',
    status: 'accepted',
    title: 'مفيش مزوّد مدفوع ومفيش التزام مالي',
    context: 'قرار صاحب المنتج: «مفيش فلوس ومفيش التزام بمزوّد مدفوع من غير كلامه».',
    decision: 'كل حاجة بتشتغل محليًا في المتصفح أو على استضافة مجانية؛ وأي بند محتاج مفتاح مدفوع بيتوقف وبيتبلّغ عنه.',
    alternatives: 'مزوّد مدفوع — جودة أعلى في الذكاء الاصطناعي، بس التزام مالي مش مسموح.',
    cost: '٤٦ بند ذكاء اصطناعي واقفين لحد ما القرار يتغير.'
  },
  {
    id: 'ADR-012',
    date: '2026-12-30',
    status: 'accepted',
    title: 'كل نص مستخدم بيتهرّب عند العرض، والاختبار بيمسح كل اللوحات',
    context: 'اسم إضافة فيه <style> لزم الصفحة كلها، واسم طبقة اتحوّل لوسم.',
    decision: 'esc() على أي نص مستخدم قبل ما يدخل HTML، وe2e302 بيفتح ٢٣ لوحة بـ٩ حمولات ويفشل لو النص الخام ظهر في innerHTML.',
    alternatives: 'نصلّح الحالات اللي المدقق لاقاها — أسرع، وبيسيب نفس النوع في مكان تاني (حصل ٣ مرات).',
    cost: 'أي لوحة جديدة لازم تتضاف لقايمة الاختبار.'
  }
];

// Superseding a decision (req. 266): a record is never rewritten in place. The old one keeps its text
// and its date and moves to `status: 'superseded'`; the new one carries `supersedes: 'ADR-0xx'`. This
// check is what makes that a real procedure instead of a convention someone has to remember.
export function validate(list = ADRS) {
  const problems = [];
  const ids = new Set();
  for (const a of list) {
    if (!a || !a.id) { problems.push('record without an id'); continue; }
    if (ids.has(a.id)) problems.push(`duplicate id ${a.id}`);
    ids.add(a.id);
    if (a.supersedes && !list.some((x) => x && x.id === a.supersedes)) problems.push(`${a.id} supersedes ${a.supersedes}, which does not exist`);
    if (a.supersedes === a.id) problems.push(`${a.id} supersedes itself`);
    if (a.status === 'superseded' && !list.some((x) => x && x.supersedes === a.id)) problems.push(`${a.id} is superseded but nothing supersedes it`);
  }
  return { ok: problems.length === 0, problems };
}

// The decision in force right now: the accepted records, minus any that a newer one replaced.
export function active(list = ADRS) {
  const replaced = new Set(list.filter((a) => a && a.supersedes).map((a) => a.supersedes));
  return list.filter((a) => a && a.status !== 'superseded' && !replaced.has(a.id));
}

export function byId(id) {
  return ADRS.find((a) => a.id === id) || null;
}

export function search(query, list = ADRS) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return list;
  return list.filter((a) => `${a.id} ${a.title} ${a.context} ${a.decision} ${a.alternatives} ${a.cost}`.toLowerCase().includes(q));
}

export function counts(list = ADRS) {
  return list.reduce((acc, a) => { acc[a.status] = (acc[a.status] || 0) + 1; return acc; }, {});
}
