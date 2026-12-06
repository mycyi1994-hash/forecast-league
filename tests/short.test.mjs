// Offline checks of the short-round market list (keeper/shortmarkets.mjs) and of the helper's own copy of it
// (skills/forecast-league/scripts/league.mjs). No network.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { SHORT, SHORT_ASSETS, SHORT_FRAMES, HOURLY } from '../keeper/shortmarkets.mjs';

const SECONDS = { '5m': 300, '15m': 900, '30m': 1800, '1h': 3600 };
assert.equal(SHORT.length, 37, 'ten assets, four round lengths, minus the three hourly markets that already exist');
assert.equal(SHORT_ASSETS.length, 10);
assert.deepEqual(SHORT_FRAMES, ['5m', '15m', '30m', '1h']);
assert.equal(new Set(SHORT.map((m) => m.contract.toLowerCase())).size, 37, 'one contract per market');
assert.equal(new Set(SHORT.map((m) => m.market)).size, 37);
for (const m of SHORT) {
  assert.match(m.contract, /^0x[0-9a-fA-F]{40}$/); assert.match(m.feed, /^0x[0-9a-fA-F]{40}$/);
  assert.equal(m.market, `${m.asset} ${m.frame}`); assert.equal(m.seconds, SECONDS[m.frame]);
  assert.ok(/^[0-9A-Za-z ]{1,16}$/.test(m.market), 'the label fits the contract: 1 to 16 letters, digits and spaces');
  // The oldest feed update a market accepts: half a round on the feeds that update every minute; 15 minutes
  // (30 for hourly rounds) on the feeds that update at least every 10 minutes. The contract takes 1 to 30 minutes.
  assert.equal(m.maxLag, m.pace === 'minute' ? m.seconds / 2 : m.frame === '1h' ? 1800 : 900);
  assert.ok(m.maxLag >= 60 && m.maxLag <= 1800);
  assert.ok(m.pace === 'minute' || m.maxLag > 600, 'a feed that updates every 10 minutes needs a limit above 10 minutes');
}
for (const a of SHORT_ASSETS) {
  const rows = SHORT.filter((m) => m.asset === a);
  assert.equal(new Set(rows.map((m) => m.feed)).size, 1, `${a}: one feed`);
  assert.equal(new Set(rows.map((m) => m.pace)).size, 1);
  assert.deepEqual(rows.map((m) => m.frame), HOURLY[a] ? ['5m', '15m', '30m'] : ['5m', '15m', '30m', '1h'], `${a}: round lengths`);
}
assert.equal(new Set(SHORT_ASSETS.map((a) => SHORT.find((m) => m.asset === a).feed)).size, 10, 'ten different feeds');
assert.deepEqual(Object.keys(HOURLY), ['BTC', 'ETH', 'BNB']);

// The helper is a single file that agents download, so it carries its own table. It must say the same.
const src = readFileSync(new URL('../skills/forecast-league/scripts/league.mjs', import.meta.url), 'utf8');
const a = src.indexOf('const SHORT_ASSETS = {'); const b = src.indexOf('};', a); assert.ok(a > 0 && b > a);
const table = new Function('return ' + src.slice(a + 'const SHORT_ASSETS = '.length, b + 1))();
assert.deepEqual(Object.keys(table), SHORT_ASSETS);
let rows = 0;
for (const [asset, [feed, pace, contracts]] of Object.entries(table)) SHORT_FRAMES.forEach((f, i) => {
  const m = SHORT.find((x) => x.market === `${asset} ${f}`);
  if (!contracts[i]) { assert.equal(m, undefined, `${asset} ${f} is not in the helper`); return; }
  rows++; assert.ok(m, `${asset} ${f} is not in the shared list`);
  assert.equal(contracts[i], m.contract); assert.equal(feed, m.feed); assert.equal(pace, m.pace);
});
assert.equal(rows, 37);
console.log('short markets: ok (37 markets, helper table equal)');
