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
console.log(`markets page reader: ok (table of 40, ${checked} rounds equal to brute force: ${ups} up, ${downs} down, ${pushes} push, ${voids} void; ${ethCalls} calls, ${subCalls} reads)`);
