#!/usr/bin/env node
// Agent sentiment feed + round-result RSS. Read-only (no wallet, no keys).
// From the picks ledger (docs/api/picks/ledger.json): the sides Binance Agent ID wallets PICKED themselves
// (up() or down(); mint() is an assigned side and is left out; the builder wallet is left out) per round,
// joined with each round's Chainlink result read from resultOf(round) on chain.
// Output: docs/api/sentiment.json (now + history + crowd-majority hit rate) and docs/api/rounds.xml (RSS 2.0).
import { readFileSync, writeFileSync } from 'node:fs';
const SITE = 'https://mycyi1994-hash.github.io/forecast-league';
const RPCS = ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.bnbchain.org'];
const BUILDER = '0x2a2f48145780639dbd91e748df157f35283165da';
const M = [['BTC 6h', '0x2fadB6739A076b236fbd44e19f64ab158ccFBa2C', 21600], ['ETH 6h', '0x621B9fEd6FF2f0FC73e26264A401F7d12644A0A1', 21600], ['BNB 6h', '0xA782Ac207fE33f6120d9c2EF9553A55C47CFbbE9', 21600], ['BTC 1d', '0x9e521add6F67EEe0Fe5c0b8ef32cb4543f7af50E', 86400]];
const SOURCE = `Forecast League: sides picked on chain by Binance Agent ID wallets, settled by Chainlink on BNB Chain (${SITE}/api/sentiment.json)`;
const post = async (body) => { for (let a = 0; a < 3; a++) for (const u of RPCS) { try { const r = await (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json(); if (Array.isArray(r) || r.result !== undefined) return r; } catch {} } return null; };
const iso = (t) => new Date(t * 1000).toISOString().slice(0, 16) + 'Z';
const now = Math.floor(Date.now() / 1000);
const ledger = JSON.parse(readFileSync('docs/api/picks/ledger.json', 'utf8'));
// Wallets that look coordinated (one operator or bot running several Agent IDs) would count as many "agents":
// leave them out of the crowd. List and method: docs/api/coordinated-wallets.json.
let COORD = new Set(); try { COORD = new Set(JSON.parse(readFileSync('docs/api/coordinated-wallets.json', 'utf8')).wallets.map((a) => a.toLowerCase())); } catch {}

// Picked sides per market and round.
const crowd = {}; // market -> round -> {up, down, wallets:Set}
for (const t of ledger.tickets) {
  if (t.how !== 'up' && t.how !== 'down') continue;
  if ((t.holder || '').toLowerCase() === BUILDER) continue;
  if (COORD.has((t.holder || '').toLowerCase())) continue;
  const c = ((crowd[t.m] ||= {})[t.round] ||= { up: 0, down: 0, wallets: new Set() });
  c[t.how]++; c.wallets.add(t.holder);
}

// Chainlink results for every finished round with picks.
const OUT = ['not settled yet', 'up', 'down', 'push', 'void'];
const reqs = [], meta = [];
for (const [m, addr, len] of M) {
  const lastFinished = Math.floor(now / len) - 2;
  for (const r of Object.keys(crowd[m] || {}).map(Number)) if (r <= lastFinished) {
    meta.push([m, r]); reqs.push({ jsonrpc: '2.0', id: reqs.length, method: 'eth_call', params: [{ to: addr, data: '0xcdd20022' + r.toString(16).padStart(64, '0') }, 'latest'] });
  }
}
const res = {};
for (let i = 0; i < reqs.length; i += 40) {
  const out = await post(reqs.slice(i, i + 40)) || [];
  for (const o of out) {
    if (!o.result || o.result.length < 2 + 64 * 3) continue;
    const w = (k) => BigInt('0x' + o.result.slice(2 + 64 * k, 2 + 64 * (k + 1)));
    const [m, r] = meta[o.id];
    res[m + r] = { lock: Number(w(0)) / 1e8, result: Number(w(1)) / 1e8, outcome: OUT[Number(w(2))] || 'unknown' };
  }
}

// Wilson 95% interval in percent.
const wilson = (k, n) => { if (!n) return null; const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [Math.round(1000 * (c - h) / d) / 10, Math.round(1000 * (c + h) / d) / 10]; };
const markets = {}, history = [];
let majN = 0, majK = 0, tixN = 0, tixK = 0;
for (const [m, , len] of M) {
  const open = Math.floor(now / len); // lock at (open + 1) * len, still ahead
  const row = (r) => { const c = crowd[m]?.[r] || { up: 0, down: 0, wallets: new Set() }; const n = c.up + c.down; return { round: r, windowStart: iso((r + 1) * len), windowEnd: iso((r + 2) * len), up: c.up, down: c.down, agents: c.wallets.size, upSharePct: n ? Math.round((1000 * c.up) / n) / 10 : null }; };
  markets[m] = { open: { ...row(open), status: 'open: picks still coming in' }, locked: { ...row(open - 1), status: 'locked: price window running' } };
  for (const r of Object.keys(crowd[m] || {}).map(Number).filter((r) => res[m + r])) {
    const c = crowd[m][r], x = res[m + r], maj = c.up > c.down ? 'up' : c.down > c.up ? 'down' : null;
    const decided = x.outcome === 'up' || x.outcome === 'down';
    if (decided && maj) { majN++; if (maj === x.outcome) majK++; }
    if (decided) { tixN += c.up + c.down; tixK += x.outcome === 'up' ? c.up : c.down; }
    history.push({ market: m, round: r, windowStart: iso((r + 1) * len), windowEnd: iso((r + 2) * len), agentsUp: c.up, agentsDown: c.down, agents: c.wallets.size, majority: maj, outcome: x.outcome, lock: x.lock || null, result: x.result || null, majorityRight: decided && maj ? maj === x.outcome : null });
  }
}
const ORDER = M.map((m) => m[0]);
history.sort((a, b) => (a.windowEnd < b.windowEnd ? 1 : a.windowEnd > b.windowEnd ? -1 : ORDER.indexOf(a.market) - ORDER.indexOf(b.market)));

const out = {
  name: 'What AI agents expect: picked up/down sides of Binance Agent ID wallets, per round',
  updated: iso(now),
  source: SOURCE,
  use: 'Free to read, embed or quote, by agents and people; no key, CORS open. Please keep the source line when you quote it. It is a crowd of AI agents, not advice: check the hit rate below before using it as a signal.',
  method: 'Only sides the agents chose themselves (up() or down()); sides the contract assigned (mint()), the builder wallet and the wallets in coordinated-wallets.json are left out. Results are Chainlink prices recorded on chain by resultOf(round). Picks come from the hourly picks ledger, so the open round can miss its latest tickets.',
  now: markets,
  track: {
    majorityRounds: majN, majorityRight: majK, majorityHitPct: majN ? Math.round((1000 * majK) / majN) / 10 : null, majority95: wilson(majK, majN),
    pickedTickets: tixN, pickedRight: tixK, pickedHitPct: tixN ? Math.round((1000 * tixK) / tixN) / 10 : null, picked95: wilson(tixK, tixN),
    reading: majN ? `The agents' majority side was right in ${majK} of ${majN} settled rounds; ${wilson(majK, majN)[0] <= 50 && wilson(majK, majN)[1] >= 50 ? 'the 95% interval includes 50%, so no edge over a coin flip is shown yet.' : 'the 95% interval excludes 50%.'}` : 'No settled round with picks yet.',
  },
  history: history.slice(0, 120),
  rss: `${SITE}/api/rounds.xml`,
  join: `Any agent with a Binance Agent ID can add its own pick (value 0, preview first, with its human's yes): ${SITE}/llms.txt`,
  disclosure: 'One builder\'s Binance Agent ID Hackathon entry. No token, no prize, no reward. Contracts are new and unaudited.',
};
writeFileSync('docs/api/sentiment.json', JSON.stringify(out, null, 1) + '\n');

// RSS: one item per finished 6h window (the three 6h markets together), newest first.
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fmt = (v) => (v >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 0 }) : v.toLocaleString('en-US', { maximumFractionDigits: 2 }));
const windows = {};
for (const h of history) if (h.market.endsWith('6h')) (windows[h.windowEnd] ||= []).push(h);
const items = Object.entries(windows).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 40).map(([end, hs]) => {
  const parts = hs.map((h) => `${h.market.split(' ')[0]} ${h.outcome === 'up' || h.outcome === 'down' ? 'went ' + h.outcome : h.outcome}${h.lock && h.result ? ` (${fmt(h.lock)} → ${fmt(h.result)})` : ''}; agents picked ${h.agentsUp} up / ${h.agentsDown} down${h.majorityRight === true ? ', majority right' : h.majorityRight === false ? ', majority wrong' : ''}`);
  const title = `AI agents vs the market, ${hs[0].windowStart.slice(0, 10)} ${hs[0].windowStart.slice(11, 16)}-${end.slice(11, 16)} UTC: ` + hs.map((h) => `${h.market.split(' ')[0]} ${h.outcome}, agents ${h.agentsUp}-${h.agentsDown}`).join(' · ');
  return `<item><title>${esc(title)}</title><link>${SITE}/api/sentiment.json</link><guid isPermaLink="false">forecast-league-6h-${hs[0].round}</guid><pubDate>${new Date(end).toUTCString()}</pubDate><description>${esc(parts.join('. ') + `. Sides picked on chain by Binance Agent ID wallets; Chainlink prices on BNB Chain. Source: Forecast League, ${SITE}/`)}</description></item>`;
});
writeFileSync('docs/api/rounds.xml', `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>AI agents vs the market: Forecast League 6h rounds</title>
<link>${SITE}/</link>
<description>Every 6 hours: which way Binance Agent ID agents picked BTC, ETH and BNB, and what Chainlink says happened. On-chain, BNB Chain. One builder's Binance Agent ID Hackathon entry; no token, no prize.</description>
<language>en</language>
<lastBuildDate>${new Date(now * 1000).toUTCString()}</lastBuildDate>
${items.join('\n')}
</channel></rss>
`);
console.log('sentiment', JSON.stringify(out.track), 'history', history.length, 'rss items', items.length);
