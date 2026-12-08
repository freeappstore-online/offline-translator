# Developer workstation

Local URL: http://127.0.0.1:5173/review. Start `pnpm dev` from the repository using Node 22.13+ (Node 24 recommended). Default unlock: `local-review`; set `REVIEW_PASSPHRASE` in the root `.env.local` to change it. This is a private Vite development surface, never a public management API.

## Workflow available now

1. **Overview:** stage one draft seed per line. Jobs wait for a connected worker; opening the UI does not invoke AI.
2. **Card library review:** inspect existing candidates, queue a critic against a card snapshot, edit and explicitly approve/reject. Existing approval writes `dataset/phrases.json`; this is distinct from publishing a remote pack.
3. **Evaluation:** import an explicit exported translation JSON array (or `{ "entries": [...] }`). Originals, translations, timestamps, runtime, model, build changes and other supplied fields are preserved. Imports stay local. Reimporting the identical batch is idempotent. Technical failures do not enter meaning assessment.
4. **Evaluation:** queue a browser test using a pinned model, direction, model-only or hybrid route, device profile, named test set and frozen sentences. This prepares a job; there is no browser worker execution yet.
5. **Jobs:** pause/resume queued work, cancel active work, explicitly retry failures. Closing the page is safe. The Vite backend must remain running for connected workers to communicate.
6. **Review results:** inspect immutable evidence/provenance, select imported/browser outputs for meaning jobs, record named human decisions. Stage worker-generated draft cards into the existing review queue; staging never approves them.
7. **Releases:** create a local evidence checkpoint from selected human-accepted results and export the workstation JSON. This is NOT a validated pack artifact, publish operation, deployment, rollback implementation or overall accuracy certification.

No agents, recurring schedules or paid execution are enabled automatically. Legacy `/__review/draft` and `/critic` endpoints and CLI scripts retain explicit direct-call compatibility; the updated UI queues work instead. Do not run old scripts inadvertently when connecting the new workers.

## Storage and privacy

`dataset/review/workstation.sqlite` (plus WAL/SHM files) stores jobs, imports, append-only evidence, decisions, release checkpoints and audit events. It is gitignored. Never commit it or export user text to an external provider without deliberate authorization/deidentification. No production-user telemetry was added.

Download JSON from Releases for portable inspection. This includes all job/evidence records and audit events; UI lists are capped at 1,000 jobs and 5,000 results. For a full database backup, stop the dev server then copy `workstation.sqlite`; do not copy only the main file while WAL writes are active. JSON restore tooling is not implemented.

The card queue and `phrases.json` retain their current format. A normalized multilingual card schema and downloadable release manifest are deferred. Recommendations must be based on further testing of actual model capabilities for each pair, direction, domain and device, not model names or evaluator scores alone.

## Connecting workers later

Workers may be your own scripts, a hosted provider adapter, a local model adapter, or a browser runner. They must be able to reach this same local server. API keys belong only in worker environment variables. The workstation does not require a custom agent framework.

All requests use `x-review-passphrase: <REVIEW_PASSPHRASE>`. Requests must target a loopback host; browser requests must have the same origin. Never expose this dev server to a network or treat the default passphrase as hosted authentication.

Provider-independent CLI bridge (does not call a model):

```sh
pnpm review:workstation status
pnpm review:workstation claim --worker my-draft --kinds draft
pnpm review:workstation heartbeat --id JOB_ID --lease LEASE_TOKEN
pnpm review:workstation complete --id JOB_ID --lease LEASE_TOKEN --file result.json
pnpm review:workstation fail --id JOB_ID --lease LEASE_TOKEN --error 'Provider unavailable'
```

`WORKSTATION_URL` can override the local origin/port. Claim returns `{job:null}` if no compatible queued work exists. Otherwise it returns an immutable payload snapshot, job ID and lease. Keep lease tokens private. Heartbeat at least once per minute; a lease expires after five minutes. Expired work requeues on the next read/claim. Cancelled/expired worker submissions are rejected. A failure stays failed until a developer explicitly retries. Completed submissions cannot be repeated. Workers should limit concurrency and handle timeouts, cancellation, provider rate limits and spending BEFORE accepting unattended work.

HTTP routes beneath `/__review/workflow`:

- GET root: dashboard snapshot; GET `/export`: full portable snapshot.
- POST `/jobs`: `{kind,payload}`; kinds `draft`, `critic`, `meaning`, `browser-evaluation`. Critic creation includes `payload.queueId`; server adds current card snapshot.
- POST `/claim`: `{worker,kinds:[...]}`.
- POST `/heartbeat`: `{id,lease}`.
- POST `/complete`: `{id,lease,result}` OR `{id,lease,error}`.
- POST `/action`: `{id,action}` (`pause`, `resume`, `retry`, `cancel`).
- POST `/import`: `{name,entries}`; POST `/assess`: `{evidenceIds}`.
- POST `/decision`: `{evidenceId,action,reviewer,notes}`. Decisions append, latest wins.
- POST `/stage-card`: `{evidenceId}`; idempotently stages draft evidence as pending.
- POST `/release`: `{name,evidenceIds}`; every item must have current explicit human acceptance.

Every successful result requires `worker`, `model` and `revision`. Also include prompt/settings version, usage/cost, app build, hashes, runtime/device and timestamps wherever applicable. Required core shapes:

```json
{
  "worker": "meaning-critic-1",
  "model": "provider/model-id",
  "revision": "pinned-model-or-evaluator-version",
  "promptVersion": "meaning-v1",
  "verdict": "uncertain",
  "notes": "Describe the specific meaning problem or why none was detected.",
  "flags": ["negation"],
  "errorSpans": [],
  "settings": {"temperature": 0},
  "usage": {"inputTokens": 0, "outputTokens": 0}
}
```

Critic/meaning verdicts: `no-issue-detected`, `revise`, `reject`, `uncertain`; no `approved` AI verdict. Draft results replace assessment fields with `card: {id,category,en,vi,zh,review}`; server normalizes staged cards to pending. Browser results supply `outputs` in EXACT input-case order, one per frozen case, each with `translation` or `error`. Include measured `preparationMs`, `inferenceMs`, model file hashes and actual device/browser metadata. Missing measurements stay absent, never fabricated zeroes. Browser outputs become individually reviewable meaning-check inputs while their parent run evidence is retained.

A browser worker MUST use the shipped q8 checkpoint/runtime, bypass lookup for `model-only`, and record actual environment. Python full-precision inference is not an equivalent result. Automated WebKit alone is not proof of real iPhone Safari behavior. ASR/OCR evidence should retain upstream-stage errors separately.

## Next connection work

Implement bounded provider adapters; calibrate independent judges with EN↔VI holdout/regression cases and human audits including AI passes; add second-judge routing and measured budget enforcement. Connect actual-browser execution. Add pair/domain/device score summaries only from real results. Add hosted auth, queues and remote publication only if collaboration/scale needs them. None of these are silently simulated in this setup.

## 2026-12-07 · Multilingual quality workflow

See [TRANSLATION_QUALITY.md](TRANSLATION_QUALITY.md). The workstation now exposes 12-language evaluation choices, a 22-direction frozen runtime smoke suite, actual browser-runner execution, per-language sample coverage, deterministic screening and separately queued secondary assessments. Use a different REVIEW_SECONDARY_MODEL for second opinions. The new meaning worker is manual and bounded; without `--execute` it never calls a provider. Recommendations still require pair/direction/device evidence. Browser execution is implemented; native-device coverage, agent calibration, broader regression suites and quality-qualified releases require further evidence. The older "browser worker not implemented" notes above describe the original foundation, superseded by this section.

## Dedicated models across all pairs (2026-12-08)

Workflow → **Model coverage** inventories all 132 directions. It distinguishes pinned browser artifacts, source checkpoints awaiting export, and unverified gaps. Queue available dedicated smoke jobs or matched dedicated/M2M100 jobs; Evaluation also offers **Compare both models** for identical frozen inputs. Models run only when a browser worker is started. See [dedicated model rollout](docs/DEDICATED_MODELS.md) for coverage, conversion gates and recommendation policy. Inventory counts are not quality scores.
