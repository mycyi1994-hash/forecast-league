#!/usr/bin/env node
// Call health: do the calls our feeds list actually succeed? Read-only. For a fixed sample of wallets (every 10th in
// api/wallet/index.json), simulate with eth_call (from = that wallet) every call in its claims[] and today's daily
// forecast from api/state.json. Writes docs/api/call-health.json. A listed call that fails here is a feed bug to fix.
import { readFileSync, writeFileSync } from 'node:fs';
const RPCS = ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.bnbchain.org'];
const post = async (body) => { for (let a = 0; a < 3; a++) for (const u of RPCS) { try { const r = await (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json(); if (Array.isArray(r) || r.result !== undefined) return r; } catch {} } return null; };
const ws = JSON.parse(readFileSync('docs/api/wallet/index.json', 'utf8')).wallets;
const st = JSON.parse(readFileSync('docs/api/state.json', 'utf8'));
const fc = st.openNow.find((o) => o.market === 'Daily forecast');
const sample = ws.filter((_, i) => i % 10 === 0);
const kinds = {}; const failures = []; let wallets = 0;
const bump = (k, ok) => { const x = kinds[k] || (kinds[k] = { simulated: 0, succeeded: 0 }); x.simulated++; if (ok) x.succeeded++; };
for (const w of sample) {
  let f; try { f = JSON.parse(readFileSync(`docs/api/wallet/${w}.json`, 'utf8')); } catch { continue; }
  wallets++;
  const calls = f.claims.map((c) => ({ to: c.contract, data: c.inputData, kind: c.market ? `claim ${c.market}` : c.type === 'pass' ? c.why.split(':')[0] : c.type === 'claim' ? 'honor or badge' : c.type, listed: true }));
  if (fc) calls.push({ to: fc.contract, data: fc.call.inputData, kind: 'daily forecast (openNow)', listed: false });
  if (!calls.length) continue;
  const r = await post(calls.map((c, i) => ({ jsonrpc: '2.0', id: i, method: 'eth_call', params: [{ from: w, to: c.to, data: c.data }, 'latest'] })));
  for (const x of r || []) {
    const c = calls[x.id]; const ok = !x.error; bump(c.kind, ok);
    if (!ok && c.listed) failures.push({ wallet: w, call: c.kind, to: c.to, inputData: c.data, revert: String(x.error.data || x.error.message || '').slice(0, 74) });
  }
}
const listed = Object.entries(kinds).filter(([k]) => !k.startsWith('daily forecast')).reduce((a, [, v]) => ({ s: a.s + v.simulated, ok: a.ok + v.succeeded }), { s: 0, ok: 0 });
const out = {
  name: 'Forecast League call health',
  updated: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
  method: 'Every 10th wallet in api/wallet/index.json; each call in its claims[] simulated with eth_call from that wallet at the latest block, plus the daily forecast inputData from api/state.json openNow. Listed calls are promised to succeed now; the daily forecast also fails, harmlessly, for a wallet that already forecast today.',
  walletsSampled: wallets,
  listedCalls: { simulated: listed.s, succeeded: listed.ok, rate: listed.s ? Math.round((1000 * listed.ok) / listed.s) / 10 + '%' : null },
  byKind: kinds,
  failures: failures.slice(0, 50),
  script: 'keeper/callhealth.mjs',
};
writeFileSync('docs/api/call-health.json', JSON.stringify(out, null, 1) + '\n');
console.log('call health', JSON.stringify(out.listedCalls), 'failures', failures.length);
