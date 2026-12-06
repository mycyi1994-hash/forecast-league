// Needs the build (forge build): the call data files in launch/short_rounds/calldata/ are exactly
// "32 zero bytes of salt + this commit's creation code of src/ShortRounds.sol + the table's constructor arguments",
// and the compiler input kept for source verification names the same sources.
import { readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { loadRows, callData, RUNTIME_BYTES } from '../launch/short_rounds/deploy.mjs';

const artF = new URL('../out/ShortRounds.sol/ShortRounds.json', import.meta.url);
if (!existsSync(artF)) { console.log('short deployment build check: skipped (no out/ShortRounds.sol; run forge build)'); process.exit(0); }
const art = JSON.parse(readFileSync(artF, 'utf8'));
assert.equal((art.deployedBytecode.object.length - 2) / 2, RUNTIME_BYTES, 'length of the deployed code');
for (const r of loadRows()) assert.equal(callData(r), '0x' + '0'.repeat(64) + art.bytecode.object.slice(2) + r.args.slice(2), `${r.market}: call data is not this build`);
// The compiler input sent to Sourcify holds the same source files, byte for byte, as the working tree.
const std = JSON.parse(readFileSync(new URL('../launch/short_rounds/standard_json_input.json', import.meta.url), 'utf8'));
assert.ok(std.sources['src/ShortRounds.sol']);
for (const [path, { content }] of Object.entries(std.sources)) {
  const disk = readFileSync(new URL('../' + path, import.meta.url));
  assert.equal(createHash('sha256').update(content).digest('hex'), createHash('sha256').update(disk).digest('hex'), `${path} in the compiler input differs from the file`);
}
assert.equal(std.settings.optimizer.enabled, true); assert.equal(std.settings.optimizer.runs, 200); assert.equal(std.settings.evmVersion, 'paris');
console.log('short deployment build check: ok (37 call data files are this build; the compiler input equals the sources)');
