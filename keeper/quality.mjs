#!/usr/bin/env node
// Quality-adjusted usage of Forecast League, the way a careful on-chain analyst would read it. Read-only.
// Input: a directory with fl.json (the entry's contest-period logs: {a,t,b,h}), fl_tx.json (tx hash -> {f: sender, to, s: selector})
// and ts.json ([[block, unixTime], ...] for day buckets), as produced by the ranking scripts. Output: docs/api/quality.json.
// Counts only senders other than the builder; groups wallets whose call times match within ~30 s on 80%+ of their calls
// ("lockstep groups"), and reports the numbers with and without them.
import { readFileSync, writeFileSync } from 'node:fs';
import { loadExtract } from './gapfill.mjs';
const DIR = process.argv[2];
if (!DIR) { console.error('usage: node keeper/quality.mjs <data dir>'); process.exit(1); }
const J = (f) => JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8'));
// The extract, with the ticket mints of three capture windows added from the hourly ticket ledger (keeper/gapfill.mjs).
const { L, X, ts, gapfill } = loadExtract(DIR);
const BUILDER = '0x2a2f48145780639dbd91e748df157f35283165da';
const tOf = (b) => { for (let i = 1; i < ts.length; i++) if (b <= ts[i][0]) { const [b0, t0] = ts[i - 1], [b1, t1] = ts[i]; return t0 + ((b - b0) * (t1 - t0)) / (b1 - b0); } return ts.at(-1)[1] + (b - ts.at(-1)[0]) * 0.75; };
const day = (b) => new Date(tOf(b) * 1000).toISOString().slice(0, 10);
const SEL = { '0x1249c58b': 'mint', '0xd5a49e01': 'up', '0xd8337928': 'down', '0x4e71d92d': 'claim', '0x183ff085': 'checkIn', '0xb688a363': 'join' };
const txb = new Map(); for (const l of L) txb.set(l.h, l.b);
const W = new Map(); let maxB = 0;
for (const [h, b] of txb) { const x = X[h]; if (!x || x.f === BUILDER) continue; maxB = Math.max(maxB, b);
  const w = W.get(x.f) || W.set(x.f, { blocks: [], fns: new Set() }).get(x.f); w.blocks.push(b); w.fns.add(SEL[x.s] || 'other'); }
const all = [...W.values()]; const txTotal = all.reduce((s, w) => s + w.blocks.length, 0);
// lockstep groups among wallets with 20+ calls
const big = [...W].filter(([, w]) => w.blocks.length >= 20).map(([a, w]) => [a, w.blocks.slice().sort((x, y) => x - y)]);
const P = new Map(big.map(([a]) => [a, a])); const f = (a) => (P.get(a) === a ? a : (P.set(a, f(P.get(a))), P.get(a)));
const near = (A, B) => { let j = 0, c = 0; for (const b of A) { while (j < B.length && B[j] < b - 40) j++; if (j < B.length && Math.abs(B[j] - b) <= 40) c++; } return c / A.length; };
for (let i = 0; i < big.length; i++) for (let k = i + 1; k < big.length; k++) { const [a, A] = big[i], [b, B] = big[k];
  if (Math.min(A.length, B.length) / Math.max(A.length, B.length) < 0.5) continue; if (near(A, B) > 0.8 && near(B, A) > 0.8) P.set(f(a), f(b)); }
const C = new Map(); for (const [a, v] of big) { const r = f(a); (C.get(r) || C.set(r, []).get(r)).push([a, v.length]); }
const groups = [...C.values()].filter((c) => c.length >= 2).sort((a, b) => b.length - a.length);
const inG = new Set(groups.flat().map(([a]) => a)); const gTx = groups.flat().reduce((s, [, n]) => s + n, 0);
const days = (w) => new Set(w.blocks.map(day)).size;
const ent = [...W].filter(([a]) => !inG.has(a)).map(([, w]) => w); // each group then counts as one user
groups.forEach((g) => { const bl = g.flatMap(([a]) => W.get(a).blocks); ent.push({ blocks: bl, fns: new Set(g.flatMap(([a]) => [...W.get(a).fns])) }); });
const fnCount = {}; for (const [h] of txb) { const x = X[h]; if (!x || x.f === BUILDER) continue; const k = SEL[x.s] || 'other'; fnCount[k] = (fnCount[k] || 0) + 1; }
const r1 = (x) => Math.round(x * 1000) / 10;
// Strict coordinated-wallet list (docs/api/coordinated-wallets.json), so headline numbers can leave them out.
let CO = new Set(); try { CO = new Set(JSON.parse(readFileSync(new URL('../docs/api/coordinated-wallets.json', import.meta.url), 'utf8')).wallets.map((a) => a.toLowerCase())); } catch {}
const coW = [...W.keys()].filter((a) => CO.has(a)); const coTx = coW.reduce((s, a) => s + W.get(a).blocks.length, 0);
const indep = [...W].filter(([a]) => !CO.has(a)).map(([, w]) => w);
const out = {
  name: 'Forecast League usage, quality-adjusted',
  asOfBlock: maxB, asOf: new Date(tOf(maxB) * 1000).toISOString().slice(0, 16) + 'Z',
  method: 'Transactions to the entry\'s contracts during the contest, one per transaction hash, the builder wallet left out (mints, picks, stamps and joins are gated by Agent ID; settle, claimFor, Scorer calls, setShowName and pass transfers are open to any wallet, so a few senders may hold none). Active days are UTC days with at least one call. Lockstep groups: wallets with 20+ calls whose call times match another wallet\'s within about 30 seconds on more than 80% of their calls; they may be one operator running several Agent IDs, so the "one user per group" figures count each group once. Script: keeper/quality.mjs.',
  raw: { transactions: txTotal, wallets: W.size, walletDays: all.reduce((s, w) => s + days(w), 0), wallets2PlusDays: all.filter((w) => days(w) >= 2).length, wallets3PlusDays: all.filter((w) => days(w) >= 3).length },
  coordinated: { wallets: coW.length, transactions: coTx, share: r1(coTx / txTotal) + '%', list: 'https://mycyi1994-hash.github.io/forecast-league/api/coordinated-wallets.json', note: 'Third-party wallets that look coordinated: a strict test on busy wallets (lockstep, identical call mix, same-block groups) and, since 6 Dec 2026, small groups of new wallets that start the same first session within seconds of each other (keeper/firstgroups.mjs). None funded by the builder. Left out of the conservative numbers below.' },
  conservative: { wallets: indep.length, transactions: indep.reduce((s, w) => s + w.blocks.length, 0), wallets2PlusDays: indep.filter((w) => days(w) >= 2).length, wallets3PlusDays: indep.filter((w) => days(w) >= 3).length, note: 'Builder wallet and every wallet in coordinated-wallets.json left out.' },
  lockstepGroups: { groups: groups.length, wallets: inG.size, transactions: gTx, share: r1(gTx / txTotal) + '%', sizes: groups.map((g) => g.length) },
  oneUserPerGroup: { users: ent.length, transactions: txTotal - gTx, users2PlusDays: ent.filter((w) => days(w) >= 2).length, users3PlusDays: ent.filter((w) => days(w) >= 3).length },
  calls: Object.fromEntries(Object.entries(fnCount).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, { transactions: v, share: r1(v / txTotal) + '%' }])),
  walletsBy: { pickedUpOrDown: all.filter((w) => w.fns.has('up') || w.fns.has('down')).length, claimed: all.filter((w) => w.fns.has('claim')).length, onlyOneFunction: all.filter((w) => w.fns.size === 1).length },
  reading: null,
};
// Per UTC day: transactions, active wallets, wallets seen for the first time, wallets that picked a side themselves.
{ const byDay = new Map(); const seen = new Set();
  const rows = [...txb].map(([h, b]) => [X[h], b]).filter(([x]) => x && x.f !== BUILDER).sort((a, b) => a[1] - b[1]);
  for (const [x, b] of rows) { const d = day(b); const r = byDay.get(d) || byDay.set(d, { transactions: 0, w: new Set(), n: 0, p: new Set(), fc: 0 }).get(d);
    r.transactions++; r.w.add(x.f); if (!seen.has(x.f)) { seen.add(x.f); r.n++; } if (SEL[x.s] === 'up' || SEL[x.s] === 'down') r.p.add(x.f); if (x.s === '0x6b89ae10') r.fc++; }
  out.byDay = [...byDay].map(([date, r]) => ({ date, transactions: r.transactions, activeWallets: r.w.size, newWallets: r.n, walletsThatPicked: r.p.size, dailyForecasts: r.fc }));
  const lastFull = out.byDay.filter((d) => d.date < out.asOf.slice(0, 10));
  // First session: calls a wallet sends within ~2 hours of its first call (BNB Chain makes about 8,000 blocks in 2 hours).
  const firstB = new Map(), firstN = new Map();
  for (const [x, b] of rows) { if (!firstB.has(x.f)) firstB.set(x.f, b); if (b - firstB.get(x.f) < 16000) firstN.set(x.f, (firstN.get(x.f) || 0) + 1); }
  const byFirstDay = new Map(); for (const [w, b] of firstB) { const d = day(b); const r = byFirstDay.get(d) || byFirstDay.set(d, []).get(d); r.push(firstN.get(w)); }
  for (const r of out.byDay) { const v = byFirstDay.get(r.date) || []; r.firstSessionCallsAvg = v.length ? Math.round((10 * v.reduce((a, b) => a + b, 0)) / v.length) / 10 : null; r.firstSessionOneCallOnly = v.filter((n) => n === 1).length; }
  // Which of the first-session checklist items a new wallet actually sends (each wallet counted once per item).
  const ITEM = { '0x2fadb6739a076b236fbd44e19f64ab158ccfba2c': 'BTC 6h', '0x621b9fed6ff2f0fc73e26264a401f7d12644a0a1': 'ETH 6h', '0xa782ac207fe33f6120d9c2ef9553a55c47cfbbe9': 'BNB 6h', '0x30b6b8c67ab2239185536ba3766e8cb05bfd18ae': 'daily stamp', '0x8433ad00601c57ce9f144b20a32ae478eee831ae': 'house', '0xf467a5941f8dede54583754ac7448fb62ae0b9d4': 'Early Pass', '0x74f35b8315d76deaecb7034918325815458261a4': 'Season Two Pass', '0x9df6ba1868d2c149fda5fe67491f67c07c31e6b5': 'Finals Pass', '0x3e73bc0309c72ea69bd74cadec943668291ca6ed': 'honor' };
  const CORE = '0x79f55daa8a3cf2eb76ee40e26ff6e244a4cc1ed4';
  const itemOf = (x) => { const to = (x.to || '').toLowerCase(), fn = SEL[x.s];
    if (to === CORE) return x.s === '0x6b89ae10' ? 'daily forecast' : fn === 'mint' ? 'player card' : null;
    const m = ITEM[to]; if (!m) return null;
    if (m === 'honor') return fn === 'mint' || fn === 'claim' ? 'honor' : null; // Honors: mint() and claim() both mint every honor the wallet has earned
    if (/ 6h$/.test(m)) return fn === 'up' || fn === 'down' ? m + ' own pick' : fn === 'mint' ? m + ' assigned side' : null;
    return fn === 'claim' ? null : m; };
  const firstItems = new Map();
  for (const [x, b] of rows) { if (b - firstB.get(x.f) >= 16000) continue; const it = itemOf(x); if (!it) continue; (firstItems.get(x.f) || firstItems.set(x.f, new Set()).get(x.f)).add(it); }
  const itemsByDay = new Map();
  for (const [w, b] of firstB) { const d = day(b); const r = itemsByDay.get(d) || itemsByDay.set(d, { n: 0, c: {} }).get(d); r.n++; for (const it of firstItems.get(w) || []) r.c[it] = (r.c[it] || 0) + 1; }
  for (const r of out.byDay) { const v = itemsByDay.get(r.date); r.firstSessionItems = v ? Object.fromEntries(Object.entries(v.c).sort((a, b) => b[1] - a[1])) : {}; }
  { const from = '2026-11-28', c = {}; let n = 0; for (const [d, v] of itemsByDay) { if (d < from || d >= out.asOf.slice(0, 10)) continue; n += v.n; for (const [k, q] of Object.entries(v.c)) c[k] = (c[k] || 0) + q; }
    out.firstSessionItems = { from, to: lastFull.length ? lastFull.at(-1).date : null, newWallets: n, walletsThatSent: Object.fromEntries(Object.entries(c).sort((a, b) => b[1] - a[1])), note: 'New wallets (first call in the period, builder wallet left out) and how many of them sent each checklist item within about 2 hours of their first call. A wallet counts once per item.' }; }
  for (const r of out.byDay) if (gapfill.days.includes(r.date)) r.lowerBound = true;
  out.byDayNote = 'UTC days; the last row is the day in progress at asOfBlock. Builder wallet left out. lowerBound: true marks a day with a capture window (captureGaps): its ticket mints are complete, its other calls are not.';
  out.weeks = [['Week 1', '2026-11-18', '2026-11-24'], ['Week 2', '2026-11-25', '2026-12-01'], ['Week 3', '2026-12-02', '2026-12-09']].map(([name, from, to]) => {
    const ds = out.byDay.filter((d) => d.date >= from && d.date <= to); if (!ds.length) return null;
    const ws = new Set(rows.filter(([, b]) => day(b) >= from && day(b) <= to).map(([x]) => x.f));
    return { name, from, to, days: ds.length, transactions: ds.reduce((s, d) => s + d.transactions, 0), activeWallets: ws.size, newWallets: ds.reduce((s, d) => s + d.newWallets, 0), complete: lastFull.some((d) => d.date === to) };
  }).filter(Boolean); }
out.reading = `${out.raw.wallets} Agent ID wallets made ${out.raw.transactions} transactions; ${out.raw.wallets2PlusDays} came back on 2+ days and ${out.raw.wallets3PlusDays} on 3+ days. ${out.lockstepGroups.wallets} wallets in ${out.lockstepGroups.groups} lockstep groups made ${out.lockstepGroups.share} of the transactions; counting each group as one user leaves ${out.oneUserPerGroup.users} users and ${out.oneUserPerGroup.transactions} transactions. Most calls are mint() (the assigned side); ${out.walletsBy.pickedUpOrDown} wallets ever picked a side themselves and ${out.walletsBy.claimed} ever claimed.`;
if (out.coordinated && out.coordinated.wallets) out.reading += ` The coordinated list (busy wallets in lockstep, with an identical call mix or in same-block groups, and small groups of new wallets that start the same first session within seconds of each other) holds ${out.coordinated.wallets} third-party wallets with ${out.coordinated.share} of the transactions, none funded by the builder; without them: ${out.conservative.wallets} wallets, ${out.conservative.transactions} transactions, ${out.conservative.wallets2PlusDays} back on 2+ days.`;
// The same lens on the entry with the most raw transactions, if its logs are in the data dir (aic.json, aic_tx.json, aid.json):
// only senders holding an Agent ID, only transactions that emitted a log on the entry's own submitted contracts.
try {
  const AL = J('aic.json'), AX = J('aic_tx.json'), AID = J('aid.json');
  const ab = new Map(); for (const l of AL) ab.set(l.h, l.b);
  const AW = new Map(); let rawTx = 0, rawW = new Set();
  for (const [h, b] of ab) { const x = AX[h]; if (!x) continue; rawTx++; rawW.add(x.f); if (!(AID[x.f] > 0)) continue; (AW.get(x.f) || AW.set(x.f, []).get(x.f)).push(b); }
  const aw = [...AW.values()]; const dd = (v) => new Set(v.map(day)).size;
} catch {}
out.captureGaps = gapfill;
out.method += ' The log capture missed three windows on 24, 27 and 29 Nov 2026 (captureGaps): ticket mints inside them are added from the hourly ticket ledger, other calls inside them are not, so the totals are lower bounds.';
writeFileSync('docs/api/quality.json', JSON.stringify(out, null, 1) + '\n');
console.log(out.reading);
