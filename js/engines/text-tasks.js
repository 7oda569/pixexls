// Text tasks — what the editor asks a text model to do, and what happens to the answer.
// The prompts are built here (pure, testable), the call goes through the provider registry, and the
// result never lands on the design without the user pressing a button.

export const TASKS = [
  { id: 'rewrite', ar: 'أعد الصياغة', en: 'Rewrite', cap: 'rewrite' },
  { id: 'proofread', ar: 'دقّق لغويًا', en: 'Proofread', cap: 'proofread' },
  { id: 'titles', ar: 'اقترح عناوين', en: 'Suggest titles', cap: 'titles' },
  { id: 'adCopy', ar: 'نص إعلاني', en: 'Ad copy', cap: 'adCopy' },
  { id: 'describe', ar: 'وصف التصميم', en: 'Describe the design', cap: 'describe' }
];

// A short, Arabic-aware instruction. Short on purpose: every token costs the user money.
export function buildPrompt(task, { text = '', doc = null, extra = '' } = {}) {
  const arabic = /[\u0600-\u06FF]/.test(text);
  const lang = arabic ? 'عربية' : 'English';
  const context = doc ? `سياق: تصميم ${doc.width}×${doc.height} فيه ${(doc.layers || []).length} طبقة.` : '';
  switch (task) {
    case 'rewrite':
      return { system: `أنت محرر نصوص تصميم. أعد صياغة النص بال${lang} بنفس المعنى وأقل كلمات. رجّع النص بس.`, prompt: `${context}\nالنص:\n${text}` };
    case 'proofread':
      return { system: `صحّح الأخطاء الإملائية والنحوية في النص التالي بال${lang} من غير ما تغيّر الأسلوب. رجّع النص المصحّح بس.`, prompt: text };
    case 'titles':
      return { system: `اقترح ٥ عناوين قصيرة بال${lang} مناسبة لهذا النص، كل عنوان في سطر، من غير ترقيم.`, prompt: `${context}\nالنص:\n${text}` };
    case 'adCopy':
      return { system: `اكتب نصًا إعلانيًا قصيرًا بال${lang} (سطر عنوان + سطر شرح) مناسب للتصميم ده.`, prompt: `${context}\n${extra || text}` };
    case 'describe':
      return { system: `وصف التصميم التالي بال${lang} في جملتين: النوع، الألوان، والتكوين.`, prompt: `${context}\nالطبقات: ${(doc && doc.layers || []).slice(0, 12).map((l) => `${l.type}:${l.name}`).join(' · ')}` };
    default:
      return { system: `أعد صياغة النص بال${lang}. رجّع النص بس.`, prompt: text };
  }
}

// Models like to wrap answers in quotes or a code fence; the design wants the bare text.
export function cleanResult(raw) {
  let text = String(raw || '').trim();
  text = text.replace(/^```[a-z]*\n?/i, '').replace(/```$/, '').trim();
  text = text.replace(/^["'«“](.*)["'»”]$/s, '$1').trim();
  return text;
}

// Titles come back as a list; keep them as lines, not as one paragraph.
export function splitTitles(text, max = 5) {
  return String(text || '')
    .split(/\n+/)
    .map((l) => l.replace(/^\s*[-•*\d.)]+\s*/, '').trim())
    .filter(Boolean)
    .slice(0, max);
}
