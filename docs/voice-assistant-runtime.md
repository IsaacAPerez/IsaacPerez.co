# Voice assistant runtime

This is a bounded spoken-turn assistant: record up to 20 seconds, finish the
question, and hear a generated reply. It is not full-duplex Live/WebRTC. The
visitor UI has no text composer, response transcript, or chat feed. Existing
ordinary site copy and contact links remain available.

## Contract

`GET /api/voice` returns `available`, `voiceLabel`, `voiceIsCustom`,
`maxRecordingSeconds: 20`, and `maxTurns: 6`. A disabled or incompletely configured
service reports unavailable without a paid request.

`POST /api/voice` JSON:

```
{action: "speak", requestId: UUID, requestToken: random32BytesBase64URL,
 audioBase64: PCM16Mono16kHzWAV, conversationToken?: opaqueEncryptedToken}
```

The server checks RIFF lengths, actual PCM format, sample rate, channels and
duration. Browser MIME declarations and timers do not establish those bounds.
The reply has `ok`, `requestId`, `audioBase64`, `mimeType: "audio/wav"`,
`conversationToken`, `voiceLabel` and `voiceIsCustom`. It never returns a provider
key or transcript.

After a lost response, an explicit `recover` request with the same request ID
and capability token retrieves the encrypted saved result without another model
call. Pending and unknown outcomes remain reserved. An identical `speak` request
does not infer again; changed payloads conflict. Do not retry with a new ID.

A terminal `voice_response_unavailable` error includes `requestId` and `final: true` only after a failed result receipt is persisted. It means no playable answer, not no charge. The same recovery request returns that final error without new inference. If persistence itself is uncertain, the endpoint returns `outcome_unknown` with no final flag and preserves the reservation.

The capability token is not a login; it permits recovery of one otherwise
unguessable result. Production also requires exact origins and server-verified
Vercel IP rate buckets. Rate hashes rotate daily, and raw IPs are not persisted.

## Knowledge and memory

`voice-knowledge.js` reads only two explicit public-source paths: personal
`about/index.html`; or FIRSTUNIT's generated public `index.html` JSON plus curated
`experience-data.json` services/case studies. It does not load the private brand
ledger, media originals, room reference photos, résumé, vault or CodeByIP data.
Public project availability follows `where`, not generic project state labels.
Knowledge updates naturally with the deployed source files; no crawler or new
scheduled indexing job is needed.

Only the last two spoken assistant answers travel in the encrypted,
site-scoped, 30-minute conversation token. This supports follow-ups but is **not
a complete history of prior spoken questions**. Input recordings are not saved.
There is no cross-site or ChatGPT/Codex memory. `store:false` disables optional
OpenAI completion storage; it is not a claim of zero provider retention.

## Provider and cost controls

The server calls `gpt-audio-1.5` once per accepted question, with audio input and
output, no tools, one choice and 512 maximum completion tokens. Custom voices
use an approved recorded `voice_*` ID. The default is explicitly labeled
**OpenAI voice**, not Isaac's voice. The initial public release uses the built-in
`marin` voice. Keep `VOICE_CUSTOM_APPROVED` unset or `false` and omit
`OPENAI_CUSTOM_VOICE_ID` for this release; recording-based enrollment remains
separate from public assistant activation.

Each accepted turn atomically reserves $0.25 before dispatch. Actual USD is
calculated from returned text/audio token details; cached input is conservatively
charged at full price. Missing usage and uncertain provider outcomes retain the
entire reservation. Any recorded cost above its reservation disables further
admission. Six turns per encrypted conversation, twelve accepted questions per
daily IP hash and a three-second admission gap constrain use. Rate limits are
additional controls, not the dollar cap.

Both website previews originally shared one $8 file ledger, part of the root
pilot's $20 total allocation ($12 remains allocated to GIF work). Existing receipts are never
replenished by restarting the preview. The ledger uses an interprocess lock,
fsync and atomic rename. Completed audio responses are encrypted for recovery;
recovery expires after ten minutes. Local expired ciphertext is discarded on the
next ledger operation; the SQL adapter cleans it on a later admission. This is a
recovery window, not a guarantee of timed physical deletion. Accounting receipts
and unknown holds remain.

An existing file lock is never automatically reclaimed, even if its recorded PID
appears dead. Admission fails closed after five seconds. To recover a verified
orphan, first stop **both** preview servers and any other ledger writer, verify
that none is running, inspect the lock and ledger, and only then remove that
specific orphan lock. Do not delete receipts, change the allowance, or perform
lock recovery while a writer can start or acquire it.

## Local attended preview

Use `tools/voice-preview.cjs`, Node built-ins only. It binds to loopback, replays
global response headers and excludes API source, tools, docs and private paths
from static serving. It is not a new scheduled server or a deployment.

Supply the approved credential from 1Password to the process environment without
printing it. Set `VOICE_ENABLED=true`, an absolute `VOICE_PREVIEW_LEDGER` outside
the public repository, and optionally `VOICE_PREVIEW_PORT` (personal 8431,
FIRSTUNIT 8432). Both processes must use the same ledger and expiry. Default
expiry is `2026-12-10T22:05:52Z`; an existing ledger refuses changed policy.

For attended diagnosis only, `VOICE_PREVIEW_DIAGNOSTICS_DIR` can name a private
absolute folder outside the public repository. Invalid provider outputs then
write a mode-0600 record containing only the provider output, provider ID and
usage. Input recordings, API credentials and raw exception text are excluded.
The core invokes this hook only for a loopback client in local-preview mode,
never in Vercel. No diagnostic folder is enabled by default. Provider WAV
unknown-length `0xFFFFFFFF` headers are normalized before playback; visitor
input still requires exact lengths. Invalid provider output is a terminal
upstream failure with its known charge retained; it is not a new input error.

For Isaac's recorded voice, set `OPENAI_CUSTOM_VOICE_ID` and
`VOICE_CUSTOM_APPROVED=true` only after access, consent/sample enrollment and
listening approval. The voice ID is not an API secret, but provisioning belongs
to the separate attended consent workflow.

## Production status and prerequisites

[PR #15](https://github.com/IsaacAPerez/IsaacPerez.co/pull/15) merged on
November 13, 2026 at 04:54:03 UTC (`6753b9b`). The public endpoint is deployed;
production activation is no longer pending. A fresh read on December 9, 2026 at
16:38:22 Pacific (December 10 at 00:38:22 UTC) was consistent with the December 6
availability report: `GET https://isaacperez.co/api/voice` returned HTTP 200,
`Cache-Control: no-store`, and:

```json
{"available":true,"voiceIsCustom":false,"voiceLabel":"OpenAI voice","maxRecordingSeconds":20,"maxTurns":6}
```

The deployed handler is `api/voice.js`, using `site: 'personal'` and the hosted
`productionStore()` adapter. It never selects the local file ledger. The
[source for production deployment `aab5cf9`](https://github.com/IsaacAPerez/IsaacPerez.co/blob/aab5cf985bffe566752980719352d0c179083c03/api/_lib/voice-core.js#L5)
uses `gpt-audio-1.5` with the built-in `marin` voice when custom voice approval is
absent. The public response above confirms the stock-voice identity; it does not
expose the model identifier. Vercel includes `about/index.html` with the function
and allows a 60-second duration.

The production prerequisites are:

| Setting or dependency | Required state |
| --- | --- |
| `VOICE_ENABLED` | `true` |
| `OPENAI_API_KEY` | Server-only provider key. |
| `VOICE_PUBLIC_APPROVED` | `true` when `VERCEL_ENV=production` |
| `VOICE_BUDGET_URL` | Fixed to the existing platform Supabase project. |
| `VOICE_BUDGET_KEY` | Server-only, service-role credential for the budget RPCs; never a browser key. |
| Hosted budget | Applied schema/RPCs and an enabled, unexpired cycle with room for the next $0.25 reservation, including existing charges and unknown holds. |

`available: true` establishes that the environment readiness checks and
`voice_pilot_health` RPC succeeded for `personal` at that time. These are
code-derived configuration requirements, not an export of production secrets or
a fresh budget balance. GET does not validate an Origin or rate bucket, reserve
funds, or call OpenAI. A new `POST` spoken turn additionally requires the exact
site origin, a valid Vercel-forwarded IP, valid audio/conversation bounds, and
atomic admission through `voice_pilot_begin`; recovery and settlement use
`voice_pilot_recover` and `voice_pilot_finish`. Missing configuration, failed
health RPCs or an unavailable cycle report `available: false`. Deployment alone
does not create the tables or enable paid traffic.

The sole canonical SQL source is
`platform/supabase/migrations/0023_website_voice_budget.sql`, applied to the
platform control plane `fqnphkqymzbxdzyqgsji` as migration version
`20261113043805` on November 12, 2026 (Pacific). The canonical deployment and
idempotent receipt-import plan is `platform/supabase/website-voice-deployment.md`;
there is no website-local SQL copy.

Exact SQL, RLS, concurrency and receipt-import tests passed in isolated native
PostgreSQL 17.11. The private evidence bundle is `voice-sql-validation-20261112`
within the November 11 API-credit-renewal evidence folder. Docker was not needed.
The three frozen local receipts were imported into the hosted store with
the existing **$8 cap**, **$0.034747 known charges**, **$0.25 held/unknown**, and
**$7.715253 remaining** at import. Those figures are a historical snapshot of
pilot obligations, not a current balance, an organization-wide billing statement
or a newly issued grant. The allowance was disabled during migration/import;
the public availability read above shows that the production health gate now
passes. It does not expose the current cycle's expiry, cap or remaining balance.

Do not restart the old file-ledger writers, seed a fresh $8 row, or release the
unknown hold as part of a documentation update or availability check. Future
renewal needs an explicit new cycle design, not deleted receipts or a rewritten
expiry.

Production configuration changes, budget renewal, custom-voice enrollment,
merge and deployment still require separate operator approval. This status
update changes none of them. Provider eligibility, the recorded custom voice,
a real physical microphone and phone playback remain separate proof boundaries
from deployment and the public availability read.

## Verification

Recheck public availability without submitting audio or spending provider credit:

```sh
curl --fail --silent --show-error --max-time 30 https://isaacperez.co/api/voice
```

Record the check time and returned body. HTTP 200 alone is insufficient: inspect
`available` and the voice identity fields. Availability is a dated health result,
not a promise that a later paid turn will succeed or that the cycle was renewed.

`node --test tools/voice-backend.test.cjs` exercises malformed/oversized audio,
origin protection, no text input, source scope, encryption and cross-site
isolation, request recovery, duplicate prevention, held unknown costs, atomic
shared budget admission and conversation expiry. Tests use injected provider
responses and never spend credits.

Official sources: [audio Chat Completions](https://developers.openai.com/api/docs/guides/audio-chat-completions),
[request reference](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create),
[GPT-Audio pricing](https://developers.openai.com/api/docs/models/gpt-audio-1.5), and
[recorded custom voices](https://developers.openai.com/api/docs/guides/custom-voices).
