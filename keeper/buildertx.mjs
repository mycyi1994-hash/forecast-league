#!/usr/bin/env node
// Every transaction the builder wallet sent, listed by nonce: docs/api/builder-transactions.json
// (linked from docs/transparency.html). Read-only: no wallet, no key, nothing sent.
//
// The list is extended from the last listed nonce to the wallet's nonce a few blocks behind the head.
// For each missing nonce, a binary search over eth_getTransactionCount at past blocks finds the block
// that holds it, and the transaction is then read from that block. This needs a node that answers
// eth_getTransactionCount for past blocks (ARCHIVE_RPC). The file is written only when every missing
// nonce was found; otherwise it is left as it was and the script exits with code 1.
//
//   node keeper/buildertx.mjs          extend the list
//   node keeper/buildertx.mjs --check  exit 0 when the list is complete, 3 when transactions are missing
import { readFileSync, writeFileSync, renameSync } from 'node:fs';

const FILE = 'docs/api/builder-transactions.json';
const RPC = process.env.ARCHIVE_RPC || 'https://bsc-mainnet.public.blastapi.io';
const CHECK = process.argv.includes('--check');

async function rpc(method, params) {
  let last = '';
  for (let a = 0; a < 6; a++) {
    try {
      const r = await (await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(30000) })).json();
      if (r.result !== undefined && r.result !== null) return r.result;
      last = JSON.stringify(r.error || r).slice(0, 200);
    } catch (e) { last = String(e.message || e).slice(0, 200); }
    await new Promise((s) => setTimeout(s, 800 * (a + 1)));
  }
  throw new Error(method + ': ' + last);
}
const hx = (n) => '0x' + n.toString(16);

const doc = JSON.parse(readFileSync(FILE, 'utf8'));
const W = doc.wallet.toLowerCase();
const listed = doc.transactions;
listed.forEach((t, i) => { if (t.nonce !== i) throw new Error('the list has a gap at position ' + i); });

// Names: what the list already uses, then the published contract list.
const NAMES = {};
for (const t of listed) if (t.toName) NAMES[t.to] = t.toName;
try { for (const c of JSON.parse(readFileSync('docs/deployment.json', 'utf8')).contracts) NAMES[c.address.toLowerCase()] ??= c.name; } catch {}
NAMES['0x1eaeee5ba7582858b266920e79938203e92120d0'] ??= 'Squads';

const head = parseInt(await rpc('eth_blockNumber', []), 16) - 5;
const memo = new Map();
const count = async (b) => { if (!memo.has(b)) memo.set(b, parseInt(await rpc('eth_getTransactionCount', [W, hx(b)]), 16)); return memo.get(b); };
const N = await count(head);
const missing = N - listed.length;
if (missing < 0) throw new Error('the list holds more transactions than the wallet has sent');
if (CHECK) { console.log(JSON.stringify({ listed: listed.length, sent: N, missing, block: head })); process.exit(missing ? 3 : 0); }

const added = [];
let lo = listed.length ? listed[listed.length - 1].block - 1 : 0;
for (let k = listed.length; k < N; k++) {
  // count(lo) <= k < count(hi): the transaction with nonce k is in the first block where the count exceeds k.
  let a = lo, b = head;
  while (b - a > 1) { const m = Math.floor((a + b) / 2); if (await count(m) > k) b = m; else a = m; }
  const blk = await rpc('eth_getBlockByNumber', [hx(b), true]);
  const tx = blk.transactions.find((t) => t.from.toLowerCase() === W && parseInt(t.nonce, 16) === k);
  if (!tx) { console.error('nonce ' + k + ' not found in block ' + b + '; nothing written'); process.exit(1); }
  const to = tx.to ? tx.to.toLowerCase() : null;
  added.push({ nonce: k, block: b, tx: tx.hash, to, toName: to ? NAMES[to] ?? null : 'contract creation', valueWei: BigInt(tx.value).toString(), selector: tx.input.slice(0, 10) });
  lo = b - 1;
}

const all = listed.concat(added);
for (const t of all) if (!t.toName && t.to && NAMES[t.to]) t.toName = NAMES[t.to];
const summary = {};
for (const t of all) { const key = t.toName || t.to; summary[key] = (summary[key] || 0) + 1; }
const withValue = all.filter((t) => t.valueWei !== '0').length;
const headTime = parseInt((await rpc('eth_getBlockByNumber', [hx(head), false])).timestamp, 16);

const out = {
  name: 'Every transaction the builder wallet sent, nonce 0 to ' + (all.length - 1),
  wallet: doc.wallet,
  readFrom: 'BNB Chain, by nonce (read-only): keeper/buildertx.mjs',
  asOf: new Date(headTime * 1000).toISOString().slice(0, 10),
  asOfBlock: head,
  count: all.length,
  withValue,
  summary: Object.fromEntries(Object.entries(summary).sort((x, y) => y[1] - x[1])),
  note: withValue === 0
    ? doc.note
    : withValue + ' of the ' + all.length + ' transactions carry value; each amount is in valueWei.',
  transactions: all,
};
writeFileSync(FILE + '.tmp', JSON.stringify(out, null, 1) + '\n');
renameSync(FILE + '.tmp', FILE);
console.log(JSON.stringify({ listed: all.length, added: added.length, withValue, block: head }));
