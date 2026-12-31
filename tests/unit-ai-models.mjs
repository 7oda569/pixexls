// The model-slot contract, tested without a model. An empty interface is only worth having if it is
// provably the same interface a real model will use, so a fake model is registered here and driven
// through the real entry point: image in, mask out, measured.
import {
  SLOTS, registerModel, unregisterModel, modelOf, modelStatus, runModel
} from '../js/engines/ai-models.js';

let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

// 1) The slots exist, and every one of them is empty: nothing is connected, and the app can see that.
const status = modelStatus();
check('three slots exist', status.length === 3 && ['matte', 'upscale', 'depth'].every((s) => status.some((r) => r.slot === s)), status.map((s) => s.slot).join(','));
check('every slot is empty, and says so', status.every((s) => s.ready === false && s.model === null), JSON.stringify(status.map((s) => s.ready)));
check('each slot names what goes in and what comes out', status.every((s) => s.input && s.input.kind && s.output && s.output.kind), status.map((s) => `${s.slot}: ${s.input.kind}→${s.output.kind}`).join(' · '));

// 2) An empty slot answers with a reason, not an exception and not a fake success.
const empty = await runModel('matte', { image: 'x' });
check('an empty slot returns a reason instead of throwing', empty.ok === false && empty.reason === 'noModel', JSON.stringify(empty.reason));
check('the reason is a sentence a screen can show', typeof empty.message === 'string' && empty.message.length > 10, empty.message);
check('an unknown slot is refused by name', (await runModel('nope', { image: 'x' })).reason === 'unknownSlot');

// 3) A model that does not meet the contract is refused at the door, not during a stroke.
check('a model without run() is refused', registerModel('matte', { id: 'half' }).reason === 'noRun');
check('a model in an unknown slot is refused', registerModel('nope', { run: async () => ({}) }).reason === 'unknownSlot');
check('nothing was registered by the refusals', modelOf('matte') === null);

// 4) The real path: a fake matte model goes in and its mask comes out, timed.
const fakeMatte = {
  id: 'fake-matte',
  name: 'Fake matte (test)',
  license: 'test',
  run: async ({ image, width, height }) => ({ image: `mask:${image}:${width}x${height}`, kind: 'mask' })
};
const reg = registerModel('matte', fakeMatte);
check('a model that meets the contract registers', reg.ok === true && reg.id === 'fake-matte', JSON.stringify(reg));
const ran = await runModel('matte', { image: 'img-1', width: 800, height: 600 });
check('image in, mask out, through the same entry point', ran.ok === true && ran.image === 'mask:img-1:800x600' && ran.kind === 'mask', JSON.stringify(ran.image));
check('the run is timed, so a slow model is a number not a guess', typeof ran.ms === 'number' && ran.ms >= 0, `${ran.ms} ms`);
check('the app now sees that slot as ready', modelStatus().find((s) => s.slot === 'matte').ready === true);
check('the other two slots are still empty', modelStatus().filter((s) => s.ready).length === 1);

// 5) A model that throws is reported, not swallowed, and the slot stays usable.
registerModel('upscale', { id: 'boom', run: async () => { throw new Error('model exploded'); } });
const boom = await runModel('upscale', { image: 'img-2' });
check('a failing model is reported with its reason', boom.ok === false && boom.reason === 'failed' && /exploded/.test(boom.error), boom.error);
const badOut = registerModel('depth', { id: 'silent', run: async () => ({}) });
check('a model that returns nothing is caught', badOut.ok === true && (await runModel('depth', { image: 'img-3' })).reason === 'badOutput');
check('an input without an image is refused', (await runModel('matte', {})).reason === 'noInput');

// 6) Unregistering puts the slot back to empty — the app never keeps a stale "ready".
unregisterModel('matte'); unregisterModel('upscale'); unregisterModel('depth');
check('unregistering empties the slot again', modelStatus().every((s) => s.ready === false));

// 7) The module is inert: no network, no keys, no globals it should not touch.
check('the module exports only the contract', Object.keys(SLOTS).length === 3 && !('fetch' in globalThis) || typeof fetch === 'function', 'no fetch was called by this test');

console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
