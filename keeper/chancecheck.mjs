#!/usr/bin/env node
// How the chance shown on a locked round (docs/markets.js: chanceFast, chanceSlow) compares with what happened.
// Read-only: the update history of the ten Chainlink feeds is read from BNB Chain, every past round of 5, 15, 30 and 60
// minutes is replayed with the contract's rule, and at fixed points inside each round the chance is computed from what
// the page would have known at that second. Writes docs/api/short/chance.json.
//
//   node keeper/chancecheck.mjs [--hours 120] [--hist <dir with saved feed histories>] [--out <file>]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { SHORT } from './shortmarkets.mjs';
const M = createRequire(import.meta.url)('../docs/markets.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const HOURS = +arg('hours', 120), HIST = arg('hist', ''), OUT = arg('out', 'docs/api/short/chance.json');
const RPCS = ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.bnbchain.org', 'https://bsc-dataseed.binance.org'];
let rr = 0;
async function ethCall(data) { for (let a = 0; a < 6; a++) { const u = RPCS[rr++ % RPCS.length]; try { const r = await (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: M.MC, data }, 'latest'] }), signal: AbortSignal.timeout(45000) })).json(); if (typeof r.result === 'string' && r.result.length > 2) return r.result; } catch {} await new Promise((s) => setTimeout(s, 500 * (a + 1))); } throw new Error('no answer from the chain'); }
const multi = async (calls) => { const out = []; for (let i = 0; i < calls.length; i += 400) out.push(...M.decode(await ethCall(M.encode(calls.slice(i, i + 400))))); return out; };
const w = (n) => BigInt(n).toString(16).padStart(64, '0');
const FEEDS = [...new Map(SHORT.map((m) => [m.asset, { asset: m.asset, feed: m.feed, slow: M.SLOW.includes(m.asset) }])).values()];

async function history(f) {
  if (HIST) return JSON.parse(readFileSync(`${HIST}/${f.asset}.json`, 'utf8')).rows.map(([at, a]) => [at, Number(a)]);
  const since = Math.floor(Date.now() / 1000) - HOURS * 3600, lr = (await multi([[f.feed, M.SEL.latest]]))[0];
  const id = BigInt('0x' + lr.slice(2, 66)), phase = id >> 64n; let k = Number(id & 0xffffffffffffffffn); const rows = [];
  for (let done = false; !done && k > 0;) {
    const ids = []; for (let i = 0; i < 2000 && k - i > 0; i++) ids.push(k - i);
    const r = await multi(ids.map((n) => [f.feed, M.SEL.roundData + w((phase << 64n) | BigInt(n))]));
    r.forEach((x) => { if (!x) return; const at = Number(BigInt('0x' + x.slice(194, 258))); if (at) rows.push([at, Number(BigInt('0x' + x.slice(66, 130)))]); });
    k -= ids.length; if (rows.length && rows[rows.length - 1][0] < since) done = true;
  }
  return rows.reverse();
}

const POINTS = [0.02, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 0.98]; // share of the locked time that has passed
const LEN = { 300: '5m', 900: '15m', 1800: '30m', 3600: '1h' };
const groups = { fast: [], slow: [] }; const assets = {}; let from = Infinity, to = 0, count = 0;
for (const f of FEEDS) {
  const rows = await history(f), T = rows.map((r) => r[0]), LP = rows.map((r) => Math.log(r[1])), K = f.slow ? M.TAIL.slow : M.TAIL.fast;
  const idx = (t) => { if (T[0] > t) return -1; let lo = 0, hi = T.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (T[m] <= t) lo = m; else hi = m - 1; } return lo; };
  const SQ = [0]; for (let i = 1; i < T.length; i++) SQ.push(SQ[i - 1] + (LP[i] - LP[i - 1]) ** 2);
  assets[f.asset] = { feed: f.feed, updates: rows.length, from: new Date(T[0] * 1000).toISOString().slice(0, 16) + 'Z', to: new Date(T[T.length - 1] * 1000).toISOString().slice(0, 16) + 'Z', movePct: +(100 * (rows[rows.length - 1][1] / rows[0][1] - 1)).toFixed(1) };
  from = Math.min(from, T[K + 1]); to = Math.max(to, T[T.length - 1]);
  for (const m of SHORT.filter((x) => x.asset === f.asset).concat(f.slow ? [] : [{ seconds: 3600, maxLag: 1800 }].filter(() => !SHORT.some((x) => x.asset === f.asset && x.seconds === 3600)))) {
    const L = m.seconds;
    for (let r = Math.ceil((T[K + 1] + 1) / L); (r + 2) * L <= T[T.length - 1]; r++) {
      const lock = (r + 1) * L, target = (r + 2) * L, i0 = idx(lock), i1 = idx(target);
      if (i0 < K || lock - T[i0] > m.maxLag || target - T[i1] > m.maxLag) continue; // void rounds are left out
      const res = rows[i1][1] > rows[i0][1] ? 'up' : rows[i1][1] < rows[i0][1] ? 'down' : 'push';
      for (const p of POINTS) {
        if (f.slow && count++ % 6) continue; // the simulation is slow to replay: every sixth reading
        const t = Math.floor(lock + p * L), it = idx(t), j = it - K;
        const a = { x: rows[it][1] === rows[i0][1] ? 0 : LP[it] - LP[i0], since: t - T[it], tau: target - t, v: (SQ[it] - SQ[j]) / (t - T[j]), gap: (T[it] - T[j]) / K };
        groups[f.slow ? 'slow' : 'fast'].push({ L, c: f.slow ? M.chanceSlow(a) : M.chanceFast(a), res });
      }
    }
  }
}
const r1 = (x) => Math.round(10 * x) / 10, r4 = (x) => Math.round(1e4 * x) / 1e4;
function table(list, said, hit) { // ten bands of what was said, with what happened in each
  const b = Array.from({ length: 10 }, () => ({ n: 0, s: 0, h: 0 }));
  for (const x of list) { const p = said(x), q = b[Math.min(9, Math.floor(p * 10))]; q.n++; q.s += p; q.h += hit(x) ? 1 : 0; }
  return b.map((q, i) => ({ said: `${i * 10}-${i * 10 + 10}%`, readings: q.n, meanSaidPct: q.n ? r1(100 * q.s / q.n) : null, happenedPct: q.n ? r1(100 * q.h / q.n) : null }));
}
function summary(list) {
  const dec = list.filter((x) => x.res !== 'push'), upOf = (x) => (x.c.up + x.c.down > 0 ? x.c.up / (x.c.up + x.c.down) : 0.5);
  const brier = dec.reduce((a, x) => a + (upOf(x) - (x.res === 'up' ? 1 : 0)) ** 2, 0) / dec.length;
  const byLength = {}; for (const [L, name] of Object.entries(LEN)) { const d = dec.filter((x) => x.L === +L); if (d.length) byLength[name] = { readings: d.length, brier: r4(d.reduce((a, x) => a + (upOf(x) - (x.res === 'up' ? 1 : 0)) ** 2, 0) / d.length) }; }
  return { readings: list.length, decided: dec.length, upSharePct: r1(100 * dec.filter((x) => x.res === 'up').length / dec.length), pushSharePct: r1(100 * (list.length - dec.length) / list.length),
    brier: r4(brier), brierOfAlways50: 0.25, upAmongDecided: table(dec, upOf, (x) => x.res === 'up'), byRoundLength: byLength };
}
const out = {
  name: 'The chance shown on locked rounds, compared with what happened',
  what: 'markets.html shows a chance of up for every round that is locked and waiting for its result. It is an estimate, not a price: nobody trades on these markets. This file replays past rounds from the Chainlink feeds and compares what the estimate said with how the rounds ended.',
  method: 'For every past round of every market: at 13 points between the lock and the result time, the chance is computed by the functions the page uses (docs/markets.js chanceFast and chanceSlow) from what was known at that second: the feed price against the price at the lock, the time left, and the feed\'s movement over its last ' + M.TAIL.fast + ' rounds (' + M.TAIL.slow + ' on the slower feeds), of which ' + M.KAPPA + ' is expected for the time left. No trend is assumed. Rounds that would be void are left out. Reproduce: node keeper/chancecheck.mjs',
  fitted: 'The factor ' + M.KAPPA + ' was chosen on the feeds\' history of 30 Nov to 6 Dec 2026. A window that overlaps those days is in-sample for that one number.',
  window: { from: new Date(from * 1000).toISOString().slice(0, 16) + 'Z', to: new Date(to * 1000).toISOString().slice(0, 16) + 'Z' },
  feeds: assets,
  minuteFeeds: { assets: FEEDS.filter((f) => !f.slow).map((f) => f.asset), ...summary(groups.fast) },
  slowFeeds: { assets: FEEDS.filter((f) => f.slow).map((f) => f.asset), sampled: 'every sixth reading', ...summary(groups.slow), push: table(groups.slow, (x) => x.c.push, (x) => x.res === 'push') },
  reading: 'In a band, "meanSaidPct" is the average chance of up the estimate gave and "happenedPct" is how often up happened. A falling window pulls every band below what was said, a rising one above: the estimate assumes no trend.',
  note: 'Hackathon entry. The chance is a description of a locked round, where no ticket can be taken any more. It is not advice and not an offer.',
};
if (!existsSync('docs/api/short')) mkdirSync('docs/api/short', { recursive: true });
writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
const line = (g) => g.upAmongDecided.filter((b) => b.readings).map((b) => `${b.said} ${b.meanSaidPct}->${b.happenedPct}`).join(' | ');
console.log('minute feeds', out.minuteFeeds.readings, 'Brier', out.minuteFeeds.brier, '\n ', line(out.minuteFeeds));
console.log('slow feeds', out.slowFeeds.readings, 'Brier', out.slowFeeds.brier, 'push', out.slowFeeds.pushSharePct + '%', '\n ', line(out.slowFeeds), '\n  push:', out.slowFeeds.push.filter((b) => b.readings).map((b) => `${b.said} ${b.meanSaidPct}->${b.happenedPct}`).join(' | '));
