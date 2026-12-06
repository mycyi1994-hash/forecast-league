// The markets page's reader (docs/markets.js): its table against the keeper's list, its Multicall3 encoding against
// the site's other implementation, and its copy of the contract's price rule against a brute-force answer on made-up
// feeds. No network.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { SHORT, SHORT_ASSETS, SHORT_FRAMES, HOURLY } from '../keeper/shortmarkets.mjs';
const require = createRequire(import.meta.url);
const M = require('../docs/markets.js'), L = require('../docs/league.js');

// 1. The table: every short market of the keeper's list, plus the hourly markets of BTC, ETH and BNB, in page order.
const want = [];
for (const a of SHORT_ASSETS) for (const f of SHORT_FRAMES) { const m = SHORT.find((x) => x.asset === a && x.frame === f); want.push(m ? [a, f, m.seconds, m.maxLag, m.contract, m.feed] : [a, f, 3600, 1800, HOURLY[a], SHORT.find((x) => x.asset === a).feed]); }
assert.deepEqual(M.TABLE, want, 'docs/markets.js TABLE equals keeper/shortmarkets.mjs (plus the hourly markets)');
assert.equal(M.TABLE.length, 40); assert.equal(new Set(M.TABLE.map((r) => r[4].toLowerCase())).size, 40);
for (const [k, v] of Object.entries(M.OPENED)) { assert.ok(M.TABLE.some((r) => r[0] + ' ' + r[1] === k), 'OPENED names a market of the table: ' + k); assert.ok(Number.isInteger(v) && v > 1796000000 && v < 1900000000, 'OPENED holds a time: ' + k); }

// 2. The encoding equals docs/league.js for the same calls.
const sample = [[M.MC, '0x0f28c97d'], [M.TABLE[0][4], '0xc31ef0f6' + '5'.padStart(64, '0')], [M.TABLE[5][5], '0xfeaf968c']];
assert.equal(M.encode(sample), L.encodeAggregate3(sample.map(([to, data]) => ({ to, data }))), 'aggregate3 call data');

// 3. A made-up chain: Multicall3 with feeds and markets answered from memory.
const w = (n) => BigInt(n).toString(16).padStart(64, '0');
function calls(data) { // the reverse of encode: [[target, callData]]
  const h = data.slice(10), word = (i) => h.slice(i * 2, i * 2 + 64), n = Number(BigInt('0x' + word(32))), out = [];
  for (let i = 0; i < n; i++) { const p = 64 + Number(BigInt('0x' + word(64 + i * 32))); const len = Number(BigInt('0x' + word(p + 96))); out.push(['0x' + word(p).slice(24), '0x' + h.slice((p + 128) * 2, (p + 128 + len) * 2)]); }
  return out;
}
function answer(results) { // aggregate3's return: (bool success, bytes returnData)[]
  let head = '', body = '', off = results.length * 32;
  for (const r of results) { const b = r == null ? '' : r.slice(2); const it = w(r == null ? 0 : 1) + w(64) + w(b.length / 2) + b.padEnd(Math.ceil(b.length / 64) * 64, '0'); head += w(off); off += it.length / 2; body += it; }
  return '0x' + w(32) + w(results.length) + head + body;
}
let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const NOW = 1796600000;
// Feeds: round i (1-based) -> [updatedAt, answer]. One about every minute, one irregular (3 s to 10 min), one with a
// long silence, one whose price sits still for long stretches (pushes).
const feedOf = {}; const feedAddrs = [...new Set(M.TABLE.map((r) => r[5].toLowerCase()))];
feedAddrs.forEach((f, k) => {
  const rows = []; let t = NOW - 40 * 3600, p = 100000000n * BigInt(k + 1);
  while (t < NOW - 20) { rows.push([t, p]); const kind = k % 4; t += kind === 0 ? 40 + Math.floor(rnd() * 40) : kind === 1 ? 3 + Math.floor(rnd() * 597) : kind === 2 ? (rows.length % 500 === 250 ? 4000 : 55 + Math.floor(rnd() * 10)) : 60; if (kind !== 3 || rows.length % 40 < 12) p += BigInt(Math.floor(rnd() * 2001) - 1000); }
  feedOf[f] = rows;
});
const PHASE = 7n; let ethCalls = 0, subCalls = 0;
const fakeFetch = async (_url, o) => {
  const body = JSON.parse(o.body); assert.equal(body.method, 'eth_call'); assert.equal(body.params[0].to, M.MC); ethCalls++;
  const res = calls(body.params[0].data).map(([to, d]) => {
    subCalls++; const f = feedOf[to.toLowerCase()], sel = d.slice(0, 10);
    if (to.toLowerCase() === M.MC.toLowerCase() && sel === '0x0f28c97d') return '0x' + w(NOW);
    if (f && sel === '0xfeaf968c') { const i = f.length; return '0x' + w((PHASE << 64n) | BigInt(i)) + w(f[i - 1][1]) + w(f[i - 1][0]) + w(f[i - 1][0]) + w((PHASE << 64n) | BigInt(i)); }
    if (f && sel === '0x9a6fc8f5') { const id = BigInt('0x' + d.slice(10)); if (id >> 64n !== PHASE) return null; const i = Number(id & 0xffffffffffffffffn); if (i < 1 || i > f.length) return null; return '0x' + w(id) + w(f[i - 1][1]) + w(f[i - 1][0]) + w(f[i - 1][0]) + w(id); }
    if (sel === '0x18160ddd') return '0x' + w(0); // every market answers, with no tickets
    if (sel === '0xc31ef0f6') return '0x' + w(0);
    return null;
  });
  return { json: async () => ({ jsonrpc: '2.0', id: 1, result: answer(res) }) };
};
const rd = M.create({ rpcs: ['http://fake'], fetch: fakeFetch, now: () => NOW + 1 });
for (const m of rd.markets) m.opened = 0; // the made-up chain has no opening times; the real ones (OPENED) would hide its early rounds
await rd.readNow();
assert.equal(rd.state.time, NOW); assert.equal(rd.markets.filter((m) => m.live).length, 40, 'all 40 markets answer');
// the latest feed round at or before T, by brute force
const brute = (f, T) => { const rows = feedOf[f.toLowerCase()]; let k = -1; for (let i = 0; i < rows.length; i++) if (rows[i][0] <= T) k = i; else break; return k + 1; };
const before = ethCalls; await rd.readResults(24);
let checked = 0, voids = 0, pushes = 0, ups = 0, downs = 0;
for (const m of rd.markets) {
  const f = rd.feeds[m.feed], rows = feedOf[m.feed.toLowerCase()]; const last = Math.floor((NOW - 5) / m.seconds) - 2;
  for (let r = last; r > last - 24; r--) {
    const x = m.results.get(r); assert.ok(x, `${m.key} round ${r} has a result`); assert.equal(x.src, 'feed');
    const price = (T) => { const k = brute(m.feed, T); if (!k) return null; const [at, v] = rows[k - 1]; return T - at > m.maxLag || v <= 0n ? null : v; };
    const a = price((r + 1) * m.seconds), b = price((r + 2) * m.seconds); const exp = a == null || b == null ? 4 : b > a ? 1 : b < a ? 2 : 3;
    assert.equal(x.outcome, exp, `${m.key} round ${r}: ${M.OUTCOME[x.outcome]} here, ${M.OUTCOME[exp]} by brute force`);
    if (exp !== 4) { assert.equal(x.p0, a); assert.equal(x.p1, b); }
    for (const T of [(r + 1) * m.seconds, (r + 2) * m.seconds]) assert.equal(f.found.get(T), brute(m.feed, T), `${m.key}: feed round at ${T}`);
    checked++; if (exp === 4) voids++; else if (exp === 3) pushes++; else if (exp === 1) ups++; else downs++;
  }
}
assert.ok(voids > 0 && pushes > 0 && ups > 0 && downs > 0, 'the made-up feeds produce every kind of result');
assert.ok(ethCalls - before <= 30, `the feed search stays small: ${ethCalls - before} calls for ${checked} rounds`);
// a time exactly on a feed round's update counts as at or before it; one second earlier takes the round before
{ const m = rd.byKey['BTC 5m'], f = rd.feeds[m.feed], rows = feedOf[m.feed.toLowerCase()]; const i = rows.length - 300, T = rows[i - 1][0];
  await rd.findTimes([[f, T], [f, T - 1]]); assert.equal(f.found.get(T), i); assert.equal(f.found.get(T - 1), rows[i - 2][0] === T ? i : i - 1); }
// a time before the feed's first round: no price, so void
{ const m = rd.byKey['ETH 5m'], f = rd.feeds[m.feed], T = feedOf[m.feed.toLowerCase()][0][0] - 50; await rd.findTimes([[f, T]]); assert.equal(f.found.get(T), -1); assert.deepEqual(rd.priceAt(f, T, m.maxLag), { ok: false }); }
// rounds before a market opened are not read
{ const m = rd.byKey['SOL 5m']; const last = Math.floor((NOW - 5) / m.seconds) - 2; m.opened = (last - 3) * m.seconds; m.results.clear(); await rd.readResults(8, m); assert.equal(m.results.size, 4, 'a market that opened at the start of a round shows that round and the later ones'); m.opened += 1; m.results.clear(); await rd.readResults(8, m); assert.equal(m.results.size, 4, 'a round the market opened in the middle of counts'); m.opened = (last - 2) * m.seconds; m.results.clear(); await rd.readResults(8, m); assert.equal(m.results.size, 3, 'a round that locked before the market opened does not'); }

// 4. The chance of a locked round.
assert.deepEqual(M.SLOW, SHORT_ASSETS.filter((a) => SHORT.find((x) => x.asset === a).pace === 'tenMinutes'), 'SLOW names the feeds the keeper lists as slow');
{ // the closed formula: even at the lock price, mirrored for the other side, surer with a bigger lead and with less time, settled when no update is left
  const a = { x: 0.001, since: 20, tau: 200, v: 2e-8, gap: 55 }, c = M.chanceFast(a), d = M.chanceFast({ ...a, x: -0.001 });
  assert.ok(Math.abs(c.up + c.down - 1) < 1e-12 && c.push === 0); assert.ok(Math.abs(c.up - d.down) < 1e-9, 'mirrored');
  assert.ok(Math.abs(M.chanceFast({ ...a, x: 0 }).up - 0.5) < 1e-8); assert.ok(c.up > 0.5 && M.chanceFast({ ...a, x: 0.002 }).up > c.up && M.chanceFast({ ...a, tau: 60 }).up > c.up);
  assert.equal(M.chanceFast({ ...a, since: 5, tau: 10 }).up, 1, 'no update left before the result time: the side that leads'); assert.equal(M.chanceFast({ ...a, x: -0.001, since: 5, tau: 10 }).up, 0);
  assert.equal(M.chanceFast({ ...a, v: 0 }).up, 1); assert.equal(M.chanceFast({ ...a, x: 0, v: 0 }).up, 0.5);
}
{ // the simulated feed rule: the three chances add up, the same inputs give the same answer, and the feed's rule shows
  const a = { x: 0, since: 100, tau: 200, v: 2e-8 }, c = M.chanceSlow(a);
  assert.ok(Math.abs(c.up + c.down + c.push - 1) < 1e-9); assert.deepEqual(M.chanceSlow(a), c, 'deterministic');
  assert.ok(c.push > 0.2 && c.push < 0.9, 'a silent feed with little time left often ends as a push: ' + c.push); assert.ok(Math.abs(c.up - c.down) < 0.08, 'no side is favoured at the lock price');
  assert.equal(M.chanceSlow({ ...a, tau: 700 }).push, 0, 'a heartbeat falls before the result time: no push');
  assert.deepEqual(M.chanceSlow({ ...a, v: 0 }), { up: 0, down: 0, push: 1 }); assert.deepEqual(M.chanceSlow({ ...a, x: 0.002, tau: 0 }), { up: 1, down: 0, push: 0 });
  const lead = M.chanceSlow({ x: 0.0021, since: 5, tau: 240, v: 2e-8 }), plain = M.chanceFast({ x: 0.0021, since: 5, tau: 240, v: 2e-8, gap: 0 });
  assert.ok(lead.up > 0.75 && lead.push === 0, 'a feed that has moved up by its threshold'); assert.ok(lead.up > plain.up - 0.05, 'the feed rule makes a lead at least as safe as a free price would be');
  assert.ok(M.chanceSlow({ x: -0.0021, since: 5, tau: 240, v: 2e-8 }).down > 0.75);
}
{ // the reader: the feeds' last rounds, their movement and each market's chance against brute force on the made-up feeds
  const c0 = ethCalls; await rd.readTails(); assert.ok(ethCalls - c0 <= 4, `the feeds' last rounds take few calls: ${ethCalls - c0}`);
  const c1 = ethCalls; await rd.readTails(); assert.equal(ethCalls, c1, 'nothing is read twice');
  let seen = 0, voidSeen = 0;
  for (const m of rd.markets) {
    const f = rd.feeds[m.feed], rows = feedOf[m.feed.toLowerCase()], K = f.slow ? M.TAIL.slow : M.TAIL.fast, n = rows.length;
    let sq = 0; for (let i = n - K; i < n; i++) sq += Math.log(Number(rows[i][1]) / Number(rows[i - 1][1])) ** 2;
    const mv = rd.movement(f, NOW); assert.ok(mv, m.key + ' movement'); assert.ok(Math.abs(mv.v - sq / (NOW - rows[n - K - 1][0])) <= 1e-12 * Math.max(1, mv.v), m.key + ' variance'); assert.ok(Math.abs(mv.gap - (rows[n - 1][0] - rows[n - K - 1][0]) / K) < 1e-9);
    const lock = m.round * m.seconds, k = brute(m.feed, lock), c = rd.chance(m);
    if (!k || lock - rows[k - 1][0] > m.maxLag) { assert.deepEqual(c, { void: true }, m.key + ' void at the lock'); voidSeen++; continue; }
    const p0 = rows[k - 1][1], last = rows[n - 1], a = { x: last[1] === p0 ? 0 : Math.log(Number(last[1]) / Number(p0)), since: NOW - last[0], tau: lock + m.seconds - NOW, v: mv.v, gap: mv.gap };
    assert.deepEqual(c, f.slow ? M.chanceSlow(a) : M.chanceFast(a), m.key + ' chance'); assert.ok(Math.abs(c.up + c.down + c.push - 1) < 1e-9); seen++;
    // later in the round, with the same feed state: the same call with less time left
    const later = rd.chance(m, NOW + 30); assert.deepEqual(later, f.slow ? M.chanceSlow({ ...a, since: a.since + 30, tau: Math.max(0, a.tau - 30), v: rd.movement(f, NOW + 30).v }) : M.chanceFast({ ...a, since: a.since + 30, tau: Math.max(0, a.tau - 30), v: rd.movement(f, NOW + 30).v }), m.key + ' chance later');
  }
  assert.ok(seen >= 30, `most markets have a chance: ${seen}, void at the lock ${voidSeen}`);
  // a market that opened during the round that is open now has no locked round
  { const m = rd.byKey['BTC 15m'], keep = m.opened; m.opened = m.round * m.seconds + 5; assert.equal(rd.chance(m), null); m.opened = keep; }
  // the chart's steps: every feed round after the start, behind the price that held at the start
  for (const key of ['BTC 5m', 'XRP 1h', 'DOT 30m']) {
    const m = rd.byKey[key], f = rd.feeds[m.feed], rows = feedOf[m.feed.toLowerCase()], from = m.round * m.seconds - m.seconds / 2;
    await rd.readBack(f, from);
    const want = []; const k0 = brute(m.feed, from); if (k0) want.push([from, Number(rows[k0 - 1][1]) / 1e8]); for (let i = k0; i < rows.length; i++) want.push([rows[i][0], Number(rows[i][1]) / 1e8]);
    assert.deepEqual(rd.series(m, from), want, key + ' chart steps');
  }
  console.log(`chance: ok (${seen} markets equal to the formulas on brute-force inputs, ${voidSeen} void at the lock)`);
}
console.log(`markets page reader: ok (table of 40, ${checked} rounds equal to brute force: ${ups} up, ${downs} down, ${pushes} push, ${voids} void; ${ethCalls} calls, ${subCalls} reads)`);
