// Message names shared with the service worker (req. 407).
// sw.js is a classic worker and cannot import this module, so it repeats the string; e2e406 proves the
// two still agree by sending this exact message to the live worker and waiting for its answer — that is
// what keeps the "new version" button from silently doing nothing after a rename on one side only.
export const SKIP_WAITING = 'pixexls:skip-waiting';
export const SKIP_WAITING_LEGACY = 'SKIP_WAITING';
