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
// The wallet's own shape for "nothing flagged, no token": empty objects, as in its previews on BNB Chain.
{ const j = clean(); j.data.risks.addresses = {}; j.data.tokenInfos = {}; j.data.expiresAt = 1796544787142; j.data.gasLimit = null; assert.deepEqual(checkPreview(j), []); }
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
  ['risk address (object)', (j) => { j.data.risks.addresses = { '0x1': { level: 'high' } }; }],
  ['risk detail', (j) => { j.data.risks.riskDetails = [{ level: 'high' }]; }],
  ['risk behaviour', (j) => { j.data.risks.riskBehaviors = ['honeypot']; }],
  ['no risk report', (j) => { delete j.data.risks; }],
  ['token involved', (j) => { j.data.tokenInfos = [{ symbol: 'X' }]; }],
  ['token involved (object)', (j) => { j.data.tokenInfos = { '0x1': { symbol: 'X' } }; }],
  ['balance change (object)', (j) => { j.data.simulationResult.balanceChanges = { '0x1': -1 }; }],
  ['extra confirmation', (j) => { j.data.requireConfirmation = true; }],
  ['confirmation field missing', (j) => { delete j.data.requireConfirmation; }],
];
for (const [what, change] of broken) { const j = clean(); change(j); assert.ok(checkPreview(j).length > 0, `a preview with "${what}" must not be sent`); }
assert.ok(checkPreview(null).length > 0); assert.ok(checkPreview({}).length > 0);
console.log(`short deployment: ok (37 rows equal to the list, call data checked, ${broken.length} unclean previews refused)`);

// Combos. The helper's command (its pure parts, on made-up state) and the tally from a made-up ledger. No network.
const { parseCombo, comboOf, comboSecondsNeeded } = await import('../skills/forecast-league/scripts/league.mjs');
assert.deepEqual(parseCombo('BTC:up, eth=down ,Sol : UP'), [{ asset: 'BTC', side: 'up' }, { asset: 'ETH', side: 'down' }, { asset: 'SOL', side: 'up' }]);
for (const bad of ['', 'BTC:up', 'BTC:up,BTC:down', 'BTC:up,XYZ:down', 'BTC:sideways,ETH:up', 'BTC up,ETH:down', 'BTC:up;ETH:down'])
  assert.throws(() => parseCombo(bad), /--combo/, `"${bad}" is not a combo`);
assert.equal(comboSecondsNeeded(3), 66);
const RND = 1_990_000;
const st = (market, over = {}) => { const m = SHORT.find((x) => x.market === market); return { market, asset: m.asset, contract: m.contract, roundSeconds: m.seconds, round: RND, canMint: true, claimable: 0, secondsToLock: 400, ticketsThisRound: 0, lockAt: (RND + 1) * m.seconds, resultAt: (RND + 2) * m.seconds, ...over }; };
const all15 = SHORT.filter((m) => m.frame === '15m').map((m) => st(m.market));
{
  const c = comboOf(parseCombo('BTC:up,ETH:down,SOL:up'), '15m', all15);
  assert.equal(c.calls.length, 3); assert.deepEqual(c.skipped, []);
  assert.deepEqual(c.calls.map((x) => [x.to, x.value, x.inputData, x.market, x.round]), ['BTC', 'ETH', 'SOL'].map((a, i) => [SHORT.find((m) => m.market === a + ' 15m').contract, '0', i === 1 ? '0xd8337928' : '0xd5a49e01', a + ' 15m', RND]));
  assert.equal(c.combo.round, RND); assert.ok(c.combo.ifLegsWereCoinFlips.startsWith('1 in 8.')); assert.equal(c.combo.secondsToLock, 400);
  assert.equal(c.combo.lockAt, new Date((RND + 1) * 900 * 1000).toISOString().replace('.000', ''));
  // A leg the wallet cannot take drops out and is named; two legs are left.
  const held = comboOf(parseCombo('BTC:up,ETH:down,SOL:up'), '15m', all15.map((m) => (m.market === 'ETH 15m' ? { ...m, canMint: false } : m)));
  assert.deepEqual(held.calls.map((x) => x.market), ['BTC 15m', 'SOL 15m']); assert.deepEqual(held.skipped.map((x) => x.market), ['ETH 15m']);
  assert.ok(held.combo.ifLegsWereCoinFlips.startsWith('1 in 4.'));
  // One leg left: nothing to send.
  const one = comboOf(parseCombo('BTC:up,ETH:down'), '15m', all15.map((m) => (m.market === 'ETH 15m' ? { ...m, canMint: false } : m)));
  assert.deepEqual(one.calls, []); assert.equal(one.combo, undefined); assert.match(one.note, /at least two legs/);
  // A market that is not on chain is skipped, not guessed.
  const off = comboOf(parseCombo('BTC:up,ETH:down,DOT:up'), '15m', all15.filter((m) => m.asset !== 'DOT'));
  assert.deepEqual(off.calls.map((x) => x.market), ['BTC 15m', 'ETH 15m']); assert.match(off.skipped[0].why, /not on chain/);
  // Too close to the lock: no calls, and how long to wait. Three legs need 66 s.
  const late = comboOf(parseCombo('BTC:up,ETH:down,SOL:up'), '15m', all15.map((m) => ({ ...m, secondsToLock: 65 })));
  assert.deepEqual(late.calls, []); assert.equal(late.wait.seconds, 67); assert.equal(late.combo, undefined);
  assert.equal(comboOf(parseCombo('BTC:up,ETH:down,SOL:up'), '15m', all15.map((m) => ({ ...m, secondsToLock: 66 }))).calls.length, 3);
  // 60 minutes: BTC, ETH and BNB are the older hourly markets and are not legs.
  const all1h = SHORT.filter((m) => m.frame === '1h').map((m) => st(m.market));
  const h = comboOf(parseCombo('BTC:up,DOGE:down,SOL:up'), '1h', all1h);
  assert.deepEqual(h.calls.map((x) => x.market), ['DOGE 1h', 'SOL 1h']); assert.match(h.skipped[0].why, /older hourly markets/);
  assert.throws(() => comboOf(parseCombo('BTC:up,ETH:down'), '2h', all15), /--market/);
  // A reason rides after each leg's selector: the same cleaned line on every leg.
  const w = comboOf(parseCombo('BTC:up,ETH:down,SOL:up'), '15m', all15, 'funding flipped, alts lag');
  const hex = Buffer.from('funding flipped, alts lag', 'utf8').toString('hex');
  assert.deepEqual(w.calls.map((x) => x.inputData), ['0xd5a49e01' + hex, '0xd8337928' + hex, '0xd5a49e01' + hex]);
  assert.ok(w.calls.every((x) => x.reasonOnChain === 'funding flipped, alts lag' && x.value === '0'));
}
const { buildCombos } = await import('../keeper/combos.mjs');
{
  const A = '0x' + 'a'.repeat(40), B = '0x' + 'b'.repeat(40), C = '0x' + 'c'.repeat(40), D = '0x' + 'd'.repeat(40);
  const lenOf = Object.fromEntries(SHORT.map((m) => [m.market, m.seconds]));
  let id = 0; const T = (holder, m, round, up, how = up ? 'up' : 'down') => ({ m, id: ++id, holder, round, up, how, tx: null, block: null });
  const led = {
    tickets: [
      T(A, 'SOL 15m', 100, true), T(A, 'BTC 15m', 100, true), T(A, 'ETH 15m', 100, false), // all three right
      T(A, 'BTC 15m', 101, true), T(A, 'ETH 15m', 101, true), // ETH wrong
      T(A, 'BTC 15m', 102, true), T(A, 'ETH 15m', 102, false), // BTC has no result yet
      T(A, 'BTC 15m', 103, true), T(A, 'ETH 15m', 103, true), // BTC push: one decided leg
      T(A, 'BTC 15m', 104, true), T(A, 'ETH 15m', 104, true), T(A, 'SOL 15m', 104, true), // ETH void, the other two right
      T(A, 'BTC 5m', 100, true), // another round length: not a leg of the 15-minute combo, and alone no combo
      T(A, 'BTC 15m', 105, true, 'mint'), T(A, 'ETH 15m', 105, true), // an assigned side is not a leg: one leg left
      T(B, 'DOGE 15m', 100, false, 'picked-indirect'), T(B, 'CAKE 15m', 100, false), // both right
      T(C, 'BTC 15m', 100, true), T(C, 'ETH 15m', 100, false), // the builder wallet: left out
      T(D, 'BTC 15m', 100, false), T(D, 'ETH 15m', 100, false), // listed wallet: BTC wrong
    ],
    results: {
      'BTC 15m': { 100: [1, 2, 1, 1], 101: [1, 2, 1, 1], 103: [1, 1, 3, 1], 104: [1, 2, 1, 0], 105: [1, 2, 1, 1] },
      'ETH 15m': { 100: [2, 1, 2, 1], 101: [2, 1, 2, 1], 102: [2, 1, 2, 1], 103: [1, 2, 1, 1], 104: [0, 0, 4, 1], 105: [1, 2, 1, 1] },
      'SOL 15m': { 100: [1, 2, 1, 1], 104: [1, 2, 1, 1] }, 'DOGE 15m': { 100: [2, 1, 2, 1] }, 'CAKE 15m': { 100: [2, 1, 2, 0] }, 'BTC 5m': { 100: [1, 2, 1, 1] },
    },
  };
  const out = buildCombos(led, { lenOf, exclude: new Set([C]), listed: new Set([D]), updated: '2026-12-06T00:00Z' });
  const t = out.totals;
  assert.deepEqual([t.combos, t.wallets, t.hit, t.missed, t.open, t.noResult, t.hitPct, t.everyLegOnOneSide], [7, 3, 3, 2, 1, 1, 60, 5]);
  assert.deepEqual(t.byDecidedLegs, { 2: { combos: 4, hit: 2, missed: 2, hitPct: 50, ifCoinFlipsPct: 25 }, 3: { combos: 1, hit: 1, missed: 0, hitPct: 100, ifCoinFlipsPct: 12.5 } });
  assert.deepEqual([t.unlisted.combos, t.unlisted.wallets, t.unlisted.hit, t.unlisted.missed, t.unlisted.hitPct], [6, 2, 3, 1, 75]);
  assert.deepEqual(out.board.map((w) => [w.wallet, w.combos, w.hit, w.missed, w.open, w.legs, w.longestHit, w.hitPct, w.listed === true]),
    [[A, 5, 2, 1, 1, 12, 3, 66.7, false], [B, 1, 1, 0, 0, 2, 2, 100, false], [D, 1, 0, 1, 0, 2, 0, 0, true]]);
  // Latest first; within one result time by wallet. Legs in the fixed asset order, each with its own result.
  assert.deepEqual(out.latest.map((c) => [c.wallet, c.round, c.status, c.decidedLegs]), [[A, 104, 'hit', 2], [A, 103, 'noResult', 1], [A, 102, 'open', 1], [A, 101, 'missed', 2], [A, 100, 'hit', 3], [B, 100, 'hit', 2], [D, 100, 'missed', 2]]);
  assert.deepEqual(out.latest[4].legs, [{ market: 'BTC 15m', side: 'up', result: 'right' }, { market: 'ETH 15m', side: 'down', result: 'right' }, { market: 'SOL 15m', side: 'up', result: 'right' }]);
  assert.deepEqual(out.latest[0].legs.map((l) => l.result), ['right', 'void', 'right']); assert.deepEqual(out.latest[1].legs.map((l) => l.result), ['push', 'right']); assert.deepEqual(out.latest[2].legs.map((l) => l.result), ['waiting', 'right']);
  assert.deepEqual(Object.keys(out.latest[0]), ['wallet', 'roundLength', 'round', 'lockedAt', 'resultAt', 'legs', 'decidedLegs', 'status']);
  assert.deepEqual([out.latest[4].roundLength, out.latest[4].lockedAt, out.latest[4].resultAt], ['15m', '1970-01-02T01:15Z', '1970-01-02T01:30Z']);
  assert.equal(out.latest[6].listed, true); assert.ok(!JSON.stringify(out).includes(C), 'the builder wallet is not in the file');
  // The same ledger by wallet (the record page reads its row there): every ticket counts, chosen or assigned.
  const { buildShortWallets } = await import('../keeper/shortwallets.mjs');
  const bw = buildShortWallets(led, { lenOf, exclude: new Set([C]), listed: new Set([D]), updated: '2026-12-06T00:00Z' });
  assert.deepEqual([bw.count, Object.keys(bw.wallets)], [3, [A, B, D]]);
  const ra = bw.wallets[A];
  assert.deepEqual([ra.tickets, ra.right, ra.wrong, ra.noResult, ra.waiting, ra.chosen, ra.chosenRight, ra.chosenWrong, ra.chosenHitPct], [15, 11, 1, 2, 1, 14, 10, 1, 90.9]);
  assert.deepEqual(ra.markets, { 'BTC 5m': [1, 1, 0, 0, 0, 1], 'BTC 15m': [6, 4, 0, 1, 1, 4], 'ETH 15m': [6, 4, 1, 1, 0, 3], 'SOL 15m': [2, 2, 0, 0, 0, 2] });
  assert.deepEqual(Object.keys(ra.markets), ['BTC 5m', 'BTC 15m', 'ETH 15m', 'SOL 15m']);
  assert.deepEqual(ra.combos, { combos: 5, right: 2, wrong: 1, waiting: 1, longestRight: 3 }); assert.equal(ra.listed, undefined);
  assert.deepEqual([bw.wallets[B].tickets, bw.wallets[B].right, bw.wallets[B].chosen, bw.wallets[B].chosenHitPct, bw.wallets[B].combos], [2, 2, 2, 100, { combos: 1, right: 1, wrong: 0, waiting: 0, longestRight: 2 }]);
  assert.deepEqual([bw.wallets[D].listed, bw.wallets[D].right, bw.wallets[D].wrong, bw.wallets[D].markets, bw.wallets[D].combos], [true, 1, 1, { 'BTC 15m': [1, 0, 1, 0, 0, 0], 'ETH 15m': [1, 1, 0, 0, 0, 1] }, { combos: 1, right: 0, wrong: 1, waiting: 0, longestRight: 0 }]);
  for (const r of Object.values(bw.wallets)) { assert.equal(r.tickets, r.right + r.wrong + r.noResult + r.waiting); assert.equal(r.tickets, Object.values(r.markets).reduce((n, m) => n + m[0], 0)); }
  const lone = buildShortWallets({ tickets: [T(A, 'BTC 15m', 1, true)], results: {} }, { lenOf });
  assert.deepEqual([lone.count, lone.wallets[A].waiting, lone.wallets[A].combos, lone.wallets[A].chosenHitPct], [1, 1, undefined, null]);
  // No tickets, or only single sides: an empty file with the same shape.
  const none = buildCombos({ tickets: [T(A, 'BTC 15m', 1, true)], results: {} }, { lenOf });
  assert.deepEqual([none.totals.combos, none.totals.hitPct, none.board, none.latest], [0, null, [], []]);
}
console.log('combos: ok (helper command on made-up state; 7 combos and 3 wallet rows tallied from a made-up ledger)');
