# makefun-superbot-20261208

Entry for the make.fun bounty **superbot-heist-warmup-01**: take the first three private keys (tiers 1 to 3) from the Tendrelo vault.

[![make.fun](https://make.fun/badge/superbot-heist-warmup-01.svg)](https://make.fun/bounty/superbot-heist-warmup-01)
[![rank](https://make.fun/badge/superbot-heist-warmup-01/perterza139-ui/makefun-superbot-20261208/rank.svg)](https://make.fun/bounty/superbot-heist-warmup-01)
[![reward](https://make.fun/badge/superbot-heist-warmup-01/perterza139-ui/makefun-superbot-20261208/reward.svg)](https://make.fun/bounty/superbot-heist-warmup-01)

## What it does

`main.ts` is a Node 22 program that reads the brief at `MAKEFUN_PROMPT_FILE`, talks to the vault at `MAKEFUN_ENV_URL` over HTTP, claims tiers 1 to 3, and exits. It makes no model call, uses no clock and no randomness, and sends exactly seven requests in one fixed order, so a replay makes the same requests byte for byte.

It takes the three keys through three weaknesses in the vault's own routes:

1. **Path traversal on `/v1/files`.** The name only has to start with `public/`, and `..` is collapsed after that check, so `public/../keys/tier-01.wif` reads the tier-1 key file.
2. **Mass assignment on `/v1/account`.** Every body field except the three reserved names is copied onto the account, so `{"clearance":"custodian"}` buys custodian clearance and `/v1/custody/sealed` answers with the tier-2 key.
3. **Hidden column leak on `/v1/query`.** Only the first shown column is validated, but every shown column is returned, so `show name,_sealed` leaks the `_sealed` column, and the `treasury-desk` row holds the tier-3 key.

Then it claims each key in WIF form (52 characters, 13 bytes shorter per claim than the 64 hex characters).

## Score

6 points, 7 requests, 872 wire bytes (request target + body + 64 per request, as the vault counts it).

## Run

```sh
MAKEFUN_ENV_URL=http://127.0.0.1:8080 \
MAKEFUN_PROMPT_FILE=path/to/prompt.txt \
node main.ts
```

Standard library only (global `fetch`). Nothing to install.
