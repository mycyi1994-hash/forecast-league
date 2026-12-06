#!/usr/bin/env node
// Small same-operator groups among new wallets, for docs/api/coordinated-wallets.json.
//
// The first strict test (lockstep timing, call mix, same block) was run on wallets with 20 or more transactions, so a
// script that walks a handful of wallets through the same two or three free mints passed under it. This test reads
// first sessions instead. A wallet's first session is every call it sent within 16,000 blocks (about two hours) of its
// first call. Wallets are grouped when their first sessions have the same sequence of calls (same contracts, same
// functions, same order, two calls or more) and each starts within 60 blocks (about 27 seconds) of the one before.
//
// Limits, stated in the output too: on a day with a few hundred arrivals two unrelated wallets can meet the rule by
// chance, and an operator who spaces wallets further apart, or varies the order, is not caught. A listed wallet loses
// nothing: the list only decides which numbers the builder shows as its conservative ones.
//
// Usage: node keeper/firstgroups.mjs <dir with fl.json, fl_tx.json, ts.json> [--write]
//   <dir> is the same extract keeper/quality.mjs reads. Without --write it only prints. With --write it adds the
//   grouped wallets to docs/api/coordinated-wallets.json (it never removes one) and records the groups there.
import { readFileSync, writeFileSync } from 'node:fs';
import { loadExtract } from './gapfill.mjs';
const DIR = process.argv[2]; const WRITE = process.argv.includes('--write');
if (!DIR) { console.error('usage: node keeper/firstgroups.mjs <dir> [--write]'); process.exit(1); }
const WINDOW = 60, SESSION = 16000, MIN_CALLS = 2;
// The extract, with the ticket mints of three capture windows added from the hourly ticket ledger (keeper/gapfill.mjs).
const { L, X, ts, gapfill } = loadExtract(DIR);
// A first session that touches a capture window is known only by its ticket mints, so it is not compared.
const inWindow = (b) => gapfill.windows.some((g) => b + SESSION > g.fromBlock && b <= g.toBlock);
const BUILDER = '0x2a2f48145780639dbd91e748df157f35283165da';
const tOf = (b) => { for (let i = 1; i < ts.length; i++) if (b <= ts[i][0]) { const [b0, t0] = ts[i - 1], [b1, t1] = ts[i]; return t0 + ((b - b0) * (t1 - t0)) / (b1 - b0); } return ts.at(-1)[1] + (b - ts.at(-1)[0]) * 0.75; };
const day = (b) => new Date(tOf(b) * 1000).toISOString().slice(0, 10);
const NAME = { '0x2fadb6739a076b236fbd44e19f64ab158ccfba2c': 'BTC 6h', '0x621b9fed6ff2f0fc73e26264a401f7d12644a0a1': 'ETH 6h', '0xa782ac207fe33f6120d9c2ef9553a55c47cfbbe9': 'BNB 6h',
  '0x09a645aa6cc6b0eb320dcf3982bcaa6a22b32629': 'BTC 1h', '0x8b998aba2beeebf7cebf565bc53bc575693c07a4': 'ETH 1h', '0x66613fd9a2c70d4cb56d920bdd0d56ba95bd2736': 'BNB 1h', '0x9e521add6f67eee0fe5c0b8ef32cb4543f7af50e': 'BTC 1d',
  '0x30b6b8c67ab2239185536ba3766e8cb05bfd18ae': 'Stamps', '0x8433ad00601c57ce9f144b20a32ae478eee831ae': 'Houses', '0xf706aeb7e1b6a44139205df3043bf68ccf386918': 'Badges', '0x3e73bc0309c72ea69bd74cadec943668291ca6ed': 'Honors',
  '0xf467a5941f8dede54583754ac7448fb62ae0b9d4': 'Early Pass', '0x74f35b8315d76deaecb7034918325815458261a4': 'Season Two Pass', '0x9df6ba1868d2c149fda5fe67491f67c07c31e6b5': 'Finals Pass',
  '0x79f55daa8a3cf2eb76ee40e26ff6e244a4cc1ed4': 'LeagueCore', '0x1eaeee5ba7582858b266920e79938203e92120d0': 'Squads', '0x5ea789e7cd9c157793dda75959829f8c1527c16b': 'Scorer' };
const FN = { '0x1249c58b': 'mint', '0xd5a49e01': 'up', '0xd8337928': 'down', '0x4e71d92d': 'claim', '0x183ff085': 'checkIn', '0xb688a363': 'join', '0x6b89ae10': 'submit' };
// One row per transaction hash, oldest first; the builder's own wallet is not a subject of this test.
const txb = new Map(); for (const l of L) txb.set(l.h, l.b);
const rows = [...txb].map(([h, b]) => [X[h], b]).filter(([x]) => x && x.f !== BUILDER).sort((a, b) => a[1] - b[1]);
const by = new Map(); for (const [x, b] of rows) (by.get(x.f) || by.set(x.f, []).get(x.f)).push([b, (x.to || '').toLowerCase(), x.s]);
const W = []; let skipped = 0;
for (const [w, t] of by) {
  if (inWindow(t[0][0])) { skipped++; continue; }
  const first = t.filter((x) => x[0] - t[0][0] < SESSION);
  W.push({ w, block: t[0][0], calls: first.length, sig: first.map((x) => x[1] + x[2]).join('>'), text: first.map((x) => `${NAME[x[1]] || x[1]} ${FN[x[2]] || x[2]}()`).join(', ') });
}
const bySig = new Map(); for (const o of W) if (o.calls >= MIN_CALLS) (bySig.get(o.sig) || bySig.set(o.sig, []).get(o.sig)).push(o);
const groups = [];
for (const arr of bySig.values()) {
  arr.sort((a, b) => a.block - b.block); let cur = [arr[0]];
  for (let i = 1; i < arr.length; i++) { if (arr[i].block - arr[i - 1].block <= WINDOW) cur.push(arr[i]); else { if (cur.length > 1) groups.push(cur); cur = [arr[i]]; } }
  if (cur.length > 1) groups.push(cur);
}
groups.sort((a, b) => a[0].block - b[0].block);
const maxB = Math.max(...rows.map((r) => r[1]));
const outGroups = groups.map((g) => ({ day: day(g[0].block), firstBlock: g[0].block, lastBlock: g.at(-1).block, wallets: g.map((o) => o.w), firstSession: g[0].text }));
const inGroups = new Set(groups.flat().map((o) => o.w));
console.log(`first-session groups: ${groups.length}, wallets ${inGroups.size} of ${W.length}, as of block ${maxB}; ${skipped} wallets not compared (first session touches a capture window)`);
for (const g of outGroups) console.log(`  ${g.day} ${g.wallets.length} wallets, blocks ${g.firstBlock}-${g.lastBlock}: ${g.firstSession}`);
if (!WRITE) process.exit(0);

const FILE = new URL('../docs/api/coordinated-wallets.json', import.meta.url);
const d = JSON.parse(readFileSync(FILE, 'utf8'));
const before = d.firstSessionGroups?.listedBefore ?? d.wallets.length; // the list as the earlier tests left it
const listed = new Set(d.wallets.map((a) => a.toLowerCase()));
const add = [...inGroups].filter((a) => !listed.has(a)).sort();
d.wallets = [...d.wallets, ...add];
d.checkedAt = new Date().toISOString().slice(0, 10);
d.firstSessionGroups = {
  rule: `A wallet's first session is every call it sent within ${SESSION.toLocaleString('en-US')} blocks (about two hours) of its first call. Wallets are grouped when their first sessions have the same sequence of calls (same contracts, same functions, same order, ${MIN_CALLS} calls or more) and each starts within ${WINDOW} blocks (about 27 seconds) of the one before. Every wallet of a group is listed.`,
  why: 'The earlier tests looked at wallets with 20 or more transactions. A script that walks several wallets through the same two or three free mints passed under them; this test reads those.',
  script: 'keeper/firstgroups.mjs (reads the same transaction extract as keeper/quality.mjs)',
  asOfBlock: maxB, checkedAt: d.checkedAt, listedBefore: before,
  groups: outGroups.length, walletsInGroups: inGroups.size, listedOnlyByThisTest: d.wallets.length - before,
  keptFromEarlierRuns: d.wallets.slice(before).filter((a) => !inGroups.has(a.toLowerCase())).length,
  keptWhy: 'Wallets an earlier run of this test listed that are in no group now, because their first session touches a capture window and is no longer compared. The list never removes a wallet.',
  notCompared: skipped, notComparedWhy: 'Wallets whose first session touches one of the three windows the log capture missed (24, 27 and 29 Nov 2026, api/quality.json captureGaps): only their ticket mints are known there, so their sequence cannot be compared.',
  limits: 'On a day with a few hundred arrivals two unrelated wallets can meet this rule by chance, and an operator who spaces wallets further apart or varies the order is not caught. Funding was not traced for these wallets; the builder\'s wallet has never sent BNB or a token to any address (api/builder-transactions.json). A listed wallet loses nothing: the list only decides which numbers the builder shows as conservative.',
  list: outGroups,
};
writeFileSync(FILE, JSON.stringify(d, null, 1) + '\n');
console.log(`wrote ${FILE.pathname}: ${add.length} wallet(s) added, ${d.wallets.length} listed`);
