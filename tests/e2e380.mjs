// The version the app reports and the version the service worker caches under must be the same string.
// They drifted once (status.js 0.147.97 while sw.js was 0.148.42) and nothing caught it, so the About
// sheet named a release that was not the one running.
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const results = [];
const check = (n, p, d = '') => { results.push({ n, p }); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const get = async (path) => (await fetch(BASE + '/' + path, { cache: 'no-cache' })).text();
const statusSrc = await get('js/core/status.js');
const swSrc = await get('sw.js');
const appV = (statusSrc.match(/VERSION\s*=\s*'([^']+)'/) || [])[1];
const swV = (swSrc.match(/VERSION\s*=\s*'pixexls-([^']+)'/) || [])[1];
check('both files declare a version', !!appV && !!swV, `app ${appV} · sw ${swV}`);
check('the app version and the service-worker version match', appV === swV, `app ${appV} · sw ${swV}`);
const pass = results.filter((r) => r.p).length;
console.log(`\n${pass}/${results.length}`);
process.exit(pass === results.length ? 0 : 1);
