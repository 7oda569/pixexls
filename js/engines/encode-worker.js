// Image encoding off the main thread.
// WebP is the slow one: the browser's encoder takes ~6x a PNG at the same size, and it used to
// run on the main thread, so pressing "WebP" froze the page for that long. An OffscreenCanvas
// in a worker runs the same encoder without touching the page.
self.onmessage = async (e) => {
  const { id, bitmap, type, quality } = e.data || {};
  try {
    const cv = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = cv.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    const blob = await cv.convertToBlob({ type, quality });
    const buf = await blob.arrayBuffer();
    self.postMessage({ id, ok: true, type: blob.type, size: blob.size, buf }, [buf]);
  } catch (err) {
    self.postMessage({ id, ok: false, error: String((err && err.message) || err) });
  } finally {
    try { bitmap.close(); } catch { /* ignore */ }
  }
};
