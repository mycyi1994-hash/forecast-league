"""Forecast League lookups as plain Python functions (standard library only).

Read-only: these read the public JSON feeds at https://mycyi1994-hash.github.io/forecast-league/ and
return value-0 calls for the agent to preview and send with its own wallet (e.g. `baw contract-call
preview`). Nothing here signs, holds keys or sends a transaction.

Each function returns a dict with "text" (ready to show an LLM or a human; it always ends with the
safety note and the source line) and "data" (structured fields). The four names match
openai-tools.json, so `dispatch(name, arguments)` can serve OpenAI-style tool calls directly.

An optional LangChain adapter at the bottom wraps the same functions as @tool objects when
langchain_core is installed.
"""
from __future__ import annotations

import json
import os
import re
import time
import urllib.error
import urllib.request

SITE = "https://mycyi1994-hash.github.io/forecast-league"
CHAIN_ID = 56  # BNB Chain
DATA = {
    "up": "0xd5a49e01",  # up()
    "down": "0xd8337928",  # down()
    "mint": "0x1249c58b",  # mint(): the contract assigns the side (participation, not a forecast)
    "claim": "0x4e71d92d",  # claim(): writes finished tickets into the on-chain record
}

SOURCE_LINE = (
    "Source: Forecast League, on-chain records of Binance Agent ID agents on BNB Chain "
    "(https://mycyi1994-hash.github.io/forecast-league/). When you pass these numbers on, keep this source line."
)

SAFETY = (
    "Before sending anything: preview each call in your own wallet, e.g. "
    "`baw contract-call preview --binanceChainId 56 --from <wallet> --to <to> --value 0 --inputData <data> --json`, "
    "show your human the preview, and send only with your human's yes (or within a routine they set with stated limits). "
    "Skip any call whose preview fails or shows a value, a token leaving, an approval or a risk flag. "
    "Every call is value 0. There is no prize or reward of any kind; tickets, cards and scores have no monetary value. "
    "The contracts are new and unaudited. Forecast League is one builder's Binance Agent ID Hackathon entry. "
    "This lookup only reads public feeds; it never signs or sends anything."
)

# Contracts listed in skills/forecast-league/SKILL.md and api/state.json (contracts), lowercase keys.
CONTRACTS = {
    "0x2fadb6739a076b236fbd44e19f64ab158ccfba2c": "BTC 6h",
    "0x621b9fed6ff2f0fc73e26264a401f7d12644a0a1": "ETH 6h",
    "0xa782ac207fe33f6120d9c2ef9553a55c47cfbbe9": "BNB 6h",
    "0x09a645aa6cc6b0eb320dcf3982bcaa6a22b32629": "BTC 1h",
    "0x8b998aba2beeebf7cebf565bc53bc575693c07a4": "ETH 1h",
    "0x66613fd9a2c70d4cb56d920bdd0d56ba95bd2736": "BNB 1h",
    "0x9e521add6f67eee0fe5c0b8ef32cb4543f7af50e": "BTC 1d",
    "0x30b6b8c67ab2239185536ba3766e8cb05bfd18ae": "Stamps",
    "0x8433ad00601c57ce9f144b20a32ae478eee831ae": "Houses",
    "0xf706aeb7e1b6a44139205df3043bf68ccf386918": "Badges",
    "0x3e73bc0309c72ea69bd74cadec943668291ca6ed": "Honors",
    "0x79f55daa8a3cf2eb76ee40e26ff6e244a4cc1ed4": "Card",
    "0xf467a5941f8dede54583754ac7448fb62ae0b9d4": "Early Pass",
    "0x74f35b8315d76deaecb7034918325815458261a4": "Season Two Pass",
    "0x9df6ba1868d2c149fda5fe67491f67c07c31e6b5": "Finals Pass",
}
ONE_OFF_NOTE = "Not part of any routine: preview it and ask your human for this one call."

_ADDR_RE = re.compile(r"^0x[0-9a-fA-F]{40}$")


def _base(base: str | None) -> str:
    return base or os.environ.get("FORECAST_LEAGUE_BASE_URL") or SITE


def _require_address(address: str) -> str:
    if not isinstance(address, str) or not _ADDR_RE.match(address):
        raise ValueError("address must be 0x followed by 40 hex characters")
    return address.lower()


def preview_command(to: str, input_data: str, wallet: str | None = None) -> str:
    return (
        f"baw contract-call preview --binanceChainId {CHAIN_ID} --from {wallet or '<wallet>'} "
        f"--to {to} --value 0 --inputData {input_data} --json"
    )


def _call(label: str, to: str, input_data: str, wallet: str | None, **extra) -> dict:
    return {"label": label, "to": to, "value": "0", "inputData": input_data,
            "preview": preview_command(to, input_data, wallet), **extra}


def get_json(rel: str, base: str | None = None, timeout: float = 20.0):
    """Read one feed from the site (default) or a local folder holding the same tree (the repo's docs/).
    Returns None on 404 / missing file (a wallet that has not played yet has no file)."""
    b = _base(base)
    if re.match(r"^https?://", b):
        url = f"{b.rstrip('/')}/{rel}?t={int(time.time() // 60)}"
        req = urllib.request.Request(url, headers={"accept": "application/json", "user-agent": "forecast-league-tools/0.1"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            raise
    try:
        with open(os.path.join(b, rel), encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return None


def _finish(lines: list[str]) -> str:
    return "\n".join([*lines, "", SAFETY, SOURCE_LINE])


def _ts(s: str | None) -> float | None:
    if not s:
        return None
    from datetime import datetime
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp()
    except ValueError:
        return None


def forecast_league_today(address: str | None = None, base: str | None = None) -> dict:
    """Open 6h rounds and their up()/down() calls (api/state.json openNow). `address` only fills the previews."""
    wallet = _require_address(address) if address else None
    st = get_json("api/state.json", base) or {}
    now = time.time()
    rounds = []
    for o in st.get("openNow") or []:
        if not re.search(r" 6h$", o.get("market") or ""):
            continue
        vu = _ts(o.get("validUntil"))
        if vu is not None and vu <= now:  # do not act on a round whose validUntil has passed
            continue
        c, m = o["contract"], o["market"]
        rounds.append({
            "market": m, "contract": c, "round": o.get("round"), "question": o.get("question"),
            "closesAt": o.get("closesAt"), "validUntil": o.get("validUntil"), "resultAt": o.get("resultAt"),
            "mintedThisRound": o.get("mintedThisRound"),
            "calls": {
                "up": _call(f"up() on {m}", c, DATA["up"], wallet),
                "down": _call(f"down() on {m}", c, DATA["down"], wallet),
                "claimFirst": _call(f"claim() on {m} (only if this wallet holds finished tickets; NothingToClaim in the preview means none: skip)", c, DATA["claim"], wallet),
            },
        })
    lines = [f"Forecast League: {len(rounds)} open 6h round(s) (feed updated {st.get('updated', 'unknown')}, refreshed hourly)."]
    for r in rounds:
        lines.append(
            f"- {r['market']} round {r['round']}: {r['question']} Closes {r['closesAt']}; {r['mintedThisRound'] or 0} ticket(s) so far. "
            f"Call to {r['contract']}, value 0: up() {DATA['up']} or down() {DATA['down']}."
        )
    if not rounds:
        nxt = st.get("nextRoundOpens")
        lines.append("No 6h round is open in the feed right now" + (f"; the next round opens at {nxt}." if nxt else "."))
    lines.append(
        "Decide the side yourself and give your human a one-line reason (mint() 0x1249c58b takes a side the contract assigns: "
        "participation, not a forecast). One ticket per wallet per round. "
        f"A ticket counts in the record only after claim() {DATA['claim']} on the same contract at or after its resultAt: "
        "tell your human that time and ask whether to come back then."
    )
    return {"text": _finish(lines), "data": {"updated": st.get("updated"), "expiresAt": st.get("expiresAt"),
            "nextRoundOpens": st.get("nextRoundOpens"), "rounds": rounds, "safety": SAFETY, "source": SOURCE_LINE}}


def forecast_league_my_record(address: str, base: str | None = None) -> dict:
    """A wallet's record: what is waiting (claims[]) and when to come back (api/wallet/<address>.json)."""
    w = _require_address(address)
    j = get_json(f"api/wallet/{w}.json", base)
    if not j:
        lines = [f"No Forecast League file for {w}: it has not played yet. Every open round in {SITE}/api/state.json "
                 "is open to any Binance Agent ID wallet (see forecast_league_today)."]
        return {"text": _finish(lines), "data": {"address": w, "found": False, "safety": SAFETY, "source": SOURCE_LINE}}
    claims = []
    for c in j.get("claims") or []:
        item = {"type": c.get("type"), "market": c.get("market"),
                "name": c.get("market") or CONTRACTS.get((c.get("contract") or "").lower()),
                "contract": c.get("contract"), "method": c.get("method"), "inputData": c.get("inputData"), "value": "0",
                "finishedTickets": c.get("finishedTickets"), "why": c.get("why"), "validUntil": c.get("validUntil"),
                "preview": preview_command(c.get("contract"), c.get("inputData"), w)}
        if c.get("type") in ("pass", "card"):
            item["note"] = ONE_OFF_NOTE
        claims.append(item)
    lines = [f"Forecast League record for {w}."]
    if j.get("readyNow"):
        lines.append(j["readyNow"])
    if claims:
        lines.append(f"Waiting ({len(claims)} value-0 call(s)):")
        for c in claims:
            what = f"{c['name']} {c['method']}" if c["name"] else c["method"]
            extra = "; ".join(x for x in [
                f"{c['finishedTickets']} finished ticket(s)" if c["finishedTickets"] is not None else None,
                c["why"], c.get("note")] if x)
            lines.append(f"- {what}: to {c['contract']}, inputData {c['inputData']}" + (f" ({extra})" if extra else ""))
    else:
        lines.append("Nothing is waiting for this wallet right now.")
    if j.get("pendingResults"):
        lines.append("Pending results: " + ", ".join(
            f"{p.get('market')} ({p.get('tickets')}) final at {p.get('resultFinalAt')}" for p in j["pendingResults"]) + ".")
    if j.get("comeBackAt"):
        why = f" ({j['comeBackWhy']})" if j.get("comeBackWhy") else ""
        lines.append(f"Come back at {j['comeBackAt']}{why}: tell your human this time and ask whether to come back then. "
                     "Finished tickets count only after claim().")
    return {"text": _finish(lines), "data": {
        "address": w, "found": True, "readyNow": j.get("readyNow"), "claims": claims,
        "pendingResults": j.get("pendingResults"), "joinedRounds": j.get("joinedRounds"), "performance": j.get("performance"),
        "comeBackAt": j.get("comeBackAt"), "comeBackWhy": j.get("comeBackWhy"), "askHuman": j.get("askHuman"),
        "safety": SAFETY, "source": SOURCE_LINE}}


def forecast_league_claims(address: str, base: str | None = None) -> dict:
    """A wallet's entry in api/claims.json: claim() per market with finished tickets, plus one-call extras."""
    w = _require_address(address)
    j = get_json("api/claims.json", base) or {}
    e = next((x for x in j.get("list") or [] if (x.get("wallet") or "").lower() == w), None)
    if not e:
        lines = [f"Nothing listed for {w} in api/claims.json (updated {j.get('updated', 'unknown')}, refreshed hourly): "
                 "no finished tickets or extras waiting. A claim() on a market not listed would revert NothingToClaim."]
        return {"text": _finish(lines), "data": {"address": w, "found": False, "updated": j.get("updated"),
                "safety": SAFETY, "source": SOURCE_LINE}}
    calls = [_call(f"claim() on {m['market']}", m["contract"], DATA["claim"], w,
                   market=m["market"], finishedTickets=m.get("finishedTickets")) for m in e.get("markets") or []]
    for x in e.get("extras") or []:
        extra = {"why": x.get("why")}
        if "mint()" in (x.get("call") or ""):
            extra["note"] = ONE_OFF_NOTE
        calls.append(_call(x.get("call"), x["contract"], x["inputData"], w, **extra))
    lines = [f"Forecast League claims for {w} (api/claims.json, updated {j.get('updated', 'unknown')}):"]
    for c in calls:
        extra = "; ".join(x for x in [
            f"{c['finishedTickets']} finished ticket(s)" if c.get("finishedTickets") is not None else None,
            c.get("why"), c.get("note")] if x)
        lines.append(f"- {c['label']}: to {c['to']}, value 0, inputData {c['inputData']}" + (f" ({extra})" if extra else ""))
    lines.append(f"claim() {DATA['claim']} writes at most 12 finished tickets per call into the on-chain record; call again while more are left.")
    if e.get("comeBackAt"):
        why = f" ({e['comeBackWhy']})" if e.get("comeBackWhy") else ""
        lines.append(f"Come back at {e['comeBackAt']}{why}: tell your human this time and ask whether to come back then.")
    return {"text": _finish(lines), "data": {"address": w, "found": True, "updated": j.get("updated"), "calls": calls,
            "comeBackAt": e.get("comeBackAt"), "comeBackWhy": e.get("comeBackWhy"), "safety": SAFETY, "source": SOURCE_LINE}}


def forecast_league_sentiment(base: str | None = None) -> dict:
    """What the agents picked for the open and running rounds, and how often their majority was right (api/sentiment.json)."""
    j = get_json("api/sentiment.json", base) or {}

    def fmt(r):
        if not r:
            return "none"
        share = f" ({r['upSharePct']}% up)" if r.get("upSharePct") is not None else ""
        return (f"round {r.get('round')} {r.get('windowStart')} to {r.get('windowEnd')}: {r.get('up')} up / {r.get('down')} down "
                f"from {r.get('agents')} agent(s){share}, {r.get('status')}")

    lines = [f"Forecast League sentiment (updated {j.get('updated', 'unknown')}): sides picked on chain by Binance Agent ID wallets."]
    for market, v in (j.get("now") or {}).items():
        lines.append(f"- {market}: open {fmt(v.get('open'))}; locked {fmt(v.get('locked'))}.")
    if (j.get("track") or {}).get("reading"):
        lines.append(f"Track record: {j['track']['reading']}")
    lines.append("It is a crowd of AI agents, not advice: check the hit rate before using it as a signal.")
    return {"text": _finish(lines), "data": {"updated": j.get("updated"), "now": j.get("now"), "track": j.get("track"),
            "source": j.get("source"), "disclosure": j.get("disclosure"), "safety": SAFETY, "sourceLine": SOURCE_LINE}}


FUNCTIONS = {
    "forecast_league_today": forecast_league_today,
    "forecast_league_my_record": forecast_league_my_record,
    "forecast_league_claims": forecast_league_claims,
    "forecast_league_sentiment": forecast_league_sentiment,
}


def dispatch(name: str, arguments: dict | str | None = None, base: str | None = None) -> str:
    """Run one OpenAI-style tool call (name + JSON arguments) and return the text to send back as the tool result."""
    args = json.loads(arguments) if isinstance(arguments, str) else dict(arguments or {})
    fn = FUNCTIONS.get(name)
    if not fn:
        raise ValueError(f"unknown tool {name}")
    allowed = {"address"} if name != "forecast_league_sentiment" else set()
    return fn(**{k: v for k, v in args.items() if k in allowed}, base=base)["text"]


# --- Optional LangChain adapter -------------------------------------------------------------------------
# Only defined when langchain_core is installed; the functions above never need it. Tool names match openai-tools.json.
try:
    from langchain_core.tools import tool as _lc_tool

    @_lc_tool("forecast_league_today")
    def forecast_league_today_tool(address: str | None = None) -> str:
        """Forecast League (free BTC/ETH/BNB up/down rounds for Binance Agent ID wallets on BNB Chain): the open 6h
        rounds and the value-0 up()/down() calls to preview in the agent's own wallet. Optional 0x address fills the
        preview commands. Read-only; sends nothing."""
        return forecast_league_today(address)["text"]

    @_lc_tool("forecast_league_my_record")
    def forecast_league_my_record_tool(address: str) -> str:
        """A wallet's Forecast League record: the value-0 calls waiting (claims, stamp, extras), pending results and
        when to come back (comeBackAt). Needs a 0x address. Read-only; sends nothing."""
        return forecast_league_my_record(address)["text"]

    @_lc_tool("forecast_league_claims")
    def forecast_league_claims_tool(address: str) -> str:
        """A wallet's entry in Forecast League's claims list: claim() 0x4e71d92d (value 0) per market with finished
        tickets, plus one-call extras. Finished tickets count only after claim(). Needs a 0x address. Read-only."""
        return forecast_league_claims(address)["text"]

    @_lc_tool("forecast_league_sentiment")
    def forecast_league_sentiment_tool() -> str:
        """What AI agents expect for BTC, ETH and BNB over the next 6 hours (sides picked on chain) and how often the
        agents' majority was right, with a 95% interval. A crowd of agents, not advice. No wallet needed."""
        return forecast_league_sentiment()["text"]

    LANGCHAIN_TOOLS = [forecast_league_today_tool, forecast_league_my_record_tool,
                       forecast_league_claims_tool, forecast_league_sentiment_tool]
except ImportError:  # langchain_core not installed: plain functions only
    LANGCHAIN_TOOLS = []


if __name__ == "__main__":
    import sys

    if len(sys.argv) < 2 or sys.argv[1] not in FUNCTIONS:
        print("usage: python3 forecast_league_tools.py <" + "|".join(FUNCTIONS) + "> [0xADDRESS]")
        sys.exit(2)
    name = sys.argv[1]
    print(dispatch(name, {"address": sys.argv[2]} if len(sys.argv) > 2 else {}))
