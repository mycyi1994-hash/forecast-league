#!/usr/bin/env node
// Writes the short-round markets into the contract lists that people read: README.md, SECURITY.md, docs/judges.html,
// docs/integrate.md and docs/trust.json. Only markets whose contract answers on chain are listed, so the lists never
// name a contract that does not exist. Each file has a marked block that this script owns; nothing else is touched.
//
//   node launch/short_rounds/lists.mjs            rewrite the blocks from what is on chain now
//   node launch/short_rounds/lists.mjs --check    print what would change, write nothing (exit 1 when a block is stale)
// Options: --rpc <url>   node to read from      --none   write the empty blocks (as before any deployment)
//
// Source verification is stated only as far as launch/short_rounds/verified.json (written by verify.mjs) shows it.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SHORT, SHORT_ASSETS, SHORT_FRAMES, HOURLY } from '../../keeper/shortmarkets.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), DIR = fileURLToPath(new URL('.', import.meta.url));
const argv = process.argv.slice(2); const flag = (k) => argv.includes(k); const opt = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const RPCS = opt('--rpc', null) ? [opt('--rpc')] : ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.bnbchain.org', 'https://bsc-dataseed.binance.org'];
async function rpc(method, params) {
  for (let a = 0; a < 3; a++) for (const u of RPCS) {
    try { const r = await (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(30000) })).json(); if (typeof r.result === 'string') return r.result; } catch {}
  }
  throw new Error('no answer from the chain: ' + method);
}
const live = [];
if (!flag('--none')) for (const m of SHORT) if ((await rpc('eth_getCode', [m.contract, 'latest'])).length > 2) live.push(m);
const verified = existsSync(DIR + 'verified.json') ? JSON.parse(readFileSync(DIR + 'verified.json', 'utf8')) : {};
const exact = live.filter((m) => verified[m.contract.toLowerCase()]?.match === 'exact_match').length;
const N = live.length, of = (a, f) => live.find((m) => m.asset === a && m.frame === f);
const assets = SHORT_ASSETS.filter((a) => live.some((m) => m.asset === a));
const HOUR = { BTC: '0x09A645aa6cc6b0eB320dCF3982bcaA6A22b32629', ETH: '0x8b998abA2BeeebF7ceBf565bC53BC575693c07a4', BNB: '0x66613fD9a2c70d4cB56D920bDd0D56bA95BD2736' };
const LABEL = { '5m': '5 min', '15m': '15 min', '30m': '30 min', '1h': '60 min' };
const sourcify = N === 0 ? '' : exact === N ? 'every one is an exact match on Sourcify' : exact === 0 ? 'their source is being submitted to Sourcify' : `${exact} of ${N} are an exact match on Sourcify so far, the rest are being submitted`;
const intro = `Up/down rounds of 5, 15, 30 and 60 minutes on ${assets.length === 10 ? 'ten' : assets.length} assets (${assets.join(', ')}), one contract per market, all built from \`src/ShortRounds.sol\`: the hourly contract with the round length, the oldest feed price it accepts and the market's label fixed at deployment. Like the 19 contracts above they have no owner, no admin function and nothing payable; ${sourcify}. They are in addition to the 19. ${assets.some((a) => HOURLY[a]) ? 'BTC, ETH and BNB use their existing hourly contract for the 60-minute round.' : ''}`.trim();

// One text per file. An empty list writes an empty block.
const md = (cell) => ['| Asset | 5 min | 15 min | 30 min | 60 min |', '|---|---|---|---|---|', ...assets.map((a) => `| ${a} | ${SHORT_FRAMES.map((f) => cell(a, f)).join(' | ')} |`)].join('\n');
const mdCell = (a, f) => { const m = of(a, f); return m ? `\`${m.contract}\`` : f === '1h' && HOURLY[a] ? `\`${HOUR[a]}\` (Rounds ${a}/USD, 1h, above)` : 'not deployed'; };
const blocks = {
  'README.md': N ? `### Short-round markets (${N})\n\n${intro.replace('`src/ShortRounds.sol`', '[`src/ShortRounds.sol`](src/ShortRounds.sol)')}\nLive list with rounds and tickets: [api/short.json](https://mycyi1994-hash.github.io/forecast-league/api/short.json). Deployment data and scripts: [launch/short_rounds/](launch/short_rounds/).\n\n${md(mdCell)}` : '',
  'SECURITY.md': N ? `Also in scope: the ${N} short-round markets built from \`src/ShortRounds.sol\` (rounds of 5, 15, 30 and 60 minutes), listed under "Short-round markets" in [README.md](README.md#short-round-markets-${N}). Same rules as the other markets; in addition: a round is void when the feed had no update within the market's \`MAX_LAG\` before the lock time or the result time.` : '',
  'docs/integrate.md': N ? `**Short-round markets (${N}).** ${intro} They share the markets' interface and add \`ROUND()\` (seconds), \`MAX_LAG()\` (seconds) and \`market()\` (the label, for example "SOL 5m").\n\n${md(mdCell)}` : '',
  'docs/judges.html': N ? `<h3 id="h-short" style="margin-top:22px">Short-round markets (${N})</h3>\n<p class="sub">${intro.replace(/`([^`]+)`/g, '<code>$1</code>')} Live: <a href="markets.html">markets.html</a>, <a href="api/short.json">api/short.json</a>.</p>\n<div class="scroll"><table>\n    <tr><th>Asset</th>${SHORT_FRAMES.map((f) => `<th>${LABEL[f]}</th>`).join('')}</tr>\n${assets.map((a) => `    <tr><td>${a}</td>${SHORT_FRAMES.map((f) => { const m = of(a, f); const ad = m ? m.contract : f === '1h' && HOURLY[a] ? HOUR[a] : null; return `<td>${ad ? `<a href="https://bscscan.com/address/${ad}#code"><code>${ad.slice(0, 8)}…${ad.slice(-4)}</code></a>${m ? '' : ' <small>(1h above)</small>'}` : 'not deployed'}</td>`; }).join('')}</tr>`).join('\n')}\n</table></div>` : '',
};
const BEGIN = '<!-- short-rounds:begin (written by launch/short_rounds/lists.mjs from what answers on chain) -->', END = '<!-- short-rounds:end -->';
let stale = 0;
for (const [file, text] of Object.entries(blocks)) {
  const src = readFileSync(ROOT + file, 'utf8'); const a = src.indexOf(BEGIN), b = src.indexOf(END);
  if (a < 0 || b < a) { console.error(`${file}: the marked block is missing`); process.exit(2); }
  const next = src.slice(0, a + BEGIN.length) + (text ? '\n' + text + '\n' : '\n') + src.slice(b);
  if (next !== src) { stale++; if (!flag('--check')) writeFileSync(ROOT + file, next); }
  console.log(file.padEnd(20), next === src ? 'unchanged' : flag('--check') ? 'would change' : 'written');
}
// trust.json: the addresses and the reads that check the claims.
{
  const f = ROOT + 'docs/trust.json'; const src = readFileSync(f, 'utf8'); const j = JSON.parse(src);
  if (N) j.shortRounds = {
    note: `${N} short-round markets (src/ShortRounds.sol), in addition to the contracts above. Run the reads yourself.`,
    contracts: Object.fromEntries(live.map((m) => [m.market, m.contract])),
    checks: [
      { claim: 'No owner', check: 'owner() (0x8da5cb5b) returns the zero address on each.' },
      { claim: 'Round length, price-age limit and label are fixed', check: 'ROUND() (0xb24ae1f8), MAX_LAG() (0x14c1d37f) and market() (0x80f55605) are immutable values; compare with keeper/shortmarkets.mjs.' },
      { claim: 'Same code everywhere', check: 'eth_getCode of any two differs only where the compiler wrote the constructor values; node launch/short_rounds/verify.mjs compares each with the build.' },
      { claim: 'Source verified', check: 'GET https://sourcify.dev/server/v2/contract/56/<address> returns match: exact_match.', state: sourcify },
    ],
  }; else delete j.shortRounds;
  const next = JSON.stringify(j, null, 1) + '\n';
  if (next !== src) { stale++; if (!flag('--check')) writeFileSync(f, next); }
  console.log('docs/trust.json'.padEnd(20), next === src ? 'unchanged' : flag('--check') ? 'would change' : 'written');
}
console.log(`${N} of ${SHORT.length} short-round markets are on chain; ${N ? sourcify : 'the blocks are empty'}`);
process.exit(flag('--check') && stale ? 1 : 0);
