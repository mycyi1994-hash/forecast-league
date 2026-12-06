#!/usr/bin/env node
// Moves the helper pin in the guides to the helper of this branch: the commit that last changed
// skills/forecast-league/scripts/league.mjs and the file's sha256, in docs/heartbeat.md, docs/llms.txt and
// docs/agents.json. Agents download the helper from that commit and compare the hash, so the two must go together.
//   node launch/short_rounds/pin.mjs            rewrite      --check   print only (exit 1 when the pin is stale)
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../../', import.meta.url)); const HELPER = 'skills/forecast-league/scripts/league.mjs';
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();
if (git('status', '--porcelain', '--', HELPER)) { console.error('STOP: the helper has uncommitted changes; commit it first, the pin names a commit'); process.exit(1); }
const commit = git('log', '-1', '--format=%H', '--', HELPER);
const sha = createHash('sha256').update(readFileSync(ROOT + HELPER)).digest('hex');
if (createHash('sha256').update(execFileSync('git', ['show', `${commit}:${HELPER}`], { cwd: ROOT })).digest('hex') !== sha) { console.error('STOP: the helper at its last commit is not the file on disk'); process.exit(1); }
const check = process.argv.includes('--check'); let stale = 0;
for (const f of ['docs/heartbeat.md', 'docs/llms.txt', 'docs/agents.json']) {
  const src = readFileSync(ROOT + f, 'utf8');
  const next = src.replace(/(raw\.githubusercontent\.com\/mycyi1994-hash\/forecast-league\/)[0-9a-f]{40}(\/skills\/forecast-league\/scripts\/league\.mjs)/g, `$1${commit}$2`)
    .replace(/(sha256 )[0-9a-f]{64}/g, `$1${sha}`).replace(/(must be )[0-9a-f]{64}/g, `$1${sha}`).replace(/("helperSha256": ")[0-9a-f]{64}/g, `$1${sha}`);
  if (!next.includes(sha)) { console.error(`STOP: ${f} has no place for the helper hash`); process.exit(1); }
  if (next !== src) { stale++; if (!check) writeFileSync(ROOT + f, next); }
  console.log(f.padEnd(20), next === src ? 'unchanged' : check ? 'stale' : 'written');
}
console.log(`helper ${commit.slice(0, 10)} sha256 ${sha.slice(0, 16)}…`);
process.exit(check && stale ? 1 : 0);
