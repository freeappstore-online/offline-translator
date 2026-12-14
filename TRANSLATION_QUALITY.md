# Translation quality framework · policy 2026-12-07.v1

## Scope and language states

The app exposes English, Vietnamese, Chinese (Simplified), Spanish, French, German, Italian, Portuguese, Japanese, Korean, Arabic and Hindi through the existing pinned M2M100 q8 WASM model. OPUS is only English→Vietnamese or Vietnamese→English. Model-language coverage does not establish acceptable quality for every direction. The interface remains localized in English/Vietnamese/Chinese. Shared phrase cards/templates retain their actual three-language translations. Camera recognition sources remain English/Vietnamese/Chinese; camera output and ordinary text/voice translation can target the 12-language catalog. No missing card or OCR resource is invented.

A language direction has separate states: model-covered, runtime-tested, AI-assessed, human-calibrated, release-qualified. Do not compress these into an "accuracy" badge. No language is release-qualified merely because its model runs or an agent returns no issue. The workstation's Language quality page reports samples and pending calibration, not certification.

Source coverage: https://huggingface.co/facebook/m2m100_418M . The app uses Xenova/m2m100_418M at revision 9c374f0b7aca709787cea97b047bfbbd1559d177, q8, Transformers.js 4.3.2, single-thread WASM. The upstream model card documents the language codes; the browser smoke suite validates the app runtime separately.

## Reproducible evaluation workflow

1. Freeze a versioned test set, with case IDs, direction, domain, context, reference provenance and expected protected entities. Keep calibration, holdout and regression sets separate. AI-authored references are unreviewed drafts, never human gold.
2. Queue a browser-evaluation job. Pin model/revision, dtype, runtime, test-set revision, source→target and device/browser profile. Model-only jobs MUST bypass cards. Hybrid jobs are separate product-route tests; a stored card cannot count as a model success.
3. Run the job using Evaluation → Run queued browser evaluations. The actual browser executes the same model worker as the app, stores outputs, preparation/inference/total timings, technical failures, browser details and app fingerprint. The page must stay open. Do not substitute a Python full-precision model or treat desktop WebKit as proof of iPhone Safari behavior.
4. Screen outputs using `dataset/evaluation/checks.mjs`. It flags empty/failed output, identical long output, missing literal numbers/identifiers, likely target-script mismatches, changed clock values and extreme output length. Flags are triage signals. Clock format normalization, script checks and literal matching do not understand all linguistic equivalents. Existing EN/VI/ZH negation/time checks remain limited to those languages.
5. Import explicit test logs or select browser outputs, then Queue meaning checks. A primary agent compares source and target directly using meaning, omissions, additions, negation, names/entities, numbers and register. It supplies error spans, rationale, severity, competence and provenance. Low competence → uncertain, not pass. Backtranslation alone is insufficient. The candidate model's brand is excluded from the assessor input.
6. Queue a second opinion for serious/uncertain outputs, disagreements, high-risk domains AND a stratified sample of apparent passes. The secondary adapter requires a different model ID. Different model IDs are not proof of independence; prefer a different model family/provider when possible. Review both judgments. Do not majority-vote medical or legal ambiguity into approval.
7. A human reviews calibrated samples, every unresolved critical error, high-risk ambiguity and sampled passes. Record reviewer, expertise/limitations, notes and decision. Agent agreement is evidence, not native-speaker approval. Preserve rejected outputs as regressions.
8. Compare the candidate to the previous pinned baseline on the SAME frozen cases and devices. Block a quality-qualified release on unresolved critical failures, unknown target-language competence or unreviewed severe regressions. Report raw counts/coverage and confidence limitations. Numeric acceptance thresholds require calibration and a recorded policy revision; no invented percentage-accurate targets.
9. Record a release evidence checkpoint after current explicit human acceptance of included evidence. Workstation checkpoints do NOT publish artifacts, certify overall accuracy or bypass a remote-pack release process. Versioned downloadable manifests and rollbacks remain separate future work.

## Initial suites

`dataset/evaluation/smoke-v1.json` defines 22 directions: English↔each other language, one station question each. The workstation can queue the suite. Purpose: test model routing and capture runtime outputs. It cannot establish robust quality. References are assistant-authored and unreviewed. Add non-English direct-pair tests and per-direction cases for negation, names, numbers/currency, time/date, idioms, long text and colloquial text before calibration. Maintain previous bakery/kitchen, blue-door/window and missing-clock/evening findings as regression seeds with provenance.

## Connecting AI agents

The provider-independent job API and manual CLI remain available. The bounded meaning worker is `dataset/agents/workstation-worker.mjs`:

```
node dataset/agents/workstation-worker.mjs
```

Without `--execute` it prints configuration readiness and makes ZERO provider calls. To run later, configure REVIEW_API_KEY (or OPENAI_API_KEY), REVIEW_MODEL, optional REVIEW_API_BASE, and a pinned REVIEW_MODEL_REVISION. REVIEW_SECONDARY_MODEL must differ from the primary for second opinions. Use explicit bounded execution:

```
node dataset/agents/workstation-worker.mjs --execute --max-jobs 1 --max-input-chars 20000 --max-output-tokens 1600
```

Calls are sequential, bounded by input size, output tokens, job count and timeout. This limits usage, not a monetary spend guarantee; set provider-side spending limits before unattended use. Heartbeats retain leases. Invalid results fail rather than becoming approvals. No scheduler or paid agent starts merely by opening the app. API keys stay on the server/worker. Imported private text is not transmitted until a developer explicitly executes a provider worker.

## Evidence and privacy

All evidence is local SQLite and gitignored by default. Explicit developer-exported snapshots can be retained privately. Preserve original/translation, language direction, input stage, actual model/revision, build, test-set version, timestamps, runtime/device and evaluator/prompt/settings. Append new judgments and human decisions; never silently overwrite previous evaluations. ASR and OCR errors must remain distinguishable from translation errors. Do not upload production text/photos/audio automatically. Remote metric workers such as MetricX/xCOMET remain optional and require language/license/calibration checks before use.

## Initial evidence · 2026-12-07

`docs/experiments/multilingual-smoke-2026-12-07.json` retains 22 successful model-only browser outputs across all 12 languages, actual timing/build metadata and assistant assessments. Two earlier development-startup reloads were cancelled and not counted as successful results. The station-question sample yielded 16 no-issue-detected, two revise and four uncertain assistant assessments. Findings include German article agreement, unidiomatic Vietnamese station terminology and register/specificity questions. These are sample-level judgments, not overall pass rates. Human acceptance and independent second opinions are pending; no release certification was granted. French→Spanish was additionally checked in the ordinary Translate UI, outside the frozen 22-direction suite.

First-use model preparation/download now has a separate ten-minute upper bound; inference still has a fresh three-minute bound. This prevents large model downloads from consuming the inference deadline. It does not make initial downloads faster. Browser benchmark workers release model memory after a batch; normal translation can still keep its worker warm.

## All-pair dedicated-model comparisons (2026-12-08)

The maintainer requests dedicated alternatives for every ordered pair in the 12-language scope, not only English pairs. See `docs/DEDICATED_MODELS.md` and the pinned inventory. **Model coverage** in the local workstation distinguishes executable exports, source-only checkpoints and unverified gaps. Dedicated and M2M100 comparison jobs use identical frozen inputs and bypass cards. Keep each direction, model ID/revision, q8 runtime, preparation/inference timings, errors and meaning assessments separately. Do not infer a quality ranking from checkpoint availability, smaller size or a single smoke sample. Recommendations remain provisional until representative comparative evidence and human calibration exist.

## Connected reviewer execution — 2026-12-08

The local workstation now runs explicitly started, bounded two-model validation batches. Primary assessments can queue blind second opinions automatically. Both CLI and UI share the same runner, schema checks, retry/input/output/time bounds, token-usage provenance and stop behavior. No AI verdict creates a human decision. Inspect disagreements, uncertainty and severe entity/negation/number errors before accepting evidence. This implements reviewer execution; it does not by itself establish judge accuracy. See WORKSTATION.md for operator controls and privacy.

## Fixed scope and quality campaign — 2026-12-14

The language scope is frozen at English, Vietnamese, Simplified Chinese, Spanish, French, German, Italian, Portuguese, Japanese, Korean, Arabic and Hindi. There are 132 ordered cross-language directions. No additional languages are being added. All directions have a downloadable multilingual text route; direct dedicated coverage remains a separate inventory and must never be represented as complete.

Camera recognition now uses explicit, verified `best_int` traineddata for these same 12 languages. Verified decompressed sizes are in `web/src/ocr-languages.ts`. Recognition coverage does not establish accuracy for handwriting, vertical text, mixed languages or difficult photos. The existing shared card/template library remains EN/VI/ZH only; recognition coverage must not invent translated cards.

The workstation Evaluation page now queues all 132 directions, with four frozen seed cases per direction (station, negation, booking identifier/numbers and landmark). All references remain assistant-authored/unreviewed. They are calibration inputs, not gold or evidence of a pass. Model coverage also includes the multilingual baseline for directions with no dedicated artifact. Baseline and optional three-beam decoding can be evaluated separately; production keeps each model’s existing decoding defaults until evidence supports promotion. Returned runtime evidence records the decoding policy and explicit candidate beam count.

Recognition quality in Evaluation accepts a local photo or recording, corrected reference text and reviewer/provenance. The same recording is run sequentially on Whisper Tiny (compact, 43,622,127 bytes) and pinned Whisper Base (enhanced, 79,677,901 bytes); original audio/photos are not uploaded or automatically persisted. Exported JSON includes models/revisions, text, timings, reference and strict character/word error counts. CER supports scripts without word boundaries; WER is only meaningful with an appropriate tokenization/reference. Neither metric assesses translation meaning. Re-run the same holdout samples after each candidate change. Keep accent/noise/device and OCR orientation/contrast cases separate.

Enhanced speech is a larger quality candidate, not a tested winner in every language. Compact remains selectable and its cached files remain reusable. Both share the runtime. Speech chunking handles recordings beyond the model window and removes the old 128-token output cap, while final text can still refine provisional grey text. Recommended bundles retain Compact until broader evidence supports a change; Enhanced is an explicit downloadable candidate and Settings retains the choice.

Promotion requires real, consented audio and images for every language, native-reviewed text references and per-direction semantic review. Synthetic English smoke tests and passing unit tests cannot certify the other 11 languages or 132 translation directions. No universal accuracy percentage is asserted.

Sources: https://huggingface.co/Xenova/whisper-base ; pinned revision 64da57285918e20ea79ea5c88eed7197933abaa8 (public file metadata verified); https://huggingface.co/facebook/m2m100_418M ; @tesseract.js-data language-specific 4.0.0_best_int assets on jsDelivr.

Measured initial speech evidence: docs/experiments/speech-comparison-2026-12-14.json. On one synthetic English recording, strict character errors were 16/57 (Tiny) and 10/57 (Base), with about 2.1 s versus 4.6 s inference. Both mishandled the booking identifier. This is a runtime smoke sample, not an all-language ranking. The three-beam EN→VI dedicated candidate changed peanuts to meat and dropped a booking sentence; it was not promoted. The matched multilingual candidate hit a network download failure, kept distinct from semantic failures.

A Japanese printed OCR runtime smoke test is recorded in docs/experiments/ocr-japanese-2026-12-14.json: all characters were read, with full-width question mark normalized to ASCII question mark. Strict CER counts that punctuation-width change as one edit; it is not a semantic word error. This synthetic clean image does not validate real-camera accuracy.

The full 12-language synthetic speech sweep is recorded in docs/experiments/speech-twelve-languages-2026-12-14.json (24 recognizer runs, one clean recording per language). Base had fewer strict character errors in eight samples and more in four; both failed Hindi writing-system fidelity. These are not population accuracy rates. This mixed evidence prevented a blanket Enhanced-default recommendation. A conservative final-transcript script check now blocks sentence-length mismatches from automatically entering translation; it allows short foreign names/identifiers and is not language detection.

### Full directional runtime pass

All 132 ordered directions completed four cases each: 528 outputs, zero technical failures and eight automatic screening flags. See docs/experiments/all-directions-runtime-2026-12-14.json. This proves execution coverage on this desktop browser, not semantic quality or mobile-device reliability. The multilingual pack downloaded successfully on retry. Chinese→Vietnamese still changed peanuts to flowers and the Great Wall to a city, including cases with no literal-number/script flag.

All 528 outputs were imported as a separate batch into the existing local workstation. Two selected Chinese→Vietnamese errors received four bounded API assessments, using the configured primary and secondary models. Both reviewers flagged both errors; the food case had a severity disagreement and both rejected the landmark case. Four assessments completed without request failures. No human decisions or model-quality approvals were fabricated, and the other 526 outputs remain awaiting semantic review.

Tokenizer diagnostic: the pinned M2M100 tokenizer correctly changed the source prefix across English (128022), Chinese (128102), Hindi (128036), Vietnamese (128097), then Chinese again, with Vietnamese target token 128097. The observed Chinese/Hindi semantic failures cannot be attributed to a stale English source prefix in this check.
