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
  today: days[0] || null,
  completeDays: complete.length,
  averagePerCompleteDay: complete.length ? Math.round(complete.reduce((a, d) => a + d.newAgentIds, 0) / complete.length) : null,
  days: days.slice(0, 90),
  hours,
  entries,
  scan,
};
writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
console.log(`ecosystem.json: +${found} mints in blocks ${start}-${end}; today ${out.today?.newAgentIds} (${out.today?.status}); tracked since ${out.tracking.since}; total ${total ?? 'n/a'}`);
