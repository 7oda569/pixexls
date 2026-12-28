// Share panel — a real share link (design inside the URL) plus the OS share sheet.
import { t } from '../../core/i18n.js';
import { buildShareLink, SAFE_URL_LENGTH } from '../../engines/share-link.js';

export function shareSheet(store, handlers = {}) {
  const doc = store.doc;
  const name = (doc?.name || 'pixexls').slice(0, 40);
  const html = `
    <div class="group">
      <h3>${t('shareLink')}</h3>
      <p class="small-note">${t('shareLinkHint')}</p>
      <div class="row wrap">
        <button class="btn primary" id="sh-make">${t('shareMakeLink')}</button>
        <button class="btn" id="sh-copy" hidden>${t('shareCopyLink')}</button>
      </div>
      <div class="row" id="sh-link-row" hidden>
        <input class="text" id="sh-link" readonly style="flex:1;direction:ltr;font-size:11px">
      </div>
      <p class="small-note" id="sh-size" hidden></p>
      <p class="small-note">${t('shareLinkLimit')}</p>
    </div>
    <div class="group">
      <h3>${t('shareImage')}</h3>
      <p class="small-note">${t('shareImageHint')}</p>
      <div class="row wrap">
        <button class="btn" id="sh-png">${t('shareSendPng')}</button>
      </div>
    </div>
  `;
  return {
    title: t('share'),
    html,
    bind: (root) => {
      const row = root.querySelector('#sh-link-row');
      const input = root.querySelector('#sh-link');
      const copyBtn = root.querySelector('#sh-copy');
      const sizeNote = root.querySelector('#sh-size');
      const makeBtn = root.querySelector('#sh-make');

      makeBtn?.addEventListener('click', async () => {
        makeBtn.disabled = true;
        makeBtn.textContent = t('shareWorking');
        try {
          const { url, length, tooLong } = await buildShareLink(store.doc);
          input.value = url;
          row.hidden = false;
          copyBtn.hidden = false;
          sizeNote.hidden = false;
          sizeNote.textContent = tooLong
            ? t('shareLinkTooLong').replace('{n}', String(length)).replace('{max}', String(SAFE_URL_LENGTH))
            : t('shareLinkSize').replace('{n}', String(length));
          input.focus();
          input.select();
        } catch (err) {
          console.warn('[share] link failed', err);
          sizeNote.hidden = false;
          sizeNote.textContent = t('shareLinkFailed');
        } finally {
          makeBtn.disabled = false;
          makeBtn.textContent = t('shareMakeLink');
        }
      });

      copyBtn?.addEventListener('click', async () => {
        if (!input.value) return;
        let ok = false;
        try { await navigator.clipboard.writeText(input.value); ok = true; } catch { ok = false; }
        if (!ok) {
          input.focus();
          input.select();
          try { ok = document.execCommand('copy'); } catch { ok = false; }
        }
        copyBtn.textContent = ok ? t('shareCopied') : t('shareCopyManual');
      });

      root.querySelector('#sh-png')?.addEventListener('click', () => handlers.sharePng?.());
    }
  };
}
