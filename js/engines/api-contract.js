// API contracts (req. 270): what each module promises to other modules, and a check that the promise
// still matches the code. A contract that is only written in a document drifts; this one is verified
// against the module's real exports every time the panel runs.

export const CONTRACTS = [
  {
    module: 'js/core/store.js',
    what: 'المستند وكل تعديل عليه. كل تغيير بيمر من هنا عشان التراجع والحفظ التلقائي يفضلوا متزامنين.',
    exports: ['Store'],
    methods: ['addLayer', 'deleteLayer', 'updateLayer', 'commit', 'undo', 'redo', 'jumpToHistory', 'historyList'],
    stable: 'commit(label) بيرجع بعد ما النسخة تتسجل؛ updateLayer(id, patch, opts) بيرجع نتيجة فيها ok.'
  },
  {
    module: 'js/core/history.js',
    what: 'مكدس التراجع: نسخ كاملة من المستند مع تسمية ووقت.',
    exports: ['History'],
    methods: ['push', 'undo', 'redo', 'jumpTo', 'list', 'reset'],
    stable: 'push(doc, label) · undo() · redo() · jumpTo(index) · list() بيرجع {index,label,time,active}.'
  },
  {
    module: 'js/engines/design-tokens.js',
    what: 'توكنز التصميم المقاسة: ألوان، مقاسات نص، مسافات، حواف.',
    exports: ['extractTokens', 'saveTokens', 'applySpacing', 'applyType', 'tokensToCss', 'tokensToJson'],
    stable: 'extractTokens(store) بيرجع {ok, tokens} أو {ok:false, reason}.'
  },
  {
    module: 'js/engines/pattern-library.js',
    what: 'مكتبة الأنماط: وصفات بتتحول لطبقات حقيقية.',
    exports: ['PATTERNS', 'insertPattern', 'previewPattern'],
    stable: 'insertPattern(store, id) بيرجع {ok, added, layers, before, after} وبيعمل commit واحد.'
  },
  {
    module: 'js/engines/decision-log.js',
    what: 'سجل القرارات: بيقرا من مكدس التراجع، مش بيسجل بنفسه.',
    exports: ['buildLog', 'summarize', 'toMarkdown', 'loadNotes', 'setNote'],
    stable: 'buildLog(store) بيرجع صفوف {index,label,time,active,changes}.'
  },
  {
    module: 'js/engines/knowledge-versions.js',
    what: 'نسخ التوكنز والأدلة وأرقام المستند.',
    exports: ['capture', 'record', 'list', 'diff', 'restore', 'remove', 'toJson'],
    stable: 'record(store, note) بيرجع {ok, changed, id, count} — changed=false لو مفيش تغيير.'
  },
  {
    module: 'js/engines/file-guard.js',
    what: 'فحص الملفات المرفوعة من محتواها + الحدود المعلنة.',
    exports: ['checkFile', 'sniffBytes', 'reasonText', 'LIMITS', 'ACCEPTED'],
    stable: 'checkFile(file, {expect}) بيرجع {ok, kind, size, limit} أو {ok:false, reason}.'
  },
  {
    module: 'js/engines/security-audit.js',
    what: 'فحص سياسة الأمان في المتصفح الشغال.',
    exports: ['activePolicy', 'directives', 'summarise', 'probe'],
    stable: 'probe() بيرجع مصفوفة {id,label,blocked,expectedAllowed?}.'
  },
  {
    module: 'js/engines/plugin-engine.js',
    what: 'تشغيل الإضافات في worker معزول بكود بيتحمّل كـmodule.',
    exports: ['runPlugin', 'applyPluginOps', 'installPlugin', 'uninstallPlugin', 'grantPlugin', 'missingPermissions'],
    stable: 'runPlugin(plugin, doc) بيرجع {ok, ops, log} أو {ok:false, reason}.'
  },
  {
    module: 'js/engines/perf-budget.js',
    what: 'ميزانيات الأداء المقاسة في المتصفح.',
    exports: ['BUDGETS', 'measure', 'evaluate'],
    stable: 'evaluate(values) بيرجع صفوف {id,label,limit,value,pass}.'
  },
  {
    module: 'js/engines/adr.js',
    what: 'سجل القرارات الهندسية (مصدر واحد للوحة وللتوثيق).',
    exports: ['ADRS', 'byId', 'search', 'counts'],
    stable: 'كل قرار فيه id, date, status, title, context, decision, alternatives, cost.'
  }
];

// Checks every listed export against the module the browser actually loads.
export async function verifyAll(base = document.baseURI) {
  const out = [];
  for (const c of CONTRACTS) {
    try {
      const mod = await import(new URL(c.module, base).href);
      const missing = c.exports.filter((name) => !(name in mod));
      // A class contract lists the methods callers depend on: they must exist on the prototype.
      if (c.methods && c.exports.length === 1) {
        const cls = mod[c.exports[0]];
        const proto = cls && cls.prototype ? cls.prototype : {};
        for (const m of c.methods) if (typeof proto[m] !== 'function') missing.push(`${c.exports[0]}.${m}`);
      }
      out.push({ module: c.module, ok: missing.length === 0, missing, checked: c.exports.length + (c.methods ? c.methods.length : 0) });
    } catch (err) {
      out.push({ module: c.module, ok: false, missing: ['<module failed to load>'], checked: c.exports.length, error: String(err && err.message || err).slice(0, 120) });
    }
  }
  return out;
}

export function search(query, list = CONTRACTS) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return list;
  return list.filter((c) => `${c.module} ${c.what} ${c.exports.join(' ')}`.toLowerCase().includes(q));
}
