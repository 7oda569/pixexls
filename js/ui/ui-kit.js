// Small DOM helpers shared by every panel. No framework, no build step.
export function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function slider({ id, label, value, min, max, step = 1, unit = '', desc = '' }) {
  return `<div class="field">
    <div class="row"><span class="lbl">${esc(label)}</span><span class="grow"></span>
      <input type="number" class="num" id="${id}-num" value="${value}" step="${step}" aria-label="${esc(label)}">
    </div>
    <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}" data-unit="${unit}" aria-label="${esc(label)}">
    ${desc || `<span id="${id}-desc"></span>` ? `<div class="small-note" id="${id}-desc" style="margin-top:2px;opacity:.8">${esc(desc)}</div>` : ''}
  </div>`;
}

// Keeps a slider's description in step with its value: «strength 40» is not allowed to stand alone.
export function bindDesc(root, id, fn) {
  const box = root.querySelector(`#${id}-desc`);
  const range = root.querySelector(`#${id}`);
  if (!box || !range) return;
  const paint = () => {
    try {
      const r = fn(Number(range.value));
      // Either a plain sentence, or { text, formula } — the formula goes in the tooltip so the line under
      // the slider stays readable on a phone.
      if (r && typeof r === 'object') {
        box.textContent = r.text || '';
        if (r.formula) box.title = r.formula;
        box.setAttribute('dir', 'ltr');
      } else {
        box.textContent = r || '';
      }
    } catch { box.textContent = ''; }
  };
  range.addEventListener('input', paint);
  const num = root.querySelector(`#${id}-num`);
  if (num) num.addEventListener('input', paint);
  paint();
}

export function bindSlider(root, id, onChange) {
  const range = root.querySelector(`#${id}`);
  const num = root.querySelector(`#${id}-num`);
  if (!range) return;
  const apply = (raw) => {
    let v = Number(raw);
    if (!Number.isFinite(v)) return;
    v = Math.min(Number(range.max), Math.max(Number(range.min), v));
    range.value = v;
    if (num) num.value = v;
    onChange(v);
  };
  range.addEventListener('input', () => apply(range.value));
  if (num) {
    num.addEventListener('input', () => apply(num.value));
    num.addEventListener('blur', () => apply(num.value));
  }
}

export function seg({ id, options, value }) {
  return `<div class="seg" id="${id}">${options.map((o) =>
    `<button type="button" data-value="${esc(o.value)}" class="${o.value === value ? 'on' : ''}">${esc(o.label)}</button>`).join('')}</div>`;
}

export function bindSeg(root, id, onChange) {
  const segEl = root.querySelector(`#${id}`);
  if (!segEl) return;
  segEl.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-value]');
    if (!btn) return;
    for (const b of segEl.querySelectorAll('button')) b.classList.toggle('on', b === btn);
    onChange(btn.dataset.value);
  });
}

export function select({ id, options, value }) {
  return `<select id="${id}">${options.map((o) =>
    `<option value="${esc(o.value)}" ${o.value === value ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`;
}

export function colorField({ id, label, value }) {
  return `<div class="field"><span class="lbl">${esc(label)}</span>
    <input type="color" id="${id}" value="${esc(value)}" aria-label="${esc(label)}"></div>`;
}

export function bindColor(root, id, onChange) {
  const input = root.querySelector(`#${id}`);
  if (!input) return;
  input.addEventListener('input', () => onChange(input.value));
}
