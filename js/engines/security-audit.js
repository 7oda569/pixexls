// Browser security posture (reqs. 332/333/334/336): what the page's own Content Security Policy
// actually blocks, proven by trying it in the running page rather than quoting the policy text.

export function activePolicy() {
  const el = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
  return el ? el.getAttribute('content') || '' : '';
}

export function directives() {
  const raw = activePolicy();
  const out = {};
  for (const part of raw.split(';')) {
    const bits = part.trim().split(/\s+/).filter(Boolean);
    if (!bits.length) continue;
    out[bits[0]] = bits.slice(1);
  }
  return out;
}

// Each probe tries something a policy should stop and reports whether the browser stopped it. A probe
// that succeeds is a hole with a name, not a footnote.
export async function probe() {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const results = [];

  // 1) Inline script: the classic injected <script>…</script>.
  delete window.__pxProbeInline;
  const inline = document.createElement('script');
  inline.textContent = 'window.__pxProbeInline = 1';
  document.body.appendChild(inline);
  inline.remove();
  await wait(30);
  results.push({ id: 'inline-script', label: 'سكربت مكتوب جوّه الصفحة', blocked: window.__pxProbeInline !== 1 });

  // 2) A remote script from an origin the policy does not list.
  delete window.__pxProbeRemote;
  await new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://example.com/px-probe.js';
    s.onerror = () => resolve();
    s.onload = () => { window.__pxProbeRemote = 1; resolve(); };
    document.head.appendChild(s);
    setTimeout(resolve, 2500);
  });
  results.push({ id: 'remote-script', label: 'سكربت من أصل مش مسموح', blocked: window.__pxProbeRemote !== 1 });

  // 3) <object>/<embed>: plugin surfaces that are not needed here.
  const obj = document.createElement('object');
  obj.type = 'text/html';
  obj.data = 'data:text/html,<b>probe</b>';
  document.body.appendChild(obj);
  await wait(30);
  const objLoaded = !!(obj.contentDocument && obj.contentDocument.body);
  obj.remove();
  results.push({ id: 'object-embed', label: 'كائن <object> جوه الصفحة', blocked: !objLoaded });

  // 4) eval / new Function: the plugin engine needs this one, so the probe reports it as allowed
  //    on purpose — a green tick here would be a lie.
  let evalAllowed = false;
  try { evalAllowed = new Function('return 1 + 1')() === 2; } catch { evalAllowed = false; }
  results.push({ id: 'eval', label: 'تنفيذ كود بالـeval / new Function', blocked: !evalAllowed, expectedAllowed: evalAllowed });

  return results;
}

// Plain-language summary of the directives, for the panel.
export function summarise() {
  const d = directives();
  const row = (key, ar) => ({ key, ar, values: d[key] || null });
  return [
    row('default-src', 'الأصل الافتراضي لكل حاجة'),
    row('script-src', 'مصادر السكربت'),
    row('style-src', 'مصادر الستايل'),
    row('img-src', 'مصادر الصور'),
    row('media-src', 'مصادر الفيديو والصوت'),
    row('connect-src', 'الطلبات الشبكية'),
    row('worker-src', 'الـworkers'),
    row('object-src', 'الكائنات <object>/<embed>'),
    row('base-uri', 'عنوان <base>'),
    row('form-action', 'إرسال النماذج')
  ];
}
