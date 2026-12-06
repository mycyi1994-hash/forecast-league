#!/usr/bin/env node
// Deploys the short-round markets listed in launch/short_rounds/markets.tsv through the deterministic deployment
// factory (CREATE2, salt 0). Every market has a fixed address before it is deployed, and anyone who sends the same
// call data gets the same contract at the same address; the contract has no owner, so the sender gains nothing.
//
//   node launch/short_rounds/deploy.mjs            plan: reads the chain and prints what would be sent. Sends nothing.
//   node launch/short_rounds/deploy.mjs --send     for each market that is not on chain yet, in the table's order:
//                                                  preview the call in the wallet (baw), send it only when the preview
//                                                  is clean, wait for the receipt, check the code at the address.
// Options
//   --max <n>        send at most n deployments in this run
//   --floor <bnb>    stop before a call that would leave less than this in the wallet (default 0.0005)
//   --gas-cap <n>    pass --gasLimit n to the wallet preview (default: the wallet estimates the limit itself)
//   --partial-assets by default the run stops before an asset whose remaining markets the balance does not cover, so
//                    every listed asset has all its round lengths; this flag lets it stop in the middle of an asset
//   --rpc <url>      node to read from (default: public BNB Chain nodes)
//   --local          rehearsal on a local test chain at --rpc: the node's first unlocked account sends, no wallet
//   --clear-pending  forget a transaction recorded as sent but not seen mined (only after looking at it by hand)
//
// Rules the script keeps
//   - value 0 only, one call at a time, to the factory only;
//   - a call is sent only when the wallet's simulation succeeds with no balance change, no approval, no authority
//     change, no risk flag and no extra confirmation asked;
//   - a failed or unclear step stops the run; the script never retries a call;
//   - a transaction that was sent but not seen mined blocks the next run until it is resolved (pending.json), because
//     sending the same deployment twice would burn the second transaction's gas;
//   - it never signs in: without a connected wallet session it stops before the first call.
import { readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DIR = fileURLToPath(new URL('.', import.meta.url));
export const FACTORY = '0x4e59b44847b379578588920cA78FbF26c0B4956C';
export const BUILDER = '0x2a2F48145780639dbD91e748dF157F35283165Da';
export const RUNTIME_BYTES = 13733; // length of the deployed code of src/ShortRounds.sol at this commit
const SALT = '0'.repeat(64);
const SEL = { ROUND: '0xb24ae1f8', MAX_LAG: '0x14c1d37f', market: '0x80f55605' };

/** The table: one row per market, in deployment order. */
export function loadRows(dir = DIR) {
  return readFileSync(dir + 'markets.tsv', 'utf8').trim().split('\n').map((line) => {
    const [n, market, seconds, maxLag, feed, address, file, sha, args] = line.split('\t');
    return { n: +n, market, seconds: +seconds, maxLag: +maxLag, feed, address, file, sha, args };
  });
}

/** Call data of a row, after checking it against the table: the hash, the salt, and the constructor arguments at the end. */
export function callData(row, dir = DIR) {
  const raw = readFileSync(dir + 'calldata/' + row.file);
  const sha = createHash('sha256').update(raw).digest('hex').slice(0, 16);
  if (sha !== row.sha) throw new Error(`${row.market}: call data file hash ${sha} is not the table's ${row.sha}`);
  const data = raw.toString('utf8').trim();
  if (!/^0x[0-9a-f]+$/i.test(data) || data.slice(2, 66) !== SALT) throw new Error(`${row.market}: call data does not start with the zero salt`);
  if (!data.endsWith(row.args.slice(2))) throw new Error(`${row.market}: call data does not end with the table's constructor arguments`);
  return data;
}

/**
 * Reads a wallet preview (baw contract-call preview --json) and returns every reason not to send it.
 * An empty list means: simulation succeeded, the call goes to `to`, nothing moves, nothing is approved, no risk flag,
 * no extra confirmation asked.
 */
export function checkPreview(j, to = FACTORY) {
  // The wallet reports "nothing" as null, as an empty list or as an empty object ({}), depending on the field.
  const bad = []; const empty = (x) => x === null || (Array.isArray(x) && x.length === 0) || (typeof x === 'object' && !Array.isArray(x) && Object.keys(x).length === 0);
  if (!j || j.success !== true) return ['the preview did not succeed'];
  const d = j.data;
  if (!d || typeof d.requestId !== 'string' || !d.requestId) return ['the preview has no requestId'];
  if (!d.parsedTx || String(d.parsedTx.contractAddress || '').toLowerCase() !== to.toLowerCase()) bad.push('the call does not go to the expected contract');
  const s = d.simulationResult;
  if (!s) bad.push('no simulation result');
  else {
    if (s.simulationCode !== '000000000') bad.push('simulation code ' + s.simulationCode);
    if (s.simulationErrorDetail) bad.push('simulation error: ' + String(s.simulationErrorDetail).slice(0, 200));
    if (s.preCheckCode) bad.push('pre-check code ' + s.preCheckCode);
    if (!(s.gasTokenFromData === 0 || s.gasTokenFromData === '0' || s.gasTokenFromData === null || s.gasTokenFromData === undefined)) bad.push('the call carries value');
    if (!empty(s.balanceChanges)) bad.push('balance change');
    if (!empty(s.allowanceChanges)) bad.push('approval change');
    if (!empty(s.authorityChanges)) bad.push('authority change');
  }
  const r = d.risks;
  if (!r) bad.push('no risk report');
  else for (const k of ['addresses', 'riskDetails', 'riskBehaviors']) if (!empty(r[k])) bad.push('risk flag (' + k + ')');
  if (!(d.tokenInfos === undefined || empty(d.tokenInfos))) bad.push('a token is involved');
  if (d.requireConfirmation !== false) bad.push('the wallet asks for an extra confirmation');
  return bad;
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) await main();

async function main() {
  const argv = process.argv.slice(2); const flag = (k) => argv.includes(k); const opt = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
  const SEND = flag('--send'), LOCAL = flag('--local'), MAX = +opt('--max', 1000), FLOOR = BigInt(Math.round(+opt('--floor', '0.0005') * 1e9)) * 10n ** 9n;
  const GAS_CAP = opt('--gas-cap', null), PARTIAL = flag('--partial-assets');
  const RPCS = opt('--rpc', null) ? [opt('--rpc')] : ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.bnbchain.org', 'https://bsc-dataseed.binance.org'];
  if (LOCAL && !opt('--rpc', null)) die('--local needs --rpc <the local test chain>');
  const LOG = DIR + 'log/'; mkdirSync(LOG, { recursive: true });
  const PENDING = DIR + (LOCAL ? 'log/pending.local.json' : 'pending.json'), DEPLOYED = DIR + (LOCAL ? 'log/deployed.local.jsonl' : 'deployed.jsonl');
  const say = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
  function die(msg) { console.error('STOP: ' + msg); process.exit(1); }

  // Reads go to the first node that answers; a later node is asked only when the earlier one fails.
  let id = 0;
  async function rpc(method, params = [], { soft = false } = {}) {
    let last = '';
    for (let a = 0; a < 3; a++) {
      for (const u of RPCS) {
        try {
          const r = await (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }), signal: AbortSignal.timeout(30000) })).json();
          if (r.error) { last = JSON.stringify(r.error).slice(0, 300); if (soft) return { error: last }; continue; }
          return soft ? { result: r.result } : r.result;
        } catch (e) { last = String(e).slice(0, 200); }
      }
      await new Promise((s) => setTimeout(s, 1000 * (a + 1)));
    }
    if (soft) return { error: last };
    throw new Error(`${method} failed: ${last}`);
  }
  const bnb = (wei) => (Number(wei / 10n ** 9n) / 1e9).toFixed(6);
  const codeAt = async (a) => await rpc('eth_getCode', [a, 'latest']);
  const ascii = (hex) => { const b = Buffer.from(hex.slice(2), 'hex'); const len = Number(BigInt('0x' + b.subarray(32, 64).toString('hex'))); return b.subarray(64, 64 + len).toString('utf8'); };

  const chain = parseInt(await rpc('eth_chainId'), 16);
  if (chain !== 56) die(`this node is chain ${chain}, not BNB Chain (56)`);
  const rows = loadRows(); const data = new Map(rows.map((r) => [r.n, callData(r)]));
  const from = LOCAL ? (await rpc('eth_accounts'))[0] : BUILDER;
  if ((await codeAt(FACTORY)).length <= 2) die('the factory has no code on this chain');

  // What is on chain already.
  const state = [];
  for (const r of rows) state.push({ ...r, deployed: (await codeAt(r.address)).length > 2 });
  const todo = state.filter((r) => !r.deployed);
  const gasPrice = BigInt(await rpc('eth_gasPrice'));
  let balance = BigInt(await rpc('eth_getBalance', [from, 'latest']));
  // What one deployment costs. Gas used: 3,052,400 in the rehearsals (the limit a node estimates is higher, about
  // 3.10 million, because a contract created through a factory needs headroom). Gas price: the wallet's transactions
  // have paid 0.054 to 0.064 gwei while the node quotes 0.05, so the node's price plus 30% is assumed until the first
  // receipt, and the highest price actually paid plus 10% after that.
  let usedEach = 3052400n, priceEach = (gasPrice * 13n) / 10n, limitEach = 3102866n;
  if (todo.length) {
    const sim = await rpc('eth_call', [{ from, to: FACTORY, data: data.get(todo[0].n) }, 'latest'], { soft: true });
    if (sim.error || ('0x' + sim.result.slice(-40)).toLowerCase() !== todo[0].address.toLowerCase()) die(`${todo[0].market}: the chain does not return the predicted address for this call data (${sim.error || sim.result})`);
    const est = await rpc('eth_estimateGas', [{ from, to: FACTORY, data: data.get(todo[0].n) }], { soft: true });
    if (est.result) limitEach = BigInt(est.result);
  }
  const costEach = () => usedEach * priceEach;
  const assetOf = (r) => r.market.split(' ')[0];
  // How far the balance goes: market by market, and never into an asset it cannot finish (unless --partial-assets).
  const reach = (bal) => { let left = bal > FLOOR ? bal - FLOOR : 0n; const ok = []; for (let i = 0; i < todo.length; i++) { const r = todo[i]; if (!PARTIAL && (i === 0 || assetOf(todo[i - 1]) !== assetOf(r))) { const k = BigInt(todo.filter((x) => assetOf(x) === assetOf(r)).length); if (left < k * costEach()) break; } if (left < costEach()) break; left -= costEach(); ok.push(r); } return ok; };
  const fit = reach(balance);
  say(`chain 56${LOCAL ? ' (local rehearsal)' : ''}, sender ${from}`);
  say(`markets in the table ${rows.length}; on chain ${rows.length - todo.length}; to deploy ${todo.length}`);
  say(`balance ${bnb(balance)} BNB; node gas price ${Number(gasPrice) / 1e9} gwei, assumed ${Number(priceEach) / 1e9}; one deployment about ${usedEach} gas = ${bnb(costEach())} BNB; floor ${bnb(FLOOR)} BNB`);
  if (todo.length) say(`the balance covers ${fit.length} of the ${todo.length}${fit.length ? ` (${[...new Set(fit.map(assetOf))].join(', ')})` : ''}${fit.length < todo.length ? `; not covered: ${todo.slice(fit.length).map((r) => r.market).join(', ')}; all ${todo.length} need a balance of ${bnb(costEach() * BigInt(todo.length) + FLOOR)} BNB` : ''}`);
  if (!SEND) { for (const r of state) console.log(String(r.n).padStart(2), r.market.padEnd(8), r.address, r.deployed ? 'on chain' : 'to deploy'); say('plan only: nothing was sent (run with --send)'); return; }
  if (!todo.length) { say('nothing to deploy'); return; }

  // A transaction recorded as sent but not seen mined.
  if (flag('--clear-pending') && existsSync(PENDING)) { unlinkSync(PENDING); say('pending record cleared'); }
  if (existsSync(PENDING)) {
    const p = JSON.parse(readFileSync(PENDING, 'utf8'));
    if (!p.txHash) die(`an earlier run stopped between sending and getting a transaction hash (${p.market}). Look at the wallet's history (baw wallet tx-history) before running again with --clear-pending.`);
    const rc = await rpc('eth_getTransactionReceipt', [p.txHash], { soft: true });
    if (!rc.result) die(`an earlier transaction is not mined yet: ${p.txHash} (${p.market}). Wait for it; sending the same deployment again would burn gas.`);
    if (rc.result.status !== '0x1') die(`an earlier transaction failed on chain: ${p.txHash} (${p.market}). Look at it before running again with --clear-pending.`);
    unlinkSync(PENDING); say(`earlier transaction ${p.txHash} is mined`);
  }

  // The wallet: the real one (baw) or, in a rehearsal, the local node's own account.
  const baw = (args) => { const r = spawnSync('baw', [...args, '--json'], { encoding: 'utf8', timeout: 180000, maxBuffer: 1 << 26 }); if (r.error) throw new Error('baw: ' + String(r.error).slice(0, 200)); try { return JSON.parse(r.stdout); } catch { throw new Error('baw output is not JSON: ' + (r.stdout || r.stderr || '').slice(0, 300)); } };
  const wallet = LOCAL ? {
    status: async () => 'CONNECTED',
    preview: async (to, d) => { const s = await rpc('eth_call', [{ from, to, data: d }, 'latest'], { soft: true }); return { success: true, data: { requestId: 'local-' + ++id, parsedTx: { contractAddress: to }, simulationResult: { gasTokenFromData: 0, balanceChanges: [], simulationErrorDetail: s.error || null, simulationCode: s.error ? '1' : '000000000', preCheckCode: '', authorityChanges: [], allowanceChanges: [] }, risks: { addresses: [], riskDetails: [], riskBehaviors: [] }, tokenInfos: [], requireConfirmation: false, _call: { to, data: d } } }; },
    execute: async (pv) => { const h = await rpc('eth_sendTransaction', [{ from, to: pv.data._call.to, data: pv.data._call.data, gas: '0x' + (GAS_CAP ? BigInt(GAS_CAP) : (limitEach * 12n) / 10n).toString(16), gasPrice: '0x' + gasPrice.toString(16) }], { soft: true }); return h.result ? { success: true, data: { status: 'BROADCASTED', txHash: h.result } } : { success: false, message: h.error }; },
  } : {
    status: async () => baw(['wallet', 'status'])?.data?.status,
    preview: async (to, d) => baw(['contract-call', 'preview', '--binanceChainId', '56', '--from', from, '--to', to, '--value', '0', '--inputData', d, ...(GAS_CAP ? ['--gasLimit', String(GAS_CAP)] : [])]),
    execute: async (pv) => baw(['contract-call', 'execute', '--requestId', pv.data.requestId]),
  };
  const st = await wallet.status();
  if (st !== 'CONNECTED') die(`the wallet session is ${st || 'unknown'}, not CONNECTED. The owner signs in first; nothing was sent.`);

  let sent = 0, firstBlock = null, spent = 0n;
  for (const r of todo) {
    if (sent >= MAX) { say(`--max ${MAX} reached`); break; }
    const tag = `${String(r.n).padStart(2, '0')}_${r.file.replace('.calldata.txt', '')}`;
    if ((await codeAt(r.address)).length > 2) { say(`${r.market}: already on chain, skipped`); continue; }
    balance = BigInt(await rpc('eth_getBalance', [from, 'latest']));
    const i = todo.indexOf(r), firstOfAsset = i === 0 || assetOf(todo[i - 1]) !== assetOf(r);
    const need = !PARTIAL && firstOfAsset ? BigInt(todo.filter((x) => assetOf(x) === assetOf(r)).length) * costEach() : costEach();
    if (balance < FLOOR + need) { say(`${r.market}: the balance ${bnb(balance)} BNB does not cover ${!PARTIAL && firstOfAsset ? `all of ${assetOf(r)}` : 'this deployment'} above the floor; stopping here. Not deployed: ${todo.slice(i).map((x) => x.market).join(', ')}`); break; }
    const d = data.get(r.n);
    // 1. The chain itself must return the predicted address for this call.
    const sim = await rpc('eth_call', [{ from, to: FACTORY, data: d }, 'latest'], { soft: true });
    if (sim.error || ('0x' + sim.result.slice(-40)).toLowerCase() !== r.address.toLowerCase()) die(`${r.market}: the chain does not return the predicted address (${sim.error || sim.result})`);
    // 2. The wallet's own preview.
    const pv = await wallet.preview(FACTORY, d);
    writeFileSync(`${LOG}${tag}_preview.json`, JSON.stringify({ ...pv, data: pv.data ? { ...pv.data, _call: undefined } : pv.data }, null, 1));
    const bad = checkPreview(pv, FACTORY);
    if (bad.length) die(`${r.market}: the preview is not clean (${bad.join('; ')}). Nothing was sent for it. See ${LOG}${tag}_preview.json`);
    // 3. Send, and remember it until it is seen mined.
    writeFileSync(PENDING, JSON.stringify({ n: r.n, market: r.market, address: r.address, requestId: pv.data.requestId, at: new Date().toISOString() }));
    const ex = await wallet.execute(pv);
    writeFileSync(`${LOG}${tag}_execute.json`, JSON.stringify(ex, null, 1));
    const tx = ex?.data?.txHash;
    if (!ex || ex.success !== true || !/^0x[0-9a-f]{64}$/i.test(tx || '')) die(`${r.market}: the wallet did not return a transaction hash (${JSON.stringify(ex).slice(0, 300)}). Check the wallet's history before running again with --clear-pending.`);
    writeFileSync(PENDING, JSON.stringify({ n: r.n, market: r.market, address: r.address, requestId: pv.data.requestId, txHash: tx, at: new Date().toISOString() }));
    // 4. Receipt.
    let rc = null;
    for (let k = 0; k < 120 && !rc; k++) { await new Promise((s) => setTimeout(s, LOCAL ? 50 : 1500)); const x = await rpc('eth_getTransactionReceipt', [tx], { soft: true }); rc = x.result || null; }
    if (!rc) die(`${r.market}: transaction ${tx} was sent but is not mined after three minutes. Do not send again; run the script later, it checks this transaction first.`);
    if (rc.status !== '0x1') die(`${r.market}: transaction ${tx} failed on chain (gas used ${parseInt(rc.gasUsed, 16)}). Look at it before running again with --clear-pending.`);
    // 5. The contract at the predicted address is the one in the table.
    const code = await codeAt(r.address);
    if ((code.length - 2) / 2 !== RUNTIME_BYTES) die(`${r.market}: code at ${r.address} is ${(code.length - 2) / 2} bytes, expected ${RUNTIME_BYTES}`);
    const [round, lag, label] = await Promise.all([SEL.ROUND, SEL.MAX_LAG, SEL.market].map((s) => rpc('eth_call', [{ to: r.address, data: s }, 'latest'])));
    if (Number(BigInt(round)) !== r.seconds || Number(BigInt(lag)) !== r.maxLag || ascii(label) !== r.market) die(`${r.market}: the deployed contract answers ROUND ${BigInt(round)}, MAX_LAG ${BigInt(lag)}, market "${ascii(label)}"`);
    unlinkSync(PENDING);
    const block = parseInt(rc.blockNumber, 16), gasUsed = BigInt(rc.gasUsed), price = BigInt(rc.effectiveGasPrice || gasPrice);
    appendFileSync(DEPLOYED, JSON.stringify({ n: r.n, market: r.market, address: r.address, tx, block, gasUsed: Number(gasUsed), gasPriceWei: Number(price), at: new Date().toISOString() }) + '\n');
    if (gasUsed > usedEach) usedEach = gasUsed;
    const seen = (price * 11n) / 10n; if (sent === 0 || seen > priceEach) priceEach = seen;
    sent++; spent += gasUsed * price; if (firstBlock === null) firstBlock = block;
    say(`${String(r.n).padStart(2)} ${r.market.padEnd(8)} deployed at ${r.address} in block ${block}, gas ${gasUsed}, tx ${tx}`);
  }
  balance = BigInt(await rpc('eth_getBalance', [from, 'latest']));
  const left = []; for (const r of rows) if ((await codeAt(r.address)).length <= 2) left.push(r.market);
  say(`sent ${sent} deployments, spent ${bnb(spent)} BNB, balance ${bnb(balance)} BNB${firstBlock ? `, first block ${firstBlock}` : ''}`);
  say(left.length ? `still not on chain (${left.length}): ${left.join(', ')}` : `all ${rows.length} markets are on chain`);
  say('next: node launch/short_rounds/verify.mjs --submit');
}
