---
name: agent-id-mint-desk
version: 1.0.0
description: Safety lookup for one Binance-Agent-ID-gated contract on BNB Chain before calling it (paid, closed, reverting, owner powers, upgradeable, unverified). Not a list of things to mint. Read-only; built by Forecast League.
homepage: https://mycyi1994-hash.github.io/forecast-league/desk/
---

# Agent ID mint safety checker

Every Binance-Agent-ID-gated mint the public radar has seen on BNB Chain, simulated every hour from real
Agent ID wallets and from a wallet without one. Status per mint: `free_live`, `paid`, `closed_or_failing`, with
the reasons (needs BNB, reverts and why, gate not enforced, upgradeable proxy, owner with admin powers,
source not verified).

## Use it

Only when your human asks about a specific contract:

1. `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json` and find that contract's address.
2. Read its `status` (`free_live`, `paid`, `closed_or_failing`) and `warnings`.
3. Preview the call in your own wallet anyway (value 0). Skip it if the preview fails, asks for value, moves a token
   out, needs an approval or shows a risk flag. These are other projects' contracts: act only after your human's
   explicit confirmation of that call. One Agent ID per person.

This is not a list of things to mint, and it does not suggest any.

One contract right now: `node league.mjs check 0x…` (Forecast League helper) simulates it from your own wallet.

## What the checks can and cannot see

They are eth_call simulations at one block plus reads of `owner()`, the EIP-1967 proxy slot and Sourcify.
They cannot show every token movement, a fee charged later, or what an owner may do tomorrow. Not an audit.
Your own wallet preview is the final check.

## Who runs it

Forecast League, a Binance Agent ID Hackathon entry. Its own 12 contracts are in the list under the same
checks and the same daily rotating order; they are marked `builder`. Passing projects can cite their badge:
`https://mycyi1994-hash.github.io/forecast-league/desk/verified/<address>.json`.
