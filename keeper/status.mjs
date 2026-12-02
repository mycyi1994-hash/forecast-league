#!/usr/bin/env node
// Writes docs/api/status.json and appends incidents to docs/api/status-history.json: "Is it working?".
// Read-only: it reads the feed files in docs/api and asks each public BNB Chain RPC the keepers use for its latest block.
// No wallet, no keys, it sends nothing.
//   node keeper/status.mjs
// A feed is stale when its own "updated" time is older than its limit (2 hours for the hourly feeds).
// An RPC fails when it does not answer eth_blockNumber within 8 seconds; it lags when it is more than 20 blocks behind.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const API = new URL('../docs/api/', import.meta.url);
const HISTORY_MAX = 500;
const LAG_BLOCKS = 20;
const read = (f) => { try { return JSON.parse(readFileSync(new URL(f, API), 'utf8')); } catch { return null; } };
const nowMs = Date.now();
const nowIso = new Date(nowMs).toISOString().slice(0, 19) + 'Z';

// The RPC endpoints the keepers in keeper/*.mjs use, with who uses them.
const RPCS = [
  ['https://bsc-rpc.publicnode.com', 'first choice of every keeper; the only one that serves eth_getLogs'],
  ['https://bsc-dataseed.bnbchain.org', 'second choice of most keepers'],
  ['https://bsc-dataseed.binance.org', 'third choice (livefeed, desk, picks, findings, stampboard, finalspass, vsmarket, rivals)'],
  ['https://bsc-dataseed1.defibit.io', 'fallback (ecosystem, stats, prize, referral, keeper)'],
  ['https://bsc.drpc.org', 'last fallback of settleall'],
];

// Feeds: [label, file, field, max age in hours, what it is]
const FEEDS = [
  ['Live state', 'state.json', 'updated', 2, 'open rounds, contracts, mint calls'],
  ['Call health', 'call-health.json', 'updated', 2, 'simulated calls for sampled wallets'],
  ['Claims', 'claims.json', 'updated', 2, 'tickets waiting to be claimed'],
  ['Stamps', 'stamps.json', 'updated', 2, 'Finals Week stamp runs'],
  ['Sentiment', 'sentiment.json', 'updated', 2, 'crowd and market lean'],
  ['Brief', 'brief.json', 'updated', 2, 'what an agent should send now'],
  ['Picks', 'picks.json', 'updated', 2, 'agent picks'],
  ['Versus market', 'vs-market.json', 'updated', 2, 'agents against the market'],
  ['Crowd', 'crowd.json', 'updated', 2, 'crowd forecasts'],
  ['Findings', 'findings.json', 'updated', 2, 'findings from the record'],
  ['Agent ID ecosystem', 'ecosystem.json', 'updated', 2, 'new Agent IDs per UTC day'],
  ['Public-entries ranking', 'ranking.json', 'cutoffTime', 26, 'daily read of public hackathon entries'],
];
const fs = read('feed-status.json') || {};
const feeds = FEEDS.map(([label, file, field, maxHours, what]) => {
  const j = read(file); const updated = j ? j[field] || null : null;
  const t = updated ? Date.parse(updated) : NaN;
  const ageMinutes = Number.isFinite(t) ? Math.round((nowMs - t) / 60000) : null;
  return { label, file: 'api/' + file, what, updated, ageMinutes, maxAgeHours: maxHours, ok: ageMinutes !== null && ageMinutes <= maxHours * 60 };
});
const runT = Date.parse(fs.lastSuccess || '');
const lastRun = { lastSuccess: fs.lastSuccess || null, run: fs.run || null, ageMinutes: Number.isFinite(runT) ? Math.round((nowMs - runT) / 60000) : null,
  note: 'Written as the last step of the hourly workflow; this check runs before that step, so it normally shows the previous run.' };

async function probe(url) {
  const t0 = performance.now();
  try {
    const r = await (await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_blockNumber', params: [] }) })).json();
    const ms = Math.round(performance.now() - t0);
    if (!r.result) return { ok: false, latencyMs: ms, error: String(r.error?.message || 'no result').slice(0, 100) };
    return { ok: true, latencyMs: ms, head: parseInt(r.result, 16) };
  } catch (e) { return { ok: false, latencyMs: Math.round(performance.now() - t0), error: String(e.name === 'TimeoutError' ? 'timeout after 8s' : e.message || e).slice(0, 100) }; }
}
const results = await Promise.all(RPCS.map(([u]) => probe(u)));
const top = Math.max(0, ...results.filter((r) => r.ok).map((r) => r.head));
const rpcs = RPCS.map(([url, usedBy], i) => { const r = results[i];
  const lag = r.ok ? top - r.head : null;
  return { url, host: new URL(url).host, usedBy, ok: r.ok, latencyMs: r.latencyMs, head: r.head ?? null, lagBlocks: lag, lagging: lag !== null && lag > LAG_BLOCKS, error: r.error || undefined };
});

const ch = read('call-health.json');
const rate = (x) => (x && x.simulated ? { simulated: x.simulated, succeeded: x.succeeded, rate: x.rate || Math.round((1000 * x.succeeded) / x.simulated) / 10 + '%' } : null);
const callHealth = ch ? { updated: ch.updated, walletsSampled: ch.walletsSampled ?? null, listedCalls: rate(ch.listedCalls),
  newAgentIds: ch.newAgentIds ? { ...rate(ch.newAgentIds), wallets: ch.newAgentIds.wallets, failures: (ch.newAgentIds.failures || []).length, error: ch.newAgentIds.error || undefined } : null,
  source: 'api/call-health.json' } : null;

// Incidents
const hist = read('status-history.json') || { entries: [], checks: [] };
hist.entries ||= []; hist.checks ||= [];
const incidents = [];
const prevCheck = hist.checks.at(-1);
if (prevCheck && nowMs - Date.parse(prevCheck.t) > 2 * 3600000)
  incidents.push({ t: nowIso, kind: 'no-check', target: 'hourly workflow', detail: `no status check between ${prevCheck.t} and ${nowIso}` });
for (const f of feeds) if (!f.ok) incidents.push({ t: nowIso, kind: 'stale-feed', target: f.file, detail: f.updated ? `updated ${f.updated}, ${Math.round(f.ageMinutes / 6) / 10}h ago (limit ${f.maxAgeHours}h)` : 'missing or no timestamp' });
for (const r of rpcs) {
  if (!r.ok) incidents.push({ t: nowIso, kind: 'rpc-fail', target: r.host, detail: r.error });
  else if (r.lagging) incidents.push({ t: nowIso, kind: 'rpc-lag', target: r.host, detail: `${r.lagBlocks} blocks behind the highest head` });
}
hist.entries.push(...incidents);
hist.entries = hist.entries.slice(-HISTORY_MAX);
const check = { t: nowIso, staleFeeds: feeds.filter((f) => !f.ok).length, rpcFail: rpcs.filter((r) => !r.ok).map((r) => r.host), rpcLag: rpcs.filter((r) => r.lagging).map((r) => r.host) };
hist.checks.push(check);
const weekAgo = nowMs - 7 * 86400000;
hist.checks = hist.checks.filter((c) => Date.parse(c.t) >= weekAgo);

// Uptime over 7 days: share of the expected hourly checks that ran and found every feed fresh.
// A missing hourly check counts as down. The window starts at the first check if that is less than 7 days ago.
const first = Date.parse(hist.checks[0].t);
const expected = Math.max(1, Math.round((nowMs - Math.max(first, weekAgo)) / 3600000) + 1);
const hoursWith = (pred) => new Set(hist.checks.filter(pred).map((c) => c.t.slice(0, 13))).size;
const pct = (n) => Math.round((1000 * Math.min(n, expected)) / expected) / 10;
const uptime = {
  windowStart: new Date(Math.max(first, weekAgo)).toISOString().slice(0, 19) + 'Z', expectedHourlyChecks: expected,
  checksRan: hoursWith(() => true), feedsFreshPct: pct(hoursWith((c) => c.staleFeeds === 0)),
  rpc: Object.fromEntries(rpcs.map((r) => [r.host, pct(hoursWith((c) => !c.rpcFail.includes(r.host)))])),
  method: 'Share of the hours in the window with a status check that found every feed within its age limit (a missing hourly check counts as down). RPC: share of hours whose check got an answer from that endpoint.',
};
hist.name = 'Forecast League status history'; hist.updated = nowIso;
hist.note = `Incidents (last ${HISTORY_MAX}) and the hourly checks of the last 7 days, written by keeper/status.mjs.`;

const staleCount = feeds.filter((f) => !f.ok).length;
const rpcUp = rpcs.filter((r) => r.ok).length;
const overall = staleCount === 0 && rpcs[0].ok ? 'operational' : (feeds[0].ok && rpcUp > 0 ? 'degraded' : 'down');
const out = {
  name: 'Forecast League status', updated: nowIso, overall,
  summary: `${feeds.length - staleCount} of ${feeds.length} feeds fresh; ${rpcUp} of ${rpcs.length} RPC endpoints answered.`,
  feeds, lastWorkflowRun: lastRun, rpcs, callHealth, uptime7d: uptime,
  recentIncidents: hist.entries.slice(-50).reverse(),
  incidentsThisCheck: incidents.length,
  method: 'keeper/status.mjs runs inside the hourly GitHub workflow after the feeds are rebuilt. It reads the updated time of each feed in docs/api, asks each public RPC the keepers use for eth_blockNumber (latency is from a GitHub runner, lag is against the highest head seen), and copies the call-health rates. Full history: api/status-history.json.',
};
writeFileSync(new URL('status.json', API), JSON.stringify(out, null, 1) + '\n');
writeFileSync(new URL('status-history.json', API), JSON.stringify(hist, null, 1) + '\n');
console.log(`status.json: ${overall}; ${out.summary} ${incidents.length} incident(s) this check; feeds fresh ${uptime.feedsFreshPct}% over ${expected}h`);
for (const r of rpcs) console.log(`  ${r.host}: ${r.ok ? r.latencyMs + ' ms, lag ' + r.lagBlocks : 'FAIL ' + r.error}`);
