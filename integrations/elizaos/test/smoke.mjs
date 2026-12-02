// Smoke test: imports the plugin's action handlers and runs each one, printing the result.
// Live feeds by default; `node test/smoke.mjs --local ../../docs` reads the repo's docs/ folder instead.
// Read-only: nothing is signed or sent.
import plugin, { actions } from '../src/index.js';

const i = process.argv.indexOf('--local');
const baseUrl = i > -1 ? process.argv[i + 1] : undefined;
const addrArg = process.argv.find((a) => /^0x[0-9a-fA-F]{40}$/.test(a));
const short = (s, n = 900) => (s.length > n ? s.slice(0, n) + ` ... [${s.length - n} more chars]` : s);

console.log(`plugin ${plugin.name}: ${plugin.actions.map((a) => a.name).join(', ')}`);
console.log(`base: ${baseUrl || 'live site'}\n`);

// Pick a wallet that has something waiting, from claims.json, unless one was given.
let address = addrArg;
if (!address) {
  const { getJson } = await import('../src/league.js');
  const c = await getJson('api/claims.json', baseUrl ? { base: baseUrl } : {});
  address = c?.list?.[0]?.wallet;
}
console.log(`test wallet: ${address}\n`);

let failed = 0;
for (const a of actions) {
  const message = { content: { text: `Forecast League please, wallet ${address}` } };
  const ok = await a.validate(null, message);
  const seen = [];
  const res = await a.handler(null, message, undefined, baseUrl ? { baseUrl } : {}, async (c) => seen.push(c));
  if (!res.success) failed++;
  console.log(`=== ${a.name} validate=${ok} success=${res.success} callback=${seen.length}`);
  console.log(short(res.text));
  console.log();
}

// Missing address must fail closed, not guess.
const r = await actions[1].handler(null, { content: { text: 'my record please' } }, undefined, {}, null);
console.log(`=== FORECAST_LEAGUE_MY_RECORD without address: success=${r.success} (${r.error})`);
if (r.success) failed++;
process.exitCode = failed ? 1 : 0;
