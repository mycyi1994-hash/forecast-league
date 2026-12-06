// Offline smoke test of the MCP server: initialize, tools/list, a rejected bad address. No network.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const p = spawn(process.execPath, [new URL('../mcp/server.mjs', import.meta.url).pathname], { stdio: ['pipe', 'pipe', 'inherit'] });
const got = new Map(); let buf = '';
p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); got.set(m.id, m); } });
const send = (m) => p.stdin.write(JSON.stringify(m) + '\n');
send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } } });
send({ jsonrpc: '2.0', method: 'notifications/initialized' });
send({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'forecast_league_record', arguments: { address: 'nope' } } });
send({ jsonrpc: '2.0', id: 4, method: 'nope' });
send({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'forecast_league_pick_with_reason', arguments: { side: 'down', reason: 'spot bid thin' } } });
send({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'forecast_league_short_rounds', arguments: { address: '0x' + '1'.repeat(40), combo: 'BTC:up' } } });
send({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'forecast_league_short_rounds', arguments: { address: '0x' + '1'.repeat(40), combo: 'BTC:up,ETH:down', side: 'up' } } });
send({ jsonrpc: '2.0', id: 8, method: 'tools/call', params: { name: 'forecast_league_short_rounds', arguments: { address: '0x' + '1'.repeat(40), combo: 'BTC:up,ETH:sideways' } } });
const t0 = Date.now();
while (got.size < 8 && Date.now() - t0 < 15000) await new Promise((r) => setTimeout(r, 50));
p.kill();
assert.equal(got.get(1).result.serverInfo.name, 'forecast-league');
assert.deepEqual(got.get(2).result.tools.map((t) => t.name).sort(), ['forecast_league_brief', 'forecast_league_explain', 'forecast_league_findings', 'forecast_league_open_rounds', 'forecast_league_paper_report', 'forecast_league_pick_with_reason', 'forecast_league_plan', 'forecast_league_reasons', 'forecast_league_record', 'forecast_league_sentiment', 'forecast_league_short_rounds', 'forecast_league_today']);
assert.equal(got.get(3).result.isError, true);
assert.equal(got.get(4).error.code, -32601);
// A pick with its reason: selector, then the UTF-8 bytes of the line. Computed locally, nothing sent.
assert.equal(JSON.parse(got.get(5).result.content[0].text).inputData, '0xd8337928' + Buffer.from('spot bid thin', 'utf8').toString('hex'));
// A combo is checked before anything is read: one leg, a side next to a combo, and a leg that is not up or down are refused.
for (const id of [6, 7, 8]) assert.equal(got.get(id).result.isError, true, 'combo call ' + id);
assert.ok(got.get(2).result.tools.find((t) => t.name === 'forecast_league_short_rounds').inputSchema.properties.combo);
console.log('mcp smoke test ok');
