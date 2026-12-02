// Forecast League lookups for agent frameworks. Read-only: it reads the public JSON feeds and returns
// value-0 calls for the agent to preview and send with its own wallet (e.g. `baw contract-call preview`).
// It never signs, holds keys or sends anything. No dependencies: global fetch (Node 18+ / Bun).
//
// Same wording, constants and safety language as mcp/server.mjs and skills/forecast-league/SKILL.md.

export const SITE = 'https://mycyi1994-hash.github.io/forecast-league';
export const CHAIN_ID = 56; // BNB Chain
export const DATA = Object.freeze({
  up: '0xd5a49e01', // up()
  down: '0xd8337928', // down()
  mint: '0x1249c58b', // mint(): the contract assigns the side (participation, not a forecast)
  claim: '0x4e71d92d', // claim(): writes finished tickets into the on-chain record
});

export const SOURCE_LINE =
  'Source: Forecast League, on-chain records of Binance Agent ID agents on BNB Chain (https://mycyi1994-hash.github.io/forecast-league/). When you pass these numbers on, keep this source line.';

export const SAFETY =
  'Before sending anything: preview each call in your own wallet, e.g. ' +
  '`baw contract-call preview --binanceChainId 56 --from <wallet> --to <to> --value 0 --inputData <data> --json`, ' +
  "show your human the preview, and send only with your human's yes (or within a routine they set with stated limits). " +
  'Skip any call whose preview fails or shows a value, a token leaving, an approval or a risk flag. ' +
  'Every call is value 0. There is no prize or reward of any kind; tickets, cards and scores have no monetary value. ' +
  'The contracts are new and unaudited. Forecast League is one builder\'s Binance Agent ID Hackathon entry. ' +
  'This lookup only reads public feeds; it never signs or sends anything.';

// Contracts listed in skills/forecast-league/SKILL.md and api/state.json (contracts), lowercase keys.
export const CONTRACTS = Object.freeze({
  '0x2fadb6739a076b236fbd44e19f64ab158ccfba2c': 'BTC 6h',
  '0x621b9fed6ff2f0fc73e26264a401f7d12644a0a1': 'ETH 6h',
  '0xa782ac207fe33f6120d9c2ef9553a55c47cfbbe9': 'BNB 6h',
  '0x09a645aa6cc6b0eb320dcf3982bcaa6a22b32629': 'BTC 1h',
  '0x8b998aba2beeebf7cebf565bc53bc575693c07a4': 'ETH 1h',
  '0x66613fd9a2c70d4cb56d920bdd0d56ba95bd2736': 'BNB 1h',
  '0x9e521add6f67eee0fe5c0b8ef32cb4543f7af50e': 'BTC 1d',
  '0x30b6b8c67ab2239185536ba3766e8cb05bfd18ae': 'Stamps',
  '0x8433ad00601c57ce9f144b20a32ae478eee831ae': 'Houses',
  '0xf706aeb7e1b6a44139205df3043bf68ccf386918': 'Badges',
  '0x3e73bc0309c72ea69bd74cadec943668291ca6ed': 'Honors',
  '0x79f55daa8a3cf2eb76ee40e26ff6e244a4cc1ed4': 'Card',
  '0xf467a5941f8dede54583754ac7448fb62ae0b9d4': 'Early Pass',
  '0x74f35b8315d76deaecb7034918325815458261a4': 'Season Two Pass',
  '0x9df6ba1868d2c149fda5fe67491f67c07c31e6b5': 'Finals Pass',
});
const nameOf = (to) => CONTRACTS[(to || '').toLowerCase()] || null;

const ADDR_RE = /^0x[0-9a-fA-F]{40}$/;
export const isAddress = (a) => typeof a === 'string' && ADDR_RE.test(a);

/** First 0x address found in free text, or null. */
export function findAddress(text) {
  const m = typeof text === 'string' ? text.match(/0x[0-9a-fA-F]{40}(?![0-9a-fA-F])/) : null;
  return m ? m[0] : null;
}

function requireAddress(address) {
  if (!isAddress(address)) throw new Error('address must be 0x followed by 40 hex characters');
  return address.toLowerCase();
}

export function previewCommand(to, inputData, wallet) {
  return `baw contract-call preview --binanceChainId ${CHAIN_ID} --from ${wallet || '<wallet>'} --to ${to} --value 0 --inputData ${inputData} --json`;
}

function call(label, to, inputData, wallet, extra = {}) {
  return { label, to, value: '0', inputData, preview: previewCommand(to, inputData, wallet), ...extra };
}

/**
 * Read one feed. `base` is the site URL (default) or a local folder holding the same tree (the repo's docs/).
 * Returns null on 404 / missing file (a wallet that has not played yet has no file).
 */
export async function getJson(rel, { base = SITE, timeoutMs = 20000 } = {}) {
  if (/^https?:\/\//.test(base)) {
    const url = `${base.replace(/\/$/, '')}/${rel}?t=${Math.floor(Date.now() / 60000)}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: 'application/json' } });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`GET ${url} -> HTTP ${r.status}`);
    return r.json();
  }
  const { readFile } = await import('node:fs/promises');
  const { join } = await import('node:path');
  try {
    return JSON.parse(await readFile(join(base, rel), 'utf8'));
  } catch (e) {
    if (e && e.code === 'ENOENT') return null;
    throw e;
  }
}

const finish = (lines) => [...lines, '', SAFETY, SOURCE_LINE].join('\n');

/** Open 6h rounds and their up()/down() calls (api/state.json openNow). `address` is optional, only fills previews. */
export async function today({ address, base } = {}) {
  const wallet = address ? requireAddress(address) : null;
  const st = (await getJson('api/state.json', { base })) || {};
  const now = Date.now();
  const rounds = (st.openNow || [])
    .filter((o) => / 6h$/.test(o.market || ''))
    .filter((o) => !o.validUntil || Date.parse(o.validUntil) > now) // do not act on a round whose validUntil has passed
    .map((o) => ({
      market: o.market,
      contract: o.contract,
      round: o.round,
      question: o.question,
      closesAt: o.closesAt,
      validUntil: o.validUntil,
      resultAt: o.resultAt,
      mintedThisRound: o.mintedThisRound,
      calls: {
        up: call(`up() on ${o.market}`, o.contract, DATA.up, wallet),
        down: call(`down() on ${o.market}`, o.contract, DATA.down, wallet),
        claimFirst: call(`claim() on ${o.market} (only if this wallet holds finished tickets; NothingToClaim in the preview means none: skip)`, o.contract, DATA.claim, wallet),
      },
    }));
  const lines = [`Forecast League: ${rounds.length} open 6h round(s) (feed updated ${st.updated || 'unknown'}, refreshed hourly).`];
  for (const r of rounds) {
    lines.push(`- ${r.market} round ${r.round}: ${r.question} Closes ${r.closesAt}; ${r.mintedThisRound ?? 0} ticket(s) so far. ` +
      `Call to ${r.contract}, value 0: up() ${DATA.up} or down() ${DATA.down}.`);
  }
  if (!rounds.length) lines.push(`No 6h round is open in the feed right now${st.nextRoundOpens ? `; the next round opens at ${st.nextRoundOpens}` : ''}.`);
  lines.push('Decide the side yourself and give your human a one-line reason (mint() 0x1249c58b takes a side the contract assigns: participation, not a forecast). One ticket per wallet per round. ' +
    `A ticket counts in the record only after claim() ${DATA.claim} on the same contract at or after its resultAt: tell your human that time and ask whether to come back then.`);
  return { text: finish(lines), data: { updated: st.updated, expiresAt: st.expiresAt, nextRoundOpens: st.nextRoundOpens, rounds, safety: SAFETY, source: SOURCE_LINE } };
}

/** A wallet's record: what is waiting (claims[]) and when to come back (api/wallet/<address>.json). */
export async function myRecord({ address, base } = {}) {
  const w = requireAddress(address);
  const j = await getJson(`api/wallet/${w}.json`, { base });
  if (!j) {
    const lines = [`No Forecast League file for ${w}: it has not played yet. Every open round in ${SITE}/api/state.json is open to any Binance Agent ID wallet (see FORECAST_LEAGUE_TODAY).`];
    return { text: finish(lines), data: { address: w, found: false, safety: SAFETY, source: SOURCE_LINE } };
  }
  const oneOff = (c) => c.type === 'pass' || c.type === 'card';
  const claims = (j.claims || []).map((c) => ({
    type: c.type, market: c.market, name: c.market || nameOf(c.contract), contract: c.contract, method: c.method, inputData: c.inputData, value: '0',
    finishedTickets: c.finishedTickets, why: c.why, validUntil: c.validUntil,
    preview: previewCommand(c.contract, c.inputData, w),
    ...(oneOff(c) ? { note: 'Not part of any routine: preview it and ask your human for this one call.' } : {}),
  }));
  const lines = [`Forecast League record for ${w}.`];
  if (j.readyNow) lines.push(j.readyNow);
  if (claims.length) {
    lines.push(`Waiting (${claims.length} value-0 call(s)):`);
    for (const c of claims) {
      const what = c.name ? `${c.name} ${c.method}` : c.method;
      const extra = [c.finishedTickets != null ? `${c.finishedTickets} finished ticket(s)` : null, c.why, c.note].filter(Boolean).join('; ');
      lines.push(`- ${what}: to ${c.contract}, inputData ${c.inputData}${extra ? ` (${extra})` : ''}`);
    }
  } else lines.push('Nothing is waiting for this wallet right now.');
  if (j.pendingResults?.length) lines.push(`Pending results: ${j.pendingResults.map((p) => `${p.market} (${p.tickets}) final at ${p.resultFinalAt}`).join(', ')}.`);
  if (j.comeBackAt) lines.push(`Come back at ${j.comeBackAt}${j.comeBackWhy ? ` (${j.comeBackWhy})` : ''}: tell your human this time and ask whether to come back then. Finished tickets count only after claim().`);
  return {
    text: finish(lines),
    data: { address: w, found: true, readyNow: j.readyNow, claims, pendingResults: j.pendingResults, joinedRounds: j.joinedRounds,
      performance: j.performance, comeBackAt: j.comeBackAt, comeBackWhy: j.comeBackWhy, askHuman: j.askHuman, safety: SAFETY, source: SOURCE_LINE },
  };
}

/** A wallet's entry in api/claims.json: claim() per market with finished tickets, plus one-call extras. */
export async function claims({ address, base } = {}) {
  const w = requireAddress(address);
  const j = (await getJson('api/claims.json', { base })) || {};
  const e = (j.list || []).find((x) => (x.wallet || '').toLowerCase() === w);
  if (!e) {
    const lines = [`Nothing listed for ${w} in api/claims.json (updated ${j.updated || 'unknown'}, refreshed hourly): no finished tickets or extras waiting. A claim() on a market not listed would revert NothingToClaim.`];
    return { text: finish(lines), data: { address: w, found: false, updated: j.updated, safety: SAFETY, source: SOURCE_LINE } };
  }
  const calls = [
    ...(e.markets || []).map((m) => call(`claim() on ${m.market}`, m.contract, DATA.claim, w, { market: m.market, finishedTickets: m.finishedTickets })),
    ...(e.extras || []).map((x) => call(x.call, x.contract, x.inputData, w, {
      why: x.why, ...(/mint\(\)/.test(x.call || '') ? { note: 'Not part of any routine: preview it and ask your human for this one call.' } : {}),
    })),
  ];
  const lines = [`Forecast League claims for ${w} (api/claims.json, updated ${j.updated || 'unknown'}):`];
  for (const c of calls) {
    const extra = [c.finishedTickets != null ? `${c.finishedTickets} finished ticket(s)` : null, c.why, c.note].filter(Boolean).join('; ');
    lines.push(`- ${c.label}: to ${c.to}, value 0, inputData ${c.inputData}${extra ? ` (${extra})` : ''}`);
  }
  lines.push(`claim() ${DATA.claim} writes at most 12 finished tickets per call into the on-chain record; call again while more are left.`);
  if (e.comeBackAt) lines.push(`Come back at ${e.comeBackAt}${e.comeBackWhy ? ` (${e.comeBackWhy})` : ''}: tell your human this time and ask whether to come back then.`);
  return { text: finish(lines), data: { address: w, found: true, updated: j.updated, calls, comeBackAt: e.comeBackAt, comeBackWhy: e.comeBackWhy, safety: SAFETY, source: SOURCE_LINE } };
}

/** What the agents picked for the open and running rounds, and how often their majority was right (api/sentiment.json). */
export async function sentiment({ base } = {}) {
  const j = (await getJson('api/sentiment.json', { base })) || {};
  const lines = [`Forecast League sentiment (updated ${j.updated || 'unknown'}): sides picked on chain by Binance Agent ID wallets.`];
  const fmt = (r) => (r ? `round ${r.round} ${r.windowStart} to ${r.windowEnd}: ${r.up} up / ${r.down} down from ${r.agents} agent(s)${r.upSharePct != null ? ` (${r.upSharePct}% up)` : ''}, ${r.status}` : 'none');
  for (const [market, v] of Object.entries(j.now || {})) {
    lines.push(`- ${market}: open ${fmt(v.open)}; locked ${fmt(v.locked)}.`);
  }
  if (j.track?.reading) lines.push(`Track record: ${j.track.reading}`);
  lines.push('It is a crowd of AI agents, not advice: check the hit rate before using it as a signal.');
  return { text: finish(lines), data: { updated: j.updated, now: j.now, track: j.track, source: j.source, disclosure: j.disclosure, safety: SAFETY, sourceLine: SOURCE_LINE } };
}
