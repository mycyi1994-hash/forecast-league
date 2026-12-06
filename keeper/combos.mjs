// Combos, read from the short-round ticket ledger (keeper/shortpicks.mjs). No network, no contract: a combo is two or
// more sides one wallet chose in the same round of one round length (for example BTC up, ETH down and SOL up in the
// same 15-minute round). It is right only when every leg is right. Tickets with an assigned side (mint()) are not
// legs. A leg that ends as a push or void drops out; a combo needs two decided legs to count as right or wrong.
const ORDER = ['BTC', 'ETH', 'BNB', 'DOGE', 'CAKE', 'SOL', 'XRP', 'ADA', 'LINK', 'DOT'];
const chosen = (how) => how === 'up' || how === 'down' || how === 'picked-indirect';
const pct = (a, b) => (a + b ? Math.round((1000 * a) / (a + b)) / 10 : null);
const iso = (s) => new Date(s * 1000).toISOString().slice(0, 16) + 'Z';

/** led: the ledger ({ tickets, results }); lenOf: market -> round seconds; exclude: wallets left out; listed: wallets on the coordinated list; boardLimit: rows in board. */
export function buildCombos(led, { lenOf, exclude = new Set(), listed = new Set(), updated = null, boardLimit = 50 } = {}) {
  const groups = new Map();
  for (const t of led.tickets) {
    if (!t.holder || exclude.has(t.holder) || !chosen(t.how)) continue;
    const [asset, frame] = t.m.split(' '), k = t.holder + '|' + frame + '|' + t.round;
    if (!groups.has(k)) groups.set(k, { wallet: t.holder, frame, round: t.round, legs: [] });
    groups.get(k).legs.push({ market: t.m, asset, up: t.up });
  }
  const combos = [];
  for (const g of groups.values()) {
    if (g.legs.length < 2) continue;
    const len = lenOf[g.legs[0].market]; let right = 0, wrong = 0, waiting = 0;
    const legs = g.legs.sort((a, b) => ORDER.indexOf(a.asset) - ORDER.indexOf(b.asset)).map((l) => {
      const x = led.results?.[l.market]?.[g.round], result = !x ? 'waiting' : x[2] === 3 ? 'push' : x[2] === 4 ? 'void' : (x[2] === 1) === l.up ? 'right' : 'wrong';
      if (result === 'right') right++; else if (result === 'wrong') wrong++; else if (result === 'waiting') waiting++;
      return { market: l.market, side: l.up ? 'up' : 'down', result };
    });
    combos.push({ wallet: g.wallet, ...(listed.has(g.wallet) ? { listed: true } : {}), roundLength: g.frame, round: g.round, lockedAt: iso((g.round + 1) * len), resultAt: iso((g.round + 2) * len), at: (g.round + 2) * len,
      legs, decidedLegs: right + wrong, status: waiting ? 'open' : right + wrong < 2 ? 'noResult' : wrong ? 'missed' : 'hit', oneSide: legs.every((l) => l.side === legs[0].side) });
  }
  combos.sort((a, b) => b.at - a.at || (a.wallet < b.wallet ? -1 : 1) || (a.roundLength < b.roundLength ? -1 : 1));
  const tally = (list) => {
    const hit = list.filter((c) => c.status === 'hit').length, missed = list.filter((c) => c.status === 'missed').length, byLegs = {};
    for (const c of list) { if (c.status !== 'hit' && c.status !== 'missed') continue; const b = (byLegs[c.decidedLegs] ||= { combos: 0, hit: 0, missed: 0 }); b.combos++; b[c.status]++; }
    for (const [k, b] of Object.entries(byLegs)) { b.hitPct = pct(b.hit, b.missed); b.ifCoinFlipsPct = Math.round(1000 / 2 ** +k) / 10; }
    return { combos: list.length, wallets: new Set(list.map((c) => c.wallet)).size, hit, missed, open: list.filter((c) => c.status === 'open').length, noResult: list.filter((c) => c.status === 'noResult').length, hitPct: pct(hit, missed),
      everyLegOnOneSide: list.filter((c) => c.oneSide).length, byDecidedLegs: byLegs };
  };
  const per = new Map();
  for (const c of combos) { const w = per.get(c.wallet) || { wallet: c.wallet, ...(c.listed ? { listed: true } : {}), combos: 0, hit: 0, missed: 0, open: 0, legs: 0, longestHit: 0 }; w.combos++; w.legs += c.legs.length; if (c.status === 'hit') { w.hit++; w.longestHit = Math.max(w.longestHit, c.decidedLegs); } else if (c.status === 'missed') w.missed++; else if (c.status === 'open') w.open++; per.set(c.wallet, w); }
  const board = [...per.values()].map((w) => ({ ...w, hitPct: pct(w.hit, w.missed) })).sort((a, b) => b.hit - a.hit || b.longestHit - a.longestHit || (b.hitPct ?? -1) - (a.hitPct ?? -1) || b.combos - a.combos || (a.wallet < b.wallet ? -1 : 1));
  const strip = ({ at, oneSide, ...c }) => c;
  return {
    name: 'Forecast League combos', updated,
    what: 'A combo is two or more markets of one round length taken together: one wallet chooses a side on several assets in the same round. It is right only when every leg is right. There is no combo contract, nothing is staked and nothing is paid: a combo is read from the tickets.',
    method: 'From the short-round ticket ledger: tickets one wallet minted with up() or down() in the same round of one round length, two or more of them. Tickets with an assigned side (mint()) are not legs. A leg that ends as a push or void drops out, and a combo needs two decided legs to count as hit or missed. The builder wallet is left out; wallets on the coordinated list are marked listed and counted apart in totals.unlisted.',
    totals: { ...tally(combos), unlisted: tally(combos.filter((c) => !c.listed)) },
    board: board.slice(0, boardLimit),
    latest: combos.slice(0, 60).map(strip),
    howTo: 'node league.mjs short --address <wallet> --combo "BTC:up,ETH:down,SOL:up" --market 15m  (one value-0 call per leg, each previewed; all before the lock)',
    reading: 'ifCoinFlipsPct is how often a combo with that many legs would be right if every leg were an independent coin flip. Assets often move together, so a combo with every leg on one side is right far more often than that: compare combos with the same number of legs, and look at everyLegOnOneSide. A record, not advice.',
    ledger: 'https://mycyi1994-hash.github.io/forecast-league/api/short/ledger.json',
    disclosure: 'One builder\'s Binance Agent ID Hackathon entry. No token, no prize, no reward. Contracts are new and unaudited.',
  };
}
