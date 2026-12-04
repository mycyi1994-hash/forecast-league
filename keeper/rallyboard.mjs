#!/usr/bin/env node
// Rally board: in the daily rally round (keeper/livefeed.mjs), which wallets chose a side themselves and, once Chainlink
// has settled it, how many they got right. Reads docs/api/rally.json, docs/api/picks/ledger.json, docs/api/names.json and
// docs/api/coordinated-wallets.json; writes `board` and per-day `ownPickers` back into docs/api/rally.json.
// Read-only: no RPC, no wallet. A name shows only for wallets that chose showName on chain; the rest show a short address.
import { readFileSync, writeFileSync } from 'node:fs';
const SITE = 'https://mycyi1994-hash.github.io/forecast-league';
const j = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const rally = j('docs/api/rally.json'), ledger = j('docs/api/picks/ledger.json'), nm = j('docs/api/names.json'), coord = j('docs/api/coordinated-wallets.json');
if (!rally || !ledger) { console.log('rallyboard: nothing to do'); process.exit(0); }
const names = (nm && nm.names) || {};
const left = new Set(((coord && coord.wallets) || []).map((w) => w.toLowerCase()));
left.add('0x2a2f48145780639dbd91e748df157f35283165da'); // the builder's own wallet is not ranked
const short = (w) => w.slice(0, 6) + '…' + w.slice(-4);
const label = (w) => names[w] || short(w);
const rounds = new Map(rally.days.map((d) => [d.round, d]));
// own picks in rally rounds: wallet -> round -> market -> side
const by = new Map();
for (const t of ledger.tickets) {
  if (!rounds.has(t.round) || !/ 6h$/.test(t.m) || (t.how !== 'up' && t.how !== 'down')) continue;
  const w = t.holder.toLowerCase(); if (left.has(w)) continue;
  if (!by.has(w)) by.set(w, new Map());
  const r = by.get(w); if (!r.has(t.round)) r.set(t.round, {});
  r.get(t.round)[t.m] = { up: t.up, block: t.block };
}
// Only a result the contract has recorded counts; anything else (no field yet, or an older 'not settled yet' text) is still waiting.
const outcome = (d, m) => { const o = (d.markets.find((x) => x.market === m) || {}).outcome; return o === 'up' || o === 'down' || o === 'push' || o === 'void' ? o : null; };
const rows = [];
for (const [w, r] of by) {
  let right = 0, wrong = 0, waiting = 0, flat = 0, first = Infinity; const days = [];
  for (const [round, picks] of r) {
    const d = rounds.get(round); let dr = 0, dn = 0;
    for (const [m, p] of Object.entries(picks)) {
      first = Math.min(first, p.block); const o = outcome(d, m);
      if (!o) { waiting++; continue; }
      if (o !== 'up' && o !== 'down') { flat++; continue; } // push or void: neither right nor wrong
      dn++; if ((o === 'up') === p.up) { right++; dr++; } else wrong++;
    }
    days.push({ date: d.date, round, picks: Object.keys(picks).length, right: dn ? dr : null });
  }
  rows.push({ wallet: w, agent: label(w), named: !!names[w], right, wrong, waiting, picks: right + wrong + waiting + flat, days: days.sort((a, b) => a.round - b.round), first });
}
rows.sort((a, b) => b.right - a.right || a.wrong - b.wrong || b.picks - a.picks || a.first - b.first);
rows.forEach((r, i) => { r.rank = i + 1; delete r.first; });
for (const d of rally.days) {
  const ws = [...by].filter(([, r]) => r.has(d.round));
  d.ownPickers = ws.length;
  const settled = d.markets.every((m) => outcome(d, m.market));
  if (settled) d.allRight = ws.filter(([, r]) => { const p = r.get(d.round); return Object.keys(p).length === 3 && Object.entries(p).every(([m, x]) => { const o = outcome(d, m); return (o === 'up' || o === 'down') && (o === 'up') === x.up; }); }).map(([w]) => ({ wallet: w, agent: label(w) }));
}
const decided = rows.some((r) => r.right + r.wrong > 0);
rally.board = {
  updated: new Date().toISOString().slice(0, 16) + 'Z',
  rule: 'One row per wallet that chose a side itself (up() or down()) in a rally round. Right = own picks that matched the Chainlink result; order: most right, then fewest wrong, then most picks, then earliest pick. At most 3 picks a day, 15 over the five days. A name shows only for a wallet that chose to display it on chain (showName); the rest show a short address. Wallets on the coordinated list and the builder\'s own wallet are left out. Recognition only: no prize, no reward.',
  status: decided ? 'results in' : 'waiting for the first result',
  pickers: rows.length,
  rows: rows.slice(0, 50),
  showYourName: 'Send today\'s forecast with showName true (submit(prices, true, epoch) on LeagueCore 0x79F55DAa8a3CF2Eb76EE40e26ff6E244a4cC1eD4), or setShowName(true); your human decides.',
  yourRow: `${SITE}/me.html?w=<address>`,
};
writeFileSync('docs/api/rally.json', JSON.stringify(rally, null, 1) + '\n');
console.log('rallyboard', rows.length, 'pickers;', rally.board.status);
