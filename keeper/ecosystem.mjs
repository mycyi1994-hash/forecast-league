#!/usr/bin/env node
// Writes docs/api/ecosystem.json: Binance Agent ID on BNB Chain, today. Read-only: no wallet, no keys, it sends nothing.
//   node keeper/ecosystem.mjs
// New Agent IDs per UTC day = ERC-721 Transfer events from the zero address (mints) on the Agent ID registry.
// Public RPC nodes keep only a few hours of logs (about 4h) and serve at most 10,000 blocks per eth_getLogs call,
// so this keeper accumulates: it keeps its per-day and per-hour counts in docs/api/ecosystem.json and each hourly run
// adds only the blocks after the last block it scanned. Blocks it could not read (before the first run, or a gap when
// runs were missed for longer than the node keeps) are recorded as gaps, and the days they touch are marked partial or
// unknown. Nothing is estimated or filled in.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const OUT = new URL('../docs/api/ecosystem.json', import.meta.url);
const OUT_MD = new URL('../docs/api/ecosystem.md', import.meta.url);
const SITE = 'https://mycyi1994-hash.github.io/forecast-league';
const RANKING = new URL('../docs/api/ranking.json', import.meta.url);
const RPCS = ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.bnbchain.org', 'https://bsc-dataseed1.defibit.io']; // tried in order
const REGISTRY = '0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F';
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const ZERO = '0x' + '0'.repeat(64);
// Canary: WBNB emits Transfer logs in every block. Public RPC endpoints sit behind load balancers whose nodes keep
// different amounts of history, and a node that has pruned a range answers eth_getLogs with an empty list, which looks
// exactly like "no mints". So each read is one JSON-RPC batch (served by one node): the canary at the first 50 blocks,
// the registry mints, and the canary at the last 50 blocks. The mints are used only when both canaries returned logs.
const CANARY = '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c';
const CHUNK = 5000;           // blocks per eth_getLogs call (the node limit is 10,000)
const CONFIRMATIONS = 5;      // stay a few blocks behind the head
const FIRST_CHUNKS = 20;      // first run: go back at most 20 chunks (100,000 blocks, ~12h), as far as the node keeps
const SURE = 15000;           // a read this close to the head that fails is an RPC fault, not pruned history: write nothing
const TRIES = 6;
const KEEP_HOURS = 72;

const post = async (body) => { for (let a = 0; a < 3; a++) for (const u of RPCS) { try { const r = await (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) })).json(); if (Array.isArray(r) || r.result !== undefined) return r; } catch {} } return null; };
const rpc = async (method, params) => (await post({ jsonrpc: '2.0', id: 1, method, params }))?.result;
const hex = (n) => '0x' + n.toString(16);
const iso = (s) => new Date(s * 1000).toISOString().replace('.000Z', 'Z');
const dayOf = (s) => new Date(s * 1000).toISOString().slice(0, 10);
const hourOf = (s) => new Date(s * 1000).toISOString().slice(0, 13);
const blockTime = async (n) => { const b = await rpc('eth_getBlockByNumber', [hex(n), false]); return b ? parseInt(b.timestamp, 16) : null; };
const q = (id, address, topics, from, to) => ({ jsonrpc: '2.0', id, method: 'eth_getLogs', params: [{ address, topics, fromBlock: hex(from), toBlock: hex(to) }] });

// Registry mints in [from, to], only from a node shown to keep that whole range; null if no node did in TRIES attempts.
async function verifiedMints(from, to) {
  for (let t = 0; t < TRIES; t++) {
    for (const u of RPCS) {
      try {
        const r = await (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(30000),
          body: JSON.stringify([q(0, CANARY, [TRANSFER], from, Math.min(from + 49, to)), q(1, REGISTRY, [TRANSFER, ZERO], from, to), q(2, CANARY, [TRANSFER], Math.max(to - 49, from), to)]) })).json();
        if (!Array.isArray(r)) continue;
        const by = Object.fromEntries(r.map((x) => [x.id, x.result]));
        if (Array.isArray(by[0]) && by[0].length && Array.isArray(by[2]) && by[2].length && Array.isArray(by[1])) return by[1];
      } catch {}
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  return null;
}

let prev = null;
if (existsSync(OUT)) prev = JSON.parse(readFileSync(OUT, 'utf8')); // a broken file stops the run rather than resetting the history
const scan = prev?.scan || { dayCounts: {}, hourCounts: {}, segments: [], gaps: [] };

const headRaw = await rpc('eth_blockNumber', []);
if (!headRaw) { console.error('ecosystem: no RPC answered eth_blockNumber'); process.exit(1); }
const head = parseInt(headRaw, 16) - CONFIRMATIONS;
const last = scan.segments.at(-1);
const target = last ? last.toBlock + 1 : Math.max(0, head - FIRST_CHUNKS * CHUNK + 1);
if (target > head) { console.log('ecosystem: no new blocks'); process.exit(0); }

// Read backwards from the head, chunk by chunk, until the target block or until no node keeps the range.
const got = []; let low = head + 1;
while (low > target) {
  const from = Math.max(target, low - CHUNK); const to = low - 1;
  const r = await verifiedMints(from, to);
  if (r === null) {
    if (from > head - SURE) { console.error(`ecosystem: could not read recent blocks ${from}-${to}; nothing written`); process.exit(1); }
    break;
  }
  got.push(...r); low = from;
}
if (low > head) { console.error('ecosystem: nothing read'); process.exit(1); }
const start = low, end = head;
const need = [...new Set(got.filter((l) => !l.blockTimestamp).map((l) => parseInt(l.blockNumber, 16)))];
const times = {}; for (const n of need) times[n] = await blockTime(n);
const seen = new Set(); let found = 0;
for (const l of got) {
  const k = l.transactionHash + l.logIndex; if (seen.has(k)) continue; seen.add(k);
  const t = l.blockTimestamp ? parseInt(l.blockTimestamp, 16) : times[parseInt(l.blockNumber, 16)];
  if (!t) { console.error('ecosystem: no timestamp for block', l.blockNumber, '- nothing written'); process.exit(1); }
  scan.dayCounts[dayOf(t)] = (scan.dayCounts[dayOf(t)] || 0) + 1;
  scan.hourCounts[hourOf(t)] = (scan.hourCounts[hourOf(t)] || 0) + 1;
  found++;
}
const startTime = await blockTime(start), endTime = await blockTime(end);
if (startTime === null || endTime === null) { console.error('ecosystem: could not read block times'); process.exit(1); }
if (last && start === target) { last.toBlock = end; last.toTime = iso(endTime); }
else {
  if (last) { const gt = await blockTime(start - 1); scan.gaps.push({ fromBlock: target, toBlock: start - 1, fromTime: last.toTime, toTime: gt ? iso(gt) : null, why: 'no public RPC node still kept these blocks\' logs when the next run came (hourly runs missed or delayed)' }); }
  scan.segments.push({ fromBlock: start, fromTime: iso(startTime), toBlock: end, toTime: iso(endTime) });
}
const cutHour = hourOf(Date.now() / 1000 - KEEP_HOURS * 3600);
for (const h of Object.keys(scan.hourCounts)) if (h < cutHour) delete scan.hourCounts[h];

// Coverage of a time window [a, b) in seconds by the scanned segments.
const segs = scan.segments.map((s) => ({ a: Date.parse(s.fromTime) / 1000, b: Date.parse(s.toTime) / 1000 }));
const covered = (a, b) => segs.reduce((n, s) => n + Math.max(0, Math.min(b, s.b) - Math.max(a, s.a)), 0);
const whole = (a, b) => segs.some((s) => s.a <= a && s.b >= b);
const scannedTo = segs.length ? Math.max(...segs.map((s) => s.b)) : 0;
const nowS = Math.floor(Date.now() / 1000);
function status(a, len) {
  const b = a + len;
  if (whole(a, Math.min(b, scannedTo)) && b > scannedTo && segs.some((s) => s.a <= a && s.b === scannedTo)) return 'so far';
  if (whole(a, b)) return 'complete';
  return covered(a, b) > 0 ? 'partial' : 'unknown';
}

const firstDay = segs.length ? dayOf(Math.min(...segs.map((s) => s.a))) : dayOf(nowS);
const days = [];
for (let d = Date.parse(firstDay + 'T00:00:00Z') / 1000; d <= nowS; d += 86400) {
  const st = status(d, 86400); const key = dayOf(d);
  days.push({ day: key, newAgentIds: st === 'unknown' ? null : scan.dayCounts[key] || 0, status: st,
    coveredHours: Math.round(covered(d, d + 86400) / 360) / 10 });
}
days.reverse();
const hours = [];
for (let h = Math.floor(nowS / 3600) * 3600 - 47 * 3600; h <= nowS; h += 3600) {
  const st = status(h, 3600); const key = hourOf(h);
  hours.push({ hour: key + ':00Z', newAgentIds: st === 'unknown' ? null : scan.hourCounts[key] || 0, status: st });
}

// Total Agent IDs: ERC-721 totalSupply() if the registry has it.
const sup = await post({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: REGISTRY, data: '0x18160ddd' }, 'latest'] });
const total = sup && sup.result && sup.result !== '0x' ? Number(BigInt(sup.result)) : null;
let registryName = null;
try { const n = await rpc('eth_call', [{ to: REGISTRY, data: '0x06fdde03' }, 'latest']); const len = parseInt(n.slice(66, 130), 16); registryName = Buffer.from(n.slice(130, 130 + len * 2), 'hex').toString('utf8') || null; } catch {}

let entries = null;
try {
  const r = JSON.parse(readFileSync(RANKING, 'utf8'));
  entries = { source: 'api/ranking.json', name: r.name, cutoffTime: r.cutoffTime, cutoffBlock: r.cutoffBlock, entries: r.entries, method: r.method, limits: r.limits,
    topByTransactions: r.topByTransactions, topByMintingWallets: r.topByMintingWallets, thisSite: r.ours?.entry || 'mycyi1994-hash/forecast-league', note: r.ours?.note || null };
} catch {}

const complete = days.filter((d) => d.status === 'complete');
// Pace: the complete hours of today against the same hours of yesterday (only when every one of them was read whole).
const fmt = (n) => Number(n).toLocaleString('en-US');
const todayKey = dayOf(nowS), yKey = dayOf(nowS - 86400);
const hc = (k) => scan.hourCounts[k] || 0;
const doneHours = [];
for (let h = Date.parse(todayKey + 'T00:00:00Z') / 1000; h + 3600 <= nowS; h += 3600) if (status(h, 3600) === 'complete') doneHours.push(h);
const sameY = doneHours.map((h) => h - 86400);
const yWhole = sameY.length > 0 && sameY.every((h) => status(h, 3600) === 'complete');
const todayDone = doneHours.reduce((a, h) => a + hc(hourOf(h)), 0);
const yDone = yWhole ? sameY.reduce((a, h) => a + hc(hourOf(h)), 0) : null;
const doneList = hours.filter((h) => h.status === 'complete');
const peak = doneList.reduce((m, h) => (!m || h.newAgentIds > m.newAgentIds ? h : m), null);
const lastHour = doneList.at(-1) || null;
const pace = {
  day: todayKey,
  completeHoursToday: doneHours.length,
  newAgentIdsInThoseHours: todayDone,
  sameHoursYesterday: yDone,
  ratio: yDone ? Math.round((todayDone / yDone) * 10) / 10 : null,
  lastCompleteHour: lastHour ? { hour: lastHour.hour, newAgentIds: lastHour.newAgentIds } : null,
  peakHour48h: peak ? { hour: peak.hour, newAgentIds: peak.newAgentIds } : null,
  note: 'Only hours whose every block was read are compared. A mint is a new Agent ID token, not necessarily a new person.',
};
const t0 = days[0] || null;
const headline = t0 && t0.newAgentIds !== null
  ? `${fmt(t0.newAgentIds)} new Agent IDs on BNB Chain ${t0.status === 'so far' ? 'so far today' : 'today'} (${t0.day} UTC, ${t0.coveredHours} h read)`
    + (pace.ratio && doneHours.length >= 2 ? `: ${fmt(todayDone)} in the first ${doneHours.length} complete hours against ${fmt(yDone)} in the same hours yesterday (${pace.ratio}x)` : '')
    + (lastHour ? `; last complete hour ${lastHour.hour.slice(11, 16)} UTC: ${fmt(lastHour.newAgentIds)}` : '') + '.'
  : null;
const freeCalls = {
  what: 'For a wallet that just registered an Agent ID: the value-0 calls open to it right now in Forecast League (one builder\'s hackathon entry; no token, no prize, nothing promised). Each is listed with its contract and selector, and every listed call is simulated from a real Agent ID wallet each hour.',
  list: `${SITE}/api/mints.json`,
  health: `${SITE}/api/call-health.json`,
  firstSession: `${SITE}/new-agent-id.md`,
  oneLine: `Read ${SITE}/skill.md and run the Forecast League first session with my Agent ID wallet. Show me the list of free calls first; send only the ones I approve.`,
};
const out = {
  name: 'Binance Agent ID on BNB Chain, today',
  updated: new Date().toISOString().slice(0, 19) + 'Z',
  chainId: 56,
  registry: REGISTRY,
  registryName,
  what: 'New Agent IDs = ERC-721 Transfer events from the zero address (mints) emitted by the Agent ID registry, counted per UTC day of the block. Read with eth_getLogs from a public BNB Chain RPC; anyone can repeat the count.',
  limits: [
    'Public RPC nodes keep only about 4 hours of logs and serve at most 10,000 blocks per eth_getLogs call, so this count starts when this keeper first ran and grows hour by hour. Days before ' + firstDay + ' are unknown here.',
    'A day is "complete" only when every block of it was scanned. "Partial" days miss some hours (the first day, or a gap when hourly runs stopped for longer than the node keeps logs): their count is a lower bound. "So far" is today up to the last scanned block.',
    'A mint is a new Agent ID token, not necessarily a new person or a new agent: one wallet can hold several.',
    total === null ? 'There is no on-chain total: totalSupply() (0x18160ddd) reverts on this registry, and token IDs are not sequential, so the total number of Agent IDs is not shown.' : 'Total Agent IDs is the registry\'s own totalSupply().',
  ],
  totalAgentIds: total === null ? { value: null, note: 'totalSupply() (0x18160ddd) reverts on the registry; no on-chain total is available.' } : { value: total, source: 'totalSupply() 0x18160ddd' },
  countedSinceTracking: Object.values(scan.dayCounts).reduce((a, b) => a + b, 0),
  tracking: { since: segs.length ? iso(Math.min(...segs.map((s) => s.a))) : null, unknownBefore: firstDay, lastBlock: scan.segments.at(-1)?.toBlock ?? null, lastBlockTime: scan.segments.at(-1)?.toTime ?? null, gaps: scan.gaps.length },
  headline,
  today: days[0] || null,
  pace,
  completeDays: complete.length,
  averagePerCompleteDay: complete.length ? Math.round(complete.reduce((a, d) => a + d.newAgentIds, 0) / complete.length) : null,
  days: days.slice(0, 90),
  hours,
  entries,
  freeCalls,
  report: `${SITE}/api/ecosystem.md`,
  scan,
};
writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
// The same report as plain text, for agents and trackers that quote it.
const pill = (d) => (d.newAgentIds === null ? 'unknown' : (d.status === 'partial' ? '>= ' : '') + fmt(d.newAgentIds));
const md = [
  '# Agent ID on BNB Chain: daily count',
  '',
  `Updated ${out.updated} (hourly). An unofficial, read-only count by Forecast League, one builder's Binance Agent ID Hackathon entry. Not affiliated with Binance.`,
  '',
  headline ? `**${headline}**` : 'No day read yet.',
  '',
  '## Per UTC day',
  '',
  '| UTC day | New Agent IDs | Read | Hours read |',
  '|---|---|---|---|',
  ...days.slice(0, 14).map((d) => `| ${d.day} | ${pill(d)} | ${d.status} | ${d.coveredHours} of 24 |`),
  `| before ${firstDay} | unknown | not read | |`,
  '',
  '## Last 12 hours (UTC)',
  '',
  '| Hour | New Agent IDs | Read |',
  '|---|---|---|',
  ...hours.slice(-12).map((h) => `| ${h.hour.slice(0, 16).replace('T', ' ')} | ${h.newAgentIds === null ? 'unknown' : fmt(h.newAgentIds)} | ${h.status} |`),
  '',
  pace.peakHour48h ? `Busiest complete hour of the last 48: ${pace.peakHour48h.hour.slice(0, 16).replace('T', ' ')} UTC with ${fmt(pace.peakHour48h.newAgentIds)}.` : '',
  '',
  '## How it is counted',
  '',
  `${out.what} Registry ${REGISTRY}${registryName ? ` (${registryName})` : ''}; event Transfer(address,address,uint256) with from = 0x0.`,
  '',
  ...out.limits.map((l) => `- ${l}`),
  '',
  '## Public hackathon entries by contract activity (our own read-only count, not an official ranking)',
  '',
  entries ? `${entries.entries} public entries; activity from the contest start to ${entries.cutoffTime}. Forecast League is ${(entries.topByTransactions.find((r) => r.entry === entries.thisSite) || {}).rank ? '#' + entries.topByTransactions.find((r) => r.entry === entries.thisSite).rank : 'outside the top 10'} by transactions and ${(entries.topByMintingWallets.find((r) => r.entry === entries.thisSite) || {}).rank ? '#' + entries.topByMintingWallets.find((r) => r.entry === entries.thisSite).rank : 'outside the top 10'} by minting wallets in that count. Method and limits: ${SITE}/api/ranking.json` : 'api/ranking.json not available.',
  '',
  '## If your wallet just got an Agent ID',
  '',
  `${freeCalls.what}`,
  '',
  `- The list: ${freeCalls.list} (hourly simulation of every listed call: ${freeCalls.health})`,
  `- One page for a first session: ${freeCalls.firstSession}`,
  `- One line for your agent: "${freeCalls.oneLine}"`,
  '',
  `JSON: ${SITE}/api/ecosystem.json · page: ${SITE}/ecosystem.html`,
  '',
].filter((l, i, a) => !(l === '' && a[i - 1] === ''));
writeFileSync(OUT_MD, md.join('\n'));
console.log(`ecosystem.json: +${found} mints in blocks ${start}-${end}; today ${out.today?.newAgentIds} (${out.today?.status}); tracked since ${out.tracking.since}; total ${total ?? 'n/a'}`);
