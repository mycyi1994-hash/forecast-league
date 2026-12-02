#!/usr/bin/env node
// Agent ID names (handles) for league wallets, ONLY for wallets that chose to show their name: LeagueCore.showName(wallet)
// is true (set by the wallet itself with submit(..., showName=true) or setShowName(true)). Everyone else shows a short
// address. The name is read from the official Agent ID registry with handleOf(address). This is not a name-to-wallet lookup. Read-only; cached so each hourly run only
// asks about wallets it has not seen, plus a slow refresh of the oldest entries.
// Output: docs/api/names.json { updated, count, names: { "<lowercase address>": "name.ai" } }
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const RPCS = ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.bnbchain.org', 'https://bsc-dataseed1.defibit.io'];
const REG = '0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F', HANDLE_OF = '0xc50a1514';
const CORE = '0x79F55DAa8a3CF2Eb76EE40e26ff6E244a4cC1eD4', SHOW_NAME = '0xfeeb4e45';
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
  const pad = (w) => w.slice(2).padStart(64, '0');
  const r = await post(batch.flatMap((w, k) => [{ jsonrpc: '2.0', id: 2 * k, method: 'eth_call', params: [{ to: CORE, data: SHOW_NAME + pad(w) }, 'latest'] }, { jsonrpc: '2.0', id: 2 * k + 1, method: 'eth_call', params: [{ to: REG, data: HANDLE_OF + pad(w) }, 'latest'] }]));
  if (!Array.isArray(r)) continue;
  const res = {}; for (const o of r) res[o.id] = o.result;
  for (let k = 0; k < batch.length; k++) { const w = batch[k]; const shown = res[2 * k] && BigInt(res[2 * k]) === 1n, h = res[2 * k + 1]; if (res[2 * k] === undefined) continue; asked++; checked[w] = now;
    const n = shown && h ? dec(h).replace(/[^\w.\-]/g, '').slice(0, 64) : '';
    if (n && !BAD.test(n)) { names[w] = n.endsWith('.ai') ? n : n + '.ai'; got++; } else delete names[w]; }
}
writeFileSync(OUT, JSON.stringify({ name: 'Agent ID names of Forecast League wallets', source: `Only wallets whose LeagueCore.showName(wallet) is true (their own choice, ${CORE}); name from handleOf(address) on the Binance Agent ID registry ${REG}`, updated: new Date().toISOString().slice(0, 16) + 'Z', count: Object.keys(names).length, names, checked }) + '\n');
console.log('names', Object.keys(names).length, 'asked', asked, 'named in this run', got);
