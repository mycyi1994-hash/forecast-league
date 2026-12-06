#!/usr/bin/env bash
# Makes the short-round markets public. Run on the short-rounds branch after deploy.mjs --send.
# It sends nothing to the chain. Each step stops the script when it fails; running it again is safe.
#   1. every market that is on chain matches the table and this build and is an exact match on Sourcify
#      (the source is submitted for those that are not verified yet)
#   2. the latest main is merged into the branch
#   3. the ledger's start block, each market's opening time, the contract lists and the helper pin are written
#      and committed
#   4. tests
#   5. the feed keepers run once against the chain, in the order the hourly workflow runs them
#   6. the feeds are checked, committed and pushed to the branch
#   7. with --publish: main is moved to that commit (fast-forward). Without it nothing public changes.
# Needs: node 20+, git, the build (npm ci && forge build), and for --publish the gh command (to wait for a feed run).
# usage: bash launch/short_rounds/golive.sh [--publish] [--drop-leftovers]
# A run that stopped half way can leave files this script writes (lists, feeds) changed in the tree. The next run
# stops and names them; --drop-leftovers puts them back to the last commit first (they are written again anyway).
# Rehearsal on a local test chain: GOLIVE_REHEARSAL=1 reads log/deployed.local.jsonl and skips Sourcify. It refuses to
# run against a GitHub remote, so a rehearsal can never publish.
set -euo pipefail
cd "$(dirname "$0")/../.."
PUBLISH=0; DROP=0
for a in "$@"; do case $a in --publish) PUBLISH=1;; --drop-leftovers) DROP=1;; *) echo "unknown option $a"; exit 2;; esac; done
stop() { echo "STOP: $*"; exit 1; }
REH=${GOLIVE_REHEARSAL:-}
if [ -n "$REH" ]; then case "$(git remote get-url origin)" in *github.com*) stop "GOLIVE_REHEARSAL is set and origin is GitHub: a rehearsal runs only in a scratch clone with a local remote";; esac; fi
if [ -n "$REH" ]; then VERIFY_MODE=--local; else VERIFY_MODE=--submit; fi
MSG_TAIL=$'\n\nCo-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_01B3ta9MfAjdAZvLDRFPAM8m'
[ "$(git rev-parse --abbrev-ref HEAD)" = short-rounds ] || stop "run this on the short-rounds branch"
[ -f launch/short_rounds/deployed.jsonl ] || stop "no deployment record (launch/short_rounds/deployed.jsonl); run deploy.mjs --send first"
[ ! -f launch/short_rounds/pending.json ] || stop "a deployment transaction is unresolved (launch/short_rounds/pending.json)"
[ -f out/ShortRounds.sol/ShortRounds.json ] || stop "no build in out/: run npm ci && forge build first (the deployed code is compared with it)"
# Files the hourly workflow writes. When main and the branch both changed one, the branch's copy is kept whole and the
# keepers below write it again from the chain. A conflict in any other file stops the script.
GENERATED='^(docs/api/|docs/desk/|docs/\.well-known/|docs/deployment\.json$|docs/agent\.md$|docs/agents\.md$|docs/stats\.json$)'
# Files step 3 writes.
LISTS='README.md SECURITY.md docs/integrate.md docs/judges.html docs/trust.json docs/heartbeat.md docs/llms.txt docs/agents.json docs/markets.js keeper/shortmarkets.mjs'
OWNED="$GENERATED|^($(echo $LISTS | sed 's/[.]/\\./g; s/ /|/g'))\$"
dirty=$(git status --porcelain -- . ':!launch/short_rounds/deployed.jsonl' ':!launch/short_rounds/verified.json' | cut -c4-)
if [ -n "$dirty" ]; then
  other=$(echo "$dirty" | grep -vE "$OWNED" || true)
  [ -z "$other" ] || stop "the working tree has changes this script did not make: $(echo $other). Commit or drop them first"
  [ $DROP = 1 ] || stop "an earlier run left these files changed: $(echo $dirty). Run again with --drop-leftovers to put them back to the last commit (this run writes them again)"
  echo "$dirty" | while read -r f; do if git ls-files --error-unmatch -- "$f" >/dev/null 2>&1; then git checkout -q -- "$f"; else rm -rf -- "$f"; fi; done
  echo "leftovers of an earlier run put back: $(echo $dirty)"
fi

merge_main() {
  git fetch -q origin main
  if git merge -q --no-edit FETCH_HEAD >/dev/null 2>&1; then return 0; fi
  local other; other=$(git diff --name-only --diff-filter=U | grep -vE "$GENERATED" || true)
  if [ -n "$other" ]; then git merge --abort; stop "main and the branch both changed: $(echo $other). Merge main by hand, commit, run again"; fi
  git diff --name-only --diff-filter=U | while read -r f; do git checkout --ours -- "$f" 2>/dev/null || git rm -q --cached -- "$f"; git add -- "$f" 2>/dev/null || true; done
  git commit -q --no-edit
}
keepers() {
  node keeper/livefeed.mjs >/dev/null
  node keeper/actionfeed.mjs >/dev/null
  node keeper/claimsummary.mjs >/dev/null || echo "claims summary skipped"
  node keeper/stampboard.mjs >/dev/null || echo "stamp board skipped"
  node keeper/stats.mjs >/dev/null || echo "stats skipped"
  node keeper/finalspass.mjs >/dev/null || echo "finals pass skipped"
  timeout 900 node keeper/picks.mjs >/dev/null || echo "picks skipped"
  timeout 600 node keeper/shortpicks.mjs
  timeout 300 node keeper/signals.mjs
  timeout 600 node keeper/chancecheck.mjs >/dev/null || echo "chance check skipped (the file from the last run stays)"
  node keeper/transparency.mjs >/dev/null || echo "transparency skipped"
}
checks() {
  node -e "
const fs = require('fs'); const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const s = J('docs/api/state'), sh = J('docs/api/short.json'), dep = J('docs/deployment.json'), st = J('docs/stats.json'); J('docs/api/signals.json'); J('docs/trust.json'); J('docs/agents.json'); J('docs/api/short/ledger.json'); J('docs/api/short/combos.json'); J('docs/api/short/wallets.json'); J('docs/api/short/chance.json');
const live = s.shortRounds && s.shortRounds.markets ? s.shortRounds.markets.length : 0;
if (!live) throw new Error('api/state has no shortRounds section');
if (sh.totals.markets !== live) throw new Error('api/short.json lists ' + sh.totals.markets + ' markets, api/state ' + live);
if (!dep.shortRounds || dep.shortRounds.markets.length !== live) throw new Error('deployment.json does not list the short markets');
if (!st.shortRounds || st.shortRounds.markets !== live) throw new Error('stats.json does not carry the short markets');
if (!/Short rounds, always open/.test(fs.readFileSync('docs/agent.md', 'utf8'))) throw new Error('agent.md has no short-round table');
if (!s.openNow || s.openNow.length < 7) throw new Error('openNow lost rows');
console.log('feeds: ' + live + ' short markets in api/state, api/short.json, deployment.json, stats.json and agent.md; openNow rows ' + s.openNow.length);
"
  if git grep -nIE '^(<<<<<<< |>>>>>>> )' -- docs README.md SECURITY.md keeper skills launch/short_rounds | head -3 | grep -q .; then stop "merge markers in the tree"; fi
}

echo "== 1. read back and source verification"
node launch/short_rounds/verify.mjs $VERIFY_MODE || stop "not every market matches the table and the build and is an exact match on Sourcify. Nothing was published. Run again in a few minutes if Sourcify was still working."

echo "== 2. merge the latest main"
git add launch/short_rounds/deployed.jsonl launch/short_rounds/verified.json 2>/dev/null || true
git diff --cached --quiet || git commit -q -m "Short rounds: deployment record and verification record${MSG_TAIL}"
merge_main

echo "== 3. start block, contract lists, helper pin"
node launch/short_rounds/verify.mjs --set-from ${REH:+--local} >/dev/null 2>&1 || true
grep -q "export const SHORT_FROM = [0-9]" keeper/shortmarkets.mjs || stop "SHORT_FROM was not set"
grep -n "export const SHORT_FROM" keeper/shortmarkets.mjs
node launch/short_rounds/lists.mjs
node launch/short_rounds/pin.mjs
git add -- $LISTS
git diff --cached --quiet || git commit -q -m "Short rounds are live: start block, opening times, contract lists, helper pin${MSG_TAIL}"

echo "== 4. tests"
node tests/mcp.test.mjs >/dev/null && node tests/keeper.test.mjs >/dev/null && node tests/reason.test.mjs >/dev/null && node tests/short.test.mjs && node tests/shortdeploy.test.mjs && node tests/markets.test.mjs

echo "== 5. feeds"
keepers

echo "== 6. check, commit, push the branch"
checks
git add -A docs
git diff --cached --quiet || git commit -q -m "Short rounds are live: feeds${MSG_TAIL}"
git push -q origin short-rounds
echo "branch pushed: $(git rev-parse --short HEAD)"

if [ $PUBLISH != 1 ]; then echo "not published. To publish: bash launch/short_rounds/golive.sh --publish"; exit 0; fi
echo "== 7. publish"
# A feed run that started before the push would write the old feeds on top of it for a few minutes: wait for it to end.
if [ -z "$REH" ] && command -v gh >/dev/null 2>&1; then
  for i in $(seq 1 45); do
    n=$(gh api "repos/mycyi1994-hash/forecast-league/actions/workflows/livefeed.yml/runs?per_page=5" --jq '[.workflow_runs[] | select(.status != "completed")] | length' 2>/dev/null || echo 0)
    [ "$n" = 0 ] && break; echo "a feed run is in progress; waiting"; sleep 20
  done
fi
for attempt in 1 2 3; do
  if git push -q origin short-rounds:main 2>/dev/null; then
    echo "main now points at $(git rev-parse --short HEAD): the site and the hourly feeds carry the short rounds"
    echo "check in about five minutes: https://mycyi1994-hash.github.io/forecast-league/api/short.json and https://mycyi1994-hash.github.io/forecast-league/markets.html"
    exit 0
  fi
  echo "main moved meanwhile (attempt $attempt): merging it and rebuilding the feeds"
  merge_main
  keepers; checks
  git add -A docs
  git diff --cached --quiet || git commit -q -m "Short rounds: feeds rebuilt on the latest main${MSG_TAIL}"
  git push -q origin short-rounds
done
stop "main kept moving; run the script again"
