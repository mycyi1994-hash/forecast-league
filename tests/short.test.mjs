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

// The deployment table (launch/short_rounds/markets.tsv) and its call data files say the same as the shared list.
const { loadRows, callData, checkPreview, FACTORY } = await import('../launch/short_rounds/deploy.mjs');
const table2 = loadRows();
assert.equal(table2.length, 37);
const word = (hex, i) => hex.slice(2 + 64 * i, 2 + 64 * (i + 1));
const codes = new Set();
table2.forEach((r, i) => {
  const m = SHORT[i];
  assert.equal(r.n, i + 1); assert.equal(r.market, m.market, 'same order as the shared list');
  assert.equal(r.address, m.contract); assert.equal(r.feed, m.feed); assert.equal(r.seconds, m.seconds); assert.equal(r.maxLag, m.maxLag);
  const data = callData(r); // throws when the file hash, the salt or the constructor arguments differ from the table
  // Constructor arguments: Agent ID registry, feed, squads, round seconds, price-age limit, label.
  assert.equal(r.args.length, 2 + 64 * 6);
  assert.equal('0x' + word(r.args, 0).slice(24), '0x60b9262456de011f7d15a54cdd8c48baaa8b022f');
  assert.equal('0x' + word(r.args, 1).slice(24), m.feed.toLowerCase());
  assert.equal('0x' + word(r.args, 2).slice(24), '0x1eaeee5ba7582858b266920e79938203e92120d0');
  assert.equal(parseInt(word(r.args, 3), 16), m.seconds); assert.equal(parseInt(word(r.args, 4), 16), m.maxLag);
  assert.equal(Buffer.from(word(r.args, 5), 'hex').toString('utf8').replace(/\0+$/, ''), m.market);
  codes.add(data.slice(66, data.length - 64 * 6));
});
assert.equal(codes.size, 1, 'every market is created from the same code; only the constructor arguments differ');

// The gate in front of every deployment call: a wallet preview is sent only when all of this holds.
const clean = () => ({ success: true, data: { requestId: 'abc', parsedTx: { transactionType: 'ContractInteraction', contractAddress: FACTORY }, simulationResult: { gasTokenFromData: 0, balanceChanges: [], simulationErrorDetail: null, simulationCode: '000000000', preCheckCode: '', authorityChanges: [], allowanceChanges: [] }, risks: { addresses: [], riskDetails: [], riskBehaviors: [] }, tokenInfos: [], requireConfirmation: false, expiresAt: 1, gasLimit: null } });
assert.deepEqual(checkPreview(clean()), []);
const broken = [
  ['not successful', (j) => { j.success = false; }],
  ['no request id', (j) => { j.data.requestId = ''; }],
  ['another contract', (j) => { j.data.parsedTx.contractAddress = '0x000000000000000000000000000000000000dEaD'; }],
  ['no parsed call', (j) => { delete j.data.parsedTx; }],
  ['simulation failed', (j) => { j.data.simulationResult.simulationCode = '100000001'; }],
  ['simulation error text', (j) => { j.data.simulationResult.simulationErrorDetail = 'execution reverted'; }],
  ['pre-check', (j) => { j.data.simulationResult.preCheckCode = 'X1'; }],
  ['no simulation', (j) => { delete j.data.simulationResult; }],
  ['value attached', (j) => { j.data.simulationResult.gasTokenFromData = 1; }],
  ['balance change', (j) => { j.data.simulationResult.balanceChanges = [{ token: 'BNB', amount: '-1' }]; }],
  ['balance list missing', (j) => { delete j.data.simulationResult.balanceChanges; }],
  ['approval', (j) => { j.data.simulationResult.allowanceChanges = [{ spender: '0x1' }]; }],
  ['authority', (j) => { j.data.simulationResult.authorityChanges = [{ owner: '0x1' }]; }],
  ['risk address', (j) => { j.data.risks.addresses = ['0x1']; }],
  ['risk detail', (j) => { j.data.risks.riskDetails = [{ level: 'high' }]; }],
  ['risk behaviour', (j) => { j.data.risks.riskBehaviors = ['honeypot']; }],
  ['no risk report', (j) => { delete j.data.risks; }],
  ['token involved', (j) => { j.data.tokenInfos = [{ symbol: 'X' }]; }],
  ['extra confirmation', (j) => { j.data.requireConfirmation = true; }],
  ['confirmation field missing', (j) => { delete j.data.requireConfirmation; }],
];
for (const [what, change] of broken) { const j = clean(); change(j); assert.ok(checkPreview(j).length > 0, `a preview with "${what}" must not be sent`); }
assert.ok(checkPreview(null).length > 0); assert.ok(checkPreview({}).length > 0);
console.log(`short deployment: ok (37 rows equal to the list, call data checked, ${broken.length} unclean previews refused)`);
