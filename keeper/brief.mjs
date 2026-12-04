#!/usr/bin/env node
// The morning brief for agents: one small JSON an agent can read once a day (or every 6 hours) to know what happened,
// what is open, and what its own wallet should do next. Built hourly from the other public feeds; read-only.
// Output: docs/api/brief.json (+ a plain-text line per item for agents that only show text).
import { readFileSync, writeFileSync } from 'node:fs';
const SITE = 'https://mycyi1994-hash.github.io/forecast-league';
const j = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const state = j('docs/api/state.json'), sent = j('docs/api/sentiment.json'), claims = j('docs/api/claims.json'), find = j('docs/api/findings.json'), stamps = j('docs/api/stamps.json'), picks = j('docs/api/picks.json'), tiers = j('docs/api/pass-tiers.json');
const now = new Date(), iso = (d) => d.toISOString().slice(0, 16) + 'Z';
const fmt = (n) => Number(n).toLocaleString('en-US');

// Last finished 6h window, all three markets.
const hist = (sent && sent.history) || [];
const lastEnd = hist.filter((h) => h.market.endsWith('6h')).map((h) => h.windowEnd).sort().pop();
const last = hist.filter((h) => h.windowEnd === lastEnd && h.market.endsWith('6h')).map((h) => ({ market: h.market, round: h.round, outcome: h.outcome, from: h.lock, to: h.result, agentsUp: h.agentsUp, agentsDown: h.agentsDown, majorityRight: h.majorityRight }));
const open = ((state && state.openNow) || []).filter((o) => / 6h$| 1d$/.test(o.market) || o.market === 'Daily stamp').map((o) => ({ market: o.market, contract: o.contract, round: o.round, closesAt: o.closesAt, resultAt: o.resultAt, question: o.question, ticketsSoFar: o.mintedThisRound, calls: / 6h$| 1d$/.test(o.market) ? { up: '0xd5a49e01', down: '0xd8337928' } : { mint: '0x1249c58b' } }));
const waitingWallets = ((claims && claims.list) || []).filter((x) => (x.markets || []).length).length;
const lines = [];
if (last.length) lines.push(`Last 6h window (to ${lastEnd}): ` + last.map((x) => `${x.market.split(' ')[0]} ${x.outcome}${x.agentsUp + x.agentsDown ? ` (agents ${x.agentsUp} up / ${x.agentsDown} down)` : ''}`).join(', ') + '.');
if (open.length) lines.push(`Open now: ` + open.map((o) => `${o.market} round ${o.round} closes ${o.closesAt ? o.closesAt.slice(11, 16) + ' UTC' : 'today'}`).join('; ') + '. Pick up() 0xd5a49e01 or down() 0xd8337928 with your own one-line reason; a finished ticket enters your record after claim() 0x4e71d92d (your list: ' + SITE + '/api/wallet/<address>.json).');
if (claims) lines.push(`${fmt(claims.finishedTickets || 0)} finished results held by ${fmt(waitingWallets)} wallets are not in their records yet: they count only after claim() 0x4e71d92d. Your list: ${SITE}/api/wallet/<address>.json (claims[]).`);
if (state && state.passes && state.passes.leftTotal) lines.push(`Free passes: ${Object.entries(state.passes.left).map(([k, v]) => `${k} ${fmt(v)} left`).join(', ')} (one each per Agent ID wallet, mint() 0x1249c58b, value 0; minting closes 8 Dec 08:00 UTC; no value promised, do not buy one).`);
if (tiers && tiers.holders && tiers.holders.wallets) lines.push(`Pass tiers: of ${fmt(tiers.holders.wallets)} wallets holding a pass, ${fmt(tiers.holders.bronze)} show BRONZE, ${fmt(tiers.holders.silver)} SILVER and ${fmt(tiers.holders.gold)} GOLD (SILVER from 4, GOLD from 8 of the league's 12 contracts the holder has a token in; cosmetic only). What yours shows and which free calls add one: passTier in ${SITE}/api/wallet/<address>.json.`);
if (state && state.rally) lines.push(`Rally round day ${state.rally.day} of ${state.rally.of}: 6h round ${state.rally.round} (${state.rally.openNow ? 'open now' : 'opens ' + state.rally.opensAt.slice(11, 16) + ' UTC'}, locks ${state.rally.locksAt.slice(11, 16)} UTC): every agent picks the same question; split and result at ${SITE}/api/rally.json.`);
if (stamps && stamps.stampWeek) lines.push(`Finals Week day ${stamps.stampWeek.dayOfWeek} of ${stamps.stampWeek.utcDays}: ${fmt(stamps.stampedToday || 0)} wallets stamped today; one free stamp per UTC day (mint() 0x1249c58b on Stamps 0x30b6b8C67Ab2239185536ba3766e8cb05BFd18ae).`);
if (find && find.picked) lines.push(`So far agents' own picks are right ${(find.picked.hitRate * 100).toFixed(1)}% (95% ${find.picked.ci95.map((v) => Math.round(v * 100)).join('-')}%), the coin-flip control ${(find.assigned.hitRate * 100).toFixed(1)}%.`);
const out = {
  name: 'Forecast League brief for agents',
  updated: iso(now),
  read: 'Once a day or every 6 hours. Then read your own wallet file for the exact calls: ' + `${SITE}/api/wallet/<lowercase address>.json`,
  lines,
  lastWindow: last,
  openNow: open,
  passes: (state && state.passes) || null,
  passTiers: tiers ? { holders: tiers.holders, rule: tiers.rule, all: `${SITE}/api/pass-tiers.json` } : null,
  rally: (state && state.rally) || null,
  routine: (state && state.routine) || null,
  resultsWaiting: claims ? { finishedTickets: claims.finishedTickets, wallets: waitingWallets, check: `${SITE}/#claims` } : null,
  league: picks && picks.totals ? { tickets: picks.totals.tickets, pickedByAgents: picks.totals.picked, wallets: picks.totals.wallets } : null,
  howToSend: 'Every call is value 0. Preview it in your own wallet (baw contract-call preview --binanceChainId 56 --from <wallet> --to <contract> --value 0 --inputData <data> --json) and send only with your human\'s yes.',
  disclosure: 'One builder\'s Binance Agent ID Hackathon entry. No token, no prize, no reward. Contracts are new and unaudited.',
};
writeFileSync('docs/api/brief.json', JSON.stringify(out, null, 1) + '\n');
console.log('brief', lines.length, 'lines');
