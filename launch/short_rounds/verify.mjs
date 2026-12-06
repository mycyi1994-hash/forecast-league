#!/usr/bin/env node
// After the deployment: reads every short-round market back from the chain, compares it with the table, and has the
// source verified on Sourcify. Read-only on chain.
//
//   node launch/short_rounds/verify.mjs               read back, compare, show the Sourcify status. Sends nothing.
//   node launch/short_rounds/verify.mjs --submit      also submit the source of each market not yet verified to
//                                                     Sourcify, one at a time, and wait for each result
//   node launch/short_rounds/verify.mjs --set-from    write the first deployment block (deployed.jsonl) into
//                                                     keeper/shortmarkets.mjs (SHORT_FROM); --from-block <n> overrides.
//                                                     Also writes each market's creation time into docs/markets.js
// Options: --rpc <url>   node to read from      --local   rehearsal: reads log/deployed.local.jsonl, skips Sourcify
//
// What "the same contract" means here: the code at each address equals the code of this commit's build
// (out/ShortRounds.sol/ShortRounds.json) outside the places where the compiler writes the constructor's values, and
// the contract answers the table's round length, price-age limit, label, feed, Agent ID registry and squads contract.
// Exit code 0 only when every market that is on chain passes and, with --submit, is an exact match on Sourcify.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { loadRows, RUNTIME_BYTES } from './deploy.mjs';

const DIR = fileURLToPath(new URL('.', import.meta.url)), ROOT = fileURLToPath(new URL('../../', import.meta.url));
const L = createRequire(import.meta.url)(ROOT + 'docs/league.js');
const argv = process.argv.slice(2); const flag = (k) => argv.includes(k); const opt = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const LOCAL = flag('--local'), SUBMIT = flag('--submit') && !LOCAL, SET_FROM = flag('--set-from');
const RPCS = opt('--rpc', null) ? [opt('--rpc')] : ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.bnbchain.org', 'https://bsc-dataseed.binance.org'];
const MC = '0xcA11bde05977b3631167028862bE2a173976CA11', REG = '0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F', SQUADS = '0x1eAeEE5BA7582858b266920E79938203E92120D0';
const SOURCIFY = 'https://sourcify.dev/server/v2', UA = { 'user-agent': 'contract-verify-script/1.0 (node)' };
const SEL = { ROUND: '0xb24ae1f8', MAX_LAG: '0x14c1d37f', market: '0x80f55605', feed: '0x37a7b7d8', agentId: '0xe84f43b7', squads: '0x78fd9000', owner: '0x8da5cb5b', totalSupply: '0x18160ddd', currentRound: '0x8a19c8bc' };
const say = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const sleep = (ms) => new Promise((s) => setTimeout(s, ms));

let id = 0;
async function rpc(method, params = []) {
  let last = '';
  for (let a = 0; a < 3; a++) {
    for (const u of RPCS) {
      try { const r = await (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }), signal: AbortSignal.timeout(30000) })).json(); if (r.result !== undefined && r.result !== null) return r.result; last = JSON.stringify(r.error || r).slice(0, 200); } catch (e) { last = String(e).slice(0, 200); }
    }
    await sleep(1000 * (a + 1));
  }
  throw new Error(`${method} failed: ${last}`);
}
const addr = (hex) => '0x' + hex.slice(-40).toLowerCase();
const ascii = (hex) => { const b = Buffer.from(hex.slice(2), 'hex'); const len = Number(BigInt('0x' + b.subarray(32, 64).toString('hex'))); return b.subarray(64, 64 + len).toString('utf8'); };

// The build's deployed code with the constructor-written places blanked, to compare with the chain.
let build = null;
try {
  const art = JSON.parse(readFileSync(ROOT + 'out/ShortRounds.sol/ShortRounds.json', 'utf8'));
  const refs = Object.values(art.deployedBytecode.immutableReferences || {}).flat();
  const blank = (hex) => { const c = hex.slice(2).split(''); for (const r of refs) for (let i = r.start * 2; i < (r.start + r.length) * 2; i++) c[i] = '0'; return c.join(''); };
  build = { blank, code: blank(art.deployedBytecode.object) };
} catch { say('no build in out/ (run forge build): the code comparison is skipped, the answers are still compared'); }

const rows = loadRows();
const deployedF = DIR + (LOCAL ? 'log/deployed.local.jsonl' : 'deployed.jsonl');
const record = new Map(existsSync(deployedF) ? readFileSync(deployedF, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((x) => [x.address.toLowerCase(), x]) : []);
const head = await rpc('eth_getBlockByNumber', ['latest', false]); const now = parseInt(head.timestamp, 16);

let failed = 0; const live = [];
for (const r of rows) {
  const code = await rpc('eth_getCode', [r.address, 'latest']);
  if (code.length <= 2) { console.log(String(r.n).padStart(2), r.market.padEnd(8), r.address, 'not on chain'); continue; }
  const keys = Object.keys(SEL);
  const res = L.decodeAggregate3(await rpc('eth_call', [{ to: MC, data: L.encodeAggregate3(keys.map((k) => ({ to: r.address, data: SEL[k] }))) }, 'latest']));
  const v = Object.fromEntries(keys.map((k, i) => [k, res[i]]));
  const bad = [];
  if ((code.length - 2) / 2 !== RUNTIME_BYTES) bad.push(`code is ${(code.length - 2) / 2} bytes`);
  if (build && build.blank(code) !== build.code) bad.push('code differs from this build');
  if (!v.ROUND || Number(BigInt(v.ROUND)) !== r.seconds) bad.push('ROUND');
  if (!v.MAX_LAG || Number(BigInt(v.MAX_LAG)) !== r.maxLag) bad.push('MAX_LAG');
  if (!v.market || ascii(v.market) !== r.market) bad.push('market label');
  if (!v.feed || addr(v.feed) !== r.feed.toLowerCase()) bad.push('feed');
  if (!v.agentId || addr(v.agentId) !== REG.toLowerCase()) bad.push('Agent ID registry');
  if (!v.squads || addr(v.squads) !== SQUADS.toLowerCase()) bad.push('squads');
  if (!v.owner || BigInt(v.owner) !== 0n) bad.push('owner is not zero');
  const cur = v.currentRound ? Number(BigInt(v.currentRound)) : -1;
  if (Math.abs(cur - Math.floor(now / r.seconds)) > 1) bad.push('currentRound');
  const rec = record.get(r.address.toLowerCase());
  console.log(String(r.n).padStart(2), r.market.padEnd(8), r.address, bad.length ? 'MISMATCH: ' + bad.join(', ') : 'ok', `round ${cur}`, `tickets ${v.totalSupply ? BigInt(v.totalSupply) : '?'}`, rec ? `block ${rec.block}` : '');
  if (bad.length) failed++;
  live.push({ ...r, rec });
}
say(`${live.length} of ${rows.length} markets are on chain; ${failed ? failed + ' do not match the table' : 'all of them match the table' + (build ? ' and this build' : '')}`);

// Sourcify: status, and with --submit the source of each market that is not verified yet.
const verifiedF = DIR + 'verified.json'; const verified = existsSync(verifiedF) ? JSON.parse(readFileSync(verifiedF, 'utf8')) : {};
async function sfetch(url, init = {}) {
  for (let a = 0; a < 4; a++) {
    try {
      const r = await fetch(url, { ...init, headers: { ...UA, ...(init.headers || {}) }, signal: AbortSignal.timeout(90000) });
      if (r.status === 429 || r.status >= 500) { const wait = Math.min(120, +(r.headers.get('retry-after') || 0) || 15 * (a + 1)); say(`Sourcify answered ${r.status}; waiting ${wait} s`); await sleep(wait * 1000); continue; }
      let body = null; try { body = await r.json(); } catch {}
      return { status: r.status, body };
    } catch (e) { await sleep(5000 * (a + 1)); }
  }
  return { status: 0, body: null };
}
let notExact = 0;
if (!LOCAL && live.length) {
  const std = SUBMIT ? JSON.parse(readFileSync(DIR + 'standard_json_input.json', 'utf8')) : null;
  for (const r of live) {
    const key = r.address.toLowerCase();
    if (verified[key]?.match === 'exact_match') { console.log(String(r.n).padStart(2), r.market.padEnd(8), 'Sourcify: exact match (recorded)'); continue; }
    let s = await sfetch(`${SOURCIFY}/contract/56/${r.address}`);
    if (s.status === 404 && SUBMIT) {
      const body = { stdJsonInput: std, compilerVersion: '0.8.28+commit.7893614a', contractIdentifier: 'src/ShortRounds.sol:ShortRounds', ...(r.rec?.tx ? { creationTransactionHash: r.rec.tx } : {}) };
      const p = await sfetch(`${SOURCIFY}/verify/56/${r.address}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (p.status === 202 && p.body?.verificationId) {
        for (let k = 0; k < 60; k++) { await sleep(5000); const j = await sfetch(`${SOURCIFY}/verify/${p.body.verificationId}`); if (j.body?.isJobCompleted) { if (j.body.error) console.log(String(r.n).padStart(2), r.market.padEnd(8), 'Sourcify job error:', JSON.stringify({ code: j.body.error.customCode, message: j.body.error.message }).slice(0, 200)); break; } }
      } else if (p.status !== 409) console.log(String(r.n).padStart(2), r.market.padEnd(8), 'Sourcify submit answered', p.status, JSON.stringify(p.body || {}).slice(0, 200));
      s = await sfetch(`${SOURCIFY}/contract/56/${r.address}`);
      await sleep(2000);
    }
    const m = s.status === 200 ? s.body : null;
    if (m?.match) { verified[key] = { market: r.market, match: m.match, creationMatch: m.creationMatch, runtimeMatch: m.runtimeMatch, verifiedAt: m.verifiedAt }; writeFileSync(verifiedF, JSON.stringify(verified, null, 1) + '\n'); }
    if (m?.match !== 'exact_match') notExact++;
    console.log(String(r.n).padStart(2), r.market.padEnd(8), 'Sourcify:', m ? `${m.match} (creation ${m.creationMatch}, runtime ${m.runtimeMatch})` : s.status === 404 ? 'not verified' : `no answer (${s.status})`);
  }
  say(notExact ? `${notExact} of ${live.length} are not an exact match on Sourcify${SUBMIT ? '' : ' (run with --submit)'}` : `all ${live.length} are an exact match on Sourcify`);
}

// The block the ledger starts reading mint logs from.
if (SET_FROM) {
  const blocks = live.map((r) => r.rec?.block).filter(Boolean); const from = opt('--from-block', null) ? +opt('--from-block') : blocks.length ? Math.min(...blocks) : null;
  if (!from) { say('no deployment block known (deployed.jsonl is missing): pass --from-block <n>'); process.exit(1); }
  const f = ROOT + 'keeper/shortmarkets.mjs'; const src = readFileSync(f, 'utf8'); const next = src.replace(/export const SHORT_FROM = (null|\d+);/, `export const SHORT_FROM = ${from};`);
  if (next === src && !src.includes(`SHORT_FROM = ${from};`)) { say('SHORT_FROM line not found in keeper/shortmarkets.mjs'); process.exit(1); }
  writeFileSync(f, next); say(`keeper/shortmarkets.mjs: SHORT_FROM = ${from}`);
  // When each market was created, for the markets page: it shows no round that locked before its market existed.
  const opened = Object.fromEntries(live.filter((r) => r.rec?.at).map((r) => [r.market, Math.floor(Date.parse(r.rec.at) / 1000)]));
  const pf = ROOT + 'docs/markets.js'; const page = readFileSync(pf, 'utf8'); const pageNext = page.replace(/const OPENED = \{[^}]*\};/, `const OPENED = ${JSON.stringify(opened)};`);
  if (pageNext === page && !page.includes(`const OPENED = ${JSON.stringify(opened)};`)) { say('OPENED line not found in docs/markets.js'); process.exit(1); }
  writeFileSync(pf, pageNext); say(`docs/markets.js: OPENED has ${Object.keys(opened).length} markets`);
}
process.exit(failed || (SUBMIT && notExact) ? 1 : 0);
