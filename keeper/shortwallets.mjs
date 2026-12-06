// The short rounds by wallet, from the ticket ledger (keeper/shortpicks.mjs). No network. One row per wallet:
// its tickets and their results in every market it played, the sides it chose itself, and its combos. The record
// page (docs/me.html) reads its row here; what a wallet can claim and its open sides it reads from the chain.
import { buildCombos } from './combos.mjs';
const ORDER = ['BTC', 'ETH', 'BNB', 'DOGE', 'CAKE', 'SOL', 'XRP', 'ADA', 'LINK', 'DOT'], FRAMES = ['5m', '15m', '30m', '1h'];
const chosen = (how) => how === 'up' || how === 'down' || how === 'picked-indirect';
const pct = (a, b) => (a + b ? Math.round((1000 * a) / (a + b)) / 10 : null);
const rank = (m) => { const [a, f] = m.split(' '); return ORDER.indexOf(a) * 10 + FRAMES.indexOf(f); };

/** led: the ledger ({ tickets, results }); lenOf: market -> round seconds; exclude: wallets left out; listed: wallets on the coordinated list. */
export function buildShortWallets(led, { lenOf, exclude = new Set(), listed = new Set(), updated = null } = {}) {
  const per = new Map();
  const statusOf = (t) => { const x = led.results?.[t.m]?.[t.round]; return !x ? 'waiting' : x[2] >= 3 ? 'noResult' : (x[2] === 1) === t.up ? 'right' : 'wrong'; };
  for (const t of led.tickets) {
    if (!t.holder || exclude.has(t.holder)) continue;
    if (!per.has(t.holder)) per.set(t.holder, []);
    per.get(t.holder).push(t);
  }
  const combos = new Map(buildCombos(led, { lenOf, exclude, listed, boardLimit: Infinity }).board.map((w) => [w.wallet, { combos: w.combos, right: w.hit, wrong: w.missed, waiting: w.open, longestRight: w.longestHit }]));
  const wallets = {};
  for (const [wallet, list] of [...per.entries()].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1))) {
    const row = { ...(listed.has(wallet) ? { listed: true } : {}), tickets: 0, right: 0, wrong: 0, noResult: 0, waiting: 0, chosen: 0, chosenRight: 0, chosenWrong: 0, chosenHitPct: null, markets: {} };
    const runs = {};
    // Round order within a market, so a market's best run reads as it happened.
    for (const t of list.slice().sort((a, b) => rank(a.m) - rank(b.m) || a.round - b.round)) {
      const s = statusOf(t), m = (row.markets[t.m] ||= [0, 0, 0, 0, 0, 0]), r = (runs[t.m] ||= { run: 0 });
      row.tickets++; m[0]++;
      if (s === 'right') { row.right++; m[1]++; r.run++; m[5] = Math.max(m[5], r.run); } else if (s === 'wrong') { row.wrong++; m[2]++; r.run = 0; } else if (s === 'noResult') { row.noResult++; m[3]++; } else { row.waiting++; m[4]++; }
      if (chosen(t.how)) { row.chosen++; if (s === 'right') row.chosenRight++; else if (s === 'wrong') row.chosenWrong++; }
    }
    row.chosenHitPct = pct(row.chosenRight, row.chosenWrong);
    if (combos.has(wallet)) row.combos = combos.get(wallet);
    wallets[wallet] = row;
  }
  return {
    name: 'Forecast League short rounds by wallet', updated,
    what: 'One row per wallet that holds a ticket in a short-round market (5, 15, 30 and 60 minutes): tickets and results by market, the sides it chose itself, and its combos.',
    fields: {
      markets: 'market -> [tickets, right, wrong, push or void, waiting, best run of right results in round order]',
      chosen: 'tickets minted with up() or down(), a side the wallet picked; chosenRight, chosenWrong and chosenHitPct count only those',
      combos: 'two or more chosen sides in the same round of one round length: combos, right (every decided leg right), wrong, waiting, longestRight (legs)',
      listed: 'true when the wallet is on the coordinated list (api/coordinated-wallets.json)',
    },
    method: 'From the short-round ticket ledger. A result that is not on chain yet is the one the market\'s own settle(round) returns in a read-only call. The builder wallet is left out. Written about once an hour: a ticket from the last hour can be missing.',
    count: Object.keys(wallets).length,
    wallets,
    ledger: 'https://mycyi1994-hash.github.io/forecast-league/api/short/ledger.json',
    disclosure: 'One builder\'s Binance Agent ID Hackathon entry. No token, no prize, no reward. Contracts are new and unaudited.',
  };
}
