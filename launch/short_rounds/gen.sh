#!/usr/bin/env bash
# Rebuilds the deployment data of the short-round markets from this commit's build and compares it with the files
# kept here (markets.tsv, calldata/). Read-only: it sends nothing.
#   forge build && bash launch/short_rounds/gen.sh            compare (exit 1 when anything differs)
#   forge build && bash launch/short_rounds/gen.sh --write    rewrite markets.tsv and calldata/ (after a source change)
set -euo pipefail
cd "$(dirname "$0")/../.."
HERE=launch/short_rounds
export PATH=$PWD/node_modules/@foundry-rs/cast-linux-amd64/bin:$PATH
FACTORY=0x4e59b44847b379578588920cA78FbF26c0B4956C
SALT=0x0000000000000000000000000000000000000000000000000000000000000000
REG=0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F
SQUADS=0x1eAeEE5BA7582858b266920E79938203E92120D0
CODE=$(python3 -c "import json; print(json.load(open('out/ShortRounds.sol/ShortRounds.json'))['bytecode']['object'])")
declare -A FEED=( [BTC]=0x264990fbd0A4796A3E3d8E37C4d5F87a3aCa5Ebf [ETH]=0x9ef1B8c0E4F7dc8bF5719Ea496883DC6401d5b2e [BNB]=0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE
  [DOGE]=0x3AB0A0d137D4F946fBB19eecc6e92E64660231C8 [CAKE]=0xB6064eD41d4f67e353768aA239cA86f4F73665a1 [SOL]=0x0E8a53DD9c13589df6382F13dA6B3Ec8F919B323
  [XRP]=0x93A67D414896A280bF8FFB3b389fE3686E014fda [ADA]=0xa767f745331D267c7751297D982b050c93985627 [LINK]=0xca236E327F629f9Fc2c30A4E95775EbF0B89fac8 [DOT]=0xC333eb0086309a16aa7c8308DfD32c8BBA0a2592 )
# Feeds that update about once a minute; the others update on a 0.2% move and at least every 10 minutes.
FAST="BTC ETH BNB DOGE CAKE"
OUT=$(mktemp -d); mkdir -p "$OUT/calldata"; : > "$OUT/markets.tsv"
n=0
for SYM in BTC ETH BNB DOGE CAKE SOL XRP ADA LINK DOT; do
  for TF in 5m 15m 30m 1h; do
    case $TF in 5m) R=300;; 15m) R=900;; 30m) R=1800;; 1h) R=3600;; esac
    # BTC, ETH and BNB already have hourly markets (src/Rounds.sol, live since November).
    if [ "$TF" = 1h ] && { [ $SYM = BTC ] || [ $SYM = ETH ] || [ $SYM = BNB ]; }; then continue; fi
    if echo " $FAST " | grep -q " $SYM "; then LAG=$(( R / 2 )); else LAG=$(( R / 2 > 900 ? R / 2 : 900 )); fi
    [ $LAG -gt 1800 ] && LAG=1800
    LABEL="$SYM $TF"
    L32=$(cast format-bytes32-string "$LABEL")
    ARGS=$(cast abi-encode "constructor(address,address,address,uint256,uint256,bytes32)" $REG ${FEED[$SYM]} $SQUADS $R $LAG $L32)
    INIT="${CODE}${ARGS:2}"
    HASH=$(cast keccak "$INIT")
    ADDR=$(cast create2 --deployer $FACTORY --salt $SALT --init-code-hash $HASH 2>/dev/null | grep -o '0x[0-9a-fA-F]\{40\}' | tail -1)
    F=$(echo "$SYM$TF" | tr 'A-Z' 'a-z')
    printf '%s%s' "$SALT" "${INIT:2}" > "$OUT/calldata/$F.calldata.txt"
    SHA=$(sha256sum "$OUT/calldata/$F.calldata.txt" | cut -c1-16)
    n=$((n+1))
    printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$n" "$LABEL" "$R" "$LAG" "${FEED[$SYM]}" "$ADDR" "$F.calldata.txt" "$SHA" "$ARGS" >> "$OUT/markets.tsv"
  done
done
echo "markets: $n, creation code bytes: $(( (${#CODE} - 2) / 2 ))"
if [ "${1:-}" = "--write" ]; then
  rm -rf "$HERE/calldata"; cp -r "$OUT/calldata" "$HERE/calldata"; cp "$OUT/markets.tsv" "$HERE/markets.tsv"; echo "written to $HERE"
elif diff -q "$OUT/markets.tsv" "$HERE/markets.tsv" >/dev/null && diff -rq "$OUT/calldata" "$HERE/calldata" >/dev/null; then
  echo "identical to the files in $HERE"
else
  echo "DIFFERENT from the files in $HERE (a source or compiler change moves every address; run with --write only on purpose)"; rm -rf "$OUT"; exit 1
fi
rm -rf "$OUT"
