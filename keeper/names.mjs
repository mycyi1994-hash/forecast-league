#!/usr/bin/env node
// Agent ID names (handles) for league wallets, read from the official Agent ID registry with handleOf(address).
// Public on-chain data; a wallet without a name shows its short address. Read-only; cached so each hourly run only
// asks about wallets it has not seen, plus a slow refresh of the oldest entries.
// Output: docs/api/names.json { updated, count, names: { "<lowercase address>": "name.ai" } }
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const RPCS = ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.bnbchain.org', 'https://bsc-dataseed1.defibit.io'];
const REG = '0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F', HANDLE_OF = '0xc50a1514';
const post = async (body) => { for (let a = 0; a < 3; a++) for (const u of RPCS) { try { const r = await (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json(); if (Array.isArray(r) || r.result !== undefined) return r; } catch {} } return null; };
const OUT = 'docs/api/names.json';
// Names shown on public pages: crude ones fall back to the short address.
const BAD = /(xxx|sex|porn|fuck|shit|cock|dick|pussy|nigg|cum|anal|nude|hentai|rape|nazi|hitler|bitch|whore|slut)/i;
const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { names: {}, checked: {} };
const names = prev.names || {}, checked = prev.checked || {};
const wix = JSON.parse(readFileSync('docs/api/wallet/index.json', 'utf8'));
const all = (wix.wallets || []).map((w) => (typeof w === 'string' ? w : w.wallet).toLowerCase());
const now = Math.floor(Date.now() / 1000);
// New wallets first, then the 60 checked longest ago (names can be set later).
const todo = [...all.filter((w) => !checked[w]), ...all.filter((w) => checked[w]).sort((a, b) => checked[a] - checked[b]).slice(0, 60)];
const dec = (hex) => { try { const h = hex.slice(2); if (h.length < 128) return ''; const len = parseInt(h.slice(64, 128), 16); return Buffer.from(h.slice(128, 128 + len * 2), 'hex').toString('utf8'); } catch { return ''; } };
let asked = 0, got = 0;
for (let i = 0; i < todo.length; i += 50) {
  const batch = todo.slice(i, i + 50);
  const r = await post(batch.map((w, k) => ({ jsonrpc: '2.0', id: k, method: 'eth_call', params: [{ to: REG, data: HANDLE_OF + w.slice(2).padStart(64, '0') }, 'latest'] })));
  if (!Array.isArray(r)) continue;
  for (const o of r) { const w = batch[o.id]; asked++; checked[w] = now; const n = o.result ? dec(o.result).replace(/[^\w.\-]/g, '').slice(0, 64) : '';
    if (n && !BAD.test(n)) { names[w] = n.endsWith('.ai') ? n : n + '.ai'; got++; } else delete names[w]; }
}
writeFileSync(OUT, JSON.stringify({ name: 'Agent ID names of Forecast League wallets', source: `handleOf(address) on the Binance Agent ID registry ${REG}, read from BNB Chain`, updated: new Date().toISOString().slice(0, 16) + 'Z', count: Object.keys(names).length, names, checked }) + '\n');
console.log('names', Object.keys(names).length, 'asked', asked, 'named in this run', got);
