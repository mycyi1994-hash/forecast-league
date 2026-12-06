#!/usr/bin/env node
// Signals by wallet: every side a wallet chose itself (up() or down()) since a fixed start, with what became of it.
// Read-only (eth_call). Input: the ticket ledgers that keeper/picks.mjs and keeper/shortpicks.mjs keep.
// Output: docs/api/signals.json.
//
// A signal is a ticket minted with up() or down(): the caller chose the side. mint() takes the side the contract
// assigns and is the control group, not a signal. The builder's wallet is left out. Wallets on the coordinated list
// (docs/api/coordinated-wallets.json) are marked and summed apart.
// Next to each hit rate stands what the wallet's lean alone is worth (leanPct): its own up and down counts placed
// blind on the rounds it played. A fixed side in a one-way market scores well on both, so the difference is the part
// that is not the lean.
// Signals in one round are not independent choices (wallets act together, and the markets of one round mostly move the
// same way), so the ranges that matter here resample whole rounds, not single signals (hit95Rounds, vsControl).
//
// The window starts on Monday 23 November 2026, 00:00 UTC, and runs to now: a ticket belongs to the round it was
// minted in, and a round belongs to the window when it opened at or after the start.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
const L = createRequire(import.meta.url)('../docs/league.js');
const RPCS = ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.bnbchain.org', 'https://bsc-dataseed.binance.org'];
const MC = '0xcA11bde05977b3631167028862bE2a173976CA11';
const BUILDER = '0x2a2f48145780639dbd91e748df157f35283165da';
const FROM = '2026-11-23T00:00:00Z';
// Market label -> [contract, round length in seconds]. The short markets are added from their own list once they exist.
const M = { 'BTC 6h': ['0x2fadB6739A076b236fbd44e19f64ab158ccFBa2C', 21600], 'ETH 6h': ['0x621B9fEd6FF2f0FC73e26264A401F7d12644A0A1', 21600], 'BNB 6h': ['0xA782Ac207fE33f6120d9c2EF9553A55C47CFbbE9', 21600],
  'BTC 1h': ['0x09A645aa6cc6b0eB320dCF3982bcaA6A22b32629', 3600], 'ETH 1h': ['0x8b998abA2BeeebF7ceBf565bC53BC575693c07a4', 3600], 'BNB 1h': ['0x66613fD9a2c70d4cB56D920bDd0D56bA95BD2736', 3600], 'BTC 1d': ['0x9e521add6F67EEe0Fe5c0b8ef32cb4543f7af50E', 86400] };
const OLD = new Set(Object.keys(M));
const LEDGERS = ['docs/api/picks/ledger.json'];
// The short rounds have their own ledger, which also holds the result of every finished round (keeper/shortpicks.mjs):
// their tickets take the result from there, the others from ticket(id) on the market.
let SHORT_RESULTS = null;
if (existsSync('docs/api/short/ledger.json')) {
  try { const { SHORT } = await import('./shortmarkets.mjs'); for (const m of SHORT) M[m.market] = [m.contract, m.seconds]; LEDGERS.push('docs/api/short/ledger.json'); SHORT_RESULTS = {}; } catch {}
}
const STATUS = ['live', 'finished', 'won', 'lost', 'push', 'void'];
const TF_ORDER = ['5m', '15m', '30m', '1h', '6h', '1d'];

let rr = 0;
async function rpc(method, params) {
  for (let a = 0; a < 6; a++) {
    const u = RPCS[rr++ % RPCS.length];
    try {
      const r = await (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(45000) })).json();
      if (r.result !== undefined && r.result !== null) return r.result;
    } catch {}
    await new Promise((s) => setTimeout(s, 500 * (a + 1)));
  }
  throw new Error('rpc failed: ' + method);
}
const multi = async (calls) => { const out = []; for (let i = 0; i < calls.length; i += 200) out.push(...L.decodeAggregate3(await rpc('eth_call', [{ to: MC, data: L.encodeAggregate3(calls.slice(i, i + 200)) }, 'latest']))); return out; };
const w = (n) => BigInt(n).toString(16).padStart(64, '0');
const pct = (a, b) => (a + b ? Math.round((1000 * a) / (a + b)) / 10 : null);
// 95% Wilson interval of a share, in percent.
const wilson = (k, n) => { if (!n) return null; const z = 1.96, p = k / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), h = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n)); return [Math.round((1000 * (c - h)) / d) / 10, Math.round((1000 * (c + h)) / d) / 10]; };

const t0 = Date.parse(FROM) / 1000;
let scannedTo = 0, ledgerUpdated = null; const tickets = [];
for (const f of LEDGERS) { const led = JSON.parse(readFileSync(f, 'utf8')); tickets.push(...led.tickets); if (f.includes('/short/')) SHORT_RESULTS = led.results || {}; scannedTo = Math.max(scannedTo, led.scannedTo || 0); if (!ledgerUpdated || led.updated > ledgerUpdated) ledgerUpdated = led.updated; }
let COORD = new Set(); try { COORD = new Set(JSON.parse(readFileSync('docs/api/coordinated-wallets.json', 'utf8')).wallets.map((a) => a.toLowerCase())); } catch {}
const inWindow = (t) => t.holder && t.holder !== BUILDER && M[t.m] && t.round != null && t.round * M[t.m][1] >= t0;
const isSignal = (h) => h === 'up' || h === 'down' || h === 'picked-indirect';
const sig = tickets.filter((t) => inWindow(t) && isSignal(t.how));
const ctl = tickets.filter((t) => inWindow(t) && t.how === 'mint');
const isShort = (t) => !!SHORT_RESULTS && !OLD.has(t.m);
const both = [...sig, ...ctl]; const onChain = both.filter((t) => !isShort(t));
const st = await multi(onChain.map((t) => ({ to: M[t.m][0], data: '0xc129ff32' + w(t.id) })));
const stOf = new Map(onChain.map((t, i) => [t, st[i] ? STATUS[parseInt(st[i].slice(258, 322), 16)] || 'live' : 'live']));
const shortStatus = (t) => { const x = SHORT_RESULTS[t.m]?.[t.round]; return !x ? 'live' : x[2] === 3 ? 'push' : x[2] === 4 ? 'void' : (x[2] === 1) === t.up ? 'won' : 'lost'; };
const statusOf = (i) => (isShort(both[i]) ? shortStatus(both[i]) : stOf.get(both[i]));

const blank = () => ({ signals: 0, up: 0, down: 0, right: 0, wrong: 0, waiting: 0, noResult: 0 });
const add = (x, t, s) => { x.signals++; t.up ? x.up++ : x.down++; if (s === 'won') x.right++; else if (s === 'lost') x.wrong++; else if (s === 'push' || s === 'void') x.noResult++; else x.waiting++; };
const fin = (x) => ({ ...x, hitPct: pct(x.right, x.wrong) });
const W = new Map(); const tf = {}, perMarket = {}, perAsset = {}, all = blank(), listed = blank(), unlisted = blank();
// One unit per round of one round length, all markets together: decided signals (a all, u unlisted, l listed) and decided
// control tickets (c) in it, right and wrong.
const UNITS = new Map();
const unit = (t) => { const k = t.m.split(' ')[1] + '|' + t.round; let c = UNITS.get(k); if (!c) UNITS.set(k, (c = { frame: t.m.split(' ')[1], ar: 0, aw: 0, ur: 0, uw: 0, lr: 0, lw: 0, cr: 0, cw: 0 })); return c; };
sig.forEach((t, i) => {
  const s = statusOf(i); const [asset, frame] = t.m.split(' '); const open = t.round * M[t.m][1];
  if (s === 'won' || s === 'lost') { const c = unit(t), g = COORD.has(t.holder) ? 'l' : 'u', e = s === 'won' ? 'r' : 'w'; c['a' + e]++; c[g + e]++; }
  let x = W.get(t.holder); if (!x) W.set(t.holder, (x = { ...blank(), tf: {}, assets: {}, days: new Set(), first: open, last: open }));
  if (s === 'won' || s === 'lost') (x.q ||= { ru: 0, wu: 0, rd: 0, wd: 0 })[(s === 'won' ? 'r' : 'w') + (t.up ? 'u' : 'd')]++;
  add(x, t, s); add((x.tf[frame] ||= blank()), t, s); add((x.assets[asset] ||= blank()), t, s); add((tf[frame] ||= blank()), t, s); add((perMarket[t.m] ||= blank()), t, s); add((perAsset[asset] ||= blank()), t, s); add(all, t, s); add(COORD.has(t.holder) ? listed : unlisted, t, s);
  x.days.add(new Date(open * 1000).toISOString().slice(0, 10)); x.first = Math.min(x.first, open); x.last = Math.max(x.last, open);
});
let cr = 0, cw = 0; ctl.forEach((t, i) => { const s = statusOf(sig.length + i); if (s === 'won') { cr++; unit(t).cr++; } else if (s === 'lost') { cw++; unit(t).cw++; } });
const iso = (s) => new Date(s * 1000).toISOString().slice(0, 16) + 'Z';
// What a lean is worth. q counts a wallet's decided signals: ru right and up, wu wrong and up, rd right and down, wd wrong and down.
// The round went up for ru + wd of them and down for wu + rd. With the same number of up and down picks placed blind on those
// rounds, each pick says up with probability p = (ru + wu) / n, so the expected number right is p (ru + wd) + (1 - p)(wu + rd).
const r1 = (x) => Math.round(10 * x) / 10;
const leanHits = (q) => { const n = q.ru + q.wu + q.rd + q.wd, p = (q.ru + q.wu) / n; return p * (q.ru + q.wd) + (1 - p) * (q.wu + q.rd); };
const leanOf = (keep) => { let e = 0, n = 0, uu = 0, nu = 0, ud = 0, nd = 0; for (const [wallet, x] of W) { if (!x.q || !keep(wallet)) continue; const q = x.q; e += leanHits(q); n += q.ru + q.wu + q.rd + q.wd; uu += q.ru; nu += q.ru + q.wd; ud += q.wu; nd += q.wu + q.rd; }
  return { leanPct: n ? r1((100 * e) / n) : null, upShareBeforeUp: nu ? r1((100 * uu) / nu) : null, upShareBeforeDown: nd ? r1((100 * ud) / nd) : null }; };
// Rounds as the unit: whole rounds are drawn again with replacement, inside each round length, 2,000 times with a fixed
// seed. Every signal and control ticket of a drawn round comes with it. The middle 95% of what this gives is the range.
const RESAMPLES = 2000;
const byFrame = new Map(); for (const c of UNITS.values()) { if (!byFrame.has(c.frame)) byFrame.set(c.frame, []); byFrame.get(c.frame).push(c); }
let seed = 0x20261123; const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const draws = { a: [], u: [], l: [], c: [], ga: [], gu: [] };
for (let n = 0; n < RESAMPLES; n++) {
  const s = { ar: 0, aw: 0, ur: 0, uw: 0, lr: 0, lw: 0, cr: 0, cw: 0 };
  for (const list of byFrame.values()) for (let i = 0; i < list.length; i++) { const c = list[Math.floor(rnd() * list.length)]; s.ar += c.ar; s.aw += c.aw; s.ur += c.ur; s.uw += c.uw; s.lr += c.lr; s.lw += c.lw; s.cr += c.cr; s.cw += c.cw; }
  const rate = (r, w) => (r + w ? (100 * r) / (r + w) : null); const a = rate(s.ar, s.aw), u = rate(s.ur, s.uw), l = rate(s.lr, s.lw), c = rate(s.cr, s.cw);
  if (a != null) draws.a.push(a); if (u != null) draws.u.push(u); if (l != null) draws.l.push(l); if (c != null) draws.c.push(c);
  if (a != null && c != null) draws.ga.push(a - c); if (u != null && c != null) draws.gu.push(u - c);
}
const range95 = (xs) => { if (xs.length < RESAMPLES / 2) return null; const v = xs.slice().sort((x, y) => x - y); return [r1(v[Math.floor(0.025 * v.length)]), r1(v[Math.min(v.length - 1, Math.floor(0.975 * v.length))])]; };
const vsControl = (x, g) => { const h = pct(x.right, x.wrong), c = pct(cr, cw); return h == null || c == null ? null : { points: r1(h - c), range95Rounds: range95(g) }; };
const roundUnits = [...UNITS.values()].filter((c) => c.ar + c.aw > 0).length;
const board = [...W.entries()].map(([wallet, x]) => ({ wallet, ...(COORD.has(wallet) ? { listed: true } : {}), signals: x.signals, up: x.up, down: x.down, right: x.right, wrong: x.wrong, waiting: x.waiting, noResult: x.noResult, hitPct: pct(x.right, x.wrong), leanPct: x.q ? r1((100 * leanHits(x.q)) / (x.right + x.wrong)) : null,
  days: x.days.size, byRoundLength: Object.fromEntries(TF_ORDER.filter((k) => x.tf[k]).map((k) => [k, { signals: x.tf[k].signals, right: x.tf[k].right, wrong: x.tf[k].wrong }])),
  byAsset: Object.fromEntries(Object.keys(x.assets).sort().map((k) => [k, { signals: x.assets[k].signals, right: x.assets[k].right, wrong: x.assets[k].wrong }])), first: iso(x.first), last: iso(x.last) }))
  .sort((a, b) => b.right - a.right || b.signals - a.signals || (a.wallet < b.wallet ? -1 : 1));
const out = {
  name: 'Forecast League signals by wallet',
  updated: new Date().toISOString().replace(/\.\d+Z$/, 'Z'), from: FROM, ledgerScannedToBlock: scannedTo, ledgerUpdated,
  method: 'A signal is a ticket minted with up() or down(): the wallet chose the side itself. mint() takes the side the contract assigns and is counted as the control, not as a signal. Every signal from the round that opened at or after the start (Monday 23 November 2026, 00:00 UTC) to now is counted; results are the ticket status read from each market, settled from Chainlink. right and wrong are decided signals; noResult is a push or a void round; waiting is not finished or not settled yet. The builder wallet is left out. listed: true marks a wallet on the coordinated list (api/coordinated-wallets.json). leanPct is what a wallet\'s lean alone is worth: the hit rate it would expect with the same number of up and down picks placed blind on the rounds it played (in the totals, summed over wallets). hitPct minus leanPct is what its choice of round added or cost. upShareBeforeUp and upShareBeforeDown are the share of decided signals that said up in rounds that then went up, and in rounds that then went down.'
    + (SHORT_RESULTS ? ' In the short rounds (5m, 15m, 30m, and 1h on assets other than BTC, ETH and BNB) a finished round that nobody has claimed or settled yet takes the result computed by running the market\'s own settle(round) in a read-only call (api/short.json); the chain writes the same result when anyone claims.' : ''),
  totals: { wallets: board.length, ...fin(all), hit95: wilson(all.right, all.right + all.wrong), hit95Rounds: range95(draws.a), vsControl: vsControl(all, draws.ga), ...leanOf(() => true),
    unlisted: { wallets: board.filter((r) => !r.listed).length, ...fin(unlisted), hit95: wilson(unlisted.right, unlisted.right + unlisted.wrong), hit95Rounds: range95(draws.u), vsControl: vsControl(unlisted, draws.gu), ...leanOf((a) => !COORD.has(a)) },
    listed: { wallets: board.filter((r) => r.listed).length, ...fin(listed), hit95: wilson(listed.right, listed.right + listed.wrong), hit95Rounds: range95(draws.l), ...leanOf((a) => COORD.has(a)) } },
  control: { what: 'tickets minted with mint() in the same window: the side was assigned by the contract', tickets: ctl.length, right: cr, wrong: cw, hitPct: pct(cr, cw), hit95: wilson(cr, cr + cw), hit95Rounds: range95(draws.c) },
  roundsAsUnit: { rounds: roundUnits, resamples: RESAMPLES, what: 'Signals in one round are not independent choices: wallets on the coordinated list act together, and the markets of one round mostly move the same way. hit95 is a Wilson interval that treats every signal as its own draw, so it is too narrow. hit95Rounds draws whole rounds again with replacement (one round of one round length, with every signal and control ticket in it, inside each round length, fixed seed) and gives the middle 95% of the hit rates. vsControl is the hit rate minus the control\'s, in points, with the same draws: when its range holds zero, the picks are not distinguishable from sides the contract assigned.' },
  byRoundLength: Object.fromEntries(TF_ORDER.filter((k) => tf[k]).map((k) => [k, fin(tf[k])])),
  byAsset: Object.fromEntries(Object.keys(perAsset).sort((a, b) => perAsset[b].signals - perAsset[a].signals || (a < b ? -1 : 1)).map((k) => [k, fin(perAsset[k])])),
  byMarket: Object.fromEntries(Object.keys(M).filter((k) => perMarket[k]).map((k) => [k, fin(perMarket[k])])),
  board,
  reading: 'A hit rate with few decided signals says little: 30 decided signals give an interval of about plus or minus 18 points. Read hitPct next to leanPct: a wallet that always says down in a falling fortnight has a high hit rate and the same lean-alone rate. For the totals, read hit95Rounds and vsControl, which count a round and not a signal as one draw. This is a record, not advice.',
  ledger: 'https://mycyi1994-hash.github.io/forecast-league/api/picks/ledger.json',
  ...(SHORT_RESULTS ? { shortLedger: 'https://mycyi1994-hash.github.io/forecast-league/api/short/ledger.json' } : {}),
  disclosure: 'One builder\'s Binance Agent ID Hackathon entry. No token, no prize, no reward. Contracts are new and unaudited.',
};
writeFileSync('docs/api/signals.json', JSON.stringify(out, null, 1) + '\n');
console.log('signals', all.signals, 'wallets', board.length, 'right', all.right, 'wrong', all.wrong, 'hit', out.totals.hitPct, '| unlisted', unlisted.signals, out.totals.unlisted.hitPct, '| control', ctl.length, out.control.hitPct);
