#!/usr/bin/env node
// Loads the transaction extract that keeper/quality.mjs and keeper/firstgroups.mjs read, and fills what can be
// filled of three windows the log capture missed.
//
// Why there are windows. The public node the capture reads (bsc-rpc.publicnode.com) serves logs only for the
// current 500,000-block segment: once the chain passes a multiple of 500,000, eth_getLogs returns nothing for
// older blocks. Until 30 Nov 2026 the capture ran once or twice a day. Three runs started after a segment had
// rolled over, so the logs between the previous run and the segment boundary were never read:
//   blocks 135,480,090 to 135,499,999 (24 Nov, about 2.5 hours)
//   blocks 135,945,076 to 135,999,999 (27 Nov, about 7 hours)
//   blocks 136,329,017 to 136,499,999 (29 Nov, about 21 hours)
// Since 30 Nov the capture runs every half hour and has no such window.
//
// What is filled. The picks ledger (docs/api/picks/ledger.json) is built by a separate hourly scan and holds
// every ticket with its mint transaction, block, holder and call. Ticket mints inside the windows that the
// extract does not have are added from it (tickets cannot be transferred, so the holder is the sender).
// What is not filled: every other call inside the windows (stamps, passes, cards, houses, claims, forecasts,
// squad joins). The totals and the rows for 24, 27 and 29 Nov therefore stay lower bounds.
//
// Usage as a script (prints the summary, changes nothing): node keeper/gapfill.mjs <dir with fl.json, fl_tx.json, ts.json>
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const GAPS = [[135480090, 135499999], [135945076, 135999999], [136329017, 136499999]];
const T = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', Z = '0x' + '0'.repeat(64);
const ADDR = { 'BTC 6h': '0x2fadb6739a076b236fbd44e19f64ab158ccfba2c', 'ETH 6h': '0x621b9fed6ff2f0fc73e26264a401f7d12644a0a1', 'BNB 6h': '0xa782ac207fe33f6120d9c2ef9553a55c47cfbbe9',
  'BTC 1h': '0x09a645aa6cc6b0eb320dcf3982bcaa6a22b32629', 'ETH 1h': '0x8b998aba2beeebf7cebf565bc53bc575693c07a4', 'BNB 1h': '0x66613fd9a2c70d4cb56d920bdd0d56ba95bd2736', 'BTC 1d': '0x9e521add6f67eee0fe5c0b8ef32cb4543f7af50e' };
const SEL = { up: '0xd5a49e01', down: '0xd8337928', mint: '0x1249c58b' };

export function loadExtract(DIR, ledgerPath = new URL('../docs/api/picks/ledger.json', import.meta.url)) {
  const J = (f) => JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8'));
  const L = J('fl.json'), X = J('fl_tx.json'), ts = J('ts.json');
  const tOf = (b) => { for (let i = 1; i < ts.length; i++) if (b <= ts[i][0]) { const [b0, t0] = ts[i - 1], [b1, t1] = ts[i]; return t0 + ((b - b0) * (t1 - t0)) / (b1 - b0); } return ts.at(-1)[1] + (b - ts.at(-1)[0]) * 0.75; };
  const iso = (b) => new Date(tOf(b) * 1000).toISOString().slice(0, 16) + 'Z';
  const have = new Set(L.map((l) => l.h)); const maxB = L.reduce((m, l) => Math.max(m, l.b), 0);
  const added = GAPS.map(() => 0); const wallets = GAPS.map(() => new Set()); let outside = 0, ledgerTo = null;
  let led = null; try { led = JSON.parse(readFileSync(ledgerPath, 'utf8')); } catch {}
  if (led) {
    ledgerTo = led.scannedTo;
    for (const t of led.tickets) {
      if (!t.tx || !t.holder || !ADDR[t.m] || !SEL[t.how] || have.has(t.tx)) continue;
      const g = GAPS.findIndex(([a, b]) => t.block >= a && t.block <= b);
      if (g < 0) { if (t.block <= maxB) outside++; continue; }
      L.push({ a: ADDR[t.m], t: [T, Z, '0x' + t.holder.slice(2).padStart(64, '0')], b: t.block, h: t.tx, g: 1 });
      if (!X[t.tx]) X[t.tx] = { f: t.holder, to: ADDR[t.m], s: SEL[t.how], n: 10, g: 1 };
      have.add(t.tx); added[g]++; wallets[g].add(t.holder);
    }
  }
  const windows = GAPS.map(([a, b], i) => ({ fromBlock: a, toBlock: b, from: iso(a), to: iso(b), ticketMintsAddedFromLedger: added[i], walletsInThem: wallets[i].size }));
  const gapfill = {
    why: 'The public node the log capture reads serves logs only for the current 500,000-block segment. Until 30 Nov 2026 the capture ran once or twice a day, and three runs started after a segment had rolled over, so the logs between the previous run and the segment boundary were never read. Since 30 Nov the capture runs every half hour.',
    windows,
    added: added.reduce((s, n) => s + n, 0),
    addedFrom: 'api/picks/ledger.json: the hourly ticket ledger, built by a separate scan, with the mint transaction, block, holder and call of every ticket. Tickets cannot be transferred, so the holder is the sender.',
    notRecovered: 'Every other call inside the windows: stamps, passes, cards, houses, claims, forecasts and squad joins. Checked on 6 Dec 2026 at block 137,668,522: totalSupply() is higher than the mint logs in the capture by 76 on Stamps, 87 on the three passes, 23 on the player card, 8 on Houses, 16 on Badges and 161 on Honors (where one transaction can mint several). Claims and forecasts mint nothing, so their number in the windows is unknown.',
    effect: 'Totals, and the rows for 2026-11-24, 2026-11-27 and 2026-11-29, are lower bounds.',
    days: [...new Set(GAPS.flatMap(([a, b]) => [iso(a).slice(0, 10), iso(b).slice(0, 10)]))],
    ledgerTicketsMissingOutsideWindows: outside,
    ledgerScannedTo: ledgerTo,
    script: 'keeper/gapfill.mjs',
  };
  return { L, X, ts, gapfill };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const DIR = process.argv[2]; if (!DIR) { console.error('usage: node keeper/gapfill.mjs <dir>'); process.exit(1); }
  const { L, gapfill } = loadExtract(DIR);
  console.log(JSON.stringify(gapfill, null, 1)); console.log('log rows after the fill:', L.length, 'transactions:', new Set(L.map((l) => l.h)).size);
}
