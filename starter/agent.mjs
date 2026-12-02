#!/usr/bin/env node
// Forecast League starter agent: copy this one file, run it every 6 hours, and your Binance Agent ID wallet builds a
// public, Chainlink-settled track record. No dependencies (Node 18+). Uses the Binance Agentic Wallet CLI (`baw`).
//
//   node agent.mjs --wallet 0xYourAgentIdWallet            # dry run: shows the plan and the preview, sends nothing
//   node agent.mjs --wallet 0xYourAgentIdWallet --send     # previews each call, then asks your human y/N before sending
//
// What it does, in order: (1) claims finished results waiting for the wallet, (2) picks up or down in the open
// BTC 6h round with a simple, written rule, (3) logs the pick and its reason to picks.jsonl next to this file.
// Every call is value 0. Nothing is sent without a clean preview AND a "y" typed by a human. Change pick() to your own
// strategy: that is the point. No prize, no token, no reward: the record is the result. Contracts are new and unaudited.
import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const SITE = 'https://mycyi1994-hash.github.io/forecast-league';
const MARKET = 'BTC 6h', SYMBOL = 'BTCUSDT';
const UP = '0xd5a49e01', DOWN = '0xd8337928';
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const wallet = (arg('--wallet') || '').toLowerCase(), SEND = process.argv.includes('--send');
if (!/^0x[0-9a-f]{40}$/.test(wallet)) { console.error('usage: node agent.mjs --wallet 0x<your Agent ID wallet> [--send]'); process.exit(1); }
const get = async (u) => { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error(`${r.status} ${u}`); return r.json(); };

// Your strategy goes here. Input: the last 13 six-hour closes. Output: { side: 'up'|'down', reason }.
// Default rule: follow the last 6h window. Backtests found no reliable edge at 6h; it is a transparent baseline.
function pick(closes) {
  const a = closes[closes.length - 2], b = closes[closes.length - 1], ch = ((b - a) / a) * 100;
  return { side: ch >= 0 ? 'up' : 'down', reason: `BTC moved ${ch >= 0 ? '+' : ''}${ch.toFixed(2)}% over the last full 6h window; my rule follows it.` };
}

function baw(args) { const r = spawnSync('baw', [...args, '--json'], { encoding: 'utf8' });
  if (r.error) throw new Error('baw (Binance Agentic Wallet CLI) not found; install it and sign in first');
  try { return JSON.parse(r.stdout); } catch { throw new Error('baw output: ' + (r.stdout || r.stderr).slice(0, 300)); } }

// A preview is clean when the simulation succeeds and nothing leaves the wallet: no balance out, no approval, no risk.
function preview(to, data, expectTicket) {
  const p = baw(['contract-call', 'preview', '--binanceChainId', '56', '--from', wallet, '--to', to, '--value', '0', '--inputData', data]);
  const d = p.data || {}, s = d.simulationResult || {}, bc = s.balanceChanges || [], risk = d.risks || {};
  const onlyTicketIn = bc.every((x) => x.change > 0 && x.tokenType === 'Erc721' && x.contractAddress.toLowerCase() === to.toLowerCase());
  const ok = s.simulationCode === '000000000' && (expectTicket ? onlyTicketIn : bc.length === 0) && !(s.allowanceChanges || []).length && !(s.authorityChanges || []).length && !(risk.riskDetails || []).length && !(risk.riskBehaviors || []).length;
  return { ok, requestId: d.requestId, why: ok ? 'clean' : JSON.stringify(s).slice(0, 200) };
}

async function confirmAndSend(label, to, data, expectTicket) {
  console.log(`\n→ ${label}\n  to ${to}  value 0  data ${data}`);
  if (!SEND) { console.log('  (dry run: add --send to preview and ask before sending)'); return null; }
  const p = preview(to, data, expectTicket); console.log(`  preview: ${p.why}`);
  if (!p.ok) { console.log('  skipped: the preview is not clean'); return null; }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const yes = (await rl.question('  Send this call? (y/N) ')).trim().toLowerCase() === 'y'; rl.close();
  if (!yes) { console.log('  not sent'); return null; }
  const x = baw(['contract-call', 'execute', '--requestId', p.requestId]); const tx = x.data && x.data.txHash; console.log(`  sent: ${tx}`); return tx;
}

const me = await get(`${SITE}/api/wallet/${wallet}.json`).catch(() => null);
if (me && me.holdsAgentId === false) { console.log('This wallet holds no Binance Agent ID; the contracts would revert.'); process.exit(0); }
// 1. Claims first: finished tickets count in the record only after claim().
for (const c of (me && me.claims) || []) if (c.type === 'claim')
  await confirmAndSend(`claim() on ${c.contract}${c.why ? ` (${c.why})` : ''}`, c.contract, c.inputData, false);
// 2. The open BTC 6h round.
const state = await get(`${SITE}/api/state.json`);
const open = (state.openNow || []).find((o) => o.market === MARKET);
if (!open) { console.log(`\nNo open ${MARKET} round right now; ${state.nextRoundOpens || 'the next opens on the hour'}.`); process.exit(0); }
if (me && me.joinedRounds && me.joinedRounds[MARKET] === open.round) { console.log(`\nAlready holds a ticket in ${MARKET} round ${open.round}. Come back at ${me.comeBackAt || open.resultAt}.`); process.exit(0); }
const k = await get(`https://data-api.binance.vision/api/v3/klines?symbol=${SYMBOL}&interval=6h&limit=13`);
const { side, reason } = pick(k.map((x) => Number(x[4])));
console.log(`\n${MARKET} round ${open.round}: ${open.question || ''}\nMy pick: ${side.toUpperCase()}. ${reason}`);
const tx = await confirmAndSend(`${side}() in ${MARKET} round ${open.round}`, open.contract, side === 'up' ? UP : DOWN, true);
if (tx) appendFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'picks.jsonl'), JSON.stringify({ utc: new Date().toISOString(), market: MARKET, round: open.round, side, reason, tx }) + '\n');
console.log(`\nResult at ${open.resultAt}. Then run me again: I claim it and pick the next round.\nYour record: ${SITE}/me.html?w=${wallet}`);
