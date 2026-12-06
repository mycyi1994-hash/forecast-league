// Offline test of keeper/claimsummary.mjs on fixture files in a temp folder. No network.
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const dir = mkdtempSync(join(tmpdir(), 'fl-'));
mkdirSync(join(dir, 'docs/api/wallet'), { recursive: true }); mkdirSync(join(dir, 'docs/.well-known'), { recursive: true });
const A = '0x' + 'a'.repeat(40), B = '0x' + 'b'.repeat(40), BUILDER = '0x2a2f48145780639dbd91e748df157f35283165da';
const claim = (market, n) => ({ type: 'claim', market, contract: '0x2fadB6739A076b236fbd44e19f64ab158ccFBa2C', inputData: '0x4e71d92d', finishedTickets: n });
writeFileSync(join(dir, `docs/api/wallet/${A}.json`), JSON.stringify({ wallet: A, claims: [claim('BTC 6h', 13),
  { type: 'checkIn', contract: '0x30b6b8C67Ab2239185536ba3766e8cb05BFd18ae', inputData: '0x183ff085' },
  { type: 'join', contract: '0x8433AD00601C57cE9F144b20A32aE478EEe831AE', inputData: '0xb688a363' }] }));
writeFileSync(join(dir, `docs/api/wallet/${B}.json`), JSON.stringify({ wallet: B, claims: [] }));
writeFileSync(join(dir, `docs/api/wallet/${BUILDER}.json`), JSON.stringify({ wallet: BUILDER, claims: [claim('BTC 6h', 5)] }));
writeFileSync(join(dir, 'docs/api/wallet/index.json'), '{}');
writeFileSync(join(dir, 'docs/api/state'), JSON.stringify({ project: 'x' }));
writeFileSync(join(dir, 'docs/deployment.json'), JSON.stringify({ project: 'x' }));
writeFileSync(join(dir, 'docs/agent.md'), '# t\n\n<!-- live -->\n## OPEN NOW\n<!-- /live -->\n\nrest\n');
const run = () => execFileSync(process.execPath, [new URL('../keeper/claimsummary.mjs', import.meta.url).pathname], { cwd: dir }).toString();
run(); run(); // twice: the agent.md line must not repeat
const c = JSON.parse(readFileSync(join(dir, 'docs/api/claims.json'), 'utf8'));
assert.equal(c.wallets, 1, 'builder and empty wallets are left out');
assert.equal(c.finishedTickets, 13);
assert.equal(c.claimCalls, 2, '13 finished tickets need two claim() calls (12 per call)');
assert.equal(c.extraCalls, 2);
assert.deepEqual(c.perExtra, { 'Stamps checkIn()': 1, 'Houses join()': 1 });
assert.equal(JSON.parse(readFileSync(join(dir, 'docs/api/state'), 'utf8')).claimsWaiting.wallets, 1);
assert.equal(readFileSync(join(dir, 'docs/deployment.json'), 'utf8'), readFileSync(join(dir, 'docs/.well-known/agent.json'), 'utf8'));
const md = readFileSync(join(dir, 'docs/agent.md'), 'utf8');
assert.equal(md.split('Results waiting').length - 1, 1, 'one line only');
assert.ok(md.indexOf('Results waiting') < md.indexOf('<!-- /live -->'));

// keeper/roundci.mjs: the 95% interval that counts a round as one draw. Made-up tickets, no network.
{
  const { interval95, roundOf, t975, wilson95 } = await import('../keeper/roundci.mjs');
  const near = (x, y, eps = 0.002) => assert.ok(Math.abs(x - y) < eps, `${x} is not within ${eps} of ${y}`);
  const tix = (rounds, per, wonIn) => { const out = []; for (let r = 0; r < rounds; r++) for (let i = 0; i < per; i++) out.push({ m: ['BTC 6h', 'ETH 6h', 'BNB 6h'][i % 3], round: r, status: wonIn(r, i) ? 'won' : 'lost' }); return out; };
  assert.equal(t975(1), 12.706); assert.equal(t975(30), 2.042); near(t975(100), 1.984); assert.equal(t975(0), null);
  assert.equal(roundOf({ m: 'BTC 6h', round: 5 }), roundOf({ m: 'ETH 6h', round: 5 }), 'the markets of one round are one unit');
  assert.notEqual(roundOf({ m: 'BTC 6h', round: 5 }), roundOf({ m: 'BTC 1h', round: 5 }), 'round lengths are separate units');
  assert.equal(interval95([]), null);
  // One ticket per round: close to the Wilson interval, a little wider.
  let iv = interval95(tix(100, 1, (r) => r % 2 === 0)); near(iv.lo, 0.4003); near(iv.hi, 0.5997); assert.equal(iv.rounds, 100);
  // Ten rounds of ten tickets, each round all right or all wrong: the same 50 of 100, but about four times as wide.
  iv = interval95(tix(10, 10, (r) => r < 5)); near(iv.lo, 0.123); near(iv.hi, 0.877); assert.equal(iv.rounds, 10);
  const w = wilson95(50, 100); near(w[0], 0.4038); near(w[1], 0.5962); assert.deepEqual(iv.tickets, w);
  // Never narrower than Wilson: right every time, or sides split evenly inside every round.
  iv = interval95(tix(4, 3, () => true)); near(iv.lo, wilson95(12, 12)[0]); assert.equal(iv.hi, 1);
  iv = interval95(tix(10, 10, (r, i) => i < 5)); near(iv.lo, 0.4038); near(iv.hi, 0.5962);
  // A single round falls back to Wilson.
  iv = interval95(tix(1, 3, (r, i) => i === 0)); assert.equal(iv.rounds, 1); assert.deepEqual([iv.lo, iv.hi], wilson95(1, 3));
}
console.log('keeper test ok');
