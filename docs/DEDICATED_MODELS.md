# Dedicated model rollout — 2026-12-08

The maintainer requests dedicated alternatives across **all 132 ordered directions** of English, Vietnamese, Chinese (Simplified), Spanish, French, German, Italian, Portuguese, Japanese, Korean, Arabic and Hindi. Direction matters: an A→B model does not imply B→A support. Preserve this scope; do not describe the work as complete coverage while gaps remain.

## Executable registry

`web/src/dedicated-models.json` records pinned artifact metadata, exact required files and summed bytes. `dedicated-registry.ts` provides directional lookup. 28 directions currently have published Xenova Marian q8 exports with all six files required by the existing Transformers.js loader. Existing en↔vi pins and cache keys are retained. Models download individually, on demand, and reuse browser storage. Opening the inventory does not download weights.

A model's presence is **artifact availability**, not measured translation quality or a recommendation ranking. OPUS-MT is now a family of directional checkpoints, not one shared multilingual checkpoint. The worker loads the selected direction's ID and revision. No target-language prefix is needed for the included bilingual models; English→Japanese uses the upstream `en-jap` checkpoint, not a guessed `en-ja` repository.

M2M100 remains an explicitly selectable baseline. Choosing an unsupported OPUS direction keeps the user's languages and selection and explains the missing model. Text translation does not silently change to M2M100 or an English pivot. The downloadable starter recommendation remains provisional M2M100 pending comparative evidence; use Customise packages for dedicated alternatives. Storage totals derive from pinned required files and count shared runtimes once.

## All-pair gaps

The inventory covers all 135 directions: 28 executable exports, 35 direct Helsinki-NLP source checkpoints needing conversion, and 69 directions without a verified direct checkpoint in this search. Search scope: Xenova and onnx-community OPUS exports, broader exact-pair OPUS searches, and Helsinki-NLP exact-direction and tc-big sources. This is not proof that no other model exists.

Chinese→Vietnamese has a real source checkpoint, [Helsinki-NLP/opus-mt-zh-vi](https://huggingface.co/Helsinki-NLP/opus-mt-zh-vi), but no approved browser export in the registry. Vietnamese→Chinese has no verified direct checkpoint in this inventory. Portuguese models such as [en-ROMANCE](https://huggingface.co/Helsinki-NLP/opus-mt-en-ROMANCE) are language-group models requiring target prefixes; do not mislabel them as dedicated English→Portuguese models.

Broader search found `bjkang12104/opus-mt-en-ko` and `harisnaeem/opus-mt-ja-ar-ONNX` with matching file layouts, but incomplete provenance/license information. They are not enabled. Audit upstream lineage, tokenizer and generation settings, license and real browser behavior before promoting them.

For the 35 source checkpoints, use an isolated, version-pinned Python export environment and source commit from `gaps`. Export Marian encoder and merged decoder to ONNX, produce q8 weights and Transformers.js tokenizer JSON, and record converter versions, source/export hashes, tokenizer round-trip results, language requirements and file sizes. Compare native and exported generation on identical inputs before testing WASM. Host verified immutable exports in a maintainer-controlled model repository, then add their exact revisions. No model conversion environment or artifact hosting credentials are configured in this repository; source checkpoints are not downloadable browser packages yet. Do not ship a fake download or a source-only package.

For remaining gaps, record model discovery, bilingual conversion/fine-tuning or an explicitly labelled language-group/pivot alternative as separate work. Never count a pivot or M2M100 as a direct dedicated model. User approval of all pairs sets scope; it does not establish model availability.

## Testing workflow

Local developer workstation: `/review` while running Vite; never included as a public management endpoint. Workflow → **Model coverage** shows all 135 directions, filterable by source, with a JSON export and direct-source links.

- **Queue dedicated smoke jobs**: one pinned model-only station sample per available direction.
- **Queue matched smoke jobs**: the same sample/reference for dedicated and M2M100, two jobs per available direction.
- Evaluation → **Compare both models**: user-specified frozen sentences run against both models with identical inputs and no card lookup.
- Run queued jobs manually in the actual target browser; first use downloads each checkpoint. Model preparation and inference are logged separately, along with revision, device, runtime, timestamps and app build.
- Import results into the existing primary/independent secondary meaning review workflow. Keep raw output immutable. Human calibration and acceptance remain separate from model judgments.

Add entity cases including `我需要去长城` → `Tôi cần đến Vạn Lý Trường Thành.` once Chinese→Vietnamese has an executable dedicated model. Also test person/hotel names, established translated place names, IDs, dates, numbers, negation, ambiguity, colloquial speech and register. One station sentence is a runtime smoke test, not evidence that a model is accurate across a language pair.

Recommendations must be revised from comparative tests of meaning, entity fidelity, direction, latency, memory, browser failures and storage. Smaller or pair-specific does not automatically mean better; the maintainer previously observed OPUS underperforming M2M100 on some English→Vietnamese examples.

The inventory also records upstream links and license metadata read from the original model cards (Apache-2.0 for most included checkpoints; CC-BY-4.0 for English→German and Chinese→English). Weights remain on their upstream hosts and are fetched only by user-selected installs/inference. `revisionAtAudit` is source metadata observed at audit time, not a claim that the exporter used that exact source commit. Run `node scripts/audit-dedicated-models.mjs --output /tmp/model-audit.json` to recheck immutable artifact presence and byte totals without downloading weights or changing the registry.

Initial English→Japanese smoke output was unrelated to the station question. This is recorded as a meaning failure from one assistant-assessed sample, not a calibrated error rate. Its experimental status and poor-sample note are shown when selected; it is not promoted into recommendations. A transient Arabic download error is retained separately from any subsequent successful retry.

## Validation from this rollout

48 automated tests and the production build pass. All 28 dedicated directions completed one model-only desktop in-app-browser station smoke sample successfully. Two initial downloads failed (English→Arabic and Japanese→English); both succeeded on separate retries, and the original failures remain in the JSON. This does not establish compatibility or performance on Safari/mobile devices.

Four additional matched Great Wall samples compare dedicated OPUS and M2M100 on identical English↔Chinese inputs. Both families show entity/meaning errors: M2M100 outputs generic big wall / the city; OPUS outputs return to the Great Wall / the Wall. No name-handling fix is claimed. Raw output, exact revisions, build, timestamps, preparation/inference timings, technical errors and separate assistant assessments are in [the smoke JSON](experiments/dedicated-smoke-2026-12-08.json). References and assessments remain unreviewed by humans. Automatic literal/script screening missed these semantic errors, demonstrating why independent meaning review is required.

Imported model-only logs contribute an explicitly labelled imported-output runtime status in Model coverage. Exact model revisions must match; latest attempt timestamps select the displayed status, while prior failures remain in evidence. Hybrid/card outputs do not count as model-only runtime validation.
