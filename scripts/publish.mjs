// One command to ship: build → pre-push gate → push → post-push gate → revert if the live site
// fails. The two gates ask the same questions at the two moments that matter: before anything
// reaches GitHub, and again once GitHub Pages is serving it.
//
//   npm run publish                  build, gate, push, verify, revert on failure
//   npm run publish -- --no-build    ship what is already built
import { execSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { stdio: 'inherit', ...opts });
const say = (msg) => console.log(`\n=== ${msg}`);

const noBuild = process.argv.includes('--no-build');
if (!noBuild) {
  say('build');
  const b = run('npm', ['run', 'build']);
  if (b.status !== 0) { console.log('build failed — nothing pushed.'); process.exit(1); }
}

say('pre-push gate (this disk)');
const pre = run('node', ['scripts/prepush-gate.mjs']);
if (pre.status !== 0) { console.log('PRE-PUSH GATE FAILED — nothing pushed. The live site was not touched.'); process.exit(1); }

const head = execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
const branch = execSync('git rev-parse --abbrev-ref HEAD', { encoding: 'utf8' }).trim();
const token = readFileSync(join(homedir(), '.gh_token_pat'), 'utf8').trim();
say(`push ${head.slice(0, 7)} on ${branch}`);
const push = run('git', ['push', '-q', `https://7oda569:${token}@github.com/7oda569/pixexls.git`, `HEAD:${branch}`]);
if (push.status !== 0) { console.log('push failed — the live site is unchanged.'); process.exit(1); }

// GitHub Pages needs a moment before it serves the new tree.
say('waiting for the published site');
await new Promise((r) => setTimeout(r, 50000));

say('post-push gate (the published site)');
const post = run('node', ['scripts/deploy-gate.mjs']);
if (post.status === 0) {
  console.log(`\nPUBLISHED ${head.slice(0, 7)} — both gates passed.`);
  process.exit(0);
}

// The live site failed its gate. Revert the commit that just went out and put the previous tree back.
say('the published site failed its gate — reverting');
const revert = run('git', ['revert', '--no-edit', head]);
if (revert.status !== 0) {
  console.log(`Could not revert automatically. The last good commit is ${head}. Fix by hand before anything else.`);
  process.exit(2);
}
const pushBack = run('git', ['push', '-q', `https://7oda569:${token}@github.com/7oda569/pixexls.git`, `HEAD:${branch}`]);
if (pushBack.status !== 0) {
  console.log('The revert commit exists locally but the push back failed. Push it by hand now.');
  process.exit(3);
}
await new Promise((r) => setTimeout(r, 50000));
const after = run('node', ['scripts/deploy-gate.mjs']);
console.log(after.status === 0
  ? `\nREVERTED — ${head.slice(0, 7)} is out, the previous tree is live and healthy again.`
  : '\nREVERTED BUT STILL FAILING — the previous tree is not healthy either. Stop and look before anything else.');
process.exit(after.status === 0 ? 4 : 5);
